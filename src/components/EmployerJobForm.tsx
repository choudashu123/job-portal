"use client";

import { useState } from "react";
import Link from "next/link";
import { ShieldAlert, CheckCircle2 } from "lucide-react";

export function EmployerJobForm({
  creditsAvailable,
  freeEligible,
  freeReason,
}: {
  creditsAvailable: number;
  freeEligible: boolean;
  freeReason?: string;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("<p>Describe role responsibilities, tech stack, and interview process.</p>");
  const [employmentType, setEmploymentType] = useState("full_time");
  const [workMode, setWorkMode] = useState("hybrid");
  const [citiesRaw, setCitiesRaw] = useState("Bengaluru");
  const [salaryMin, setSalaryMin] = useState("1200000");
  const [salaryMax, setSalaryMax] = useState("2200000");
  const [salaryPeriod, setSalaryPeriod] = useState("year");
  const [bondDisclosure, setBondDisclosure] = useState("none");
  const [skillsRaw, setSkillsRaw] = useState("TypeScript, Next.js, PostgreSQL");
  const [question1, setQuestion1] = useState("Do you have hands-on production experience with our core stack?");
  const [isFreePost, setIsFreePost] = useState(freeEligible);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<{ slug: string; status: string; risk_score: number; risk_reasons: string[] } | null>(null);

  const cityList = citiesRaw.split(",").map((c) => c.trim()).filter(Boolean);
  const creditsRequired = isFreePost ? 0 : Math.ceil(Math.max(1, cityList.length) / 3);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    const res = await fetch("/api/jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        descriptionHtml: description,
        employmentType,
        workMode,
        cities: cityList,
        currency: "INR",
        salaryMin: salaryMin ? Number.parseInt(salaryMin, 10) : null,
        salaryMax: salaryMax ? Number.parseInt(salaryMax, 10) : null,
        salaryPeriod,
        bondDisclosure,
        skills: skillsRaw.split(",").map((s) => s.trim()).filter(Boolean),
        category: "engineering",
        isFreePost,
        screeningQuestions: question1.trim()
          ? [{ id: "sq-1", prompt: question1.trim(), type: "yes_no", required: true, knockout_value: "yes" }]
          : [],
      }),
    });
    const data = await res.json();
    setSubmitting(false);
    if (!res.ok) {
      setError(data.error || "Failed to publish job.");
      return;
    }
    setCreated(data.job);
  }

  if (created) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-6 space-y-3">
        <div className="flex items-center gap-2 text-emerald-900 font-semibold">
          <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
          Job submitted — Status: <span className="uppercase">{created.status}</span> (Risk score: {created.risk_score}/100)
        </div>
        {created.risk_reasons.length > 0 && (
          <ul className="list-disc ml-5 text-sm text-emerald-900 space-y-1">
            {created.risk_reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        )}
        <div className="flex gap-3 pt-2 text-sm">
          {created.status === "live" && (
            <Link href={`/jobs/${created.slug}`} className="px-4 py-2 rounded-lg bg-[#0f4c81] text-white font-medium">
              View live listing
            </Link>
          )}
          <Link href="/employer" className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-800">
            Back to dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className={`rounded-lg border p-4 cursor-pointer ${isFreePost ? "border-[#0f4c81] bg-blue-50/50" : "border-slate-200"} ${!freeEligible ? "opacity-60" : ""}`}>
          <input
            type="radio"
            name="tier"
            disabled={!freeEligible}
            checked={isFreePost}
            onChange={() => setIsFreePost(true)}
            className="mr-2"
          />
          <span className="font-semibold text-sm">Free post (₹0)</span>
          <p className="text-xs text-slate-600 mt-1">15 days live · 1 city · First 20 applicants visible · Contacts masked</p>
          {!freeEligible && freeReason && <p className="text-xs text-amber-700 mt-1">{freeReason}</p>}
        </label>

        <label className={`rounded-lg border p-4 cursor-pointer ${!isFreePost ? "border-[#0f4c81] bg-blue-50/50" : "border-slate-200"}`}>
          <input
            type="radio"
            name="tier"
            checked={!isFreePost}
            onChange={() => setIsFreePost(false)}
            className="mr-2"
          />
          <span className="font-semibold text-sm">Paid Job Credit ({creditsAvailable} left)</span>
          <p className="text-xs text-slate-600 mt-1">
            30 days live · 1 credit per 3 cities · Unlimited applicants & visible contacts
          </p>
          <p className="text-xs font-medium text-[#0f4c81] mt-1">
            Will consume: {creditsRequired} credit{creditsRequired === 1 ? "" : "s"}
          </p>
        </label>
      </div>

      <div>
        <label htmlFor="job-title" className="block text-sm font-medium text-slate-800 mb-1">Role title</label>
        <input id="job-title" required minLength={3} value={title} onChange={(e) => setTitle(e.target.value)} className="field-input" placeholder="e.g. Senior React Engineer" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label htmlFor="job-type" className="block text-sm font-medium text-slate-800 mb-1">Employment type</label>
          <select id="job-type" value={employmentType} onChange={(e) => {
            setEmploymentType(e.target.value);
            if (e.target.value === "internship") setSalaryPeriod("stipend_month");
          }} className="field-input">
            <option value="full_time">Full time</option>
            <option value="internship">Internship (paid stipend)</option>
            <option value="contract">Contract</option>
            <option value="part_time">Part time</option>
          </select>
        </div>
        <div>
          <label htmlFor="job-mode" className="block text-sm font-medium text-slate-800 mb-1">Work mode</label>
          <select id="job-mode" value={workMode} onChange={(e) => setWorkMode(e.target.value)} className="field-input">
            <option value="hybrid">Hybrid</option>
            <option value="remote">Remote</option>
            <option value="onsite">On-site</option>
          </select>
        </div>
        <div>
          <label htmlFor="job-bond" className="block text-sm font-medium text-slate-800 mb-1">Bond / service agreement</label>
          <select id="job-bond" value={bondDisclosure} onChange={(e) => setBondDisclosure(e.target.value)} className="field-input">
            <option value="none">No bond</option>
            <option value="disclosed">Bond applies (disclosed)</option>
            <option value="unknown">Not disclosed (+risk score)</option>
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="job-cities" className="block text-sm font-medium text-slate-800 mb-1">Cities (comma separated)</label>
        <span className="block text-xs text-slate-500 mb-1">Free allows 1 city. Paid covers up to 3 cities per credit; 4–6 cities use 2 credits.</span>
        <input id="job-cities" required value={citiesRaw} onChange={(e) => setCitiesRaw(e.target.value)} className="field-input" placeholder="Bengaluru, Hyderabad, Pune" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label htmlFor="sal-min" className="block text-sm font-medium text-slate-800 mb-1">Salary / stipend min (INR)</label>
          <input id="sal-min" type="number" min={0} value={salaryMin} onChange={(e) => setSalaryMin(e.target.value)} className="field-input" />
        </div>
        <div>
          <label htmlFor="sal-max" className="block text-sm font-medium text-slate-800 mb-1">Salary / stipend max (INR)</label>
          <input id="sal-max" type="number" min={0} value={salaryMax} onChange={(e) => setSalaryMax(e.target.value)} className="field-input" />
        </div>
        <div>
          <label htmlFor="sal-period" className="block text-sm font-medium text-slate-800 mb-1">Period</label>
          <select id="sal-period" value={salaryPeriod} onChange={(e) => setSalaryPeriod(e.target.value)} className="field-input">
            <option value="year">Per year (CTC)</option>
            <option value="month">Per month</option>
            <option value="stipend_month">Monthly stipend</option>
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="job-skills" className="block text-sm font-medium text-slate-800 mb-1">Skills (comma separated)</label>
        <input id="job-skills" value={skillsRaw} onChange={(e) => setSkillsRaw(e.target.value)} className="field-input" />
      </div>

      <div>
        <label htmlFor="job-desc" className="block text-sm font-medium text-slate-800 mb-1">Job description (HTML allowed, sanitized server-side)</label>
        <textarea id="job-desc" required minLength={20} rows={5} value={description} onChange={(e) => setDescription(e.target.value)} className="field-input font-mono text-xs" />
      </div>

      <div>
        <label htmlFor="job-sq1" className="block text-sm font-medium text-slate-800 mb-1">Knockout screening question (Yes/No — cuts poor-fit volume)</label>
        <input id="job-sq1" value={question1} onChange={(e) => setQuestion1(e.target.value)} className="field-input" />
      </div>

      <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 flex items-start gap-2 text-xs text-slate-600">
        <ShieldAlert className="w-4 h-4 text-[#0f4c81] shrink-0 mt-0.5" aria-hidden="true" />
        <p>
          <strong>Automated risk gating:</strong> Verified repeat employers with risk score &lt;25 go live automatically. Mentioning registration fees, deposits, Telegram/WhatsApp-only contact, or MLM automatically holds the post for manual review.
        </p>
      </div>

      {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">{error}</p>}

      <button
        type="submit"
        disabled={submitting}
        className="px-6 py-2.5 rounded-lg bg-[#0f4c81] hover:bg-[#0b3a63] text-white font-medium text-sm disabled:opacity-60 cursor-pointer"
      >
        {submitting ? "Scoring & publishing..." : isFreePost ? "Submit free job post" : `Publish (${creditsRequired} credit${creditsRequired === 1 ? "" : "s"})`}
      </button>
    </form>
  );
}
