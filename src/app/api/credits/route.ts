import { NextResponse } from "next/server";
import { createSupabaseServerClient, hasSupabaseConfig } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!hasSupabaseConfig()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }

  const supabase = await createSupabaseServerClient();
  const { data: userData, error: authError } = await supabase.auth.getUser();

  if (authError || !userData.user) {
    return NextResponse.json({ error: "Please sign in to view your credits." }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("credits")
    .eq("id", userData.user.id)
    .single();

  if (error) {
    console.error("Could not load user credits:", error.message);
    return NextResponse.json({ error: "Could not load your credit balance." }, { status: 500 });
  }

  return NextResponse.json({ credits: data.credits });
}
