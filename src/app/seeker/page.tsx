import Link from "next/link";
import { getSeekerDashboardData } from "@/lib/repository";
import { SeekerControlsClient } from "@/components/SeekerControlsClient";

export const dynamic = "force-dynamic";

export default async function SeekerDashboardPage() {
  const data = await getSeekerDashboardData();

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Seeker Dashboard (Free forever)</h1>
        <p className="text-sm text-slate-600 mt-1">
          Track status updates, manage daily job alerts (`alerts.` subdomain with one-click unsubscribe), and exercise your DPDP Act 2023 data rights.
        </p>
      </div>

      <section className="space-y-3">
        <h2 id="seeker-apps-cap" className="text-lg font-semibold text-slate-900">
          Your applications ({data.applications.length})
        </h2>
        <div tabIndex={0} role="region" aria-labelledby="seeker-apps-cap" className="table-wrapper">
          <table className="responsive-table">
            <thead>
              <tr>
                <th>Role</th>
                <th>Company</th>
                <th>Status</th>
                <th>Applied</th>
                <th>JD snapshot</th>
              </tr>
            </thead>
            <tbody>
              {data.applications.map((app) => (
                <tr key={app.id}>
                  <th>{app.jd_snapshot.title}</th>
                  <td data-label="Company">{app.company_name || "Employer"}</td>
                  <td data-label="Status">
                    <span className="inline-block rounded-full bg-blue-50 text-[#0f4c81] border border-blue-200 px-2.5 py-0.5 text-xs font-medium capitalize">
                      {app.status}
                    </span>
                  </td>
                  <td data-label="Applied" className="text-xs text-slate-600">
                    {new Date(app.created_at).toLocaleDateString("en-IN")}
                  </td>
                  <td data-label="JD snapshot" className="text-xs text-slate-600">
                    Bond: {app.jd_snapshot.bond_disclosure} · {app.jd_snapshot.work_mode}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">Saved jobs ({data.savedJobs.length})</h2>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {data.savedJobs.map((j) => (
            <li key={j.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <Link href={`/jobs/${j.slug}`} className="font-semibold text-sm text-slate-900 hover:underline">
                {j.title}
              </Link>
              <p className="text-xs text-slate-600 mt-1">{j.company?.name} · {j.primary_city}</p>
            </li>
          ))}
        </ul>
      </section>

      <SeekerControlsClient initialAlerts={data.alerts} consents={data.consents} />
    </div>
  );
}
