import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BadgeCheck, Clock, EyeOff, ExternalLink, MapPin, ShieldCheck } from "lucide-react";
import { getSessionContext, type SessionContext } from "@/lib/auth";
import { canViewJobPage, isIndexableJob, serializeJsonLd } from "@/lib/job-visibility";
import { getAccountProfile, getJobBySlug, getSeekerJobState, isCompanyMember } from "@/lib/repository";
import type { JobRecord } from "@/lib/types";
import { daysAgoLabel, formatSalaryDisplay } from "@/lib/normalize";
import { sanitizeJobHtml } from "@/lib/sanitize";
import { ApplyPanel } from "@/components/ApplyPanel";
import { CompanyAvatar } from "@/components/CompanyAvatar";
import { ReportJobDialog } from "@/components/ReportJobDialog";
import { SaveJobButton } from "@/components/SaveJobButton";

export const dynamic = "force-dynamic";

/** Loads a job only if the current viewer may see it (non-public statuses → owner members & admins only). */
async function loadViewableJob(slug: string): Promise<{ job: JobRecord | null; session: SessionContext; isMember: boolean }> {
  const [job, session] = await Promise.all([getJobBySlug(slug), getSessionContext()]);
  if (!job) return { job: null, session, isMember: false };
  const isMember = session.isAdmin ? false : await isCompanyMember(session.userId, job.company_id);
  const visible = canViewJobPage(job, { isAdmin: session.isAdmin, isCompanyMember: isMember });
  return { job: visible ? job : null, session, isMember };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const { job } = await loadViewableJob(slug);
  if (!job) return { title: "Job not found", robots: { index: false, follow: false } };
  return {
    title: `${job.title} at ${job.company?.name || "Employer"}`,
    robots: isIndexableJob(job) ? { index: true, follow: true } : { index: false, follow: true },
  };
}

