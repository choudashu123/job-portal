import Link from "next/link";
import { ArrowUpRight, BadgeCheck, Clock, ExternalLink, MapPin, Shield, Zap } from "lucide-react";
import { daysAgoLabel, formatSalaryDisplay } from "@/lib/normalize";
import { CompanyAvatar } from "@/components/CompanyAvatar";
import type { JobRecord } from "@/lib/types";

export function JobCard({ job }: { job: JobRecord }) {
  const isVerified = job.company?.verification_status === "verified";
  const isExternal = job.apply_type === "external";
  const isFeatured = Boolean(job.featured_until && new Date(job.featured_until).getTime() > Date.now());
  const companyName = job.company?.name || "Employer";

  return (
    <article
      className={`surface-card-interactive p-5 sm:p-6 relative ${
        isFeatured ? "!border-[#0f4c81]/35 ring-1 ring-[#0f4c81]/10" : ""
      }`}
    >
      <div className="flex items-start gap-4">
        <CompanyAvatar name={companyName} />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                {isFeatured && (
                  <span className="inline-flex items-center rounded-full bg-blue-50 text-[#0f4c81] border border-blue-200/80 px-2 py-0.5 text-[11px] font-semibold">
                    Featured
                  </span>
                )}
                {job.is_urgent && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200/80 px-2 py-0.5 text-[11px] font-semibold">
                    <Zap className="w-3 h-3" aria-hidden="true" />
                    Urgent
                  </span>
                )}
                {isExternal ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 text-[11px] font-medium">
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    ATS · {job.source_type}
                  </span>
                ) : isVerified ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/80 px-2 py-0.5 text-[11px] font-semibold">
                    <BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    Verified
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-600 px-2 py-0.5 text-[11px] font-medium">
                    <Shield className="w-3 h-3" aria-hidden="true" />
                    Direct
                  </span>
                )}
              </div>

              <h3 className="text-[17px] font-bold text-slate-900 leading-snug tracking-tight">
                <Link href={`/jobs/${job.slug}`} className="hover:text-[#0f4c81] transition-colors">
                  {job.title}
                </Link>
              </h3>

              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
                {job.company ? (
                  <Link href={`/companies/${job.company.slug}`} className="font-medium text-slate-800 hover:text-[#0f4c81] hover:underline">
                    {companyName}
                  </Link>
                ) : (
                  <span className="font-medium text-slate-800">{companyName}</span>
                )}
                <span aria-hidden="true" className="text-slate-300">•</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  {job.locations.map((l) => l.city).join(", ")}
                  <span className="capitalize text-slate-400">({job.work_mode})</span>
                </span>
                <span aria-hidden="true" className="text-slate-300 hidden sm:inline">•</span>
                <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                  <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  {daysAgoLabel(job.posted_at)}
                </span>
              </div>
            </div>

            <div className="text-left sm:text-right shrink-0">
              <p className="inline-block rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-1 font-bold text-slate-900 text-sm tabular-nums">
                {formatSalaryDisplay(job.salary_min, job.salary_max, job.currency, job.salary_period)}
              </p>
              <p className="text-xs text-slate-500 mt-1.5 capitalize tabular-nums">
                {job.employment_type.replace("_", " ")} · {job.experience_min}
                {job.experience_max ? `–${job.experience_max}` : "+"} yrs
              </p>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {job.skills.slice(0, 5).map((skill) => (
                <span
                  key={skill}
                  className="rounded-md bg-slate-100/90 text-slate-700 px-2 py-0.5 text-xs font-medium"
                >
                  {skill}
                </span>
              ))}
              {job.bond_disclosure === "none" && (
                <span className="rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/70 px-2 py-0.5 text-xs font-medium">
                  No bond
                </span>
              )}
            </div>

            <div className="flex items-center gap-3 text-xs">
              {job.company?.reply_rate_pct !== null && job.company?.reply_rate_pct !== undefined && (
                <span className="text-slate-500 tabular-nums">
                  Reply rate <strong className="text-emerald-700 font-semibold">{job.company.reply_rate_pct}%</strong>
                </span>
              )}
              <Link
                href={`/jobs/${job.slug}`}
                className="inline-flex items-center gap-0.5 font-semibold text-[#0f4c81] hover:text-[#0a3860]"
              >
                {isExternal ? "View role" : "Apply free"}
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
