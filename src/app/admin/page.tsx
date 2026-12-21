import { redirect } from "next/navigation";
import { Activity, AlertTriangle, Flag, IndianRupee, MousePointerClick } from "lucide-react";
import { getSessionContext } from "@/lib/auth";
import { formatInrFromPaise } from "@/lib/gst";
import { getAdminBillingAudit, getAdminDashboardData } from "@/lib/repository";
import { AdminQueueClient } from "@/components/AdminQueueClient";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const session = await getSessionContext();
  if (!session.userId) redirect("/login?next=/admin");
  if (!session.isAdmin) {
    return (
      <div className="surface-card p-8 max-w-lg mx-auto text-center space-y-2">
        <h1 className="text-xl font-bold text-slate-900">Admin access required</h1>
        <p className="text-sm text-slate-600">
          Your account ({session.email || "signed-in user"}) is not authorized for solo-operator moderation controls.
        </p>
      </div>
    );
  }

  const [data, billing] = await Promise.all([getAdminDashboardData(), getAdminBillingAudit()]);

  const kpis = [
    {
      label: "Live jobs",
      value: String(data.metrics.liveJobs),
      icon: Activity,
      tone: "bg-[var(--accent-soft)] text-[var(--accent)] border-[#0b1220]",
      valueClass: "text-slate-900",
    },
    {
      label: "Auto-flagged",
      value: String(data.metrics.flaggedJobs),
      icon: AlertTriangle,
      tone: "bg-red-50 text-red-700 border-red-200/80",
      valueClass: data.metrics.flaggedJobs > 0 ? "text-red-700" : "text-slate-900",
    },
    {
      label: "Open reports",
      value: String(data.openReports.length),
      icon: Flag,
      tone: "bg-amber-50 text-amber-700 border-amber-200/80",
      valueClass: data.openReports.length > 0 ? "text-amber-700" : "text-slate-900",
    },
    {
      label: "ATS out-clicks",
      value: String(data.metrics.externalClicks),
      icon: MousePointerClick,
      tone: "bg-indigo-50 text-indigo-700 border-indigo-200/80",
      valueClass: "text-slate-900",
    },
    {
      label: "Gross billed",
      value: formatInrFromPaise(data.metrics.grossRevenuePaise),
      icon: IndianRupee,
      tone: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
      valueClass: "text-emerald-700",
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--accent)] mb-1">Operations Console</p>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Moderation &amp; Trust Control</h1>
          <p className="text-sm text-slate-600 mt-1.5 max-w-2xl">
            Automation-first gating: verified repeat employers with risk &lt;25 auto-publish; review only first posts, free-email signups, high-risk flags, and scam reports.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-800">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
          Solo-operator SLA: 48h reports
        </span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        {kpis.map((kpi, idx) => {
          const Icon = kpi.icon;
          const spanClass = idx === kpis.length - 1 ? "col-span-2 lg:col-span-1" : "";
          return (
            <div key={kpi.label} className={`surface-card p-4 sm:p-5 flex flex-col justify-between gap-3 ${spanClass}`}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
                <span className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${kpi.tone}`}>
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
              <p className={`text-2xl font-extrabold tracking-tight tabular-nums ${kpi.valueClass}`}>{kpi.value}</p>
            </div>
          );
        })}
      </div>

      <AdminQueueClient
        pendingJobs={data.pendingJobs}
        pendingCompanies={data.pendingCompanies}
        openReports={data.openReports}
        sources={data.sources}
        verifications={data.verifications}
        billing={billing}
      />
    </div>
  );
}
