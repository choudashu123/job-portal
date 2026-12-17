import { NextResponse } from "next/server";
import { APP_CONFIG } from "@/lib/config";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") || "/seeker";
  // Prevent open redirect after login: allow relative paths only
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/seeker";

  if (code) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const { data } = await supabase.auth.exchangeCodeForSession(code);
      if (data.user) {
        const admin = createSupabaseAdminClient();
        if (admin) {
          const { count } = await admin
            .from("consents")
            .select("*", { count: "exact", head: true })
            .eq("user_id", data.user.id)
            .eq("purpose", "account_core")
            .is("withdrawn_at", null);
          if (!count) {
            await admin.from("consents").insert({
              user_id: data.user.id,
              purpose: "account_core",
              notice_version: APP_CONFIG.noticeVersion,
            });
          }
        }
      }
    }
  }
  return NextResponse.redirect(`${origin}${safeNext}`);
}
