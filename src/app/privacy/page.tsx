import { APP_CONFIG } from "@/lib/config";

export default function PrivacyPage() {
  return (
    <div className="max-w-3xl space-y-4 text-sm text-slate-700 leading-relaxed">
      <h1 className="text-2xl font-bold text-slate-900">Privacy Notice (DPDP Act 2023 + Rules 2025)</h1>
      <p className="text-xs text-slate-500">Notice version: {APP_CONFIG.noticeVersion}</p>
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
        <p><strong>1. Granular consent (Rule 3):</strong> Data is processed strictly for purposes you explicitly consent to (account access, job applications you submit, optional alerts, optional resume DB visibility).</p>
        <p><strong>2. Data minimization on imports:</strong> Recruiter personal phone numbers and emails embedded inside imported public job descriptions are stripped prior to storage.</p>
        <p><strong>3. Security & audit log retention (Rule 6):</strong> Processing and security logs are retained for at least 1 year; resumes and GST invoice PDFs sit in private storage buckets accessed only via short-lived signed URLs.</p>
        <p><strong>4. Breach notification (Rule 7):</strong> In the event of a personal data breach, affected users and the Data Protection Board of India (detailed report within 72 hours) are notified.</p>
        <p><strong>5. Data Principal rights & statutory retention:</strong> Download or erase your profile from the <a href="/seeker" className="text-[var(--accent)] font-semibold underline">Seeker Dashboard</a>. GST tax invoices/credit notes are retained for 8 years under statutory Indian tax law.</p>
        <p><strong>6. Age restriction:</strong> Users under 18 are not permitted to register.</p>
        <p><strong>7. Grievance Officer:</strong> {APP_CONFIG.grievanceEmail}</p>
      </div>
    </div>
  );
}
