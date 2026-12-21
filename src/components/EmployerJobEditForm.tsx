"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Plus, Save, Trash2 } from "lucide-react";
import type { JobRecord, ScreeningQuestion } from "@/lib/types";

type QuestionDraft = ScreeningQuestion;

const toList = (raw: string) =>
  raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
const toIntOrNull = (raw: string) => (raw.trim() === "" ? null : Number.parseInt(raw, 10));

export function EmployerJobEditForm({ job }: { job: JobRecord }) {
  const router = useRouter();
  const [title, setTitle] = useState(job.title);
  const [description, setDescription] = useState(job.description_html);
  const [employmentType, setEmploymentType] = useState<string>(job.employment_type);
  const [workMode, setWorkMode] = useState<string>(job.work_mode);
  const [cities, setCities] = useState(job.locations.map((l) => l.city).join(", "));
  const [salaryMin, setSalaryMin] = useState(job.salary_min === null ? "" : String(job.salary_min));
  const [salaryMax, setSalaryMax] = useState(job.salary_max === null ? "" : String(job.salary_max));
  const [salaryPeriod, setSalaryPeriod] = useState<string>(job.salary_period);
  const [expMin, setExpMin] = useState(String(job.experience_min));
  const [expMax, setExpMax] = useState(job.experience_max === null ? "" : String(job.experience_max));
  const [noticeMax, setNoticeMax] = useState(job.notice_period_max_days === null ? "" : String(job.notice_period_max_days));
  const [bond, setBond] = useState<string>(job.bond_disclosure);
  const [bondDetails, setBondDetails] = useState(job.bond_details ?? "");
  const [skills, setSkills] = useState(job.skills.join(", "));
  const [category, setCategory] = useState(job.category || "engineering");
  const [questions, setQuestions] = useState<QuestionDraft[]>(job.screening_questions ?? []);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const originalCities = job.locations.map((l) => l.city.toLowerCase()).sort().join("|");
  const newCities = toList(cities).map((c) => c.toLowerCase()).sort().join("|");
  const majorChange =
    title.trim().toLowerCase() !== job.title.trim().toLowerCase() || originalCities !== newCities;
  const willReReview = majorChange && (job.status === "live" || job.status === "paused");

  function updateQuestion(i: number, patch: Partial<QuestionDraft>) {
    setQuestions((qs) => qs.map((q, idx) => (idx === i ? { ...q, ...patch } : q)));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    const res = await fetch(`/api/employer/jobs/${encodeURIComponent(job.id)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        descriptionHtml: description,
        employmentType,
        workMode,
        cities: toList(cities),
        salaryMin: toIntOrNull(salaryMin),
        salaryMax: toIntOrNull(salaryMax),
        salaryPeriod,
        experienceMin: Number.parseInt(expMin, 10) || 0,
        experienceMax: toIntOrNull(expMax),
        noticePeriodMaxDays: toIntOrNull(noticeMax),
        bondDisclosure: bond,
        bondDetails: bondDetails || null,
        skills: toList(skills),
        category,
        screeningQuestions: questions
          .filter((q) => q.prompt.trim())
          .map((q) => ({
            ...q,
            prompt: q.prompt.trim(),
            knockout_value: q.type === "yes_no" && q.knockout_value ? q.knockout_value : undefined,
          })),
      }),
    }).catch(() => null);
    const data = (await res?.json().catch(() => ({}))) as { error?: string; job?: JobRecord; requiresReview?: boolean } | undefined;
    setSaving(false);
    if (!res?.ok || !data?.job) {
      setMessage({ ok: false, text: data?.error || "Could not save changes." });
      return;
    }
    const status = data.job.status;
    setMessage({
      ok: true,
      text:
        status === "flagged"
          ? "Saved, but the automated risk check put this job on hold for admin review."
          : data.requiresReview
            ? "Saved. Title/location changed, so the job is back in moderation review."
            : "Changes saved. Existing applicants keep their frozen JD snapshot.",
    });
    router.refresh();
  }

  return (
    <form onSubmit={save} className="surface-card p-6 space-y-5">
      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={`text-sm rounded-xl border p-3.5 font-medium ${
            message.ok ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          {message.text}{" "}
          {message.ok && (
            <Link href="/employer" className="font-bold underline">
              Back to console
            </Link>
          )}
        </p>
      )}

      {willReReview && (
        <p className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          Changing the title or locations sends this live job back to moderation until approved.
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <L label="Job title *" id="ed-title" className="sm:col-span-2">
          <input id="ed-title" required minLength={4} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} className="field-input" />
        </L>
        <L label="Description (HTML, sanitised on save) *" id="ed-desc" className="sm:col-span-2">
          <textarea id="ed-desc" required minLength={20} rows={8} value={description} onChange={(e) => setDescription(e.target.value)} className="field-input font-mono text-xs" />
        </L>
        <L label="Employment type" id="ed-type">
          <select id="ed-type" value={employmentType} onChange={(e) => setEmploymentType(e.target.value)} className="field-input">
            <option value="full_time">Full time</option>
            <option value="part_time">Part time</option>
            <option value="internship">Internship</option>
            <option value="contract">Contract</option>
            <option value="apprenticeship">Apprenticeship</option>
          </select>
        </L>
        <L label="Work mode" id="ed-mode">
          <select id="ed-mode" value={workMode} onChange={(e) => setWorkMode(e.target.value)} className="field-input">
            <option value="onsite">On-site</option>
            <option value="hybrid">Hybrid</option>
            <option value="remote">Remote</option>
          </select>
        </L>
        <L label={`Cities (comma-separated${job.is_free_post ? ", Free post: 1 city" : ""})`} id="ed-cities" className="sm:col-span-2">
          <input id="ed-cities" required value={cities} onChange={(e) => setCities(e.target.value)} className="field-input" />
        </L>
        <L label="Salary min" id="ed-smin">
          <input id="ed-smin" type="number" min={0} value={salaryMin} onChange={(e) => setSalaryMin(e.target.value)} className="field-input" />
        </L>
        <L label="Salary max" id="ed-smax">
          <input id="ed-smax" type="number" min={0} value={salaryMax} onChange={(e) => setSalaryMax(e.target.value)} className="field-input" />
        </L>
        <L label="Salary period" id="ed-sper">
          <select id="ed-sper" value={salaryPeriod} onChange={(e) => setSalaryPeriod(e.target.value)} className="field-input">
            <option value="year">Per year</option>
            <option value="month">Per month</option>
            <option value="hour">Per hour</option>
            <option value="stipend_month">Stipend / month</option>
          </select>
        </L>
        <L label="Category" id="ed-cat">
          <input id="ed-cat" required minLength={2} value={category} onChange={(e) => setCategory(e.target.value)} className="field-input" />
        </L>
        <L label="Experience min (yrs)" id="ed-emin">
          <input id="ed-emin" type="number" min={0} max={40} value={expMin} onChange={(e) => setExpMin(e.target.value)} className="field-input" />
        </L>
        <L label="Experience max (yrs)" id="ed-emax">
          <input id="ed-emax" type="number" min={0} max={50} value={expMax} onChange={(e) => setExpMax(e.target.value)} className="field-input" />
        </L>
        <L label="Max notice period (days)" id="ed-notice">
          <input id="ed-notice" type="number" min={0} max={180} value={noticeMax} onChange={(e) => setNoticeMax(e.target.value)} className="field-input" />
        </L>
        <L label="Bond" id="ed-bond">
          <select id="ed-bond" value={bond} onChange={(e) => setBond(e.target.value)} className="field-input">
            <option value="none">No bond</option>
            <option value="disclosed">Bond (disclosed)</option>
            <option value="unknown">Not specified</option>
          </select>
        </L>
        {bond === "disclosed" && (
          <L label="Bond details" id="ed-bondd" className="sm:col-span-2">
            <input id="ed-bondd" maxLength={500} value={bondDetails} onChange={(e) => setBondDetails(e.target.value)} className="field-input" />
          </L>
        )}
        <L label="Skills (comma-separated)" id="ed-skills" className="sm:col-span-2">
          <input id="ed-skills" value={skills} onChange={(e) => setSkills(e.target.value)} className="field-input" />
        </L>
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-bold text-slate-900">Screening questions (up to 5)</legend>
        {questions.map((q, i) => (
          <div key={q.id} className="grid grid-cols-1 sm:grid-cols-[1fr_120px_120px_auto] gap-2 items-center rounded-xl border border-slate-200 p-3">
            <input
              aria-label={`Question ${i + 1}`}
              value={q.prompt}
              maxLength={200}
              onChange={(e) => updateQuestion(i, { prompt: e.target.value })}
              className="field-input"
              placeholder="e.g. Can you join within 30 days?"
            />
            <select
              aria-label={`Question ${i + 1} type`}
              value={q.type}
              onChange={(e) => updateQuestion(i, { type: e.target.value as QuestionDraft["type"], knockout_value: undefined })}
              className="field-input !text-xs"
            >
              <option value="yes_no">Yes / No</option>
              <option value="text">Text</option>
              <option value="number">Number</option>
            </select>
            {q.type === "yes_no" ? (
              <select
                aria-label={`Question ${i + 1} knockout`}
                value={q.knockout_value ?? ""}
                onChange={(e) => updateQuestion(i, { knockout_value: e.target.value || undefined })}
                className="field-input !text-xs"
              >
                <option value="">No knockout</option>
                <option value="yes">Must answer Yes</option>
                <option value="no">Must answer No</option>
              </select>
            ) : (
              <label className="flex items-center gap-1.5 text-xs text-slate-700">
                <input type="checkbox" checked={q.required} onChange={(e) => updateQuestion(i, { required: e.target.checked })} />
                Required
              </label>
            )}
            <button
              type="button"
              onClick={() => setQuestions((qs) => qs.filter((_, idx) => idx !== i))}
              aria-label={`Remove question ${i + 1}`}
              className="p-2 rounded-lg text-red-700 hover:bg-red-50 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        ))}
        {questions.length < 5 && (
          <button
            type="button"
            onClick={() =>
              setQuestions((qs) => [...qs, { id: `sq-${Date.now().toString(36)}`, prompt: "", type: "yes_no", required: true }])
            }
            className="btn-secondary !py-1.5 !px-3 !text-xs"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Add question
          </button>
        )}
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={saving} className="btn-primary">
          <Save className="w-4 h-4" aria-hidden="true" />
          {saving ? "Saving…" : willReReview ? "Save & send for review" : "Save changes"}
        </button>
        <Link href="/employer" className="btn-secondary">
          Cancel
        </Link>
      </div>
    </form>
  );
}

function L({ label, id, className = "", children }: { label: string; id: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-xs font-semibold text-slate-700 mb-1">
        {label}
      </label>
      {children}
    </div>
  );
}
