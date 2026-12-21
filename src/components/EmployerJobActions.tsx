"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Pause, Pencil, Play, RefreshCw, XCircle } from "lucide-react";
import { availableEmployerJobActions, type EmployerJobAction } from "@/lib/job-lifecycle";
import type { JobStatus } from "@/lib/types";

const ACTION_META: Record<EmployerJobAction, { label: string; busy: string; done: string }> = {
  pause: { label: "Pause", busy: "Pausing…", done: "Job paused — hidden from search until reopened." },
  close: { label: "Close", busy: "Closing…", done: "Job closed — no longer accepting applications." },
  reopen: { label: "Reopen", busy: "Reopening…", done: "Job reopened." },
};

export function EmployerJobActions({
  jobId,
  jobTitle,
  status,
  isFreePost = false,
  creditsAvailable = 0,
}: {
  jobId: string;
  jobTitle: string;
  status: JobStatus;
  isFreePost?: boolean;
  creditsAvailable?: number;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<EmployerJobAction | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const actions = availableEmployerJobActions(status);
  const canEdit = ["draft", "pending_review", "live", "paused"].includes(status);
  const canRefresh = !isFreePost && (status === "live" || status === "expired");
  const [refreshing, setRefreshing] = useState(false);

  async function refresh() {
    setRefreshing(true);
    setMessage(null);
    const res = await fetch(`/api/employer/jobs/${encodeURIComponent(jobId)}/refresh`, { method: "POST" }).catch(() => null);
    const data = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
    setRefreshing(false);
    if (!res?.ok) {
      setMessage({ ok: false, text: data?.error || "Refresh failed." });
      return;
    }
    setMessage({ ok: true, text: "Refreshed: moved to the top and live for 30 more days (1 credit used)." });
    router.refresh();
  }

  async function run(action: EmployerJobAction) {
    if (action === "close" && !confirmClose) {
      setConfirmClose(true);
      return;
    }
    setBusy(action);
    setMessage(null);
    const res = await fetch(`/api/employer/jobs/${encodeURIComponent(jobId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    }).catch(() => null);
    const data = (await res?.json().catch(() => ({}))) as { error?: string; job?: { status: JobStatus } } | undefined;
    setBusy(null);
    setConfirmClose(false);

    if (!res || !res.ok) {
      setMessage({ ok: false, text: data?.error || "Action failed. Please retry." });
      return;
    }
    const text =
      action === "reopen" && data?.job?.status === "pending_review"
        ? "Job reopened and sent back to moderation review."
        : ACTION_META[action].done;
    setMessage({ ok: true, text });
    router.refresh();
  }

  if (actions.length === 0 && !canEdit && !canRefresh && !message) {
    return null;
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Lifecycle actions for ${jobTitle}`}>
        {canEdit && (
          <Link
            href={`/employer/jobs/${encodeURIComponent(jobId)}/edit`}
            className="inline-flex items-center gap-1 rounded-lg border-2 border-[#0b1220] bg-white px-2.5 py-1 text-xs font-bold text-slate-800 hover:bg-sky-50"
          >
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            Edit
          </Link>
        )}
        {canRefresh && (
          <button
            type="button"
            disabled={busy !== null || refreshing || creditsAvailable < 1}
            title={creditsAvailable < 1 ? "Buy a Job Credit to refresh" : "Use 1 credit: move to top + 30 days"}
            onClick={refresh}
            className="inline-flex items-center gap-1 rounded-lg border-2 border-[#0b1220] bg-[#fef9c3] px-2.5 py-1 text-xs font-bold text-slate-900 hover:bg-[#fef08a] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            {refreshing ? "Refreshing…" : "Refresh (1 credit)"}
          </button>
        )}
        {actions.includes("pause") && (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => run("pause")}
            className="inline-flex items-center gap-1 rounded-lg border-2 border-[#0b1220] bg-white px-2.5 py-1 text-xs font-bold text-slate-800 hover:bg-amber-50 disabled:opacity-50 cursor-pointer"
          >
            <Pause className="w-3.5 h-3.5" aria-hidden="true" />
            {busy === "pause" ? ACTION_META.pause.busy : ACTION_META.pause.label}
          </button>
        )}
        {actions.includes("reopen") && (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => run("reopen")}
            className="inline-flex items-center gap-1 rounded-lg border-2 border-[#0b1220] bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            {busy === "reopen" ? ACTION_META.reopen.busy : ACTION_META.reopen.label}
          </button>
        )}
        {actions.includes("close") && (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => run("close")}
            onBlur={() => setConfirmClose(false)}
            className={`inline-flex items-center gap-1 rounded-lg border-2 border-[#0b1220] px-2.5 py-1 text-xs font-bold disabled:opacity-50 cursor-pointer ${
              confirmClose ? "bg-red-700 text-white hover:bg-red-800" : "bg-white text-red-800 hover:bg-red-50"
            }`}
          >
            <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
            {busy === "close" ? ACTION_META.close.busy : confirmClose ? "Confirm close" : ACTION_META.close.label}
          </button>
        )}
      </div>
      {message && (
        <p role="status" className={`text-[11px] font-semibold ${message.ok ? "text-emerald-700" : "text-red-700"}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}
