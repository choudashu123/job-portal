import { isTurnstileConfigured } from "@/lib/config";

export interface TurnstileVerifyResult {
  ok: boolean;
  error?: string;
}

/**
 * Verifies Cloudflare Turnstile response token when NEXT_PUBLIC_TURNSTILE_SITE_KEY + TURNSTILE_SECRET_KEY are set.
 * Degrades cleanly when keys are unset in local/staging preview.
 */
export async function verifyTurnstileToken(
  token: string | null | undefined,
  remoteIp?: string | null
): Promise<TurnstileVerifyResult> {
  if (!isTurnstileConfigured()) {
    return { ok: true };
  }

  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return { ok: true };

  if (!token || !token.trim()) {
    return { ok: false, error: "Please complete the human verification challenge." };
  }

  try {
    const form = new URLSearchParams();
    form.set("secret", secret);
    form.set("response", token.trim());
    if (remoteIp) form.set("remoteip", remoteIp);

    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });
    if (!res.ok) {
      return { ok: false, error: "Verification service unreachable. Please retry." };
    }
    const data = (await res.json()) as { success?: boolean };
    if (!data.success) {
      return { ok: false, error: "Human verification failed. Please retry." };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Verification check failed. Please retry." };
  }
}
