import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { ensureAccountConsent } from "@/lib/repository";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { safeRedirectPath } from "@/lib/redirect";

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>(["email", "magiclink", "signup", "recovery", "email_change"]);

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const rawType = searchParams.get("type");
  const authError = searchParams.get("error_description") || searchParams.get("error");
  // Prevent open redirect after login: same-origin paths only (blocks //evil.com and /\evil.com)
  const safeNext = safeRedirectPath(searchParams.get("next"));

  const failRedirect = (message: string) =>
    NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent(message)}&next=${encodeURIComponent(safeNext)}`
    );

  if (authError) {
    return failRedirect(authError.slice(0, 180));
  }

  const supabase = await createSupabaseServerClient();
  if (supabase) {
    if (code) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (error || !data.user) {
        return failRedirect("Sign-in link expired or already used. Request a new code.");
      }
      await ensureAccountConsent(data.user.id);
      return NextResponse.redirect(`${origin}${safeNext}`);
    }

    if (tokenHash && rawType && ALLOWED_OTP_TYPES.has(rawType as EmailOtpType)) {
      const { data, error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: rawType as EmailOtpType,
      });
      if (error || !data.user) {
        return failRedirect("Sign-in link expired or already used. Request a new code.");
      }
      await ensureAccountConsent(data.user.id);
      return NextResponse.redirect(`${origin}${safeNext}`);
    }
  }

  return failRedirect("Sign-in link is missing its verification code. Please request a new link or code.");
}
