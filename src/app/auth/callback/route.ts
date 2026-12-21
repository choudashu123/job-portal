import { NextResponse } from "next/server";
import { ensureAccountConsent } from "@/lib/repository";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { safeRedirectPath } from "@/lib/redirect";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  // Prevent open redirect after login: same-origin paths only (blocks //evil.com and /\evil.com)
  const safeNext = safeRedirectPath(searchParams.get("next"));

  if (code) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (error || !data.user) {
        return NextResponse.redirect(
          `${origin}/login?error=${encodeURIComponent("Sign-in link expired or already used. Request a new code.")}&next=${encodeURIComponent(safeNext)}`
        );
      }
      await ensureAccountConsent(data.user.id);
    }
  }
  return NextResponse.redirect(`${origin}${safeNext}`);
}
