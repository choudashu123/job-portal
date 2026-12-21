import Link from "next/link";
import { redirect } from "next/navigation";
import { BadgeCheck, Clock, Coins, CreditCard, Plus, ShieldAlert, Users } from "lucide-react";
import { getSessionContext } from "@/lib/auth";
import { getEmployerDashboardData } from "@/lib/repository";
import { CompanyAvatar } from "@/components/CompanyAvatar";
import { CompanyOnboardingForm } from "@/components/CompanyOnboardingForm";
import { JoinRequestsClient } from "@/components/JoinRequestsClient";
import { EmployerComicScene } from "@/components/CartoonMascots";
import { EmployerJobActions } from "@/components/EmployerJobActions";
import type { JobStatus } from "@/lib/types";

const STATUS_TONE: Record<JobStatus, string> = {
  live: "bg-emerald-50 text-emerald-800",
  pending_review: "bg-sky-50 text-sky-800",
  paused: "bg-amber-50 text-amber-900",
  closed: "bg-slate-100 text-slate-700",
  expired: "bg-slate-100 text-slate-500",
  draft: "bg-slate-50 text-slate-600",
  flagged: "bg-red-50 text-red-800",
  rejected: "bg-red-100 text-red-900",
};

export const dynamic = "force-dynamic";

