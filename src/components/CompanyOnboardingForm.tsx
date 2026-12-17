"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, CheckCircle2 } from "lucide-react";
import { INDIAN_STATES } from "@/lib/gst";

export function CompanyOnboardingForm({ userEmail }: { userEmail: string | null }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [website, setWebsite] = useState("");
  const [legalName, setLegalName] = useState("");
  const [gstin, setGstin] = useState("");
  const [stateCode, setStateCode] = useState("10");
  const [description, setDescription] = useState("");
  const [isAgency, setIsAgency] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setResult(null);
    const res = await fetch("/api/company/onboard", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        website,
        legalName: legalName || null,
        gstin: gstin || null,
        billingStateCode: stateCode,
        description: description || null,
        isAgency,
      }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      setResult({ ok: false, text: data.error || "Failed to create company workspace." });
      return;
    }
    if (data.mode === "join_request") {
      setResult({
        ok: true,
        text: `A verified workspace for ${data.company_name} already exists. A pending join request was sent for owner/admin approval.`,
      });
    } else {
      router.refresh();
    }
  }

  return (
    <form onSubmit={handleSubmit} className="surface-card p-6 sm:p-8 max-w-2xl space-y-5">
      <div className="flex items-start gap-3">
        <span className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] border border-[#0b1220] flex items-center justify-center shrink-0">
          <Building2 className="w-5 h-5" aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-xl font-bold text-slate-900">Set up your Employer Workspace</h1>
          <p className="text-sm text-slate-600 mt-1">
            Signed in as <strong>{userEmail || "employer"}</strong>. If your domain already belongs to a verified employer, a pending join request will be created for owner approval.
          </p>
        </div>
      </div>

      {result && (
        <div
          role="status"
          className={`rounded-xl border p-3.5 text-sm flex items-start gap-2 ${
            result.ok ? "bg-emerald-50 border-emerald-200 text-emerald-900" : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          {result.ok && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />}
          <span>{result.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="onb-name" className="block text-xs font-semibold text-slate-700 mb-1">Company brand name *</label>
          <input id="onb-name" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} className="field-input" placeholder="Acme Tech Pvt Ltd" />
        </div>
        <div>
          <label htmlFor="onb-web" className="block text-xs font-semibold text-slate-700 mb-1">Official website *</label>
          <input id="onb-web" type="url" required value={website} onChange={(e) => setWebsite(e.target.value)} className="field-input" placeholder="https://acme.in" />
        </div>
        <div>
          <label htmlFor="onb-legal" className="block text-xs font-semibold text-slate-700 mb-1">Legal entity name (for GST invoice)</label>
          <input id="onb-legal" value={legalName} onChange={(e) => setLegalName(e.target.value)} className="field-input" placeholder="Acme Technologies Private Limited" />
        </div>
        <div>
          <label htmlFor="onb-gstin" className="block text-xs font-semibold text-slate-700 mb-1">GSTIN (optional)</label>
          <input id="onb-gstin" value={gstin} onChange={(e) => setGstin(e.target.value.toUpperCase())} className="field-input font-mono text-xs" placeholder="29AABCU9603R1ZM" />
        </div>
        <div>
          <label htmlFor="onb-state" className="block text-xs font-semibold text-slate-700 mb-1">Billing state *</label>
          <select id="onb-state" value={stateCode} onChange={(e) => setStateCode(e.target.value)} className="field-input">
            {Object.entries(INDIAN_STATES).map(([code, stateName]) => (
              <option key={code} value={code}>{stateName} ({code})</option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="onb-desc" className="block text-xs font-semibold text-slate-700 mb-1">Short company overview</label>
        <textarea id="onb-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="field-input" placeholder="What your team builds and hires for..." />
      </div>

      <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
        <input type="checkbox" checked={isAgency} onChange={(e) => setIsAgency(e.target.checked)} className="mt-0.5 rounded border-slate-300" />
        <span>We are a staffing agency / recruitment consultancy (requires named client + written consent before live listing).</span>
      </label>

      <button type="submit" disabled={loading} className="btn-primary !px-6 !py-2.5">
        {loading ? "Creating workspace..." : "Create employer workspace"}
      </button>
    </form>
  );
}