export default async function JobDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { job, session } = await loadViewableJob(slug);
  if (!job) notFound();

  const acceptingApplications = job.status === "live" && new Date(job.valid_through).getTime() > Date.now();
  const privatePreview = !canViewJobPage(job, { isAdmin: false, isCompanyMember: false });

  const [seekerState, profile] = await Promise.all([
    getSeekerJobState(session.userId, job.id),
    session.userId && job.apply_type === "native" ? getAccountProfile(session.userId, session.email) : Promise.resolve(null),
  ]);
  const canSave = session.isDemoMode || Boolean(session.userId);
  const safeHtml = sanitizeJobHtml(job.description_html);
  const isVerified = job.company?.verification_status === "verified";
  const companyName = job.company?.name || "Employer";

  // Emit schema.org JobPosting JSON-LD ONLY for native employer-posted jobs (PRD v2.1 §9.2)
  const jsonLd =
    isIndexableJob(job)
      ? {
          "@context": "https://schema.org/",
          "@type": "JobPosting",
          title: job.title,
          description: job.description_text,
          datePosted: job.posted_at,
          validThrough: job.valid_through,
          employmentType: job.employment_type.toUpperCase(),
          hiringOrganization: {
            "@type": "Organization",
            name: companyName,
            sameAs: job.company?.website || undefined,
          },
          jobLocationType: job.work_mode === "remote" ? "TELECOMMUTE" : undefined,
          jobLocation: job.locations.map((loc) => ({
            "@type": "Place",
            address: {
              "@type": "PostalAddress",
              addressLocality: loc.city,
              addressRegion: loc.state || undefined,
              addressCountry: loc.country || "IN",
            },
          })),
          baseSalary:
            job.salary_min !== null
              ? {
                  "@type": "MonetaryAmount",
                  currency: job.currency,
                  value: {
                    "@type": "QuantitativeValue",
                    minValue: job.salary_min,
                    maxValue: job.salary_max ?? job.salary_min,
                    unitText: job.salary_period === "year" ? "YEAR" : "MONTH",
                  },
                }
              : undefined,
        }
      : null;

  return (
    <div className="space-y-6">
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
        />
      )}

      {privatePreview && (
        <div role="note" className="rounded-xl border-2 border-[#0b1220] bg-amber-50 p-4 text-sm text-amber-950 flex items-start gap-2">
          <EyeOff className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          <p>
            <strong className="capitalize">Private preview · {job.status.replace("_", " ")}.</strong> This page is hidden
            from the public and search engines; only your company workspace and platform admins can see it.
            {job.rejection_reason ? ` Moderation note: ${job.rejection_reason}` : ""}
          </p>
        </div>
      )}
      {!privatePreview && !acceptingApplications && (
        <div role="note" className="rounded-xl border-2 border-[#0b1220] bg-slate-100 p-4 text-sm text-slate-800">
          <strong>This job is no longer accepting applications.</strong> It is kept here so applicants can review the
          original description.
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/jobs" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-[var(--accent)] transition">
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to all jobs
        </Link>
        <SaveJobButton
          jobId={job.id}
          jobTitle={job.title}
          initialSaved={seekerState.saved}
          canSave={canSave}
          loginNext={`/jobs/${job.slug}`}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start">
        <article className="surface-card p-6 sm:p-8 space-y-6">
          <header className="space-y-4 border-b border-slate-100 pb-6">
            <div className="flex items-start gap-4">
              <CompanyAvatar name={companyName} size="lg" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  {job.apply_type === "external" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 text-slate-700 px-2.5 py-0.5 text-xs font-medium">
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      Company careers ({job.source_type})
                    </span>
                  ) : isVerified ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold">
                      <BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      Verified ({job.company?.verified_methods.join(", ")})
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-full bg-slate-100 text-slate-700 px-2.5 py-0.5 text-xs font-medium">
                      Direct employer post
                    </span>
                  )}
                  {job.status !== "live" && (
                    <span className="rounded-full bg-amber-100 text-amber-900 px-2.5 py-0.5 text-xs font-semibold uppercase">
                      {job.status}
                    </span>
                  )}
                </div>

                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight leading-tight">
                  {job.title}
                </h1>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-slate-600">
                  {job.company && (
                    <Link href={`/companies/${job.company.slug}`} className="font-semibold text-slate-900 hover:text-[var(--accent)] hover:underline">
                      {companyName}
                    </Link>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-4 h-4 text-slate-400" aria-hidden="true" />
                    {job.locations.map((l) => l.city).join(", ")} · {job.work_mode}
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <Clock className="w-4 h-4 text-slate-400" aria-hidden="true" />
                    {daysAgoLabel(job.posted_at)}
                  </span>
                </div>
              </div>
            </div>
          </header>

          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl bg-slate-50 border border-slate-200/80 p-4 text-sm">
            <div>
              <dt className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">Compensation</dt>
              <dd className="font-bold text-slate-900 mt-1 tabular-nums">
                {formatSalaryDisplay(job.salary_min, job.salary_max, job.currency, job.salary_period)}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">Experience</dt>
              <dd className="font-bold text-slate-900 mt-1 tabular-nums">
                {job.experience_min}{job.experience_max ? `–${job.experience_max}` : "+"} yrs
              </dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">Notice period</dt>
              <dd className="font-bold text-slate-900 mt-1 tabular-nums">
                {job.notice_period_max_days !== null ? `≤ ${job.notice_period_max_days} days` : "Flexible"}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">Bond</dt>
              <dd className={`font-bold mt-1 capitalize ${job.bond_disclosure === "none" ? "text-emerald-700" : "text-slate-900"}`}>
                {job.bond_disclosure === "none" ? "No bond" : job.bond_disclosure}
              </dd>
            </div>
          </dl>

          <div className="job-prose" dangerouslySetInnerHTML={{ __html: safeHtml }} />

          <div className="flex flex-wrap gap-2 pt-2">
            {job.skills.map((s) => (
              <span key={s} className="rounded-lg bg-slate-100 text-slate-700 border border-slate-200/70 px-2.5 py-1 text-xs font-medium">
                {s}
              </span>
            ))}
          </div>

          <div className="pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-700" aria-hidden="true" />
              Expires {new Date(job.valid_through).toLocaleDateString("en-IN")} · Never pay any fee to apply.
            </p>
            <ReportJobDialog jobId={job.id} jobTitle={job.title} />
          </div>
        </article>

        <aside className="space-y-4 lg:sticky lg:top-24">
          {acceptingApplications || seekerState.application ? (
            <ApplyPanel
              job={job}
              userId={session.userId}
              userEmail={session.email}
              isDemoMode={session.isDemoMode}
              existingApplication={seekerState.application}
              profile={profile}
            />
          ) : (
            <div className="surface-card p-6 space-y-2">
              <p className="text-base font-bold text-slate-900">Applications closed</p>
              <p className="text-xs text-slate-600 leading-relaxed">
                This role is {job.status === "live" ? "past its validity date" : job.status.replace("_", " ")}. Browse{" "}
                <Link href="/jobs" className="font-semibold text-[var(--accent)] hover:underline">
                  live jobs
                </Link>{" "}
                or create a job alert to hear about similar roles.
              </p>
            </div>
          )}
          {job.company && !job.company.claimed && (
            <div className="ink-card !bg-[#fffbeb] p-5 text-xs text-slate-800 space-y-2">
              <p className="font-extrabold text-[#1e1b4b] text-sm">Work at {companyName}?</p>
              <p className="leading-relaxed">Claim this imported careers profile via domain verification to receive direct native applications.</p>
              <Link href="/employer/verify" className="inline-block font-extrabold text-[#312e81] hover:underline pt-0.5">
                Claim company →
              </Link>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
