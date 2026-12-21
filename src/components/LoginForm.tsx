"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, KeyRound, Mail, ShieldCheck } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import { applyClientInstance } from "@/components/CartoonMascots";
import { safeRedirectPath } from "@/lib/redirect";

export function LoginForm({ nextPath }: { nextPath: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState<"email" | "otp">("email");
  const [adultConfirmed, setAdultConfirmed] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const safeNext = safeRedirectPath(nextPath);
  const isEmployerFlow = safeNext.startsWith("/employer");

  async function sendOtp(e: React.FormEvent) {
    e.preventDefault();
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setFeedback({ kind: "err", text: "Supabase Auth is not configured in this environment." });
      return;
    }
    setLoading(true);
    setFeedback(null);

    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: {
        emailRedirectTo: redirectTo,
        captchaToken: captchaToken || undefined,
      },
    });
    setLoading(false);
    if (error) {
      setFeedback({ kind: "err", text: error.message });
      return;
    }
    setStep("otp");
    setFeedback({
      kind: "ok",
      text: `Verification code & magic link sent to ${email.trim()}. Enter the 6-digit code below or click the email link.`,
    });
  }

  async function verifyOtp(e: React.FormEvent) {
    e.preventDefault();
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setLoading(true);
    setFeedback(null);

    const { error } = await supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: otp.trim(),
      type: "email",
    });
    setLoading(false);
    if (error) {
      setFeedback({ kind: "err", text: error.message });
      return;
    }
    // OTP sign-in skips /auth/callback, so record the DPDP account_core consent explicitly.
    await fetch("/api/account/bootstrap", { method: "POST" }).catch(() => undefined);
    router.push(safeNext);
    router.refresh();
  }

  async function signInWithGoogle() {
    if (!adultConfirmed) {
      setFeedback({ kind: "err", text: "Please confirm you are 18+ and accept the DPDP Privacy Notice first." });
      return;
    }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setFeedback({ kind: "err", text: "Supabase Auth is not configured in this environment." });
      return;
    }
    setLoading(true);
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo },
    });
    if (error) {
      setLoading(false);
      setFeedback({ kind: "err", text: error.message });
    }
  }

  return (
    <div
      className={`p-2 rounded-[1.5rem] border-[3px] border-[#0b1220] shadow-[6px_6px_0_#0b1220] ${
        isEmployerFlow ? "facet-employer" : "facet-seeker"
      }`}
    >
      <div className="rounded-[1.1rem] border-2 border-white/55 bg-white p-6 sm:p-8 space-y-6">
        <div className="space-y-2">
          <span
            className={`inline-block text-xs font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full border-2 border-[#0b1220] shadow-[2px_2px_0_#0b1220] ${
              isEmployerFlow ? "bg-[#db2777] text-white" : "bg-[#38bdf8] text-[#06213e]"
            }`}
          >
            {isEmployerFlow ? "Employer Sign-In · Verified Hiring" : "Seeker Sign-In · ₹0 Forever"}
          </span>
          <h1 className="text-2xl font-black text-[#0b1220] tracking-tight">
            {isEmployerFlow ? "Sign in to Employer Console" : "Sign in to continue"}
          </h1>
          <p className="text-sm text-slate-600">
            {isEmployerFlow
              ? "Use your company email for instant domain verification, job posting, and GST invoices."
              : "Email OTP or Google OAuth. Job seekers always stay 100% free."}
          </p>
        </div>

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-xl border p-3.5 text-sm flex items-start gap-2 ${
            feedback.kind === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          {feedback.kind === "ok" && <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {step === "email" ? (
        <form onSubmit={sendOtp} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 mb-1">
              Email address *
            </label>
            <span id="login-email-hint" className="block text-xs text-slate-500 mb-1">
              Employers: use your company domain email for easier verification.
            </span>
            <input
              id="login-email"
              name="email"
              type="email"
              required
              autoComplete="username"
              spellCheck={false}
              autoCapitalize="none"
              autoCorrect="off"
              enterKeyHint="done"
              aria-describedby="login-email-hint"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="field-input"
              placeholder="you@company.in"
            />
            <p className="field-error">Enter a valid email address.</p>
          </div>

          <label className="flex items-start gap-2 text-xs text-slate-600 leading-relaxed cursor-pointer">
            <input
              type="checkbox"
              required
              checked={adultConfirmed}
              onChange={(e) => setAdultConfirmed(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 accent-[var(--accent)]"
            />
            <span>
              I confirm I am at least 18 years old and agree to the{" "}
              <a href="/privacy" className="text-[var(--accent)] font-semibold underline">DPDP Privacy Notice</a> and{" "}
              <a href="/terms" className="text-[var(--accent)] font-semibold underline">Terms</a>.
            </span>
          </label>

          <TurnstileWidget onToken={setCaptchaToken} />

          <button type="submit" disabled={loading} className="btn-primary w-full !py-2.5">
            <Mail className="w-4 h-4" aria-hidden="true" />
            {loading ? "Sending code..." : "Continue with Email OTP"}
          </button>
        </form>
      ) : (
        <form onSubmit={verifyOtp} className="space-y-4">
          <div>
            <label htmlFor="login-otp" className="block text-xs font-semibold text-slate-700 mb-1">
              6-digit verification code *
            </label>
            <input
              id="login-otp"
              name="otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              pattern="\d{6}"
              enterKeyHint="done"
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              className="field-input font-mono tracking-widest"
              placeholder="123456"
            />
            <p className="field-error">Enter the 6-digit code sent to your email.</p>
          </div>

          <div className="flex items-center gap-2">
            <button type="submit" disabled={loading} className="btn-primary flex-1 !py-2.5">
              <KeyRound className="w-4 h-4" aria-hidden="true" />
              {loading ? "Verifying..." : "Verify & Sign in"}
            </button>
            <button
              type="button"
              onClick={() => {
                setStep("email");
                setOtp("");
              }}
              className="btn-secondary !py-2.5"
            >
              Change email
            </button>
          </div>
        </form>
      )}

      <div className="relative flex py-1 items-center">
        <div className="flex-grow border-t border-slate-200" />
        <span className="shrink mx-3 text-xs text-slate-400 uppercase font-medium">or</span>
        <div className="flex-grow border-t border-slate-200" />
      </div>

      <button type="button" onClick={signInWithGoogle} disabled={loading} className="btn-secondary w-full !py-2.5">
        Continue with Google OAuth
      </button>

      <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
        Email OTP avoids SMS DLT fees &amp; spam. Never share OTPs with recruiters.
      </p>

      <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-xs">
        <span className="text-slate-600">
          {isEmployerFlow ? "Looking for a job instead?" : "Hiring for your company?"}
        </span>
        <Link
          href={isEmployerFlow ? "/login?next=/seeker" : "/login?next=/employer"}
          onClick={() => applyClientInstance(isEmployerFlow ? "seeker" : "employer")}
          className="font-extrabold text-[var(--accent)] hover:underline"
        >
          {isEmployerFlow ? "Switch to Seeker sign-in →" : "Switch to Employer sign-in →"}
        </Link>
      </div>
      </div>
    </div>
  );
}
