import { redirect } from "next/navigation";
import AuthPanel from "./auth-panel";
import { createSupabaseServerClient, hasSupabaseConfig } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function Home() {
  const configured = hasSupabaseConfig();

  if (configured) {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      redirect("/studio");
    }
  }

  return <AuthPanel configured={configured} />;
}
