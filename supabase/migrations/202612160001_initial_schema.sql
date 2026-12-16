create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  credits integer not null default 10 check (credits >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (type in ('lyrics', 'music_prompt')),
  input_data jsonb not null,
  generated_content text not null,
  credits_used integer not null check (credits_used in (2, 5)),
  created_at timestamptz not null default now()
);

create index if not exists generations_user_created_idx
  on public.generations (user_id, created_at desc);

create table if not exists public.credit_reservations (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  credits_reserved integer not null check (credits_reserved in (2, 5)),
  status text not null default 'pending'
    check (status in ('pending', 'completed', 'released', 'expired')),
  expires_at timestamptz not null default (now() + interval '15 minutes'),
  created_at timestamptz not null default now()
);

create index if not exists credit_reservations_user_status_idx
  on public.credit_reservations (user_id, status, expires_at);

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, credits)
  values (new.id, coalesce(new.email, ''), 10);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.create_profile_for_new_user();

alter table public.profiles enable row level security;
alter table public.generations enable row level security;
alter table public.credit_reservations enable row level security;

drop policy if exists "Users can read their own profile" on public.profiles;
create policy "Users can read their own profile"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "Users can read their own generations" on public.generations;
create policy "Users can read their own generations"
  on public.generations for select
  to authenticated
  using ((select auth.uid()) = user_id);

grant select on public.profiles, public.generations to authenticated;

create or replace function public.reserve_generation(
  p_reservation_id uuid,
  p_cost integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_credits integer;
  v_reserved integer;
begin
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'reason', 'unauthorized');
  end if;
  if p_cost not in (2, 5) then
    return jsonb_build_object('ok', false, 'reason', 'invalid_cost');
  end if;

  select credits into v_credits
  from public.profiles
  where id = v_user_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'profile_missing');
  end if;

  update public.credit_reservations
  set status = 'expired'
  where user_id = v_user_id
    and status = 'pending'
    and expires_at <= now();

  select coalesce(sum(credits_reserved), 0)::integer into v_reserved
  from public.credit_reservations
  where user_id = v_user_id
    and status = 'pending'
    and expires_at > now();

  if v_credits - v_reserved < p_cost then
    return jsonb_build_object('ok', false, 'reason', 'insufficient', 'credits', v_credits);
  end if;

  insert into public.credit_reservations (id, user_id, credits_reserved)
  values (p_reservation_id, v_user_id, p_cost);

  return jsonb_build_object('ok', true, 'credits', v_credits);
exception
  when unique_violation then
    return jsonb_build_object('ok', false, 'reason', 'duplicate');
end;
$$;

create or replace function public.complete_generation(
  p_reservation_id uuid,
  p_type text,
  p_input_data jsonb,
  p_generated_content text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_owner_id uuid;
  v_cost integer;
  v_status text;
  v_expires_at timestamptz;
  v_generation_id uuid;
  v_credits integer;
begin
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'reason', 'unauthorized');
  end if;
  if p_type not in ('lyrics', 'music_prompt') or length(trim(p_generated_content)) = 0 then
    return jsonb_build_object('ok', false, 'reason', 'invalid_generation');
  end if;

  select user_id into v_owner_id
  from public.credit_reservations
  where id = p_reservation_id;

  if v_owner_id is distinct from v_user_id then
    return jsonb_build_object('ok', false, 'reason', 'reservation_missing');
  end if;

  perform 1 from public.profiles where id = v_user_id for update;

  select credits_reserved, status, expires_at
  into v_cost, v_status, v_expires_at
  from public.credit_reservations
  where id = p_reservation_id and user_id = v_user_id
  for update;

  if v_status is distinct from 'pending' then
    return jsonb_build_object('ok', false, 'reason', 'reservation_not_pending');
  end if;
  if v_expires_at <= now() then
    update public.credit_reservations set status = 'expired' where id = p_reservation_id;
    return jsonb_build_object('ok', false, 'reason', 'reservation_expired');
  end if;
  if (p_type = 'lyrics' and v_cost <> 5) or (p_type = 'music_prompt' and v_cost <> 2) then
    return jsonb_build_object('ok', false, 'reason', 'cost_mismatch');
  end if;

  update public.profiles
  set credits = credits - v_cost
  where id = v_user_id
    and credits >= v_cost
  returning credits into v_credits;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'insufficient');
  end if;

  insert into public.generations (
    user_id, type, input_data, generated_content, credits_used
  )
  values (v_user_id, p_type, p_input_data, p_generated_content, v_cost)
  returning id into v_generation_id;

  update public.credit_reservations
  set status = 'completed'
  where id = p_reservation_id;

  return jsonb_build_object(
    'ok', true,
    'credits', v_credits,
    'generation_id', v_generation_id
  );
end;
$$;

create or replace function public.release_generation(p_reservation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_owner_id uuid;
begin
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'reason', 'unauthorized');
  end if;

  select user_id into v_owner_id
  from public.credit_reservations
  where id = p_reservation_id;

  if v_owner_id is distinct from v_user_id then
    return jsonb_build_object('ok', false, 'reason', 'reservation_missing');
  end if;

  perform 1 from public.profiles where id = v_user_id for update;
  update public.credit_reservations
  set status = 'released'
  where id = p_reservation_id
    and user_id = v_user_id
    and status = 'pending';

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.reserve_generation(uuid, integer) from public, anon;
revoke all on function public.complete_generation(uuid, text, jsonb, text) from public, anon;
revoke all on function public.release_generation(uuid) from public, anon;
grant execute on function public.reserve_generation(uuid, integer) to authenticated;
grant execute on function public.complete_generation(uuid, text, jsonb, text) to authenticated;
grant execute on function public.release_generation(uuid) to authenticated;
