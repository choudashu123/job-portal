"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpCircle, Lock, Mail, Phone } from "lucide-react";
import type { MaskedApplicantView } from "@/lib/masking";

export function ApplicantsClient({
  jobId,
  isFreePost,
  lockedCount,
  applicants,
}: {
  jobId: string;
  isFreePost: boolean;
  lockedCount: number;
  applicants: MaskedApplicantView[];
}) {
  const router = useRouter();
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [upgrading, setUpgrading] = useState(false);

  async function upgradeJob() {
    setUpgrading(true);
    setFeedback(null);
    const res = await fetch(`/api/employer/jobs/${jobId}/applicants`, { method: "POST" });
    const data = await res.json();
    setUpgrading(false);
    if (!res.ok) {
      setFeedback({ ok: false, text: data.error || "Upgrade failed." });
      return;
    }
    setFeedback({
      ok: true,
      text: "Job upgraded! Contacts unmasked, all locked applicants unlocked, expiry extended to 30 days.",
    });
    router.refresh();
  }

  async function updateStatus(applicationId: string, status: string) {
    setFeedback(null);
    const res = await fetch(`/api/employer/applicants/${applicationId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setFeedback({ ok: false, text: data.error || "Failed to update application status." });
      return;
    }
    setFeedback({ ok: true, text: `Updated application status to ${status}.` });
    router.refresh();
  }

  return (
    <div className="space-y-5">
      {isFreePost && (
        <div className="facet-employer ink-card text-white p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-sm font-black text-[#fde047]">
              Upgrade this Free post with 1 Job Credit
            </p>
            <p className="text-xs text-pink-100">
              {lockedCount > 0 ? `Unlock ${lockedCount} hidden applicant${lockedCount === 1 ? "" : "s"}, ` : ""}
              reveal candidate email/phone/resumes, and extend expiry to 30 days.
            </p>
          </div>
          <button
            type="button"
            disabled={upgrading}
            onClick={upgradeJob}
            className="btn-primary !bg-[#fde047] !text-[#0b1220]"
          >
            <ArrowUpCircle className="w-4 h-4" aria-hidden="true" />
            {upgrading ? "Upgrading..." : "Upgrade (1 credit)"}
          </button>
        </div>
      )}

      {feedback && (
        <p
          role="status"
          className={`text-sm rounded-xl border p-3.5 font-medium ${
            feedback.ok
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          {feedback.text}
        </p>
      )}

      <div tabIndex={0} role="region" aria-label="Applicants table" className="table-wrapper">
        <table className="responsive-table">
          <thead>
            <tr>
              <th scope="col"># / Candidate</th>
              <th scope="col">Contact (server-enforced)</th>
              <th scope="col">Notice / City</th>
              <th scope="col">Pipeline status</th>
            </tr>
          </thead>
          <tbody>
            {applicants.length === 0 ? (
              <tr>
                <td colSpan={4} className="text-center text-sm text-slate-500 py-8">
                  No applicants yet for this role.
                </td>
              </tr>
            ) : (
              applicants.map((a) => (
              <tr key={a.id} className={a.locked ? "bg-slate-50/90 text-slate-500" : ""}>
                <th>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono text-slate-400 tabular-nums w-6">#{a.index}</span>
                    {a.locked && <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />}
                    <span className={a.locked ? "italic text-slate-500" : "text-slate-900"}>{a.seeker_name}</span>
                  </div>
                  <div className="text-xs font-normal text-slate-500 mt-0.5 pl-8">{a.seeker_headline}</div>
                </th>
                <td data-label="Contact" className="text-xs">
                  {a.locked ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-200/70 px-2.5 py-0.5 text-slate-600 font-medium">
                      Locked (beyond #20)
                    </span>
                  ) : a.contacts_masked ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-amber-800 font-medium">
                      <Lock className="w-3 h-3" aria-hidden="true" />
                      Masked on Free (omitted from API JSON)
                    </span>
                  ) : (
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 text-slate-800 font-medium">
                        <Mail className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                        {a.seeker_email}
                      </div>
                      <div className="flex items-center gap-1.5 text-slate-600">
                        <Phone className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                        {a.seeker_phone || "—"}
                      </div>
                      {a.resume_url && (
                        <a
                          href={a.resume_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-block text-[11px] font-bold text-[var(--accent)] hover:underline pt-0.5"
                        >
                          Download Resume
                        </a>
                      )}
                    </div>
                  )}
                </td>
                <td data-label="Notice / City" className="text-xs text-slate-600 tabular-nums">
                  {a.locked ? "—" : `${a.notice_period_days ?? "—"}d notice · ${a.seeker_city || "—"}`}
                </td>
                <td data-label="Pipeline status">
                  {a.locked ? (
                    <span className="text-xs text-slate-400">—</span>
                  ) : (
                    <select
                      aria-label={`Status for ${a.seeker_name}`}
                      value={a.status}
                      onChange={(e) => updateStatus(a.id, e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-slate-400"
                    >
                      <option value="applied">Applied</option>
                      <option value="viewed">Viewed</option>
                      <option value="shortlisted">Shortlisted</option>
                      <option value="interview">Interview</option>
                      <option value="offer">Offer</option>
                      <option value="hired">Hired</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  )}
                </td>
              </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
