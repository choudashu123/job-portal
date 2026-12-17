"use client";

import { useState } from "react";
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
  const [notice, setNotice] = useState("");

  async function addAlert(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/alerts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ q, city, frequency }),
    });
    if (res.ok) {
      setQ("");
      setCity("");
      setNotice(`Job alert created. Emails send from ${alertsDomain} with RFC 8058 one-click unsubscribe.`);
      router.refresh();
    }
  }

  async function removeAlert(id: string) {
    await fetch(`/api/alerts?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    router.refresh();
  }

  async function requestDeletion() {
    const res = await fetch("/api/seeker/dpdp/delete", { method: "POST" });
    const data = await res.json();
    setNotice(data.message || "Request logged.");
    if (res.ok && data.status === "erased") {
      router.push("/");
      router.refresh();
    }
  }

  return (
    <div className="space-y-6">
      {notice && (
        <p className="text-sm rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 p-3.5 font-medium">
          {notice}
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

      <section className="surface-card p-6 space-y-4">
        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/80 flex items-center justify-center">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          </span>
          Privacy &amp; DPDP Act 2023 rights
        </h2>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          {consents.map((c) => (
            <li key={c.purpose} className="rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2 text-slate-600">
              <strong className="text-slate-900 font-mono">{c.purpose}</strong>
              <span className="block mt-0.5">
                Notice {c.notice_version} · Granted {new Date(c.given_at).toLocaleDateString("en-IN")}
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
            onClick={requestDeletion}
            className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 px-4 py-2 text-sm font-medium text-red-800 transition cursor-pointer"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            Request account erasure
          </button>
        </div>
      </section>
    </div>
  );
}
