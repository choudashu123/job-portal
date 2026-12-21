"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Undo2 } from "lucide-react";

/** Seeker-only withdraw with an inline two-step confirm (no blocking browser dialog). */
export function WithdrawApplicationButton({ applicationId, jobTitle }: { applicationId: string; jobTitle: string }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function withdraw() {
    if (!confirm) {
      setConfirm(true);
      return;
    }
    setBusy(true);
    setError("");
    const res = await fetch(`/api/seeker/applications/${encodeURIComponent(applicationId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "withdraw" }),
    }).catch(() => null);
    const data = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
    setBusy(false);
    setConfirm(false);
    if (!res?.ok) {
      setError(data?.error || "Could not withdraw. Please retry.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="mt-1.5">
      <button
        type="button"
        disabled={busy}
        onClick={withdraw}
        onBlur={() => setConfirm(false)}
        aria-label={`Withdraw application for ${jobTitle}`}
        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold border cursor-pointer disabled:opacity-50 ${
          confirm ? "bg-red-700 text-white border-red-800" : "bg-white text-red-800 border-red-200 hover:bg-red-50"
        }`}
      >
        <Undo2 className="w-3 h-3" aria-hidden="true" />
        {busy ? "Withdrawing…" : confirm ? "Confirm withdraw" : "Withdraw"}
      </button>
      {error && <p role="alert" className="text-[11px] text-red-700 mt-1">{error}</p>}
    </div>
  );
}
