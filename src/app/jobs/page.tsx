import Link from "next/link";
import { RotateCcw, Search } from "lucide-react";
import { getSessionContext } from "@/lib/auth";
import { getSeekerJobStates, searchLiveJobs } from "@/lib/repository";
import { JobCard } from "@/components/JobCard";
import { SeekerComicScene } from "@/components/CartoonMascots";

export const dynamic = "force-dynamic";

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const city = typeof sp.city === "string" ? sp.city : "";
  const work_mode = typeof sp.work_mode === "string" ? sp.work_mode : "";
  const employment_type = typeof sp.employment_type === "string" ? sp.employment_type : "";
  const source = typeof sp.source === "string" ? (sp.source as "all" | "employer" | "imported") : "all";
  const posted_within = typeof sp.posted_within === "string" ? Number.parseInt(sp.posted_within, 10) : 0;
  const expRaw = typeof sp.experience === "string" ? Number.parseInt(sp.experience, 10) : NaN;
  const experience = Number.isFinite(expRaw) && expRaw >= 0 && expRaw <= 40 ? expRaw : undefined;
  const salRaw = typeof sp.min_salary === "string" ? Number.parseFloat(sp.min_salary) : NaN;
  const min_salary_lpa = Number.isFinite(salRaw) && salRaw > 0 && salRaw <= 500 ? salRaw : undefined;
  const sort = sp.sort === "salary" ? ("salary" as const) : ("newest" as const);
  const pageRaw = typeof sp.page === "string" ? Number.parseInt(sp.page, 10) : 1;
  const page = Number.isFinite(pageRaw) && pageRaw > 0 ? Math.min(pageRaw, 500) : 1;

  const hasFilters = Boolean(
    q || city || work_mode || employment_type || source !== "all" || posted_within || experience !== undefined || min_salary_lpa || sort !== "newest"
  );

  const [result, session] = await Promise.all([
    searchLiveJobs({
      q: q || undefined,
      city: city || undefined,
      work_mode: work_mode || undefined,
      employment_type: employment_type || undefined,
      source,
      posted_within: posted_within || undefined,
      experience,
      min_salary_lpa,
      sort,
      page,
      pageSize: 20,
    }),
    getSessionContext(),
  ]);
  const jobs = result.jobs;

  const pageHref = (target: number) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && v && k !== "page") params.set(k, v);
    if (target > 1) params.set("page", String(target));
    const qs = params.toString();
    return qs ? `/jobs?${qs}` : "/jobs";
  };

  const seekerStates = await getSeekerJobStates(
    session.userId,
    jobs.map((j) => j.id)
  );
  const savedSet = new Set(seekerStates.savedJobIds);
  const canSave = session.isDemoMode || Boolean(session.userId);

  return (
    <div className="space-y-6">
      <div className="facet-seeker ink-card text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 relative overflow-hidden">
        <div aria-hidden="true" className="absolute -right-8 -top-8 w-32 h-32 rotate-45 border-2 border-white/20 pointer-events-none" />
        <div className="relative z-10 space-y-1.5">
          <span className="inline-block text-xs font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#fde047] text-[#0b1220] border-2 border-[#0b1220] shadow-[2px_2px_0_#0b1220]">
            Seeker Instance · ₹0 Forever
          </span>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">Search verified jobs</h1>
          <p className="text-sm font-medium text-sky-100 tabular-nums">
            <strong className="text-[#fde047]">{result.total}</strong> live listing{result.total === 1 ? "" : "s"}
            {result.pageCount > 1 ? ` · page ${result.page} of ${result.pageCount}` : ""} · ≤30 days old · zero scraped job boards
          </p>
        </div>
        <div className="relative z-10 flex items-center gap-3">
          {hasFilters && (
            <Link href="/jobs" className="btn-secondary !py-1.5 !px-3 text-xs">
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Clear filters
            </Link>
          )}
          <SeekerComicScene className="w-24 h-24 hidden sm:block" />
        </div>
      </div>

      <form action="/jobs" method="GET" className="surface-card p-4 sm:p-5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_220px_auto] gap-3">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" aria-hidden="true" />
            <input name="q" defaultValue={q} placeholder="Keyword, skill, or company..." className="field-input !pl-9" aria-label="Keyword" />
          </div>
          <input name="city" defaultValue={city} placeholder="City (e.g. Bangalore, Pune)" className="field-input" aria-label="City" />
          <button type="submit" className="btn-primary px-6">
            Apply filters
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 pt-1">
          <select name="work_mode" defaultValue={work_mode} className="field-input !text-xs !py-2" aria-label="Work mode">
            <option value="">Work mode: Any</option>
            <option value="remote">Remote</option>
            <option value="hybrid">Hybrid</option>
            <option value="onsite">On-site</option>
          </select>
          <select name="employment_type" defaultValue={employment_type} className="field-input !text-xs !py-2" aria-label="Employment type">
            <option value="">Type: Any</option>
            <option value="full_time">Full time</option>
            <option value="internship">Internship (paid)</option>
            <option value="contract">Contract</option>
          </select>
          <select name="source" defaultValue={source} className="field-input !text-xs !py-2" aria-label="Source">
            <option value="all">Source: All</option>
            <option value="employer">Direct employer</option>
            <option value="imported">Company ATS feed</option>
          </select>
          <select name="posted_within" defaultValue={posted_within ? String(posted_within) : ""} className="field-input !text-xs !py-2" aria-label="Posted within">
            <option value="">Age: ≤30 days</option>
            <option value="3">Last 3 days</option>
            <option value="7">Last 7 days</option>
            <option value="14">Last 14 days</option>
          </select>
          <select name="experience" defaultValue={experience !== undefined ? String(experience) : ""} className="field-input !text-xs !py-2" aria-label="Your experience">
            <option value="">My experience: Any</option>
            <option value="0">Fresher (0 yrs)</option>
            <option value="1">1 yr</option>
            <option value="2">2 yrs</option>
            <option value="3">3 yrs</option>
            <option value="5">5 yrs</option>
            <option value="8">8 yrs</option>
            <option value="12">12+ yrs</option>
          </select>
          <select name="min_salary" defaultValue={min_salary_lpa ? String(min_salary_lpa) : ""} className="field-input !text-xs !py-2" aria-label="Minimum salary">
            <option value="">Min salary: Any</option>
            <option value="3">₹3 LPA+</option>
            <option value="6">₹6 LPA+</option>
            <option value="10">₹10 LPA+</option>
            <option value="15">₹15 LPA+</option>
            <option value="25">₹25 LPA+</option>
            <option value="40">₹40 LPA+</option>
          </select>
          <select name="sort" defaultValue={sort} className="field-input !text-xs !py-2" aria-label="Sort by">
            <option value="newest">Sort: Newest</option>
            <option value="salary">Sort: Salary high → low</option>
          </select>
        </div>
      </form>

      {jobs.length === 0 ? (
        <div className="surface-card p-12 text-center space-y-3">
          <p className="text-base font-semibold text-slate-900">No live jobs match your filters</p>
          <p className="text-sm text-slate-500">Try clearing filters or another Indian city (Bangalore/Gurgaon normalize automatically).</p>
          <Link href="/jobs" className="btn-secondary mt-2">
            Reset search
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {jobs.map((job) => (
            <JobCard
              key={job.id}
              job={job}
              initialSaved={savedSet.has(job.id)}
              appliedStatus={seekerStates.applicationsByJobId[job.id]?.status ?? null}
              canSave={canSave}
            />
          ))}
          {result.pageCount > 1 && (
            <nav aria-label="Search result pages" className="flex items-center justify-between gap-3 pt-2">
              {result.page > 1 ? (
                <Link href={pageHref(result.page - 1)} className="btn-secondary" rel="prev">
                  ← Previous
                </Link>
              ) : (
                <span />
              )}
              <span className="text-sm text-slate-600 tabular-nums">
                Page {result.page} of {result.pageCount}
              </span>
              {result.page < result.pageCount ? (
                <Link href={pageHref(result.page + 1)} className="btn-secondary" rel="next">
                  Next →
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </div>
      )}
    </div>
  );
}