export default async function EmployerDashboardPage() {
  const session = await getSessionContext();
  if (!session.userId) redirect("/login?next=/employer");

  const data = await getEmployerDashboardData(session.userId);

  if (data.needsOnboarding || !data.company) {
    return (
      <div className="space-y-6">
        {data.pendingMyJoinRequests.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 max-w-2xl">
            <p className="font-semibold">Pending workspace approval</p>
            <p className="mt-1 text-xs">
              Your join request for <strong>{data.pendingMyJoinRequests[0].company?.name || "your company"}</strong> is waiting for approval by an existing owner or admin.
            </p>
          </div>
        )}
        <CompanyOnboardingForm userEmail={session.email} />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="facet-employer ink-card text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 relative overflow-hidden">
        <div aria-hidden="true" className="absolute -left-8 -top-8 w-32 h-32 rotate-45 border-2 border-white/20 pointer-events-none" />
        <div className="relative z-10 flex items-center gap-4">
          <EmployerComicScene className="w-24 h-24 hidden sm:block" />
          <CompanyAvatar name={data.company.name} size="lg" />
          <div>
            <span className="inline-block text-[11px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#fde047] text-[#0b1220] border-2 border-[#0b1220] shadow-[2px_2px_0_#0b1220] mb-1.5">
              Employer Instance
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-black tracking-tight text-white">{data.company.name}</h1>
              {data.company.verification_status === "verified" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#bae6fd] text-[#0c4a6e] border-2 border-[#0b1220] px-2.5 py-0.5 text-xs font-extrabold shadow-[2px_2px_0_#0b1220]">
                  <BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  Verified ({data.company.verified_methods.join(", ")})
                </span>
              ) : (
                <Link
                  href="/employer/verify"
                  className="inline-flex items-center gap-1 rounded-full bg-white text-[#831843] border-2 border-[#0b1220] px-2.5 py-0.5 text-xs font-extrabold shadow-[2px_2px_0_#0b1220]"
                >
                  <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                  Verify company
                </Link>
              )}
            </div>
            <p className="text-sm font-medium text-pink-100 mt-1">
              Phase 1a Employer Console · Proof-of-control verified hiring
            </p>
          </div>
        </div>

        <div className="relative z-10 flex flex-wrap gap-2">
          <Link href="/employer/verify" className="btn-secondary">
            Verification
          </Link>
          <Link href="/employer/team" className="btn-secondary">
            <Users className="w-4 h-4" aria-hidden="true" />
            Team
          </Link>
          <Link href="/employer/billing" className="btn-secondary">
            <CreditCard className="w-4 h-4" aria-hidden="true" />
            Billing &amp; Credits
          </Link>
          <Link href="/employer/jobs/new" className="btn-primary !bg-[#fde047] !text-[#0b1220]">
            <Plus className="w-4 h-4" aria-hidden="true" />
            Post a job
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="ink-card overflow-hidden">
          <div className="h-2 bg-gradient-to-r from-[#be185d] to-[#ec4899] border-b-2 border-[#0b1220]" />
          <div className="p-5 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-600">Available job credits</p>
              <span className="w-8 h-8 rounded-lg bg-[#fce7f3] text-[#9d174d] border-2 border-[#0b1220] flex items-center justify-center">
                <Coins className="w-4 h-4" aria-hidden="true" />
              </span>
            </div>
            <p className="text-3xl font-black text-[#0b1220] tabular-nums">{data.creditsAvailable}</p>
            <p className="text-xs text-slate-600">Derived from append-only ledger truth</p>
          </div>
        </div>

        <div className="ink-card overflow-hidden">
          <div className="h-2 bg-gradient-to-r from-[#1d4ed8] to-[#38bdf8] border-b-2 border-[#0b1220]" />
          <div className="p-5 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-600">Free post eligibility</p>
              <span className="w-8 h-8 rounded-lg bg-[#dbeafe] text-[#1d4ed8] border-2 border-[#0b1220] flex items-center justify-center">
                <Clock className="w-4 h-4" aria-hidden="true" />
              </span>
            </div>
            <p className="text-lg font-black text-[#0b1220]">
              {data.freeEligibility.eligible ? "Eligible now" : "Active / on cooldown"}
            </p>
            <p className="text-xs text-slate-600">
              {data.freeEligibility.reason || "1 free post per rolling 30 days (1 city, 15d live)"}
            </p>
            {!data.freeEligibility.eligible && data.jobs.some((j) => j.is_free_post && j.status === "live") && (
              <a href="#emp-jobs-cap" className="inline-block text-xs font-bold text-[#1d4ed8] hover:underline">
                Manage your Free post below ↓
              </a>
            )}
          </div>
        </div>

        <div className="ink-card overflow-hidden">
          <div className="h-2 bg-[#fde047] border-b-2 border-[#0b1220]" />
          <div className="p-5 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-600">Pending join requests</p>
              <span className="w-8 h-8 rounded-lg bg-[#fef08a] text-[#0b1220] border-2 border-[#0b1220] flex items-center justify-center">
                <Users className="w-4 h-4" aria-hidden="true" />
              </span>
            </div>
            <p className="text-3xl font-black text-[#0b1220] tabular-nums">{data.joinRequests.length}</p>
            <p className="text-xs text-slate-600">Same-domain users never auto-join</p>
          </div>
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
              {data.jobs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center text-sm text-slate-500 py-8">
                    No jobs posted yet. Click <strong>Post a job</strong> to publish your first listing.
                  </td>
                </tr>
              ) : (
                data.jobs.map((job) => (
                  <tr key={job.id}>
                    <th>
                      <Link href={`/jobs/${job.slug}`} className="hover:text-[var(--accent)] hover:underline text-slate-900">
                        {job.title}
                      </Link>
                      <div className="text-xs font-normal text-slate-500 mt-0.5">{job.primary_city} · {job.work_mode}</div>
                    </th>
                    <td data-label="Tier">
                      {job.is_free_post ? (
                        <span className="text-xs font-semibold rounded-full bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-0.5 whitespace-nowrap">
                          Free (cap {job.visible_applicants_cap ?? 20})
                        </span>
                      ) : (
                        <span className="text-xs font-semibold rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-0.5">
                          Paid credit
                        </span>
                      )}
                    </td>
                    <td data-label="Status">
                      <span
                        className={`rounded-full border border-[#0b1220] px-2.5 py-0.5 text-xs font-bold capitalize whitespace-nowrap ${STATUS_TONE[job.status] ?? "bg-slate-50 text-slate-700"}`}
                      >
                        {job.status.replace("_", " ")}
                      </span>
                      {job.status === "rejected" && job.rejection_reason && (
                        <div className="text-[11px] text-red-800 mt-1 max-w-[220px]">{job.rejection_reason}</div>
                      )}
                    </td>
                    <td data-label="Applicants" className="font-bold tabular-nums text-slate-900">
                      {data.applicantCounts[job.id] ?? 0}
                    </td>
                    <td data-label="Expires" className="text-xs text-slate-600 tabular-nums">
                      {new Date(job.valid_through).toLocaleDateString("en-IN")}
                    </td>
                    <td data-label="Manage">
                      <div className="flex flex-col items-start gap-2">
                        <Link href={`/employer/jobs/${job.id}/applicants`} className="btn-secondary !py-1.5 !px-3 !text-xs">
                          Manage applicants
                        </Link>
                        <EmployerJobActions
                          jobId={job.id}
                          jobTitle={job.title}
                          status={job.status}
                          isFreePost={job.is_free_post}
                          creditsAvailable={data.creditsAvailable}
                        />
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
