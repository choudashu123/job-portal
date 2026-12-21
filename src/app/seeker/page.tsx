import Link from "next/link";
import { redirect } from "next/navigation";
import { Search } from "lucide-react";
import { getSessionContext } from "@/lib/auth";
import { APP_CONFIG } from "@/lib/config";
import { formatSalaryDisplay } from "@/lib/normalize";
import { getSeekerDashboardData } from "@/lib/repository";
import { SaveJobButton } from "@/components/SaveJobButton";
import { SeekerControlsClient } from "@/components/SeekerControlsClient";
import { SeekerComicScene } from "@/components/CartoonMascots";
import { WithdrawApplicationButton } from "@/components/WithdrawApplicationButton";

const WITHDRAWABLE = new Set(["applied", "viewed", "shortlisted", "interview", "offer"]);

export const dynamic = "force-dynamic";

export default async function SeekerDashboardPage() {
  const session = await getSessionContext();
  if (!session.userId) redirect("/login?next=/seeker");

  const data = await getSeekerDashboardData(session.userId);

  return (
    <div className="space-y-8">
      <div className="facet-seeker ink-card text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 relative overflow-hidden">
        <div aria-hidden="true" className="absolute -right-8 -top-8 w-32 h-32 rotate-45 border-2 border-white/20 pointer-events-none" />
        <div className="relative z-10 space-y-1.5">
          <span className="inline-block text-xs font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#fde047] text-[#0b1220] border-2 border-[#0b1220] shadow-[2px_2px_0_#0b1220]">
            Seeker Workspace · Free Forever
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-white">Seeker Dashboard</h1>
          <p className="text-sm font-medium text-sky-100 max-w-2xl">
            Track status updates, manage daily job alerts with one-click unsubscribe, and exercise your DPDP Act 2023 data rights.
          </p>
        </div>
        <div className="relative z-10 flex items-center gap-3">
          <Link href="/account" className="btn-secondary">
            My profile
          </Link>
          <Link href="/jobs" className="btn-primary !bg-[#fde047] !text-[#0b1220]">
            <Search className="w-4 h-4" aria-hidden="true" />
            Browse jobs
          </Link>
          <SeekerComicScene className="w-24 h-24 hidden sm:block" />
        </div>
      </div>

      <section className="space-y-3">
        <h2 id="seeker-apps-cap" className="text-lg font-semibold text-slate-900">
          Your applications ({data.applications.length})
        </h2>
        <div tabIndex={0} role="region" aria-labelledby="seeker-apps-cap" className="table-wrapper">
          <table className="responsive-table">
            <thead>
              <tr>
                <th scope="col">Role</th>
                <th scope="col">Company</th>
                <th scope="col">Status &amp; update</th>
                <th scope="col">Applied</th>
                <th scope="col">Frozen JD snapshot</th>
              </tr>
            </thead>
            <tbody>
              {data.applications.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center text-sm text-slate-500 py-8">
                    No applications yet. <Link href="/jobs" className="text-[var(--accent)] font-bold hover:underline">Browse live jobs</Link>
                  </td>
                </tr>
              ) : (
                data.applications.map((app) => {
                  const snapSalary = formatSalaryDisplay(
                    app.jd_snapshot.salary_min,
                    app.jd_snapshot.salary_max,
                    app.jd_snapshot.currency,
                    app.jd_snapshot.salary_period
                  );
                  return (
                    <tr key={app.id}>
                      <th scope="row">
                        {app.job_slug ? (
                          <Link href={`/jobs/${app.job_slug}`} className="text-[#0b1220] hover:text-[var(--accent)] hover:underline">
                            {app.jd_snapshot.title}
                          </Link>
                        ) : (
                          <span>{app.jd_snapshot.title}</span>
                        )}
                      </th>
                      <td data-label="Company">{app.company_name || "Employer"}</td>
                      <td data-label="Status">
                        <span className="inline-block rounded-full bg-[var(--accent-soft)] text-[var(--accent)] border border-[#0b1220] px-2.5 py-0.5 text-xs font-bold capitalize">
                          {app.status}
                        </span>
                        <span className="block text-[11px] text-slate-500 mt-1 tabular-nums">
                          Updated {new Date(app.status_updated_at).toLocaleDateString("en-IN")}
                        </span>
                        {WITHDRAWABLE.has(app.status) && (
                          <WithdrawApplicationButton applicationId={app.id} jobTitle={app.jd_snapshot.title} />
                        )}
                      </td>
                      <td data-label="Applied" className="text-xs text-slate-600 tabular-nums">
                        {new Date(app.created_at).toLocaleDateString("en-IN")}
                      </td>
                      <td data-label="Frozen JD snapshot" className="text-xs text-slate-600 max-w-xs">
                        <div className="font-semibold text-slate-800 tabular-nums">
                          {snapSalary} · <span className="capitalize">{app.jd_snapshot.work_mode}</span> · Bond: {app.jd_snapshot.bond_disclosure}
                        </div>
                        {app.jd_snapshot.description_text && (
                          <details className="mt-1">
                            <summary className="cursor-pointer font-semibold text-[var(--accent)] hover:underline">
                              View snapshot text
                            </summary>
                            <p className="mt-1 text-[11px] text-slate-600 leading-relaxed line-clamp-4">
                              {app.jd_snapshot.description_text}
                            </p>
                          </details>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">Saved jobs ({data.savedJobs.length})</h2>
        {data.savedJobs.length === 0 ? (
          <div className="surface-card p-6 text-sm text-slate-500">
            No saved jobs yet. <Link href="/jobs" className="text-[var(--accent)] font-bold hover:underline">Browse verified jobs</Link> and click Save to bookmark roles for later.
          </div>
        ) : (
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {data.savedJobs.map((j) => (
              <li key={j.id} className="surface-card-interactive p-4 flex flex-col justify-between gap-3">
                <div>
                  <Link href={`/jobs/${j.slug}`} className="font-extrabold text-sm text-[#0b1220] hover:text-[var(--accent)] hover:underline">
                    {j.title}
                  </Link>
                  <p className="text-xs text-slate-600 mt-1 font-medium">
                    {j.company?.name} · {j.primary_city} · {formatSalaryDisplay(j.salary_min, j.salary_max, j.currency, j.salary_period)}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <Link href={`/jobs/${j.slug}`} className="text-xs font-extrabold text-[var(--accent)] hover:underline">
                    View &amp; Apply →
                  </Link>
                  <SaveJobButton
                    jobId={j.id}
                    jobTitle={j.title}
                    initialSaved={true}
                    canSave={true}
                    loginNext="/seeker"
                    variant="remove"
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <SeekerControlsClient
        initialAlerts={data.alerts}
        consents={data.consents}
        alertsDomain={APP_CONFIG.email.alertsFrom.match(/@([^>\s]+)/)?.[1] || APP_CONFIG.email.domain}
      />
    </div>
  );
}
