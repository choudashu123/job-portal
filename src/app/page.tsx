import Link from "next/link";
import { ArrowRight, BadgeCheck, Clock, MapPin, ReceiptText, Search, ShieldCheck } from "lucide-react";
import { listLiveJobs } from "@/lib/repository";
import { JobCard } from "@/components/JobCard";
import { APP_CONFIG } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const jobs = await listLiveJobs();
  const featuredCities = ["Bengaluru", "Hyderabad", "Pune", "Gurugram", "Mumbai", "Remote"];

  return (
    <div className="space-y-12">
      <section className="hero-surface rounded-3xl text-white overflow-hidden relative">
        <div className="hero-grid px-6 py-10 sm:px-12 sm:py-14 space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/20 backdrop-blur px-3 py-1 text-xs font-medium text-emerald-100">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
              India&apos;s verified hiring board
            </span>
            <span className="inline-flex items-center rounded-full bg-white/10 border border-white/15 px-2.5 py-1 text-[11px] font-mono text-blue-100">
              {APP_CONFIG.niche}
            </span>
          </div>

          <div className="space-y-3 max-w-2xl">
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.08]">
              Real jobs. Zero fees. Verified hiring.
            </h1>
            <p className="text-blue-100/90 text-base sm:text-lg leading-relaxed">
              Direct listings from proof-of-control verified employers and official ATS feeds. Seekers never pay, and stale roles expire in 30 days.
            </p>
          </div>

          <form
            action="/jobs"
            method="GET"
            className="max-w-3xl rounded-2xl bg-white p-2 shadow-xl shadow-slate-950/20 grid grid-cols-1 sm:grid-cols-[1fr_195px_auto] gap-2"
          >
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" aria-hidden="true" />
              <label htmlFor="hero-q" className="sr-only">Job title or skill</label>
              <input
                id="hero-q"
                name="q"
                placeholder="Role, skill, or company (Next.js, Go...)"
                className="w-full rounded-xl bg-transparent text-slate-900 pl-10 pr-3 py-2.5 text-sm placeholder:text-slate-400 focus:outline-none focus:bg-slate-50"
              />
            </div>

            <div className="relative flex items-center sm:border-l sm:border-slate-200 sm:pl-2">
              <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 sm:left-4 pointer-events-none" aria-hidden="true" />
              <label htmlFor="hero-city" className="sr-only">City</label>
              <select
                id="hero-city"
                name="city"
                className="w-full rounded-xl bg-transparent text-slate-900 pl-10 pr-3 py-2.5 text-sm focus:outline-none focus:bg-slate-50"
              >
                <option value="">All India cities</option>
                {featuredCities.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              className="rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold px-6 py-2.5 text-sm transition cursor-pointer shadow-sm"
            >
              Search jobs
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2 text-xs pt-1">
            <span className="text-blue-200/80 mr-1">Popular hubs:</span>
            {featuredCities.map((city) => (
              <Link
                key={city}
                href={`/jobs?city=${encodeURIComponent(city)}`}
                className="rounded-full bg-white/10 hover:bg-white/20 border border-white/15 px-3 py-1 transition font-medium"
              >
                {city}
              </Link>
            ))}
          </div>

          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6 mt-2 border-t border-white/15 text-xs">
            <div>
              <dt className="text-blue-200/80">Live roles</dt>
              <dd className="text-xl font-bold text-white tabular-nums mt-0.5">{jobs.length}</dd>
            </div>
            <div>
              <dt className="text-blue-200/80">Seeker fee</dt>
              <dd className="text-xl font-bold text-emerald-300 mt-0.5">₹0 forever</dd>
            </div>
            <div>
              <dt className="text-blue-200/80">Freshness cap</dt>
              <dd className="text-xl font-bold text-white mt-0.5">≤ 30 days</dd>
            </div>
            <div>
              <dt className="text-blue-200/80">LinkedIn scraping</dt>
              <dd className="text-xl font-bold text-white mt-0.5">None</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="surface-card p-6">
          <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200/80 flex items-center justify-center mb-3">
            <BadgeCheck className="w-5 h-5" aria-hidden="true" />
          </span>
          <h2 className="font-bold text-slate-900">Proof-of-control verified</h2>
          <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
            Gmail + public CIN or LinkedIn URLs cannot pass verification. Employers prove domain ownership via work email, DNS TXT, or meta tag.
          </p>
        </div>
        <div className="surface-card p-6">
          <span className="w-10 h-10 rounded-xl bg-blue-50 text-[#0f4c81] border border-blue-200/80 flex items-center justify-center mb-3">
            <Clock className="w-5 h-5" aria-hidden="true" />
          </span>
          <h2 className="font-bold text-slate-900">No ghost or stale listings</h2>
          <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
            Feeds auto-expire after 2 missed runs or 30 days. Every role displays posting age, source attribution, and employer response rate.
          </p>
        </div>
        <div className="surface-card p-6">
          <span className="w-10 h-10 rounded-xl bg-slate-100 text-slate-800 border border-slate-200 flex items-center justify-center mb-3">
            <ReceiptText className="w-5 h-5" aria-hidden="true" />
          </span>
          <h2 className="font-bold text-slate-900">Simple GST-ready pricing</h2>
          <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
            First post free every rolling 30 days, then ₹499 / ₹1,299 / ₹3,999 packs (+18% GST) with instant PDF invoices and knockout questions.
          </p>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Fresh live jobs</h2>
            <p className="text-sm text-slate-500 mt-0.5 tabular-nums">{jobs.length} verified roles posted in the last 30 days</p>
          </div>
          <Link href="/jobs" className="btn-secondary !py-2">
            Filter all jobs
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
        <div className="space-y-3">
          {jobs.map((job) => (
            <JobCard key={job.id} job={job} />
          ))}
        </div>
      </section>
    </div>
  );
}
