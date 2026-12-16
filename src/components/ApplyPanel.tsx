"use client";

import { useState } from "react";
import { CheckCircle2, ExternalLink, Lock, Send, ShieldAlert } from "lucide-react";
import type { JobRecord } from "@/lib/types";

export function ApplyPanel({ job }: { job: JobRecord }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [headline, setHeadline] = useState("");
  const [city, setCity] = useState("");
  const [notice, setNotice] = useState("15");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setResult(null);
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
    setResult({ ok: true, message: "Application submitted! Track status updates in Seeker Dashboard. JD snapshot frozen against bait-and-switch edits." });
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
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800 flex gap-2.5">
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="leading-relaxed">{result.message}</p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label htmlFor="apply-name" className="block text-xs font-semibold text-slate-700 mb-1">Full name</label>
            <input id="apply-name" required minLength={2} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="field-input" />
            <p className="field-error">Enter your full name.</p>
          </div>
          <div>
            <label htmlFor="apply-email" className="block text-xs font-semibold text-slate-700 mb-1">Email address</label>
            <input id="apply-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field-input" />
            <p className="field-error">Enter a valid email address.</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="apply-city" className="block text-xs font-semibold text-slate-700 mb-1">City</label>
              <input id="apply-city" value={city} onChange={(e) => setCity(e.target.value)} className="field-input" placeholder="Bengaluru" />
            </div>
            <div>
              <label htmlFor="apply-notice" className="block text-xs font-semibold text-slate-700 mb-1">Notice (days)</label>
              <input id="apply-notice" type="number" min={0} max={180} value={notice} onChange={(e) => setNotice(e.target.value)} className="field-input tabular-nums" />
            </div>
          </div>
          <div>
            <label htmlFor="apply-phone" className="block text-xs font-semibold text-slate-700 mb-1">Phone (optional)</label>
            <input id="apply-phone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="field-input" placeholder="+91 98..." />
          </div>
          <div>
            <label htmlFor="apply-headline" className="block text-xs font-semibold text-slate-700 mb-1">Headline / stack</label>
            <input id="apply-headline" value={headline} onChange={(e) => setHeadline(e.target.value)} className="field-input" placeholder="3 yrs TypeScript, Next.js" />
          </div>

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

          {result && !result.ok && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">{result.message}</p>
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
