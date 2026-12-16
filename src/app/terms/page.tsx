import { APP_CONFIG } from "@/lib/config";

export default function TermsPage() {
  return (
    <div className="max-w-3xl space-y-4 text-sm text-slate-700 leading-relaxed">
      <h1 className="text-2xl font-bold text-slate-900">Terms, Banned Categories & Refund Policy</h1>
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
        <p><strong>Seekers never pay:</strong> Browsing, applying, alerts, and tracking are permanently free.</p>
        <p><strong>Banned listings:</strong> Upfront applicant fees/deposits, MLM/network marketing, gambling/betting, unpaid misleading internships, and undisclosed commission-only roles presented as salaried.</p>
        <p><strong>Agencies & consultants:</strong> Must disclose agency status and hold written client authorization prior to posting.</p>
        <p><strong>Employer billing & GST:</strong> All prices exclude 18% GST. Phase 1a uses one-time credit packs (1/3/10 credits). Free tier is limited to 1 active job per rolling 30 days, 1 city, 15 days live, first 20 applicants visible, contacts stripped server-side.</p>
        <p><strong>Refund policy:</strong> Full refund (with GST Credit Note) within 7 days on completely unused single credit packs where no job was published. Rejected scam or banned-category listings forfeit credits. Subscriptions (Phase 1b) cancel at period end without partial refunds.</p>
        <p><strong>Takedowns:</strong> Companies may request removal of imported ATS listings at {APP_CONFIG.grievanceEmail} (honoured within 48 hours).</p>
      </div>
    </div>
  );
}
