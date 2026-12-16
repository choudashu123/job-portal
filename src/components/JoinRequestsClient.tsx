"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { TeamJoinRequestRecord } from "@/lib/types";

export function JoinRequestsClient({ requests }: { requests: TeamJoinRequestRecord[] }) {
  const router = useRouter();
  const [message, setMessage] = useState("");

  async function decide(requestId: string, decision: "approved" | "rejected") {
    const res = await fetch("/api/company/join-requests", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requestId, decision }),
    });
    if (res.ok) {
      setMessage(`Request ${decision}.`);
      router.refresh();
    }
  }

  return (
    <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-5 space-y-3">
      <h2 className="text-sm font-semibold text-amber-900">
        Pending team join requests (explicit approval required)
      </h2>
      {message && <p className="text-xs text-emerald-800">{message}</p>}
      <ul className="space-y-2">
        {requests.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-lg border border-amber-200 px-3 py-2 text-sm">
            <span>{r.email}</span>
            <div className="flex gap-2">
              <button type="button" onClick={() => decide(r.id, "approved")} className="px-2.5 py-1 rounded-md bg-emerald-700 text-white text-xs cursor-pointer">
                Approve recruiter
              </button>
              <button type="button" onClick={() => decide(r.id, "rejected")} className="px-2.5 py-1 rounded-md border border-slate-300 text-xs text-slate-700 cursor-pointer">
                Reject
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
