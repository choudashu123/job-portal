"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, FileText, Save, ShieldCheck, Trash2, Upload } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { AccountProfile } from "@/lib/types";

const ALLOWED_RESUME_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

const toList = (raw: string) =>
  raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

const lpaToInr = (raw: string): number | null => {
  const n = Number.parseFloat(raw);
  return raw.trim() === "" || Number.isNaN(n) ? null : Math.round(n * 100_000);
};
const inrToLpa = (v: number | null) => (v === null ? "" : String(Math.round((v / 100_000) * 100) / 100));

export function AccountProfileClient({ profile, isDemoMode }: { profile: AccountProfile; isDemoMode: boolean }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fullName, setFullName] = useState(profile.full_name);
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [city, setCity] = useState(profile.city ?? "");
  const [headline, setHeadline] = useState(profile.headline);
  const [experience, setExperience] = useState(String(profile.experience_years ?? 0));
  const [skills, setSkills] = useState(profile.skills.join(", "));
  const [preferredCities, setPreferredCities] = useState(profile.preferred_cities.join(", "));
  const [notice, setNotice] = useState(profile.notice_period_days === null ? "" : String(profile.notice_period_days));
  const [currentCtc, setCurrentCtc] = useState(inrToLpa(profile.current_ctc_inr));
  const [expectedCtc, setExpectedCtc] = useState(inrToLpa(profile.expected_ctc_inr));
  const [degree, setDegree] = useState(profile.highest_degree ?? "");
  const [dbOptIn, setDbOptIn] = useState(profile.db_visibility_opt_in);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    const res = await fetch("/api/account/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName,
        phone: phone || null,
        city: city || null,
        headline,
        experienceYears: Number.parseFloat(experience) || 0,
        skills: toList(skills),
        preferredCities: toList(preferredCities),
        noticePeriodDays: notice.trim() === "" ? null : Number.parseInt(notice, 10),
        currentCtcInr: lpaToInr(currentCtc),
        expectedCtcInr: lpaToInr(expectedCtc),
        highestDegree: degree || null,
        dbVisibilityOptIn: dbOptIn,
      }),
    }).catch(() => null);
    const data = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
    setSaving(false);
    if (!res?.ok) {
      setMessage({ ok: false, text: data?.error || "Could not save your profile." });
      return;
    }
    setMessage({ ok: true, text: "Profile saved. It will prefill your next application." });
    router.refresh();
  }

  async function uploadResume(file: File) {
    setMessage(null);
    if (file.size > 5 * 1024 * 1024) return setMessage({ ok: false, text: "Resume must be 5 MB or smaller." });
    if (file.type && !ALLOWED_RESUME_TYPES.has(file.type)) return setMessage({ ok: false, text: "Upload a PDF, DOC or DOCX file." });
    const ext = (file.name.split(".").pop() || "pdf").toLowerCase();
    if (!["pdf", "doc", "docx"].includes(ext)) return setMessage({ ok: false, text: "Upload a PDF, DOC or DOCX file." });

    setUploading(true);
    const key = `${profile.user_id}/${crypto.randomUUID()}.${ext}`;
    if (!isDemoMode) {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) {
        setUploading(false);
        return setMessage({ ok: false, text: "File storage is not configured." });
      }
      const { error } = await supabase.storage
        .from("resumes")
        .upload(key, file, { contentType: file.type || "application/pdf", upsert: false });
      if (error) {
        setUploading(false);
        return setMessage({ ok: false, text: `Upload failed: ${error.message}` });
      }
    }
    const res = await fetch("/api/account/resume", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: key, fileName: file.name }),
    }).catch(() => null);
    const data = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
    if (!res?.ok) return setMessage({ ok: false, text: data?.error || "Could not save the resume." });
    setMessage({
      ok: true,
      text: isDemoMode ? "Resume recorded (demo mode keeps only the file name)." : "Resume uploaded to your private folder.",
    });
    router.refresh();
  }

  async function removeResume() {
    setMessage(null);
    const res = await fetch("/api/account/resume", { method: "DELETE" }).catch(() => null);
    if (!res?.ok) return setMessage({ ok: false, text: "Could not remove the resume." });
    setMessage({ ok: true, text: "Resume removed from your profile." });
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={`text-sm rounded-xl border p-3.5 font-medium ${
            message.ok ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          {message.text}
        </p>
      )}

      <section className="surface-card p-6 space-y-4" aria-labelledby="resume-h">
        <h2 id="resume-h" className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <FileText className="w-5 h-5 text-[var(--accent)]" aria-hidden="true" />
          Resume
        </h2>
        {profile.resume_path ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="text-sm">
              <p className="font-semibold text-slate-900">{profile.resume_file_name || "Resume on file"}</p>
              <p className="text-xs text-slate-500">Private: only employers you apply to can open it (short-lived link).</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {!isDemoMode && (
                <a href="/api/account/resume" target="_blank" rel="noopener noreferrer" className="btn-secondary !py-1.5 !px-3 !text-xs">
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  View
                </a>
              )}
              <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="btn-secondary !py-1.5 !px-3 !text-xs">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                Replace
              </button>
              <button
                type="button"
                onClick={removeResume}
                className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 px-3 py-1.5 text-xs font-semibold text-red-800 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Remove
              </button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="btn-primary">
            <Upload className="w-4 h-4" aria-hidden="true" />
            {uploading ? "Uploading…" : "Upload resume (PDF/DOC, ≤5 MB)"}
          </button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="sr-only"
          aria-label="Choose resume file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void uploadResume(f);
          }}
        />
      </section>

      <form onSubmit={save} className="surface-card p-6 space-y-5" aria-labelledby="profile-h">
        <h2 id="profile-h" className="text-lg font-bold text-slate-900">Profile details</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Full name *" htmlFor="acc-name">
            <input id="acc-name" required minLength={2} maxLength={100} value={fullName} onChange={(e) => setFullName(e.target.value)} className="field-input" autoComplete="name" />
          </Field>
          <Field label="Phone (hidden until you apply)" htmlFor="acc-phone">
            <input id="acc-phone" value={phone} maxLength={20} onChange={(e) => setPhone(e.target.value)} className="field-input" autoComplete="tel" placeholder="+91 98xxx xxxxx" />
          </Field>
          <Field label="Current city" htmlFor="acc-city">
            <input id="acc-city" value={city} maxLength={60} onChange={(e) => setCity(e.target.value)} className="field-input" placeholder="Bengaluru" />
          </Field>
          <Field label="Preferred cities (comma-separated)" htmlFor="acc-pref">
            <input id="acc-pref" value={preferredCities} onChange={(e) => setPreferredCities(e.target.value)} className="field-input" placeholder="Pune, Remote" />
          </Field>
          <Field label="Headline" htmlFor="acc-headline" className="sm:col-span-2">
            <input id="acc-headline" value={headline} maxLength={140} onChange={(e) => setHeadline(e.target.value)} className="field-input" placeholder="3 yrs React + Node · fintech" />
          </Field>
          <Field label="Skills (comma-separated)" htmlFor="acc-skills" className="sm:col-span-2">
            <input id="acc-skills" value={skills} onChange={(e) => setSkills(e.target.value)} className="field-input" placeholder="TypeScript, Next.js, PostgreSQL" />
          </Field>
          <Field label="Experience (years)" htmlFor="acc-exp">
            <input id="acc-exp" type="number" min={0} max={60} step={0.5} value={experience} onChange={(e) => setExperience(e.target.value)} className="field-input" />
          </Field>
          <Field label="Notice period (days)" htmlFor="acc-notice">
            <input id="acc-notice" type="number" min={0} max={180} value={notice} onChange={(e) => setNotice(e.target.value)} className="field-input" placeholder="30" />
          </Field>
          <Field label="Current CTC (LPA, optional)" htmlFor="acc-cctc">
            <input id="acc-cctc" type="number" min={0} step={0.1} value={currentCtc} onChange={(e) => setCurrentCtc(e.target.value)} className="field-input" />
          </Field>
          <Field label="Expected CTC (LPA, optional)" htmlFor="acc-ectc">
            <input id="acc-ectc" type="number" min={0} step={0.1} value={expectedCtc} onChange={(e) => setExpectedCtc(e.target.value)} className="field-input" />
          </Field>
          <Field label="Highest degree" htmlFor="acc-degree" className="sm:col-span-2">
            <input id="acc-degree" value={degree} maxLength={120} onChange={(e) => setDegree(e.target.value)} className="field-input" placeholder="B.Tech (Computer Science)" />
          </Field>
        </div>

        <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm cursor-pointer">
          <input type="checkbox" checked={dbOptIn} onChange={(e) => setDbOptIn(e.target.checked)} className="mt-1 accent-[var(--accent)]" />
          <span>
            <strong className="text-slate-900 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-700" aria-hidden="true" />
              Let verified employers find my profile (Resume Database, optional)
            </strong>
            <span className="block text-xs text-slate-600 mt-1">
              Off by default. Turning it on records a separate DPDP consent; turning it off withdraws it immediately.
              Your phone and email stay hidden until you apply or accept contact.
            </span>
          </span>
        </label>

        <button type="submit" disabled={saving} className="btn-primary">
          <Save className="w-4 h-4" aria-hidden="true" />
          {saving ? "Saving…" : "Save profile"}
        </button>
      </form>
    </div>
  );
}

function Field({
  label,
  htmlFor,
  className = "",
  children,
}: {
  label: string;
  htmlFor: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="block text-xs font-semibold text-slate-700 mb-1">
        {label}
      </label>
      {children}
    </div>
  );
}
