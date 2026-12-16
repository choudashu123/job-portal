import Link from "next/link";
import { BadgeCheck, Clock, Coins, CreditCard, Plus, ShieldAlert, Users } from "lucide-react";
import { CompanyAvatar } from "@/components/CompanyAvatar";
import { getEmployerDashboardData } from "@/lib/repository";
import { JoinRequestsClient } from "@/components/JoinRequestsClient";

export const dynamic = "force-dynamic";

export default async function EmployerDashboardPage() {
  const data = await getEmployerDashboardData();

  return (
    <div className="space-y-8">
      <div className="surface-card p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <CompanyAvatar name={data.company.name} size="lg" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">{data.company.name}</h1>
              {data.company.verification_status === "verified" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold">
                  <BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  Verified ({data.company.verified_methods.join(", ")})
                </span>
              ) : (
                <Link
                  href="/employer/verify"
                  className="inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-0.5 text-xs font-semibold"
                >
                  <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                  Verify company
                </Link>
              )}
            </div>
            <p className="text-sm text-slate-500 mt-1">
              Phase 1a Employer Console · Proof-of-control verified hiring
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href="/employer/verify" className="btn-secondary">
            Verification
          </Link>
          <Link href="/employer/billing" className="btn-secondary">
            <CreditCard className="w-4 h-4" aria-hidden="true" />
            Billing &amp; Credits
          </Link>
          <Link href="/employer/jobs/new" className="btn-primary">
            <Plus className="w-4 h-4" aria-hidden="true" />
            Post a job
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="surface-card p-5 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Available job credits</p>
            <span className="w-8 h-8 rounded-lg bg-blue-50 text-[#0f4c81] border border-blue-200/80 flex items-center justify-center">
              <Coins className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <p className="text-3xl font-extrabold text-slate-900 tabular-nums">{data.creditsAvailable}</p>
          <p className="text-xs text-slate-500">Derived from append-only ledger truth</p>
        </div>

        <div className="surface-card p-5 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Free post eligibility</p>
            <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/80 flex items-center justify-center">
              <Clock className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <p className="text-lg font-bold text-slate-900">
            {data.freeEligibility.eligible ? "Eligible now" : "Active / on cooldown"}
          </p>
          <p className="text-xs text-slate-500">
            {data.freeEligibility.reason || "1 free post per rolling 30 days (1 city, 15d live)"}
          </p>
        </div>

        <div className="surface-card p-5 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Pending join requests</p>
            <span className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 border border-amber-200/80 flex items-center justify-center">
              <Users className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <p className="text-3xl font-extrabold text-slate-900 tabular-nums">{data.joinRequests.length}</p>
          <p className="text-xs text-slate-500">Same-domain users never auto-join</p>
        </div>
      </div>

      {data.joinRequests.length > 0 && <JoinRequestsClient requests={data.joinRequests} />}

      <section className="space-y-3">
        <h2 id="emp-jobs-cap" className="text-xl font-bold text-slate-900 tracking-tight">
          Your job posts ({data.jobs.length})
        </h2>
        <div tabIndex={0} role="region" aria-labelledby="emp-jobs-cap" className="table-wrapper">
          <table className="responsive-table">
            <thead>
              <tr>
                <th>Role</th>
                <th>Tier</th>
                <th>Status</th>
                <th>Applicants</th>
                <th>Expires</th>
                <th>Manage</th>
              </tr>
            </thead>
            <tbody>
              {data.jobs.map((job) => (
                <tr key={job.id}>
                  <th>
                    <Link href={`/jobs/${job.slug}`} className="hover:text-[#0f4c81] hover:underline text-slate-900">
                      {job.title}
                    </Link>
                    <div className="text-xs font-normal text-slate-500 mt-0.5">{job.primary_city} · {job.work_mode}</div>
                  </th>
                  <td data-label="Tier">
                    {job.is_free_post ? (
                      <span className="text-xs font-semibold rounded-full bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-0.5">
                        Free (cap {job.visible_applicants_cap ?? 20})
                      </span>
                    ) : (
                      <span className="text-xs font-semibold rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-0.5">
                        Paid credit
                      </span>
                    )}
                  </td>
                  <td data-label="Status">
                    <span className="rounded-full bg-blue-50 border border-blue-200 text-[#0f4c81] px-2.5 py-0.5 text-xs font-semibold capitalize">
                      {job.status}
                    </span>
                  </td>
                  <td data-label="Applicants" className="font-bold tabular-nums text-slate-900">
                    {data.applicantCounts[job.id] ?? 0}
                  </td>
                  <td data-label="Expires" className="text-xs text-slate-600 tabular-nums">
                    {new Date(job.valid_through).toLocaleDateString("en-IN")}
                  </td>
                  <td data-label="Manage">
                    <Link href={`/employer/jobs/${job.id}/applicants`} className="btn-secondary !py-1.5 !px-3 !text-xs">
                      Manage applicants
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
