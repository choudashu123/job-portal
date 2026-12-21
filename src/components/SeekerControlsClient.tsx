"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Download, ShieldCheck, Trash2 } from "lucide-react";
import type { JobAlertRecord } from "@/lib/types";

export function SeekerControlsClient({
  initialAlerts,
  consents,
  alertsDomain = "alerts.jobportal.in",
}: {
  initialAlerts: JobAlertRecord[];
  consents: Array<{ purpose: string; notice_version: string; given_at: string; withdrawn_at: string | null }>;
  alertsDomain?: string;
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [city, setCity] = useState("");
  const [frequency, setFrequency] = useState<"daily" | "weekly">("daily");
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [erasing, setErasing] = useState(false);
  const eraseDialogRef = useRef<HTMLDialogElement>(null);

  async function addAlert(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/alerts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ q, city, frequency }),
    }).catch(() => null);
    if (res?.ok) {
      setQ("");
      setCity("");
      setNotice({ ok: true, text: `Job alert created. Emails send from ${alertsDomain} with RFC 8058 one-click unsubscribe.` });
      router.refresh();
      return;
    }
    const data = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
    setNotice({ ok: false, text: data?.error || "Could not create the job alert. Please retry." });
  }

  async function removeAlert(id: string) {
    const res = await fetch(`/api/alerts?id=${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) {
      setNotice({ ok: false, text: "Could not unsubscribe from this alert. Please retry." });
      return;
    }
    router.refresh();
  }

  function openEraseDialog() {
    setConfirmText("");
    eraseDialogRef.current?.showModal();
  }

  async function requestDeletion() {
    if (confirmText.trim().toUpperCase() !== "DELETE") return;
    setErasing(true);
    const res = await fetch("/api/seeker/dpdp/delete", { method: "POST" }).catch(() => null);
    const data = ((await res?.json().catch(() => ({}))) ?? {}) as { message?: string; error?: string; status?: string };
    setErasing(false);
    eraseDialogRef.current?.close();
    if (!res?.ok) {
      setNotice({ ok: false, text: data.error || data.message || "Erasure request failed. Please retry or contact the grievance officer." });
      return;
    }
    setNotice({ ok: true, text: data.message || "Request logged." });
    if (data.status === "erased") {
      router.push("/");
      router.refresh();
    }
  }

  return (
    <div className="space-y-6">
      {notice && (
        <p
          role={notice.ok ? "status" : "alert"}
          className={`text-sm rounded-xl border p-3.5 font-medium ${
            notice.ok ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          {notice.text}
        </p>
      )}

      <section className="surface-card p-6 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] border border-[#0b1220] flex items-center justify-center">
              <Bell className="w-4 h-4" aria-hidden="true" />
            </span>
            Job alerts ({initialAlerts.length})
          </h2>
          <span className="text-[11px] font-mono text-slate-500">{alertsDomain}</span>
        </div>

        <form onSubmit={addAlert} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Skill or title..." className="field-input" aria-label="Alert keyword" />
          <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City (e.g. Pune)" className="field-input" aria-label="Alert city" />
          <select value={frequency} onChange={(e) => setFrequency(e.target.value as "daily" | "weekly")} className="field-input" aria-label="Alert frequency">
            <option value="daily">Daily digest</option>
            <option value="weekly">Weekly digest</option>
          </select>
          <button type="submit" className="btn-primary">
            Create alert
          </button>
        </form>

        <ul className="divide-y divide-slate-100 text-sm">
          {initialAlerts.map((a) => (
            <li key={a.id} className="py-3 flex items-center justify-between gap-3">
              <div>
                <strong className="text-slate-900">{a.query.q || "All roles"}</strong>
                <span className="text-slate-500"> · {a.query.city || "All India"}</span>
                <span className="ml-2 rounded-full bg-slate-100 text-slate-600 px-2 py-0.5 text-[11px] font-medium capitalize">
                  {a.frequency}
                </span>
              </div>
              <button type="button" onClick={() => removeAlert(a.id)} className="text-xs font-medium text-red-700 hover:underline cursor-pointer">
                Unsubscribe
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section id="privacy" className="surface-card p-6 space-y-4 scroll-mt-24">
        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/80 flex items-center justify-center">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          </span>
          Privacy &amp; DPDP Act 2023 rights
        </h2>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          {consents.map((c, i) => (
            <li key={`${c.purpose}-${c.given_at}-${i}`} className="rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2 text-slate-600">
              <strong className="text-slate-900 font-mono">{c.purpose}</strong>
              <span className="block mt-0.5">
                Notice {c.notice_version} · Granted {new Date(c.given_at).toLocaleDateString("en-IN")}
                {c.withdrawn_at ? ` · Withdrawn ${new Date(c.withdrawn_at).toLocaleDateString("en-IN")}` : ""}
              </span>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-3 pt-1">
          <a href="/api/seeker/dpdp/export" className="btn-secondary">
            <Download className="w-4 h-4" aria-hidden="true" />
            Download my data (JSON)
          </a>
          <button
            type="button"
            onClick={openEraseDialog}
            className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 px-4 py-2 text-sm font-medium text-red-800 transition cursor-pointer"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            Request account erasure
          </button>
        </div>
      </section>

      <dialog
        ref={eraseDialogRef}
        aria-labelledby="erase-dialog-title"
        className="rounded-2xl border-2 border-[#0b1220] p-0 shadow-[6px_6px_0_#0b1220] backdrop:bg-slate-900/50 max-w-md w-[calc(100%-2rem)]"
      >
        <form
          method="dialog"
          onSubmit={(e) => {
            e.preventDefault();
            void requestDeletion();
          }}
          className="p-6 space-y-4"
        >
          <h3 id="erase-dialog-title" className="text-lg font-black text-red-800 flex items-center gap-2">
            <Trash2 className="w-5 h-5" aria-hidden="true" />
            Erase your account permanently?
          </h3>
          <ul className="text-sm text-slate-700 list-disc pl-5 space-y-1">
            <li>Your profile, saved jobs, alerts, and resume files are deleted.</li>
            <li>Applications are anonymised; employers will no longer see your details.</li>
            <li>You will be signed out and cannot recover this account.</li>
            <li>GST/tax records are retained only where the law requires.</li>
          </ul>
          <p className="text-xs text-slate-600">
            Tip: download your data first. Type <strong className="font-mono">DELETE</strong> to confirm.
          </p>
          <input
            aria-label="Type DELETE to confirm account erasure"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            autoComplete="off"
            className="field-input font-mono"
            placeholder="DELETE"
          />
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <button type="button" onClick={() => eraseDialogRef.current?.close()} className="btn-secondary">
              Cancel
            </button>
            <button
              type="submit"
              disabled={erasing || confirmText.trim().toUpperCase() !== "DELETE"}
              className="inline-flex items-center gap-2 rounded-lg bg-red-700 hover:bg-red-800 px-4 py-2 text-sm font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              {erasing ? "Erasing…" : "Erase my account"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
