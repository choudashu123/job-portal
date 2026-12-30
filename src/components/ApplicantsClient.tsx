"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpCircle, CheckCircle2, Lock, Mail, MessageSquareText, Phone, Search, XCircle } from "lucide-react";
import type { MaskedApplicantView } from "@/lib/masking";
import type { ApplicationStatus } from "@/lib/types";

type KnockoutFilter = "all" | "pass" | "fail";
type StatusFilter = "all" | ApplicationStatus;

const STATUS_OPTIONS: Array<{ value: ApplicationStatus; label: string }> = [
  { value: "applied", label: "Applied" },
  { value: "viewed", label: "Viewed" },
  { value: "shortlisted", label: "Shortlisted" },
  { value: "interview", label: "Interview" },
  { value: "offer", label: "Offer" },
  { value: "hired", label: "Hired" },
  { value: "rejected", label: "Rejected" },
  { value: "withdrawn", label: "Withdrawn" },
];

function KnockoutBadge({ passed }: { passed: boolean | null }) {
  if (passed === null) return null;
  return passed ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-300 text-emerald-800 px-2 py-0.5 text-[11px] font-bold">
      <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
      Knockout pass
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-300 text-red-800 px-2 py-0.5 text-[11px] font-bold">
      <XCircle className="w-3 h-3" aria-hidden="true" />
      Knockout fail
    </span>
  );
}

