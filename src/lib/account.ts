import { z } from "zod";
import { normalizeCity } from "@/lib/normalize";
import type { AccountProfile } from "@/lib/types";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

const optionalInr = z
  .number()
  .int()
  .min(0)
  .max(100_000_000) // ₹10 crore sanity cap
  .optional()
  .nullable()
  .transform((v) => (v === undefined ? null : v));

/** Body accepted by PATCH /api/account/profile. Every field is validated server-side. */
export const accountProfileUpdateSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name.").max(100),
  phone: z
    .string()
    .trim()
    .max(20)
    .regex(/^[+0-9 ()-]*$/, "Phone may contain digits, spaces, +, ( ) and - only.")
    .optional()
    .nullable()
    .transform((v) => (v ? v : null)),
  city: optionalText(60),
  headline: z.string().trim().max(140).default(""),
  experienceYears: z.number().min(0).max(60).default(0),
  skills: z.array(z.string().trim().min(1).max(40)).max(30).default([]),
  preferredCities: z.array(z.string().trim().min(1).max(60)).max(10).default([]),
  noticePeriodDays: z.number().int().min(0).max(180).optional().nullable().transform((v) => (v === undefined ? null : v)),
  currentCtcInr: optionalInr,
  expectedCtcInr: optionalInr,
  highestDegree: optionalText(120),
  dbVisibilityOptIn: z.boolean().default(false),
});

export type AccountProfileUpdate = z.output<typeof accountProfileUpdateSchema>;

/** Case-insensitive de-duplication that keeps the first spelling. */
function dedupe(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    const key = v.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(v);
    }
  }
  return out;
}

/** Normalises validated input (dedupes skills, canonicalises city aliases like Bangalore → Bengaluru). */
export function normalizeAccountUpdate(input: AccountProfileUpdate): AccountProfileUpdate {
  return {
    ...input,
    city: input.city ? normalizeCity(input.city).city : null,
    skills: dedupe(input.skills),
    preferredCities: dedupe(input.preferredCities.map((c) => normalizeCity(c).city)),
    experienceYears: Math.round(input.experienceYears * 10) / 10,
  };
}

/** Applies a normalised update onto an existing account profile (used by the demo store). */
export function applyAccountUpdate(current: AccountProfile, input: AccountProfileUpdate): AccountProfile {
  return {
    ...current,
    full_name: input.fullName,
    phone: input.phone,
    city: input.city,
    headline: input.headline,
    experience_years: input.experienceYears,
    skills: input.skills,
    preferred_cities: input.preferredCities,
    notice_period_days: input.noticePeriodDays,
    current_ctc_inr: input.currentCtcInr,
    expected_ctc_inr: input.expectedCtcInr,
    highest_degree: input.highestDegree,
    db_visibility_opt_in: input.dbVisibilityOptIn,
    updated_at: new Date().toISOString(),
  };
}

export function emptyAccountProfile(userId: string, email: string): AccountProfile {
  return {
    user_id: userId,
    email,
    full_name: "",
    phone: null,
    city: null,
    headline: "",
    experience_years: 0,
    skills: [],
    preferred_cities: [],
    notice_period_days: null,
    current_ctc_inr: null,
    expected_ctc_inr: null,
    highest_degree: null,
    resume_path: null,
    resume_file_name: null,
    db_visibility_opt_in: false,
    updated_at: null,
  };
}

/** Resume keys must live in the owner's private folder: `<userId>/<uuid>.(pdf|doc|docx)`. */
export function isValidResumePath(userId: string, path: string | null | undefined): boolean {
  if (!path) return false;
  const escaped = userId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^${escaped}/[0-9a-f-]{36}\\.(pdf|docx?)$`, "i").test(path);
}

/** Completion score shown on the account page (nudges seekers toward a complete, apply-ready profile). */
export function profileCompleteness(p: AccountProfile): { percent: number; missing: string[] } {
  const checks: Array<[boolean, string]> = [
    [p.full_name.trim().length >= 2, "Full name"],
    [Boolean(p.phone), "Phone"],
    [Boolean(p.city), "Current city"],
    [p.headline.trim().length > 0, "Headline"],
    [p.skills.length > 0, "Skills"],
    [p.notice_period_days !== null, "Notice period"],
    [Boolean(p.resume_path), "Resume"],
  ];
  const missing = checks.filter(([ok]) => !ok).map(([, label]) => label);
  return { percent: Math.round(((checks.length - missing.length) / checks.length) * 100), missing };
}

export const DPDP_PURPOSES = {
  accountCore: "account_core",
  resumeDatabase: "resume_db_visibility", // must match consents_purpose_check (0001)
} as const;
