import Link from "next/link";
import { BriefcaseBusiness, ShieldCheck } from "lucide-react";
import { APP_CONFIG } from "@/lib/config";

export function Footer() {
  return (
    <footer className="bg-white border-t-2 border-[#0b1220] mt-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 sm:grid-cols-3 gap-8 text-sm text-slate-700">
        <div className="space-y-3">
          <div className="flex items-center gap-2 font-black text-[#0b1220]">
            <span
              className="w-8 h-8 rounded-xl border-2 border-[#0b1220] shadow-[2px_2px_0_#0b1220] flex items-center justify-center"
              style={{ background: "var(--accent-fill)", color: "var(--accent-fill-ink)" }}
            >
              <BriefcaseBusiness className="w-4 h-4" aria-hidden="true" />
            </span>
            {APP_CONFIG.appName}
          </div>
          <p className="leading-relaxed text-slate-600 text-xs sm:text-sm">
            Real jobs from proof-of-control verified employers and public ATS career pages across India. Zero LinkedIn or job-board scraping.
          </p>
          <p
            className="inline-flex items-center gap-1.5 text-xs font-extrabold border-2 border-[#0b1220] rounded-full px-3 py-1 shadow-[2px_2px_0_#0b1220]"
            style={{ background: "var(--badge-bg)", color: "var(--badge-ink)" }}
          >
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            DPDP Act 2023 Ready
          </p>
        </div>

        <div>
          <p className="font-extrabold text-[#0b1220] mb-3">Trust &amp; Legal</p>
          <ul className="space-y-2 text-slate-600">
            <li><Link href="/scam-report" className="hover:text-[var(--accent)] hover:underline transition">Report a Fake Job / Fee Scam</Link></li>
            <li><Link href="/privacy" className="hover:text-[var(--accent)] hover:underline transition">Privacy &amp; DPDP Data Rights</Link></li>
            <li><Link href="/terms" className="hover:text-[var(--accent)] hover:underline transition">Terms, Banned Categories &amp; Refunds</Link></li>
          </ul>
        </div>

        <div>
          <p className="font-extrabold text-[#0b1220] mb-3">Grievance &amp; Billing</p>
          <p className="text-slate-600">Grievance: <span className="font-mono text-xs text-[#0b1220]">{APP_CONFIG.grievanceEmail}</span></p>
          <p className="mt-1.5 text-slate-600">Support: <span className="font-mono text-xs text-[#0b1220]">{APP_CONFIG.supportEmail}</span></p>
          <p className="mt-3 text-xs text-slate-500">
            Employer prices exclude 18% GST · Seller state: {APP_CONFIG.billing.sellerStateCode} · Notice {APP_CONFIG.noticeVersion}
          </p>
        </div>
      </div>
    </footer>
  );
}
