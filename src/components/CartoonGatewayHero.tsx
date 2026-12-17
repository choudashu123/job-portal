"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, MapPin, Pause, Play, Search, ShieldCheck } from "lucide-react";
import {
  EmployerComicScene,
  SeekerComicScene,
  applyClientInstance,
} from "@/components/CartoonMascots";

export function CartoonGatewayHero({
  liveJobCount,
  niche,
  featuredCities,
  supportEmail,
  grievanceEmail,
}: {
  liveJobCount: number;
  niche: string;
  featuredCities: readonly string[];
  supportEmail: string;
  grievanceEmail: string;
}) {
  const router = useRouter();
  const [motionPaused, setMotionPaused] = useState(false);
  const [pupilOffset, setPupilOffset] = useState({ x: 0, y: 0 });
  const [mobileDeck, setMobileDeck] = useState<"seeker" | "employer">("seeker");
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("");

  function handlePointerMove(e: React.PointerEvent<HTMLElement>) {
    if (motionPaused) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width - 0.5) * 3.6;
    const y = ((e.clientY - rect.top) / rect.height - 0.5) * 2.8;
    setPupilOffset({ x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) });
  }

  function enterSeeker(href = "/jobs") {
    applyClientInstance("seeker");
    router.push(href);
  }

  function enterEmployer(href = "/employer") {
    applyClientInstance("employer");
    router.push(href);
  }

  function submitSeekerSearch(e: React.FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (city.trim()) params.set("city", city.trim());
    const qs = params.toString();
    enterSeeker(qs ? `/jobs?${qs}` : "/jobs");
  }

  const isMobileSeeker = mobileDeck === "seeker";

  return (
    <section
      data-motion-paused={motionPaused ? "true" : "false"}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setPupilOffset({ x: 0, y: 0 })}
      className="duel-arena-bg flex-1 w-full min-h-0 flex flex-col justify-between relative overflow-hidden"
    >
      {/* Arcade Starburst & Diagonal Energy Rays Backdrop */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1200 760"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full pointer-events-none burst-pulse opacity-85"
      >
        <g transform="translate(600 370)">
          <polygon points="0,-360 22,-90 120,-330 46,-72 250,-260 66,-44 370,-140 76,-14 420,10 74,20 350,150 56,50 250,270 30,72 110,350 2,84 -100,350 -28,74 -250,270 -56,50 -360,150 -74,20 -420,10 -76,-14 -370,-140 -66,-44 -250,-260 -46,-72 -120,-330 -22,-90" fill="#FDE047" fillOpacity="0.22" />
          <polygon points="0,-280 18,-68 180,-210 38,-48 310,-90 46,-12 320,85 38,24 220,230 18,48 40,280 -10,56 -160,240 -34,42 -310,120 -48,14 -310,-80 -44,-22 -180,-210 -18,-68" fill="#EC4899" fillOpacity="0.28" />
          <polygon points="0,-240 12,-54 140,-180 28,-38 260,-50 32,-8 250,90 26,18 160,190 10,38 0,230 -12,42 -140,190 -26,28 -250,90 -32,8 -260,-50 -28,-38 -140,-180 -12,-54" fill="#38BDF8" fillOpacity="0.3" />
          <line x1="120" y1="-420" x2="-120" y2="420" stroke="#FFFFFF" strokeWidth="6" strokeOpacity="0.85" />
          <line x1="120" y1="-420" x2="-120" y2="420" stroke="#38BDF8" strokeWidth="18" strokeOpacity="0.35" />
        </g>
      </svg>

      {/* Compact Top Arena Bar */}
      <div className="relative z-10 w-full max-w-6xl mx-auto px-3 sm:px-6 pt-2.5 sm:pt-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center text-[11px] sm:text-xs font-black uppercase tracking-wider px-2.5 sm:px-3 py-1 rounded-full bg-[#fde047] text-[#0b1220] border-2 border-[#0b1220] shadow-[2px_2px_0_#0b1220]">
            Pick Your Side · Zero Fake Fees
          </span>
          <span className="hidden sm:inline-flex items-center rounded-full bg-[#0b1220]/75 text-white border border-white/25 backdrop-blur px-2.5 py-1 text-xs font-mono font-bold">
            {niche}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setMotionPaused((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white/95 border-2 border-[#0b1220] px-2.5 sm:px-3 py-1 text-xs font-extrabold text-[#0b1220] shadow-[2px_2px_0_#0b1220] hover:bg-[#fde047] cursor-pointer"
        >
          {motionPaused ? (
            <>
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Play motion</span>
              <span className="sm:hidden">Play</span>
            </>
          ) : (
            <>
              <Pause className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Pause motion</span>
              <span className="sm:hidden">Pause</span>
            </>
          )}
        </button>
      </div>

      {/* MOBILE (<768px): FANNED VS DECK + FOCUSED ACTION CARD INSIDE 100dvh */}
      <div className="md:hidden relative z-10 flex-1 w-full max-w-md mx-auto px-3 py-2 flex flex-col justify-evenly gap-2.5 min-h-0">
        {/* Fanned Overlapping Playing Cards */}
        <div className="relative flex items-center justify-center h-[230px] sm:h-[250px] px-1">
          {/* Left Fanned Seeker Card */}
          <button
            type="button"
            aria-pressed={isMobileSeeker}
            aria-label="Select Seeker card — looking for a job"
            onClick={() => setMobileDeck("seeker")}
            className={`w-[54%] h-[206px] sm:h-[224px] -mr-5 rounded-[1.35rem] p-1.5 text-left text-white facet-seeker border-[3px] transition-all duration-300 ease-[var(--spring-ease)] cursor-pointer relative flex flex-col justify-between ${
              isMobileSeeker
                ? "z-20 -rotate-[2deg] scale-[1.04] -translate-y-1.5 border-[#fde047] shadow-[0_0_0_2px_#0b1220,6px_6px_0_#0b1220]"
                : "z-10 -rotate-[8deg] scale-[0.93] translate-y-2 border-[#0b1220] opacity-90 shadow-[4px_4px_0_#0b1220]"
            }`}
          >
            <div className="flex-1 rounded-[1rem] border border-white/55 p-2.5 flex flex-col justify-between overflow-hidden">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-[#fde047] text-[#0b1220] border border-[#0b1220]">
                  Seeker
                </span>
                <span className="text-[10px] font-bold text-sky-100 tabular-nums">{liveJobCount} roles</span>
              </div>
              <div className="flex justify-center my-0.5">
                <SeekerComicScene pupilOffset={pupilOffset} className="w-24 h-24" />
              </div>
              <div>
                <p className="text-sm font-black leading-tight">Looking for a job</p>
                <p className="text-[11px] font-semibold text-sky-100">₹0 forever · Verified</p>
              </div>
            </div>
          </button>

          {/* Center VS Collision Medallion */}
          <div
            aria-hidden="true"
            className="z-30 shrink-0 w-12 h-12 rounded-xl -rotate-6 bg-white border-[3px] border-[#0b1220] shadow-[4px_4px_0_#0b1220] flex items-center justify-center pointer-events-none"
          >
            <span className="text-lg font-black italic tracking-tighter bg-gradient-to-br from-[#1d4ed8] via-[#7c3aed] to-[#db2777] bg-clip-text text-transparent">
              VS
            </span>
          </div>

          {/* Right Fanned Employer Card */}
          <button
            type="button"
            aria-pressed={!isMobileSeeker}
            aria-label="Select Employer card — hiring talent"
            onClick={() => setMobileDeck("employer")}
            className={`w-[54%] h-[206px] sm:h-[224px] -ml-5 rounded-[1.35rem] p-1.5 text-left text-white facet-employer border-[3px] transition-all duration-300 ease-[var(--spring-ease)] cursor-pointer relative flex flex-col justify-between ${
              !isMobileSeeker
                ? "z-20 rotate-[2deg] scale-[1.04] -translate-y-1.5 border-[#fde047] shadow-[0_0_0_2px_#0b1220,6px_6px_0_#0b1220]"
                : "z-10 rotate-[8deg] scale-[0.93] translate-y-2 border-[#0b1220] opacity-90 shadow-[4px_4px_0_#0b1220]"
            }`}
          >
            <div className="flex-1 rounded-[1rem] border border-white/55 p-2.5 flex flex-col justify-between overflow-hidden">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-[#fde047] text-[#0b1220] border border-[#0b1220]">
                  Employer
                </span>
                <span className="text-[10px] font-bold text-pink-100">1st Free</span>
              </div>
              <div className="flex justify-center my-0.5">
                <EmployerComicScene pupilOffset={pupilOffset} className="w-24 h-24" />
              </div>
              <div>
                <p className="text-sm font-black leading-tight">Hiring talent</p>
                <p className="text-[11px] font-semibold text-pink-100">₹499+GST · DNS OK</p>
              </div>
            </div>
          </button>
        </div>

        {/* Active Card Action Panel */}
        <div
          className={`rounded-2xl border-[3px] border-[#0b1220] shadow-[5px_5px_0_#0b1220] p-3.5 text-white space-y-2.5 ${
            isMobileSeeker ? "facet-seeker" : "facet-employer"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#fde047] text-[#0b1220] border border-[#0b1220]">
              {isMobileSeeker ? "Seeker Selected · ₹0 Forever" : "Employer Selected · 1st Post Free"}
            </span>
            <button
              type="button"
              onClick={() => setMobileDeck(isMobileSeeker ? "employer" : "seeker")}
              className="text-xs font-bold underline underline-offset-2 text-white/95 cursor-pointer"
            >
              {isMobileSeeker ? "Flip to Employer" : "Flip to Seeker"}
            </button>
          </div>

          {isMobileSeeker ? (
            <>
              <p className="text-xs font-medium text-sky-100 leading-snug">
                Verified India employers &amp; official ATS feeds. Status-tracked applications capped at ≤30 days.
              </p>
              <form
                onSubmit={submitSeekerSearch}
                className="bg-white rounded-xl p-1 border-2 border-[#0b1220] grid grid-cols-[1fr_auto] gap-1"
              >
                <div className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 pointer-events-none" aria-hidden="true" />
                  <label htmlFor="mobile-gateway-q" className="sr-only">
                    Job title or skill
                  </label>
                  <input
                    id="mobile-gateway-q"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search Next.js, Go, Bengaluru..."
                    className="w-full rounded-lg bg-slate-100 pl-8 pr-2 py-1.5 text-xs text-[#0b1220] placeholder:text-slate-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-[#0b1220] text-[#38bdf8] font-black px-3 py-1.5 text-xs cursor-pointer"
                >
                  Find
                </button>
              </form>
              <button
                type="button"
                onClick={() => enterSeeker("/jobs")}
                className="btn-primary w-full !bg-[#fde047] !text-[#0b1220] !justify-between !py-2.5 text-sm"
              >
                <span>Enter Seeker Space</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </>
          ) : (
            <>
              <p className="text-xs font-medium text-pink-100 leading-snug">
                Proof-of-control domain badge, 3–5 knockout screening Qs, and instant GST PDF invoices.
              </p>
              <div className="bg-white rounded-xl px-2.5 py-1.5 border-2 border-[#0b1220] flex flex-wrap items-center justify-between gap-1 text-[11px] font-extrabold text-[#0b1220]">
                <span className="px-2 py-0.5 rounded bg-[#fce7f3] border border-[#0b1220]">1st Free</span>
                <span className="px-2 py-0.5 rounded bg-[#fef9c3] border border-[#0b1220]">Knockout Qs</span>
                <span className="px-2 py-0.5 rounded bg-[#dbeafe] border border-[#0b1220]">18% GST PDF</span>
              </div>
              <button
                type="button"
                onClick={() => enterEmployer("/employer")}
                className="btn-primary w-full !bg-[#fde047] !text-[#0b1220] !justify-between !py-2.5 text-sm"
              >
                <span>Enter Employer Console</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* TABLET & DESKTOP (>=768px): SIDE-BY-SIDE TILTED VS CARDS INSIDE 100dvh */}
      <div className="hidden md:grid relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 lg:px-6 py-3 lg:py-4 grid-cols-[1fr_auto_1fr] items-center gap-2 lg:gap-3 min-h-0">
        {/* LEFT TILTED CARD: SEEKER (Blue / Cyan) */}
        <article className="h-[min(100%,640px)] flex flex-col facet-seeker text-white rounded-[1.75rem] border-[3px] border-[#0b1220] shadow-[8px_8px_0_#0b1220] p-2 lg:p-3 -rotate-[1.8deg] lg:-rotate-[2.2deg] hover:rotate-0 hover:scale-[1.02] hover:-translate-y-1.5 focus-within:rotate-0 focus-within:scale-[1.02] transition-all duration-300 ease-[var(--spring-ease)]">
          <div className="flex-1 rounded-[1.25rem] border-2 border-white/55 p-3.5 lg:p-5 flex flex-col justify-between gap-2.5 lg:gap-3 relative overflow-hidden">
            <div aria-hidden="true" className="absolute -right-10 -top-10 w-36 h-36 rotate-45 border-2 border-white/20 pointer-events-none" />
            <div aria-hidden="true" className="absolute -left-10 -bottom-10 w-36 h-36 rotate-45 border-2 border-white/20 pointer-events-none" />

            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] lg:text-xs font-black uppercase tracking-wider px-2.5 py-1 rounded-lg bg-[#fde047] text-[#0b1220] border-2 border-[#0b1220] shadow-[2px_2px_0_#0b1220]">
                For Seekers · ₹0 Forever
              </span>
              <span className="text-xs font-black px-2.5 py-1 rounded-full bg-[#0b1220]/85 text-[#7dd3fc] border border-white/25 tabular-nums">
                {liveJobCount} live roles
              </span>
            </div>

            <div className="relative z-10 flex flex-col lg:grid lg:grid-cols-[1.05fr_0.95fr] gap-2.5 lg:gap-3 items-center my-auto">
              <div className="space-y-2 lg:space-y-2.5 text-center lg:text-left">
                <div className="comic-bubble rounded-xl px-3 py-1.5 lg:py-2 text-xs font-extrabold inline-block">
                  &ldquo;Real ₹ pay upfront. Zero scam fees!&rdquo;
                </div>
                <h1 className="text-xl lg:text-3xl font-black tracking-tight text-white leading-[1.08] drop-shadow-[0_2px_0_rgba(11,18,32,0.5)]">
                  I&apos;m looking for a job
                </h1>
                <p className="text-xs lg:text-sm font-medium text-sky-100 leading-snug">
                  Verified employers &amp; official ATS feeds. Status-tracked apps capped at ≤30 days.
                </p>
                <div className="hidden lg:flex flex-wrap gap-1.5 pt-0.5">
                  {featuredCities.slice(0, 3).map((hub) => (
                    <button
                      key={hub}
                      type="button"
                      onClick={() => enterSeeker(`/jobs?city=${encodeURIComponent(hub)}`)}
                      className="rounded-lg bg-white/15 hover:bg-white/30 border border-white/35 px-2.5 py-1 text-xs font-bold text-white cursor-pointer transition"
                    >
                      {hub}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-center">
                <SeekerComicScene pupilOffset={pupilOffset} className="w-28 h-28 lg:w-48 lg:h-48" />
              </div>
            </div>

            <div className="relative z-10 space-y-2 pt-1">
              <form
                onSubmit={submitSeekerSearch}
                className="bg-white rounded-xl p-1.5 border-2 border-[#0b1220] shadow-[3px_3px_0_#0b1220] grid grid-cols-[1fr_auto] lg:grid-cols-[1fr_115px_auto] gap-1.5"
              >
                <div className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 pointer-events-none" aria-hidden="true" />
                  <label htmlFor="gateway-q" className="sr-only">
                    Job title or skill
                  </label>
                  <input
                    id="gateway-q"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Next.js, Go, Intern..."
                    className="w-full rounded-lg bg-slate-100 pl-8 pr-2.5 py-1.5 text-xs lg:text-sm text-[#0b1220] placeholder:text-slate-500 focus:outline-none focus:bg-white"
                  />
                </div>

                <div className="hidden lg:flex relative items-center">
                  <MapPin className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 pointer-events-none" aria-hidden="true" />
                  <label htmlFor="gateway-city" className="sr-only">
                    City
                  </label>
                  <select
                    id="gateway-city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-lg bg-slate-100 pl-8 pr-2 py-1.5 text-sm text-[#0b1220] focus:outline-none"
                  >
                    <option value="">All India</option>
                    {featuredCities.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  className="rounded-lg bg-[#0b1220] text-[#38bdf8] hover:bg-slate-900 font-black px-3.5 py-1.5 text-xs lg:text-sm cursor-pointer transition"
                >
                  Find
                </button>
              </form>

              <button
                type="button"
                onClick={() => enterSeeker("/jobs")}
                className="btn-primary w-full !bg-[#fde047] !text-[#0b1220] !justify-between !py-2.5 lg:!py-3 !text-sm lg:!text-base"
              >
                <span>Enter Seeker Space</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </article>

        {/* CENTER ARCADE VS MEDALLION */}
        <div className="flex flex-col items-center justify-center z-20 -mx-1 lg:-mx-2" aria-hidden="true">
          <div className="w-14 h-14 lg:w-20 lg:h-20 rounded-2xl rotate-[-8deg] bg-[#ffffff] border-[3px] border-[#0b1220] shadow-[5px_5px_0_#0b1220] flex flex-col items-center justify-center select-none">
            <span className="text-xl lg:text-3xl font-black italic tracking-tighter leading-none bg-gradient-to-br from-[#1d4ed8] via-[#7c3aed] to-[#db2777] bg-clip-text text-transparent">
              VS
            </span>
          </div>
          <span className="mt-1.5 text-[10px] lg:text-[11px] font-black uppercase tracking-wider px-2 lg:px-2.5 py-0.5 rounded-full bg-[#0b1220] text-[#fde047] border border-white/30 shadow-sm whitespace-nowrap">
            Choose Mode
          </span>
        </div>

        {/* RIGHT TILTED CARD: EMPLOYER (Magenta / Coral) */}
        <article className="h-[min(100%,640px)] flex flex-col facet-employer text-white rounded-[1.75rem] border-[3px] border-[#0b1220] shadow-[8px_8px_0_#0b1220] p-2 lg:p-3 rotate-[1.8deg] lg:rotate-[2.2deg] hover:rotate-0 hover:scale-[1.02] hover:-translate-y-1.5 focus-within:rotate-0 focus-within:scale-[1.02] transition-all duration-300 ease-[var(--spring-ease)]">
          <div className="flex-1 rounded-[1.25rem] border-2 border-white/55 p-3.5 lg:p-5 flex flex-col justify-between gap-2.5 lg:gap-3 relative overflow-hidden">
            <div aria-hidden="true" className="absolute -left-10 -top-10 w-36 h-36 rotate-45 border-2 border-white/20 pointer-events-none" />
            <div aria-hidden="true" className="absolute -right-10 -bottom-10 w-36 h-36 rotate-45 border-2 border-white/20 pointer-events-none" />

            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] lg:text-xs font-black uppercase tracking-wider px-2.5 py-1 rounded-lg bg-[#fde047] text-[#0b1220] border-2 border-[#0b1220] shadow-[2px_2px_0_#0b1220]">
                For Employers · 1st Post Free
              </span>
              <span className="text-xs font-black px-2.5 py-1 rounded-full bg-[#0b1220]/85 text-[#fbcfe8] border border-white/25">
                ₹499+GST Packs
              </span>
            </div>

            <div className="relative z-10 flex flex-col lg:grid lg:grid-cols-[1.05fr_0.95fr] gap-2.5 lg:gap-3 items-center my-auto">
              <div className="space-y-2 lg:space-y-2.5 text-center lg:text-left">
                <div className="comic-bubble rounded-xl px-3 py-1.5 lg:py-2 text-xs font-extrabold inline-block">
                  &ldquo;Verify domain once. Cut 90% spam!&rdquo;
                </div>
                <h2 className="text-xl lg:text-3xl font-black tracking-tight text-white leading-[1.08] drop-shadow-[0_2px_0_rgba(11,18,32,0.5)]">
                  I&apos;m hiring talent
                </h2>
                <p className="text-xs lg:text-sm font-medium text-pink-100 leading-snug">
                  Proof-of-control trust badge, knockout screening Qs, and instant GST PDF tax invoices.
                </p>
              </div>

              <div className="flex justify-center">
                <EmployerComicScene pupilOffset={pupilOffset} className="w-28 h-28 lg:w-48 lg:h-48" />
              </div>
            </div>

            <div className="relative z-10 space-y-2 pt-1">
              <div className="bg-white rounded-xl px-2.5 lg:px-3 py-2 border-2 border-[#0b1220] shadow-[3px_3px_0_#0b1220] flex flex-wrap items-center justify-between gap-1 text-[11px] lg:text-xs font-extrabold text-[#0b1220]">
                <span className="px-2 py-0.5 rounded-md bg-[#fce7f3] border border-[#0b1220]">1st free (30d)</span>
                <span className="px-2 py-0.5 rounded-md bg-[#fef9c3] border border-[#0b1220]">Knockout Qs</span>
                <span className="px-2 py-0.5 rounded-md bg-[#dbeafe] border border-[#0b1220]">18% GST PDF</span>
              </div>

              <button
                type="button"
                onClick={() => enterEmployer("/employer")}
                className="btn-primary w-full !bg-[#fde047] !text-[#0b1220] !justify-between !py-2.5 lg:!py-3 !text-sm lg:!text-base"
              >
                <span>Enter Employer Console</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </article>
      </div>

      {/* Compact In-Viewport Legal & Contact Strip */}
      <div className="relative z-10 bg-[#0b1220]/90 backdrop-blur border-t-2 border-[#0b1220] text-slate-200 px-3 sm:px-6 py-2 text-xs">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5 font-semibold text-white">
            <ShieldCheck className="w-3.5 h-3.5 text-[#38bdf8]" aria-hidden="true" />
            <span className="hidden sm:inline">DPDP Act 2023 Ready · Zero scraped job boards</span>
            <span className="sm:hidden">DPDP Ready · Verified Only</span>
          </span>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-300">
            <Link href="/scam-report" className="hover:text-[#fde047] underline underline-offset-2">Report scam</Link>
            <Link href="/privacy" className="hover:text-[#fde047] underline underline-offset-2">Privacy</Link>
            <Link href="/terms" className="hover:text-[#fde047] underline underline-offset-2">Terms</Link>
            <span className="hidden md:inline font-mono text-[11px] text-slate-400">
              {supportEmail} · {grievanceEmail}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
