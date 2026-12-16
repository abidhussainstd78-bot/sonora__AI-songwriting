# Sonora - AI Songwriting Studio

A responsive Next.js workspace for original lyric generation, music-production prompts, credit tracking, and private generation history.

> This repository contains source code, not a configured Supabase project or deployed demo. Add your own Supabase credentials and apply the database migration before signing up. No demo user, API secret, or generated sample response is included.

## Live deployment

- Live app: https://salman-raza-songwriting-studio.vercel.app
- GitHub repository: https://github.com/abidhussainstd78-bot/sonora__AI-songwriting
- Test account: `studio.test@sonora.app`
- Test password: `StudioTest123!`

## Features

- Supabase email/password signup, login, logout, and protected `/studio`.
- Lyrics cost 5 credits; music prompts cost 2. New accounts receive 10 credits from a database trigger.
- Postgres credit reservations serialize concurrent requests. The balance is charged only when the generated result and history row commit in the same transaction.
- Failed generations release their reservation; abandoned reservations expire in 15 minutes.
- Zod request validation, per-request idempotency keys, copy controls, loading/error states, and a private generation library.
- Responsive overview, lyric studio, prompt studio, and history views.

## Technology

- Next.js App Router, React, TypeScript, Tailwind CSS 4.
- Supabase Auth and Postgres with RLS and PL/pgSQL RPC functions.
- Google Gemini Developer API hosted inference with the free developer tier. The API key stays server-side.
- Vercel-compatible app routes and server environment variables.

## Prerequisites

- Node.js 20.9+ and npm.
- A free Supabase project.
- A Google AI Studio account and API key for hosted AI generation.

## Local setup

1. Install dependencies:

   ```bash
   npm install
   ```

   If npm reports a peer-dependency conflict on your platform, retry with `npm install --legacy-peer-deps`.

2. Create a Supabase project. In **Project Settings > API**, copy the project URL and anon/publishable key. Copy `.env.example` to `.env.local` and fill in these two values. These are public client settings; never put a service-role key in the browser or commit credentials.

3. Apply [`supabase/migrations/202612160001_initial_schema.sql`](./supabase/migrations/202612160001_initial_schema.sql) in the Supabase SQL Editor (or with the Supabase CLI). It creates the profile/generation/reservation tables, RLS policies, initial-credit signup trigger, and transactional RPCs.

4. In Supabase **Authentication > URL Configuration**, set the local site URL to `http://localhost:3000`. If email confirmation is on, configure its confirmation URL and confirm the email before signing in. For a test project, email confirmation can be disabled to test signup immediately.

5. Create a Gemini API key in Google AI Studio, then set `GEMINI_API_KEY` in `.env.local`. Optionally set `GEMINI_MODEL` (the default is `gemini-2.5-flash`).

6. Run the application:

   ```bash
   npm run dev
   ```

   Open `http://localhost:3000`, sign up, and start creating. The first generation can take longer while the model loads.

## Test credentials

For the configured assessment project:

- Email: `studio.test@sonora.app`
- Password: `StudioTest123!`

The test account starts with 10 credits and was verified at the `/studio` dashboard.

Useful checks:

```bash
npm run lint
npm run typecheck
npm run build
```

## AI provider choice and free usage

The app calls Google's Gemini Developer API. It uses `gemini-2.5-flash` by default, or `GEMINI_MODEL` when configured. This is real hosted inference, not a sample response. Google provides a free developer tier with limited model access and usage limits.

The exact free-tier quotas, billing threshold, model availability, and data-use terms can change. Recheck Google AI Studio pricing and rate-limit documentation before launch. Review model outputs before publishing and keep `GEMINI_API_KEY` only in server environment variables.

Research checked on **December 16, 2026**:

