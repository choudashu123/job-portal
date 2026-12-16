"use client";

import { useState } from "react";

export function VerifyCompanyClient({
  companyName,
  companyDomain,
}: {
  companyName: string;
  companyDomain: string | null;
}) {
  const [method, setMethod] = useState("work_email_domain");
  const [email, setEmail] = useState("");
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch("/api/company/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ method, email: method === "work_email_domain" ? email : undefined }),
    });
    const data = await res.json();
    setFeedback({
      ok: res.ok,
      text: res.ok ? data.message : data.error || "Verification rejected.",
    });
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
      <p className="text-sm text-slate-700">
        Company: <strong>{companyName}</strong> ({companyDomain || "no domain set"})
      </p>
      <div>
        <label htmlFor="ver-method" className="block text-sm font-medium text-slate-800 mb-1">Verification method</label>
        <select id="ver-method" value={method} onChange={(e) => setMethod(e.target.value)} className="field-input">
          <option value="work_email_domain">Work email matching domain (Proof of control)</option>
          <option value="dns_txt">DNS TXT record: jobportal-verify=... (Proof of control)</option>
          <option value="meta_tag">HTML meta tag on homepage (Proof of control)</option>
          <option value="cin_record">CIN / LLPIN (Supporting only — cannot verify alone)</option>
          <option value="linkedin_url">LinkedIn company URL (Supporting only — cannot verify alone)</option>
        </select>
      </div>

      {method === "work_email_domain" && (
        <div>
          <label htmlFor="ver-email" className="block text-sm font-medium text-slate-800 mb-1">Work email</label>
          <span className="block text-xs text-slate-500 mb-1">Free webmail (Gmail, Yahoo, Outlook) is automatically rejected.</span>
          <input id="ver-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="field-input" placeholder={`hr@${companyDomain || "company.in"}`} />
        </div>
      )}

      {feedback && (
        <p className={`text-sm rounded-lg p-3 border ${feedback.ok ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-red-50 border-red-200 text-red-700"}`}>
          {feedback.text}
        </p>
      )}

      <button type="submit" className="px-5 py-2 rounded-lg bg-[#0f4c81] text-white text-sm font-medium cursor-pointer">
        Submit verification
      </button>
    </form>
  );
}
