"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Ban, Check, CheckCircle2, Eye, Flag, Pause, Play, Plus, ShieldAlert, ShieldCheck, X } from "lucide-react";
import { AdminBillingAudit, type AdminBillingAuditData } from "@/components/AdminBillingAudit";
import { CompanyAvatar } from "@/components/CompanyAvatar";
import type { CompanyRecord, CompanyVerificationRecord, JobRecord, JobSourceRecord, ReportRecord } from "@/lib/types";

type AdminTab = "all" | "moderation" | "companies" | "reports" | "sources" | "billing";
const POC_METHODS = new Set(["work_email_domain", "dns_txt", "meta_tag", "gst_otp", "penny_drop"]);
type ReportAction = "reviewing" | "dismiss" | "remove";

const REJECT_REASONS = [
  "Asks candidates for a fee, deposit, or paid training",
  "Impersonates a real company or unverifiable employer",
  "MLM, pyramid, or banned job category",
  "Misleading salary, role, or location details",
  "WhatsApp/Telegram-only contact (no verifiable channel)",
  "Duplicate or spam posting",
  "Incomplete or low-quality job description",
] as const;
const OTHER_REASON = "__other__";

export function AdminQueueClient({
  pendingJobs,
  pendingCompanies,
  openReports,
  sources,
  verifications = [],
  billing = null,
}: {
  pendingJobs: JobRecord[];
  pendingCompanies: CompanyRecord[];
  openReports: ReportRecord[];
  sources: JobSourceRecord[];
  verifications?: CompanyVerificationRecord[];
  billing?: AdminBillingAuditData | null;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<AdminTab>("all");
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectChoice, setRejectChoice] = useState<Record<string, string>>({});
  const [rejectOther, setRejectOther] = useState<Record<string, string>>({});
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [srcType, setSrcType] = useState<"greenhouse" | "lever" | "ashby" | "workable" | "smartrecruiters" | "keka" | "schema_org">("greenhouse");
  const [srcCompany, setSrcCompany] = useState("");
  const [srcToken, setSrcToken] = useState("");
  const [srcFeedUrl, setSrcFeedUrl] = useState("");
  const [addingSource, setAddingSource] = useState(false);

  function resolvedRejectReason(jobId: string): string {
    const choice = rejectChoice[jobId] || "";
    return choice === OTHER_REASON ? (rejectOther[jobId] || "").trim() : choice;
  }

  async function actOnJob(id: string, action: "approve" | "reject", title: string) {
    const reason = action === "reject" ? resolvedRejectReason(id) : undefined;
    if (action === "reject" && (!reason || reason.length < 3)) {
      setToast({ kind: "err", text: `Choose a rejection reason for "${title}" first.` });
      return;
    }
    setBusyId(id);
    const res = await fetch("/api/admin/moderate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "job", id, action, reason }),
    });
    const data = await res.json().catch(() => ({}));
    setBusyId(null);
    setToast({
      kind: res.ok ? "ok" : "err",
      text: res.ok
        ? action === "approve"
          ? `Approved "${title}" — now live.`
          : `Rejected "${title}": ${reason}`
        : data.error || "Action failed.",
    });
    router.refresh();
  }

  async function actOnReport(report: ReportRecord, action: ReportAction) {
    if (action === "remove" && confirmRemoveId !== report.id) {
      setConfirmRemoveId(report.id);
      return;
    }
    setConfirmRemoveId(null);
    setBusyId(report.id);
    const res = await fetch("/api/admin/moderate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "report", id: report.id, action }),
    });
    const data = await res.json().catch(() => ({}));
    setBusyId(null);
    const label = report.job_title || "the reported listing";
    const okText: Record<ReportAction, string> = {
      reviewing: `Report on "${label}" marked as reviewing.`,
      dismiss: `Report on "${label}" dismissed.`,
      remove: `"${label}" removed, company strike recorded, related reports resolved.`,
    };
    setToast({ kind: res.ok ? "ok" : "err", text: res.ok ? okText[action] : data.error || "Report action failed." });
    router.refresh();
  }

  async function actOnCompany(company: CompanyRecord, decision: "verified" | "rejected", methods: string[]) {
    setBusyId(company.id);
    const res = await fetch("/api/admin/moderate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "company", id: company.id, decision, approvedMethods: methods }),
    });
    const data = await res.json().catch(() => ({}));
    setBusyId(null);
    setToast({
      kind: res.ok ? "ok" : "err",
      text: res.ok
        ? decision === "verified"
          ? `${company.name} verified via ${methods.join(", ")}.`
          : `${company.name} verification rejected.`
        : data.error || "Verification blocked.",
    });
    router.refresh();
  }

  async function toggleSource(id: string, active: boolean) {
    setBusyId(id);
    const res = await fetch("/api/admin/sources", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, active }),
    });
    setBusyId(null);
    setToast({
      kind: res.ok ? "ok" : "err",
      text: res.ok ? `Source ${id} ${active ? "enabled" : "paused"}.` : "Update failed.",
    });
    router.refresh();
  }

  async function addSource(e: React.FormEvent) {
    e.preventDefault();
    setAddingSource(true);
    const needsUrl = srcType === "keka" || srcType === "schema_org";
    const res = await fetch("/api/admin/sources", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sourceType: srcType,
        companyName: srcCompany,
        boardToken: needsUrl ? null : srcToken,
        feedUrl: needsUrl ? srcFeedUrl : null,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    setAddingSource(false);
    if (!res.ok) {
      setToast({ kind: "err", text: data.error || "Could not add ATS source." });
      return;
    }
    setSrcCompany("");
    setSrcToken("");
    setSrcFeedUrl("");
    setToast({ kind: "ok", text: `Added ${srcType} source for "${srcCompany.trim()}".` });
    router.refresh();
  }

  const tabs: Array<{ id: AdminTab; label: string; count?: number }> = [
    { id: "all", label: "All queues" },
    { id: "moderation", label: "Moderation", count: pendingJobs.length },
    { id: "companies", label: "Verification", count: pendingCompanies.length },
    { id: "reports", label: "Reports", count: openReports.length },
    { id: "sources", label: "ATS Sources", count: sources.length },
    ...(billing ? [{ id: "billing" as const, label: "Billing & Ledger", count: billing.invoices.length }] : []),
  ];

  const show = (section: Exclude<AdminTab, "all">) => tab === "all" || tab === section;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Admin queues" className="inline-flex flex-wrap gap-1 rounded-xl bg-white border border-slate-200 p-1 shadow-xs">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                {t.label}
                {t.count !== undefined && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                      active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {toast && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm flex items-center justify-between gap-3 ${
            toast.kind === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-red-50 border-red-200 text-red-900"
          }`}
        >
          <span className="flex items-center gap-2 font-medium">
            {toast.kind === "ok" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-red-700 shrink-0" aria-hidden="true" />
            )}
            {toast.text}
          </span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="p-1 rounded-md hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {show("moderation") && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 id="mod-queue-cap" className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
              Risk-sorted moderation queue
              <span className="rounded-full bg-red-50 border border-red-200 text-red-800 px-2 py-0.5 text-xs font-semibold tabular-nums">
                {pendingJobs.length}
              </span>
            </h2>
          </div>

          {pendingJobs.length === 0 ? (
            <div className="surface-card p-8 text-center text-sm text-slate-500">
              All clear — zero pending or flagged job listings.
            </div>
          ) : (
            <div tabIndex={0} role="region" aria-labelledby="mod-queue-cap" className="table-wrapper">
              <table className="responsive-table">
                <thead>
                  <tr>
                    <th>Listing</th>
                    <th>Risk meter</th>
                    <th>Detected signals</th>
                    <th>Reject reason</th>
                    <th>Decision</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingJobs.map((job) => {
                    const barColor =
                      job.risk_score >= 60 ? "bg-red-600" : job.risk_score >= 25 ? "bg-amber-500" : "bg-emerald-500";
                    const badgeTone =
                      job.risk_score >= 60
                        ? "bg-red-50 text-red-800 border-red-200"
                        : "bg-amber-50 text-amber-800 border-amber-200";
                    return (
                      <tr key={job.id}>
                        <th>
                          <div className="flex items-center gap-3">
                            <CompanyAvatar name={job.company?.name || "Co"} size="sm" />
                            <div>
                              <div className="text-slate-900 font-semibold leading-snug">{job.title}</div>
                              <div className="text-xs font-normal text-slate-500 mt-0.5">
                                {job.company?.name} ·{" "}
                                <span className="uppercase font-mono text-[10px] tracking-wide text-red-700 font-semibold">
                                  {job.status}
                                </span>
                              </div>
                              <Link
                                href={`/jobs/${job.slug}`}
                                target="_blank"
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)] hover:underline mt-0.5"
                              >
                                <Eye className="w-3 h-3" aria-hidden="true" />
                                Preview JD (admin only)
                              </Link>
                            </div>
                          </div>
                        </th>
                        <td data-label="Risk meter" className="min-w-[140px]">
                          <div className="flex items-center gap-2">
                            <span className={`rounded-md border px-1.5 py-0.5 text-xs font-bold tabular-nums font-mono ${badgeTone}`}>
                              {job.risk_score}
                            </span>
                            <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                              <div className={`h-full rounded-full ${barColor}`} style={{ width: `${job.risk_score}%` }} />
                            </div>
                          </div>
                        </td>
                        <td data-label="Detected signals">
                          <div className="flex flex-wrap gap-1.5 max-w-md">
                            {job.risk_reasons.length > 0 ? (
                              job.risk_reasons.map((r) => (
                                <span
                                  key={r}
                                  className="inline-flex rounded-md bg-red-50/80 border border-red-200/70 text-red-900 px-2 py-0.5 text-[11px] font-medium"
                                >
                                  {r}
                                </span>
                              ))
                            ) : (
                              <span className="text-xs text-slate-500">First-post check</span>
                            )}
                          </div>
                        </td>
                        <td data-label="Reject reason" className="min-w-[200px]">
                          <select
                            aria-label={`Rejection reason for ${job.title}`}
                            value={rejectChoice[job.id] || ""}
                            onChange={(e) => setRejectChoice((prev) => ({ ...prev, [job.id]: e.target.value }))}
                            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800"
                          >
                            <option value="">Select reason (required to reject)…</option>
                            {REJECT_REASONS.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                            <option value={OTHER_REASON}>Other (write reason)…</option>
                          </select>
                          {rejectChoice[job.id] === OTHER_REASON && (
                            <input
                              aria-label={`Custom rejection reason for ${job.title}`}
                              value={rejectOther[job.id] || ""}
                              maxLength={300}
                              onChange={(e) => setRejectOther((prev) => ({ ...prev, [job.id]: e.target.value }))}
                              placeholder="Reason shown to the employer"
                              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                            />
                          )}
                        </td>
                        <td data-label="Decision">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={busyId === job.id}
                              onClick={() => actOnJob(job.id, "approve", job.title)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-1.5 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={busyId === job.id || resolvedRejectReason(job.id).length < 3}
                              title={resolvedRejectReason(job.id).length < 3 ? "Select a rejection reason first" : undefined}
                              onClick={() => actOnJob(job.id, "reject", job.title)}
                              className="inline-flex items-center gap-1 rounded-lg bg-red-700 hover:bg-red-800 text-white px-3 py-1.5 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                            >
                              <X className="w-3.5 h-3.5" aria-hidden="true" />
                              Reject
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {show("reports") && (
        <section className="space-y-3">
          <h2 id="reports-queue-cap" className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
            Open scam &amp; quality reports
            <span className="rounded-full bg-amber-50 border border-amber-200 text-amber-800 px-2 py-0.5 text-xs font-semibold tabular-nums">
              {openReports.length}
            </span>
          </h2>
          {openReports.length === 0 ? (
            <div className="surface-card p-8 text-center text-sm text-slate-500">No open reports.</div>
          ) : (
            <div tabIndex={0} role="region" aria-labelledby="reports-queue-cap" className="table-wrapper">
              <table className="responsive-table">
                <thead>
                  <tr>
                    <th>Reported listing</th>
                    <th>Reason</th>
                    <th>Details</th>
                    <th>Status</th>
                    <th>Resolve</th>
                  </tr>
                </thead>
                <tbody>
                  {openReports.map((r) => (
                    <tr key={r.id}>
                      <th>
                        <div className="flex items-center gap-2">
                          <Flag className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
                          <span>{r.job_title || r.job_id || "Company report"}</span>
                        </div>
                        <div className="text-xs font-normal text-slate-500 mt-0.5 font-mono">
                          {r.reporter_email || "anonymous"}
                        </div>
                      </th>
                      <td data-label="Reason">
                        <span className="inline-block whitespace-nowrap rounded-md bg-red-50 border border-red-200 text-red-800 px-2 py-0.5 text-xs font-semibold">
                          {r.reason.replaceAll("_", " ")}
                        </span>
                      </td>
                      <td data-label="Details" className="text-xs text-slate-600 max-w-md">
                        {r.details}
                      </td>
                      <td data-label="Status">
                        <span className="rounded-full bg-amber-50 border border-amber-200 text-amber-800 px-2.5 py-0.5 text-xs font-semibold capitalize">
                          {r.status}
                        </span>
                      </td>
                      <td data-label="Resolve">
                        <div className="flex flex-wrap gap-1.5">
                          {r.status === "open" && (
                            <button
                              type="button"
                              disabled={busyId === r.id}
                              onClick={() => actOnReport(r, "reviewing")}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
                            >
                              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                              Reviewing
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => actOnReport(r, "dismiss")}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
                          >
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                            Dismiss
                          </button>
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => actOnReport(r, "remove")}
                            onBlur={() => setConfirmRemoveId((cur) => (cur === r.id ? null : cur))}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-50 ${
                              confirmRemoveId === r.id ? "bg-red-900 hover:bg-red-950" : "bg-red-700 hover:bg-red-800"
                            }`}
                          >
                            <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                            {confirmRemoveId === r.id ? "Confirm remove + strike" : "Remove job + strike"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {show("companies") && (
        <section className="space-y-3">
          <h2 id="cmp-queue-cap" className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
            Company verification queue
            <span className="rounded-full bg-slate-100 border border-slate-200 text-slate-700 px-2 py-0.5 text-xs font-semibold tabular-nums">
              {pendingCompanies.length}
            </span>
          </h2>
          <div tabIndex={0} role="region" aria-labelledby="cmp-queue-cap" className="table-wrapper">
            <table className="responsive-table">
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Status</th>
                  <th>Origin</th>
                  <th>Submitted evidence</th>
                  <th>Decision</th>
                </tr>
              </thead>
              <tbody>
                {pendingCompanies.map((c) => (
                  <tr key={c.id}>
                    <th>
                      <div className="flex items-center gap-3">
                        <CompanyAvatar name={c.name} size="sm" />
                        <div>
                          <div className="text-slate-900">{c.name}</div>
                          <div className="text-xs font-normal text-slate-500 font-mono">{c.domain || "no domain"}</div>
                        </div>
                      </div>
                    </th>
                    <td data-label="Status">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize border ${
                          c.verification_status === "pending"
                            ? "bg-amber-50 text-amber-800 border-amber-200"
                            : "bg-slate-100 text-slate-700 border-slate-200"
                        }`}
                      >
                        {c.verification_status}
                      </span>
                    </td>
                    <td data-label="Origin" className="text-xs text-slate-600 capitalize">
                      {c.source}
                      {c.is_agency ? (
                        <span className="ml-1.5 rounded bg-purple-50 border border-purple-200 text-purple-800 px-1.5 py-0.5 text-[10px] font-semibold uppercase">
                          agency
                        </span>
                      ) : null}
                    </td>
                    <td data-label="Submitted evidence" className="text-xs min-w-[220px]">
                      {(() => {
                        const subs = verifications.filter((v) => v.company_id === c.id);
                        if (subs.length === 0) return <span className="text-slate-400">No submissions yet</span>;
                        return (
                          <ul className="space-y-1">
                            {subs.map((v) => (
                              <li key={v.id} className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold border ${
                                    v.is_proof_of_control
                                      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                                      : "bg-slate-50 border-slate-200 text-slate-600"
                                  }`}
                                >
                                  {v.method}
                                </span>
                                {v.challenge_token && <code className="text-[10px] text-slate-500">{v.challenge_token}</code>}
                                {typeof v.evidence?.url === "string" && (
                                  <span className="text-[10px] text-slate-500 truncate max-w-[160px]">{String(v.evidence.url)}</span>
                                )}
                                {typeof v.evidence?.email === "string" && (
                                  <span className="text-[10px] text-slate-500">{String(v.evidence.email)}</span>
                                )}
                              </li>
                            ))}
                          </ul>
                        );
                      })()}
                    </td>
                    <td data-label="Decision">
                      {(() => {
                        const poc = [
                          ...new Set(
                            verifications
                              .filter((v) => v.company_id === c.id && POC_METHODS.has(v.method))
                              .map((v) => v.method)
                          ),
                        ];
                        const supporting = [
                          ...new Set(
                            verifications.filter((v) => v.company_id === c.id && !POC_METHODS.has(v.method)).map((v) => v.method)
                          ),
                        ];
                        return (
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={busyId === c.id || poc.length === 0}
                              title={poc.length === 0 ? "Needs at least 1 proof-of-control submission (CIN/GSTIN/LinkedIn alone can't verify)" : undefined}
                              onClick={() => actOnCompany(c, "verified", [...poc, ...supporting])}
                              className="btn-primary !py-1.5 !px-3 !text-xs disabled:opacity-50"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                              {poc.length > 0 ? `Verify (${poc.join(", ")})` : "Verify — no proof-of-control"}
                            </button>
                            <button
                              type="button"
                              disabled={busyId === c.id}
                              onClick={() => actOnCompany(c, "rejected", [])}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 px-2.5 py-1.5 text-xs font-semibold text-red-800 cursor-pointer disabled:opacity-50"
                            >
                              <X className="w-3.5 h-3.5" aria-hidden="true" />
                              Reject
                            </button>
                          </div>
                        );
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {show("sources") && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 id="src-queue-cap" className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
              ATS import sources
              <span className="rounded-full bg-slate-100 border border-slate-200 text-slate-700 px-2 py-0.5 text-xs font-semibold tabular-nums">
                {sources.length}
              </span>
            </h2>
          </div>

          <form onSubmit={addSource} className="surface-card p-4 grid grid-cols-1 sm:grid-cols-[160px_1fr_1fr_auto] gap-3 items-end">
            <div>
              <label htmlFor="new-src-type" className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Adapter
              </label>
              <select
                id="new-src-type"
                value={srcType}
                onChange={(e) => setSrcType(e.target.value as typeof srcType)}
                className="field-input !py-1.5 !text-xs"
              >
                <option value="greenhouse">Greenhouse</option>
                <option value="lever">Lever</option>
                <option value="ashby">Ashby</option>
                <option value="workable">Workable</option>
                <option value="smartrecruiters">SmartRecruiters</option>
                <option value="keka">Keka (HTTPS URL)</option>
                <option value="schema_org">schema.org (HTTPS URL)</option>
              </select>
            </div>
            <div>
              <label htmlFor="new-src-company" className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Company name
              </label>
              <input
                id="new-src-company"
                required
                minLength={2}
                value={srcCompany}
                onChange={(e) => setSrcCompany(e.target.value)}
                placeholder="e.g. Razorpay"
                className="field-input !py-1.5 !text-xs"
              />
            </div>
            {srcType === "keka" || srcType === "schema_org" ? (
              <div>
                <label htmlFor="new-src-url" className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Public HTTPS feed URL
                </label>
                <input
                  id="new-src-url"
                  type="url"
                  required
                  value={srcFeedUrl}
                  onChange={(e) => setSrcFeedUrl(e.target.value)}
                  placeholder="https://company.keka.com/careers/..."
                  className="field-input !py-1.5 !text-xs font-mono"
                />
              </div>
            ) : (
              <div>
                <label htmlFor="new-src-token" className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Board token
                </label>
                <input
                  id="new-src-token"
                  required
                  minLength={2}
                  value={srcToken}
                  onChange={(e) => setSrcToken(e.target.value)}
                  placeholder="e.g. razorpay"
                  className="field-input !py-1.5 !text-xs font-mono"
                />
              </div>
            )}
            <button type="submit" disabled={addingSource} className="btn-primary !py-1.5 !px-3 !text-xs whitespace-nowrap">
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              {addingSource ? "Adding…" : "Add source"}
            </button>
          </form>
          <div tabIndex={0} role="region" aria-labelledby="src-queue-cap" className="table-wrapper">
            <table className="responsive-table">
              <thead>
                <tr>
                  <th>Source</th>
                  <th>Adapter</th>
                  <th>Health</th>
                  <th>Last run counts</th>
                  <th>Control</th>
                </tr>
              </thead>
              <tbody>
                {sources.map((s) => {
                  const unhealthy = s.consecutive_failures >= 3 || s.last_status === "failed";
                  return (
                    <tr key={s.id}>
                      <th>
                        <div className="flex items-center gap-3">
                          <CompanyAvatar name={s.company_name} size="sm" />
                          <div>
                            <div className="text-slate-900">{s.company_name}</div>
                            <div className="text-[11px] font-normal font-mono text-slate-500 truncate max-w-[200px]">
                              {s.board_token || s.feed_url}
                            </div>
                          </div>
                        </div>
                      </th>
                      <td data-label="Adapter">
                        <span className="rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase text-slate-700">
                          {s.source_type}
                        </span>
                      </td>
                      <td data-label="Health">
                        <span
                          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold border ${
                            unhealthy
                              ? "bg-red-50 text-red-800 border-red-200"
                              : "bg-emerald-50 text-emerald-800 border-emerald-200"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${unhealthy ? "bg-red-600" : "bg-emerald-600"}`}
                            aria-hidden="true"
                          />
                          {s.last_status} ({s.consecutive_failures} fail)
                        </span>
                      </td>
                      <td data-label="Last run counts" className="text-xs font-mono text-slate-600 tabular-nums">
                        {s.last_fetched} fetched · <span className="text-emerald-700">+{s.last_inserted}</span> ·{" "}
                        <span className="text-slate-500">-{s.last_expired}</span>
                      </td>
                      <td data-label="Control">
                        <button
                          type="button"
                          disabled={busyId === s.id}
                          onClick={() => toggleSource(s.id, !s.active)}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold border transition cursor-pointer disabled:opacity-50 ${
                            s.active
                              ? "bg-white border-slate-300 text-slate-700 hover:bg-slate-50"
                              : "bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100"
                          }`}
                        >
                          {s.active ? (
                            <>
                              <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                              Pause
                            </>
                          ) : (
                            <>
                              <Play className="w-3.5 h-3.5" aria-hidden="true" />
                              Enable
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {billing && show("billing") && tab === "billing" && <AdminBillingAudit data={billing} />}
    </div>
  );
}