function ScreeningAnswers({ applicant }: { applicant: MaskedApplicantView }) {
  if (applicant.locked) return <span className="text-xs text-slate-400">Locked</span>;
  const items = applicant.screening ?? [];
  if (items.length === 0) return <span className="text-xs text-slate-400">No screening questions</span>;
  return (
    <div className="space-y-1.5 max-w-xs">
      <KnockoutBadge passed={applicant.knockout_passed} />
      <dl className="space-y-1">
        {items.map((q) => (
          <div key={q.id} className="text-[11px] leading-snug">
            <dt className="text-slate-500">{q.prompt}</dt>
            <dd
              className={`font-semibold break-words ${
                q.passed === false ? "text-red-700" : q.passed === true ? "text-emerald-800" : "text-slate-800"
              }`}
            >
              {q.answer ?? <em className="font-normal text-slate-400">No answer</em>}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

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
  const [filter, setFilter] = useState<KnockoutFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savingNoteId, setSavingNoteId] = useState<string | null>(null);

  const scored = applicants.filter((a) => !a.locked && a.knockout_passed !== null);
  const passCount = scored.filter((a) => a.knockout_passed === true).length;
  const failCount = scored.filter((a) => a.knockout_passed === false).length;
  const statusCounts = applicants.reduce<Partial<Record<ApplicationStatus, number>>>((acc, a) => {
    acc[a.status] = (acc[a.status] ?? 0) + 1;
    return acc;
  }, {});
  const qLower = searchQuery.trim().toLowerCase();
  const visibleApplicants = applicants.filter((a) => {
    if (filter === "pass" && a.knockout_passed !== true) return false;
    if (filter === "fail" && a.knockout_passed !== false) return false;
    if (statusFilter !== "all" && a.status !== statusFilter) return false;
    if (qLower) {
      const hay = `${a.seeker_name} ${a.seeker_headline} ${a.seeker_city ?? ""} ${a.employer_notes ?? ""}`.toLowerCase();
      if (!hay.includes(qLower)) return false;
    }
    return true;
  });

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

  async function saveNote(applicant: MaskedApplicantView) {
    const raw = noteDrafts[applicant.id] ?? applicant.employer_notes ?? "";
    setSavingNoteId(applicant.id);
    setFeedback(null);
    const res = await fetch(`/api/employer/applicants/${applicant.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ employerNotes: raw.trim() || null }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    setSavingNoteId(null);
    if (!res.ok) {
      setFeedback({ ok: false, text: data.error || "Failed to save recruiter note." });
      return;
    }
    setFeedback({ ok: true, text: `Saved recruiter note for ${applicant.seeker_name}.` });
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

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white/90 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Filter by pipeline status" className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-bold text-slate-600 uppercase tracking-wider text-[11px] mr-1">Pipeline</span>
            <button
              type="button"
              aria-pressed={statusFilter === "all"}
              onClick={() => setStatusFilter("all")}
              className={`rounded-full border border-[#0b1220] px-2.5 py-0.5 font-bold cursor-pointer ${
                statusFilter === "all" ? "bg-[#0b1220] text-white" : "bg-white text-slate-800 hover:bg-slate-50"
              }`}
            >
              All ({applicants.length})
            </button>
            {STATUS_OPTIONS.filter((opt) => (statusCounts[opt.value] ?? 0) > 0 || statusFilter === opt.value).map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={statusFilter === opt.value}
                onClick={() => setStatusFilter(opt.value)}
                className={`rounded-full border border-[#0b1220] px-2.5 py-0.5 font-bold cursor-pointer ${
                  statusFilter === opt.value ? "bg-[#0b1220] text-white" : "bg-white text-slate-800 hover:bg-slate-50"
                }`}
              >
                {opt.label} ({statusCounts[opt.value] ?? 0})
              </button>
            ))}
          </div>

          <label className="relative flex items-center w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, skill, city, note…"
              aria-label="Search applicants"
              className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-2.5 py-1.5 text-xs text-slate-800"
            />
          </label>
        </div>

        {scored.length > 0 && (
          <div role="group" aria-label="Filter by knockout result" className="flex flex-wrap items-center gap-2 text-xs pt-2 border-t border-slate-100">
            <span className="font-bold text-slate-600 uppercase tracking-wider text-[11px]">Knockout screening</span>
            {(
              [
                ["all", `All (${applicants.length})`],
                ["pass", `Pass (${passCount})`],
                ["fail", `Fail (${failCount})`],
              ] as Array<[KnockoutFilter, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={filter === id}
                onClick={() => setFilter(id)}
                className={`rounded-full border-2 border-[#0b1220] px-3 py-1 font-bold cursor-pointer ${
                  filter === id ? "bg-[#0b1220] text-white" : "bg-white text-slate-800 hover:bg-slate-50"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div tabIndex={0} role="region" aria-label="Applicants table" className="table-wrapper">
        <table className="responsive-table">
          <thead>
            <tr>
              <th scope="col"># / Candidate</th>
              <th scope="col">Contact (server-enforced)</th>
              <th scope="col">Notice / City</th>
              <th scope="col">Screening answers</th>
              <th scope="col">Pipeline &amp; notes</th>
            </tr>
          </thead>
          <tbody>
            {visibleApplicants.length === 0 ? (
              <tr>
                <td colSpan={5} className="text-center text-sm text-slate-500 py-8">
                  {applicants.length === 0 ? "No applicants yet for this role." : "No applicants match this filter."}
                </td>
              </tr>
            ) : (
              visibleApplicants.map((a) => (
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
                <td data-label="Screening answers">
                  <ScreeningAnswers applicant={a} />
                </td>
                <td data-label="Pipeline & notes" className="min-w-[200px]">
                  {a.locked ? (
                    <span className="text-xs text-slate-400">—</span>
                  ) : (
                    <div className="space-y-2">
                      {a.status === "withdrawn" ? (
                        <span className="inline-block rounded-full bg-slate-100 border border-slate-300 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                          Withdrawn by candidate
                        </span>
                      ) : (
                        <select
                          aria-label={`Status for ${a.seeker_name}`}
                          value={a.status}
                          onChange={(e) => updateStatus(a.id, e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-slate-400"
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
                      <div className="space-y-1">
                        <label
                          htmlFor={`note-${a.id}`}
                          className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500"
                        >
                          <MessageSquareText className="w-3 h-3" aria-hidden="true" />
                          Recruiter note
                        </label>
                        <textarea
                          id={`note-${a.id}`}
                          rows={2}
                          maxLength={1000}
                          value={noteDrafts[a.id] ?? a.employer_notes ?? ""}
                          onChange={(e) => setNoteDrafts((prev) => ({ ...prev, [a.id]: e.target.value }))}
                          placeholder="Internal note (never shared with candidate)"
                          className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2 py-1 text-[11px] text-slate-800 focus:bg-white"
                        />
                        {(noteDrafts[a.id] !== undefined && noteDrafts[a.id] !== (a.employer_notes ?? "")) && (
                          <button
                            type="button"
                            disabled={savingNoteId === a.id}
                            onClick={() => saveNote(a)}
                            className="rounded-md bg-[#0b1220] hover:bg-slate-800 text-white px-2 py-0.5 text-[10px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            {savingNoteId === a.id ? "Saving…" : "Save note"}
                          </button>
                        )}
                      </div>
                    </div>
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
