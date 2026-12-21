"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, Clock, ExternalLink, Lock, LogIn, Send, ShieldAlert, Upload } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { AccountProfile, ApplicationStatus, JobRecord } from "@/lib/types";
import { TurnstileWidget } from "@/components/TurnstileWidget";

const ALLOWED_RESUME_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

export function ApplyPanel({
  job,
  userId,
  userEmail,
  isDemoMode,
  existingApplication = null,
  profile = null,
}: {
  profile?: AccountProfile | null;
  job: JobRecord;
  userId: string | null;
  userEmail: string | null;
  isDemoMode: boolean;
  existingApplication?: {
    id: string;
    status: ApplicationStatus;
    created_at: string;
    status_updated_at: string;
  } | null;
}) {
  const router = useRouter();
  // Prefilled from the saved account profile (/account); signed-in email is authoritative server-side.
  const [name, setName] = useState(profile?.full_name ?? "");
  const [email, setEmail] = useState(userEmail && !isDemoMode ? userEmail : profile?.email ?? "");
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const [headline, setHeadline] = useState(profile?.headline ?? "");
  const [city, setCity] = useState(profile?.city ?? "");
  const [notice, setNotice] = useState(
    profile?.notice_period_days !== null && profile?.notice_period_days !== undefined ? String(profile.notice_period_days) : "15"
  );
  const savedResumePath = profile?.resume_path ?? null;
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [consent, setConsent] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string; status?: ApplicationStatus } | null>(null);

  if (job.apply_type === "external") {
    return (
      <div className="surface-card p-6 space-y-4">
        <div>
          <p className="text-base font-bold text-slate-900">Apply on company site</p>
          <p className="text-xs text-slate-600 leading-relaxed mt-1">
            Imported from <strong>{job.company?.name}</strong>&apos;s public <strong>{job.source_type}</strong> job board. Opens the official listing via our attribution redirect.
          </p>
        </div>
        <a
          href={`/out/${job.id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-primary w-full !py-2.5"
        >
          Continue to company site
          <ExternalLink className="w-4 h-4" aria-hidden="true" />
        </a>
        <div className="rounded-xl bg-amber-50 border border-amber-200/80 p-3 flex items-start gap-2 text-[11px] text-amber-900 leading-relaxed">
          <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
          <span>Report any recruiter asking for fees, training deposits, or Telegram-only chats.</span>
        </div>
      </div>
    );
  }

  if (!isDemoMode && !userId) {
    return (
      <div className="surface-card p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900">Apply directly (free)</h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          Sign in with Email OTP or Google OAuth to apply with a frozen JD snapshot and track employer status updates.
        </p>
        <Link href={`/login?next=${encodeURIComponent(`/jobs/${job.slug}`)}`} className="btn-primary w-full !py-2.5">
          <LogIn className="w-4 h-4" aria-hidden="true" />
          Sign in to apply free
        </Link>
      </div>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setResult(null);

    let resumePath: string | null = savedResumePath;
    if (resumeFile && !isDemoMode && userId) {
      if (resumeFile.size > 5 * 1024 * 1024) {
        setSubmitting(false);
        setResult({ ok: false, message: "Resume file must be 5 MB or smaller." });
        return;
      }
      if (resumeFile.type && !ALLOWED_RESUME_TYPES.has(resumeFile.type)) {
        setSubmitting(false);
        setResult({ ok: false, message: "Upload PDF, DOC, or DOCX only." });
        return;
      }
      const supabase = createSupabaseBrowserClient();
      if (supabase) {
        const ext = resumeFile.name.split(".").pop()?.toLowerCase() || "pdf";
        const key = `${userId}/${crypto.randomUUID()}.${ext}`;
        const { error: uploadErr } = await supabase.storage
          .from("resumes")
          .upload(key, resumeFile, { contentType: resumeFile.type || "application/pdf", upsert: false });
        if (uploadErr) {
          setSubmitting(false);
          setResult({ ok: false, message: `Resume upload failed: ${uploadErr.message}` });
          return;
        }
        resumePath = key;
      }
    }

    const res = await fetch(`/api/jobs/${job.id}/apply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        seekerName: name,
        seekerEmail: email,
        seekerPhone: phone || null,
        seekerHeadline: headline,
        seekerCity: city || null,
        noticePeriodDays: notice ? Number.parseInt(notice, 10) : null,
        resumePath,
        turnstileToken: captchaToken || null,
        answers,
        consentGiven: consent,
      }),
    });
    const data = await res.json();
    setSubmitting(false);
    if (!res.ok) {
      setResult({ ok: false, message: data.error || "Could not submit application." });
      return;
    }
    setResult({
      ok: true,
      status: data.application?.status || "applied",
      message: "Application saved! Your JD snapshot is frozen against bait-and-switch edits.",
    });
    router.refresh();
  }

  if (existingApplication && !result?.ok) {
    return (
      <div className="surface-card p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">Application tracked</h2>
          <span className="inline-flex items-center rounded-full bg-emerald-100 text-emerald-900 border border-[#0b1220] px-2.5 py-0.5 text-xs font-extrabold capitalize">
            {existingApplication.status}
          </span>
        </div>
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-xs text-emerald-900 space-y-1.5">
          <p className="font-semibold flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            You applied on {new Date(existingApplication.created_at).toLocaleDateString("en-IN")}
          </p>
          <p className="flex items-center gap-1.5 text-emerald-800">
            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Status updated: {new Date(existingApplication.status_updated_at).toLocaleDateString("en-IN")}
          </p>
        </div>
        <Link href="/seeker" className="btn-primary w-full !py-2.5">
          <span>Track in Seeker Dashboard</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Link>
      </div>
    );
  }

  return (
    <div className="surface-card p-6">
      <div className="mb-4">
        <h2 className="text-base font-bold text-slate-900">Apply directly (free)</h2>
        <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
          <Lock className="w-3 h-3 text-emerald-700" aria-hidden="true" />
          Contacts stay masked on Free employer plans.
        </p>
      </div>

      {result?.ok ? (
        <div role="status" className="space-y-4">
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-900 flex gap-2.5">
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-700" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-bold">Status: {result.status || "applied"}</p>
              <p className="text-xs leading-relaxed">{result.message}</p>
            </div>
          </div>
          <Link href="/seeker" className="btn-primary w-full !py-2.5">
            <span>View in Seeker Dashboard</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label htmlFor="apply-name" className="block text-xs font-semibold text-slate-700 mb-1">Full name *</label>
            <input id="apply-name" name="seekerName" required minLength={2} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="field-input" />
            <p className="field-error">Enter your full name.</p>
          </div>
          <div>
            <label htmlFor="apply-email" className="block text-xs font-semibold text-slate-700 mb-1">Email address *</label>
            <input
              id="apply-email"
              name="seekerEmail"
              type="email"
              required
              autoComplete="email"
              spellCheck={false}
              value={email}
              readOnly={Boolean(userEmail && !isDemoMode)}
              onChange={(e) => setEmail(e.target.value)}
              className="field-input read-only:bg-slate-50 read-only:text-slate-600"
            />
            <p className="field-error">Enter a valid email address.</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="apply-city" className="block text-xs font-semibold text-slate-700 mb-1">City</label>
              <input id="apply-city" name="seekerCity" value={city} onChange={(e) => setCity(e.target.value)} className="field-input" placeholder="Bengaluru" />
            </div>
            <div>
              <label htmlFor="apply-notice" className="block text-xs font-semibold text-slate-700 mb-1">Notice (days)</label>
              <input id="apply-notice" name="noticePeriodDays" type="number" min={0} max={180} value={notice} onChange={(e) => setNotice(e.target.value)} className="field-input tabular-nums" />
            </div>
          </div>
          <div>
            <label htmlFor="apply-phone" className="block text-xs font-semibold text-slate-700 mb-1">Phone (optional)</label>
            <input id="apply-phone" name="seekerPhone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="field-input" placeholder="+91 98..." />
          </div>
          <div>
            <label htmlFor="apply-headline" className="block text-xs font-semibold text-slate-700 mb-1">Headline / stack</label>
            <input id="apply-headline" name="seekerHeadline" value={headline} onChange={(e) => setHeadline(e.target.value)} className="field-input" placeholder="3 yrs TypeScript, Next.js" />
          </div>

          <p className="text-[11px] text-slate-500">
            {profile?.full_name ? "Prefilled from your profile. " : ""}
            <Link href="/account" className="font-semibold text-[var(--accent)] hover:underline">
              {profile?.full_name ? "Edit profile" : "Save a profile"}
            </Link>{" "}
            to apply faster next time.
          </p>

          {!isDemoMode && (
            <div>
              <label htmlFor="apply-resume" className="block text-xs font-semibold text-slate-700 mb-1">
                Resume PDF / DOCX (optional, max 5 MB, private bucket)
              </label>
              <label htmlFor="apply-resume" className="flex items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer">
                <Upload className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {resumeFile
                    ? resumeFile.name
                    : savedResumePath
                      ? `Using your saved resume${profile?.resume_file_name ? ` (${profile.resume_file_name})` : ""} — click to replace`
                      : "Choose PDF, DOC, or DOCX"}
                </span>
              </label>
              <input
                id="apply-resume"
                type="file"
                accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={(e) => setResumeFile(e.target.files?.[0] || null)}
                className="sr-only"
              />
            </div>
          )}

          {job.screening_questions.length > 0 && (
            <div className="pt-3 border-t border-slate-100 space-y-3">
              <p className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">Screening questions</p>
              {job.screening_questions.map((sq) => (
                <div key={sq.id}>
                  <label htmlFor={`sq-${sq.id}`} className="block text-xs font-medium text-slate-700 mb-1">
                    {sq.prompt} {sq.required ? "*" : ""}
                  </label>
                  {sq.type === "yes_no" ? (
                    <select
                      id={`sq-${sq.id}`}
                      required={sq.required}
                      value={answers[sq.id] || ""}
                      onChange={(e) => setAnswers((prev) => ({ ...prev, [sq.id]: e.target.value }))}
                      className="field-input"
                    >
                      <option value="">Select...</option>
                      <option value="yes">Yes</option>
                      <option value="no">No</option>
                    </select>
                  ) : (
                    <input
                      id={`sq-${sq.id}`}
                      type={sq.type === "number" ? "number" : "text"}
                      required={sq.required}
                      value={answers[sq.id] || ""}
                      onChange={(e) => setAnswers((prev) => ({ ...prev, [sq.id]: e.target.value }))}
                      className="field-input"
                    />
                  )}
                </div>
              ))}
            </div>
          )}

          <label className="flex items-start gap-2 text-xs text-slate-600 pt-1 leading-relaxed">
            <input
              type="checkbox"
              required
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 rounded border-slate-300"
            />
            <span>
              DPDP Act 2023 consent: share this application solely with {job.company?.name || "the employer"} for this role.
            </span>
          </label>

          <TurnstileWidget onToken={setCaptchaToken} />

          {result && !result.ok && (
            <div role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5 space-y-1.5">
              <p>{result.message}</p>
              {result.message.toLowerCase().includes("already applied") && (
                <Link href="/seeker" className="inline-block font-bold text-[var(--accent)] underline">
                  Go to Seeker Dashboard →
                </Link>
              )}
            </div>
          )}

          <button type="submit" disabled={submitting} className="btn-primary w-full !py-2.5">
            <Send className="w-4 h-4" aria-hidden="true" />
            {submitting ? "Submitting..." : "Submit free application"}
          </button>
        </form>
      )}
    </div>
  );
}
