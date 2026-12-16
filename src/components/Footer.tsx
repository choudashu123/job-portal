import Link from "next/link";
import { BriefcaseBusiness, ShieldCheck } from "lucide-react";
import { APP_CONFIG } from "@/lib/config";

export function Footer() {
  return (
    <footer className="bg-white border-t border-slate-200/90 mt-20">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 sm:grid-cols-3 gap-10 text-sm text-slate-600">
        <div className="space-y-3">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <span className="w-7 h-7 rounded-lg bg-[#0f4c81] text-white flex items-center justify-center">
              <BriefcaseBusiness className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
            {APP_CONFIG.appName}
          </div>
          <p className="leading-relaxed text-slate-500">
            Real jobs from proof-of-control verified employers and public ATS career pages across India. Zero LinkedIn or job-board scraping.
          </p>
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2.5 py-1">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            DPDP Act 2023 Ready
          </p>
        </div>

        <div>
          <p className="font-semibold text-slate-900 mb-3">Trust & Legal</p>
          <ul className="space-y-2 text-slate-500">
            <li><Link href="/scam-report" className="hover:text-[#0f4c81] transition">Report a Fake Job / Fee Scam</Link></li>
            <li><Link href="/privacy" className="hover:text-[#0f4c81] transition">Privacy & DPDP Data Rights</Link></li>
            <li><Link href="/terms" className="hover:text-[#0f4c81] transition">Terms, Banned Categories & Refunds</Link></li>
          </ul>
        </div>

        <div>
          <p className="font-semibold text-slate-900 mb-3">Grievance & Billing</p>
          <p className="text-slate-500">Grievance: <span className="font-mono text-xs text-slate-700">{APP_CONFIG.grievanceEmail}</span></p>
          <p className="mt-1.5 text-slate-500">Support: <span className="font-mono text-xs text-slate-700">{APP_CONFIG.supportEmail}</span></p>
          <p className="mt-3 text-xs text-slate-400">
            Employer prices exclude 18% GST · Seller state: {APP_CONFIG.billing.sellerStateCode} · Notice {APP_CONFIG.noticeVersion}
          </p>
        </div>
      </div>
    </footer>
  );
}
