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
    return NextResponse.json({ error: "Please sign in to view your history." }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("generations")
    .select("id, type, input_data, generated_content, credits_used, created_at")
    .eq("user_id", userData.user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    console.error("Could not load generation history:", error.message);
    return NextResponse.json({ error: "Could not load generation history." }, { status: 500 });
  }

  return NextResponse.json({ generations: data });
}
