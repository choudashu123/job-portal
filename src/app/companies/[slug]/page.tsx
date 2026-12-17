import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, Globe } from "lucide-react";
import { getSessionContext } from "@/lib/auth";
import { getCompanyBySlug, getSeekerJobStates } from "@/lib/repository";
import { CompanyAvatar } from "@/components/CompanyAvatar";
import { JobCard } from "@/components/JobCard";

export const dynamic = "force-dynamic";

export default async function CompanyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [data, session] = await Promise.all([getCompanyBySlug(slug), getSessionContext()]);
  if (!data) notFound();
  const { company, jobs } = data;
  const seekerStates = await getSeekerJobStates(
    session.userId,
    jobs.map((j) => j.id)
  );
  const savedSet = new Set(seekerStates.savedJobIds);
  const canSave = session.isDemoMode || Boolean(session.userId);

  return (
    <div className="space-y-6">
      <div className="surface-card p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <CompanyAvatar name={company.name} size="lg" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">{company.name}</h1>
                {company.verification_status === "verified" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold">
                    <BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    Verified ({company.verified_methods.join(", ")})
                  </span>
                )}
              </div>
              {company.website && (
                <p className="text-sm text-slate-500 flex items-center gap-1.5 mt-1">
                  <Globe className="w-4 h-4 text-slate-400" aria-hidden="true" />
                  {company.domain || company.website}
                </p>
              )}
            </div>
          </div>
          {!company.claimed && (
            <Link href="/employer/verify" className="btn-primary">
              Claim this company
            </Link>
          )}
        </div>

        {company.description && <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">{company.description}</p>}

        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5 border-t border-slate-100 text-sm">
          <div>
            <dt className="text-xs text-slate-500">Live roles</dt>
            <dd className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">{jobs.length}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Reply rate</dt>
            <dd className="text-xl font-bold text-emerald-700 tabular-nums mt-0.5">
              {company.reply_rate_pct !== null ? `${company.reply_rate_pct}%` : "External"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Median response</dt>
            <dd className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
              {company.median_response_hours !== null ? `${company.median_response_hours}h` : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Profile origin</dt>
            <dd className="text-xl font-bold text-slate-900 capitalize mt-0.5">{company.source}</dd>
          </div>
        </dl>
      </div>

      <section className="space-y-3">
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">Open roles at {company.name}</h2>
        {jobs.map((job) => (
          <JobCard
            key={job.id}
            job={job}
            initialSaved={savedSet.has(job.id)}
            appliedStatus={seekerStates.applicationsByJobId[job.id]?.status ?? null}
            canSave={canSave}
          />
        ))}
      </section>
    </div>
  );
}
