import Link from "next/link";
import { ArrowUpRight, BadgeCheck, CheckCircle2, Clock, ExternalLink, MapPin, Shield, Zap } from "lucide-react";
import { daysAgoLabel, formatSalaryDisplay } from "@/lib/normalize";
import { CompanyAvatar } from "@/components/CompanyAvatar";
import { SaveJobButton } from "@/components/SaveJobButton";
import type { ApplicationStatus, JobRecord } from "@/lib/types";

export function JobCard({
  job,
  initialSaved = false,
  appliedStatus = null,
  canSave = false,
}: {
  job: JobRecord;
  initialSaved?: boolean;
  appliedStatus?: ApplicationStatus | null;
  canSave?: boolean;
}) {
  const isVerified = job.company?.verification_status === "verified";
  const isExternal = job.apply_type === "external";
  const isFeatured = Boolean(job.featured_until && new Date(job.featured_until).getTime() > Date.now());
  const companyName = job.company?.name || "Employer";

  return (
    <article
      className={`surface-card-interactive overflow-hidden relative ${
        isFeatured ? "!bg-[#fffdf2]" : ""
      }`}
    >
      <div
        aria-hidden="true"
        className={`h-1.5 w-full border-b-2 border-[#0b1220] ${
          isFeatured
            ? "bg-gradient-to-r from-[#fde047] via-[#ec4899] to-[#38bdf8]"
            : isExternal
            ? "bg-gradient-to-r from-[#1d4ed8] to-[#38bdf8]"
            : "bg-gradient-to-r from-[#0284c7] to-[#38bdf8]"
        }`}
      />
      <div className="p-5 sm:p-6 flex items-start gap-4">
        <CompanyAvatar name={companyName} />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                {isFeatured && (
                  <span className="inline-flex items-center rounded-md bg-[#fde047] text-[#0b1220] border border-[#0b1220] px-2 py-0.5 text-[11px] font-black uppercase tracking-wide shadow-[1.5px_1.5px_0_#0b1220]">
                    Featured
                  </span>
                )}
                {job.is_urgent && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#ec4899] text-white border border-[#0b1220] px-2 py-0.5 text-[11px] font-black uppercase tracking-wide shadow-[1.5px_1.5px_0_#0b1220]">
                    <Zap className="w-3 h-3" aria-hidden="true" />
                    Urgent
                  </span>
                )}
                {isExternal ? (
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#dbeafe] text-[#1e3a8a] border border-[#0b1220] px-2 py-0.5 text-[11px] font-extrabold">
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    ATS · {job.source_type}
                  </span>
                ) : isVerified ? (
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#bae6fd] text-[#0c4a6e] border border-[#0b1220] px-2 py-0.5 text-[11px] font-black">
                    <BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    Verified
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 text-[#0b1220] border border-[#0b1220] px-2 py-0.5 text-[11px] font-bold">
                    <Shield className="w-3 h-3" aria-hidden="true" />
                    Direct
                  </span>
                )}
                {appliedStatus && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 text-emerald-900 border border-[#0b1220] px-2 py-0.5 text-[11px] font-extrabold capitalize">
                    <CheckCircle2 className="w-3 h-3 text-emerald-700" aria-hidden="true" />
                    {`Applied · ${appliedStatus}`}
                  </span>
                )}
              </div>

              <h3 className="text-[17px] font-black text-[#0b1220] leading-snug tracking-tight">
                <Link href={`/jobs/${job.slug}`} className="hover:text-[var(--accent)] transition-colors">
                  {job.title}
                </Link>
              </h3>

              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-700">
                {job.company ? (
                  <Link href={`/companies/${job.company.slug}`} className="font-bold text-[#0b1220] hover:text-[var(--accent)] hover:underline">
                    {companyName}
                  </Link>
                ) : (
                  <span className="font-bold text-[#0b1220]">{companyName}</span>
                )}
                <span aria-hidden="true" className="text-slate-400">•</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                  {job.locations.map((l) => l.city).join(", ")}
                  <span className="capitalize text-slate-500">({job.work_mode})</span>
                </span>
                <span aria-hidden="true" className="text-slate-400 hidden sm:inline">•</span>
                <span className="inline-flex items-center gap-1 text-xs text-slate-600">
                  <Clock className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                  {daysAgoLabel(job.posted_at)}
                </span>
              </div>
            </div>

            <div className="text-left sm:text-right shrink-0">
              <p className="inline-block rounded-lg bg-[var(--accent-soft)] border-2 border-[#0b1220] px-2.5 py-1 font-black text-[#0b1220] text-sm tabular-nums shadow-[2px_2px_0_#0b1220]">
                {formatSalaryDisplay(job.salary_min, job.salary_max, job.currency, job.salary_period)}
              </p>
              <p className="text-xs text-slate-600 mt-1.5 capitalize tabular-nums font-semibold">
                {job.employment_type.replace("_", " ")} · {job.experience_min}
                {job.experience_max ? `–${job.experience_max}` : "+"} yrs
              </p>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {job.skills.slice(0, 5).map((skill) => (
                <span
                  key={skill}
                  className="rounded-md bg-slate-100 text-[#0b1220] border border-slate-300 px-2 py-0.5 text-xs font-bold"
                >
                  {skill}
                </span>
              ))}
              {job.bond_disclosure === "none" && (
                <span className="rounded-md bg-[#dcfce7] text-[#064e3b] border border-[#0b1220] px-2 py-0.5 text-xs font-extrabold">
                  No bond
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5 text-xs">
              {job.company?.reply_rate_pct !== null && job.company?.reply_rate_pct !== undefined && (
                <span className="text-slate-600 tabular-nums hidden sm:inline">
                  Reply rate <strong className="text-emerald-700 font-extrabold">{job.company.reply_rate_pct}%</strong>
                </span>
              )}
              <SaveJobButton
                jobId={job.id}
                jobTitle={job.title}
                initialSaved={initialSaved}
                canSave={canSave}
                loginNext={`/jobs/${job.slug}`}
              />
              <Link
                href={`/jobs/${job.slug}`}
                className="inline-flex items-center gap-0.5 font-black text-[var(--accent)] hover:text-[var(--accent-hover)]"
              >
                {appliedStatus ? "View status" : isExternal ? "View role" : "Apply free"}
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