- [Gemini Developer API pricing](https://ai.google.dev/gemini-api/docs/pricing): current free and paid tier terms.
- [Gemini API models](https://ai.google.dev/gemini-api/docs/models): current model names and capabilities.
- [Supabase pricing](https://supabase.com/pricing): the Free plan is listed at $0 with 500 MB database, 50,000 monthly active users, 5 GB egress, and 1 GB file storage; inactive projects may pause after one week. Limits are subject to change, so recheck terms before deployment.
- [Supabase Next.js SSR guide](https://supabase.com/docs/guides/auth/server-side/creating-a-client): cookie-backed server/browser clients.

## Database and credits

The signup trigger creates one profile with 10 credits. Users can read only their own profile and history and cannot directly update credits or create generation rows. APIs verify the signed-in user from the Supabase cookie, validate request data, and call RPCs as that user.

`reserve_generation` locks the profile row, expires stale holds, sums active reservations, and accepts a request only when unreserved credits cover the server-side cost. Concurrent requests for one user serialize on that same row, preventing both from spending the same credits. After successful inference, `complete_generation` inserts the history row and deducts the reserved amount in one database transaction. On model or persistence failure, `release_generation` clears the hold without charging. Holds expire after 15 minutes if a process crashes.

Each request requires a UUID `Idempotency-Key`; the reservation primary key prevents reuse of a key. The browser creates a new key per deliberate submission.

## API routes

- `POST /api/generate/lyrics` - validates input, reserves 5 credits, calls Gemini, then commits the generation and charge.
- `POST /api/generate/music-prompt` - same flow at 2 credits.
- `GET /api/credits` - authenticated current balance.
- `GET /api/generations` - authenticated user's latest 50 generations.

## Deployment

1. Push to a Git provider and import the project into Vercel.
2. Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `GEMINI_API_KEY`, and optionally `GEMINI_MODEL` in Vercel environment settings. The Supabase anon/publishable key is intended for browser use; never use its service-role key or Gemini key in client code.
3. Redeploy after changing environment variables. Keep Gemini and Supabase server settings in the production environment.
4. Add the deployed URL to the Supabase Auth site and redirect URL allow lists.
5. Apply the migration and test signup, initial credits, successful generations, insufficient credits, model failure/refund, RLS isolation, and concurrent requests.

The Supabase Free plan has database and usage limits and may pause inactive projects; it is appropriate for a small assessment, not an uptime guarantee. Vercel limits depend on its plan. Recheck current vendor quotas before making the site public.

## Assessment answers

### 1. Free model selection

I chose Google Gemini Developer API after Groq account signup was blocked. Its official pricing documents a free developer tier with limited model access and generous token allowances, and the API works in Vercel serverless functions. Exact quotas, model availability, and data terms can change. The adapter is isolated in `src/lib/ai/provider.ts`, so it can later be replaced with another provider while preserving server-side credentials and route behavior.

### 2. Concurrent credit requests

I reserve credits in a Postgres RPC before calling the model. The RPC locks that user's profile row and counts active reservations, so simultaneous requests serialize and a later request cannot reserve credits held by the first. On success, another RPC atomically saves the result and deducts credits; on failure, the reservation is released without deducting credits. Reservations expire to recover from crashed requests.

### 3. AI coding tools

I used the Copilot SDK assistant in VS Code to help scaffold the Next.js application and implement its UI, Supabase routes, validation, and migration. A useful prompt asked for an end-to-end app with secure server-side generation, database-backed history, and atomic credits rather than a UI-only prototype. One draft used a free-text music mood that did not match the server's allowed mood values; I changed it to a matching selector and kept server-side Zod validation. I also checked provider claims against official model documentation instead of presenting an unverified hosted quota as guaranteed free.

### 4. Monthly Stripe subscription

I would create a Stripe subscription product and save its customer and subscription IDs against the authenticated user. Checkout would start on the server, and a verified, idempotent webhook would handle activation, renewals, cancellations, and failed payments. On each successful invoice, a Postgres RPC would insert a unique credit-ledger event and increment the balance in one transaction so webhook retries cannot grant credits twice. I would define rollover rules and test the full lifecycle with Stripe test mode before launch.

### 5. Investigating a slow live application

I would first confirm scope and timing using request latency, errors, traffic, and deployment metrics, then trace one slow request across the Next.js function, Supabase query, and inference endpoint. I would compare query plans and database connections, function cold starts/timeouts, and model queue/response time against a baseline. I would look for a recent deployment or provider incident and use logs/traces to identify the bottleneck before changing code. If users are affected, I would mitigate first (for example, roll back or reduce expensive work), then fix and load-test the root cause.

## AI usage note

- **Tool:** Copilot SDK assistant in VS Code.
- **Important prompts:** "Build the complete Next.js songwriting app with Supabase Auth/Postgres, two real AI generation flows, credit charging only after success, and private history"; "Make credit requests safe under concurrency using a database transaction or RPC"; "Use a free local model, keep generation server-side, validate requests, and document deployment limitations."
- AI assistance was used for implementation and wording; code and provider claims were reviewed and corrected. No paid AI plan or paid API was used for this implementation.

## Three improvements with two more hours

1. Add automated route and database integration tests for signup, reservation/commit/release, RLS isolation, and simultaneous requests.
2. Deploy the Gemini-backed app to Vercel, then run real browser and mobile tests using assessment credentials.
3. Add provider health reporting, request-level rate limiting, and more keyboard/screen-reader accessibility checks.
