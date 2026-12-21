"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pause, Play, XCircle } from "lucide-react";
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
}: {
  jobId: string;
  jobTitle: string;
  status: JobStatus;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<EmployerJobAction | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const actions = availableEmployerJobActions(status);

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

  if (actions.length === 0 && !message) {
    return null;
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Lifecycle actions for ${jobTitle}`}>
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
