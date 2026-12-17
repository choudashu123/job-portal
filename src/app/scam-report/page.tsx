import Link from "next/link";
import { APP_CONFIG } from "@/lib/config";

export default function ScamReportPage() {
  return (
    <div className="max-w-2xl space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">Report a Fake Job or Fee Scam</h1>
      <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-900 space-y-2">
        <p className="font-semibold">Rule: {APP_CONFIG.appName} never charges job seekers.</p>
        <p>
          No legitimate employer should ask for a registration fee, laptop deposit, refundable test fee, or training charge. Do not transfer money or share OTPs.
        </p>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3 text-sm text-slate-700 leading-relaxed">
        <p>To report a specific listing, open the job page and click <strong>&ldquo;Report this job&rdquo;</strong> so our moderation queue captures the exact job ID and evidence.</p>
        <p>For urgent impersonation or takedown requests, email our Grievance Officer at <strong>{APP_CONFIG.grievanceEmail}</strong> (SLA: 48 hours).</p>
        <p>If you already transferred money to a fraudster in India, report immediately at <strong>cybercrime.gov.in</strong> or call <strong>1930</strong>.</p>
        <Link href="/jobs" className="inline-block pt-2 font-bold text-[var(--accent)] hover:underline">
          Browse verified jobs →
        </Link>
      </div>
    </div>
  );
}
