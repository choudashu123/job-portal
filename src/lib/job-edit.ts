import { z } from "zod";
import { normalizeCity } from "@/lib/normalize";
import type { JobRecord, JobStatus, ScreeningQuestion } from "@/lib/types";

const EDITABLE: ReadonlySet<JobStatus> = new Set<JobStatus>(["draft", "pending_review", "live", "paused"]);
const REFRESHABLE: ReadonlySet<JobStatus> = new Set<JobStatus>(["live", "expired"]);

const screeningQuestionSchema = z.object({
  id: z.string().trim().min(1).max(40),
  prompt: z.string().trim().min(3).max(200),
  type: z.enum(["yes_no", "text", "number"]),
  required: z.boolean(),
  knockout_value: z.string().trim().max(40).optional(),
});

/** Body accepted by PUT /api/employer/jobs/[id] (edit). */
export const jobEditSchema = z.object({
  title: z.string().trim().min(4).max(120),
  descriptionHtml: z.string().min(20).max(20_000),
  employmentType: z.enum(["full_time", "part_time", "internship", "contract", "apprenticeship"]),
  workMode: z.enum(["onsite", "remote", "hybrid"]),
  cities: z.array(z.string().trim().min(1).max(60)).min(1).max(9),
  salaryMin: z.number().int().min(0).nullable(),
  salaryMax: z.number().int().min(0).nullable(),
  salaryPeriod: z.enum(["year", "month", "hour", "stipend_month"]),
  experienceMin: z.number().int().min(0).max(40),
  experienceMax: z.number().int().min(0).max(50).nullable(),
  noticePeriodMaxDays: z.number().int().min(0).max(180).nullable(),
  bondDisclosure: z.enum(["none", "disclosed", "unknown"]),
  bondDetails: z.string().trim().max(500).nullable().optional(),
  skills: z.array(z.string().trim().min(1).max(40)).max(20),
  category: z.string().trim().min(2).max(60),
  screeningQuestions: z.array(screeningQuestionSchema).max(5),
});

export type JobEditInput = z.output<typeof jobEditSchema>;

export type JobEditDecision =
  | { ok: false; error: string }
  | { ok: true; requiresReview: boolean; cities: string[] };

function normTitle(s: string): string {
  return s.trim().replace(/\s+/g, " ").toLowerCase();
}

function citySet(cities: string[]): string {
  return [...new Set(cities.map((c) => normalizeCity(c).city.toLowerCase()))].sort().join("|");
}

/**
 * Employer job edit rules (PRD §7.2 step 7 / v2.1 §7.3):
 *  - Only draft / pending_review / live / paused jobs can be edited (closed → reopen first).
 *  - Free posts stay at exactly 1 city; paid posts cannot add cities beyond the credit tier already paid
 *    (`ceil(cities / 3)` credits) — that needs a new post.
 *  - Changing the title or the set of locations on a live/paused job sends it back to moderation.
 *    Minor edits (description, salary, skills, …) stay live — applicants are protected by their JD snapshot.
 */
export function decideJobEdit(
  job: Pick<JobRecord, "status" | "title" | "is_free_post" | "locations">,
  input: JobEditInput
): JobEditDecision {
  if (!EDITABLE.has(job.status)) {
    return {
      ok: false,
      error:
        job.status === "closed"
          ? "Reopen this job before editing it."
          : `A ${job.status.replace("_", " ")} job cannot be edited.`,
    };
  }
  const cities = [...new Set(input.cities.map((c) => c.trim()).filter(Boolean))];
  if (cities.length === 0) return { ok: false, error: "Select at least one city or Remote." };

  if (job.is_free_post && cities.length > 1) {
    return { ok: false, error: "Free posts allow 1 city only. Upgrade with a Job Credit for up to 3 cities." };
  }
  const paidTier = Math.ceil(Math.max(1, job.locations.length) / 3);
  if (!job.is_free_post && Math.ceil(cities.length / 3) > paidTier) {
    return {
      ok: false,
      error: `This post covers up to ${paidTier * 3} cities. Adding more needs extra credits — post a new job instead.`,
    };
  }
  if (input.salaryMin !== null && input.salaryMax !== null && input.salaryMax < input.salaryMin) {
    return { ok: false, error: "Maximum salary must be greater than or equal to minimum salary." };
  }
  if (input.experienceMax !== null && input.experienceMax < input.experienceMin) {
    return { ok: false, error: "Maximum experience must be greater than or equal to minimum experience." };
  }

  const majorChange =
    normTitle(job.title) !== normTitle(input.title) || citySet(job.locations.map((l) => l.city)) !== citySet(cities);
  const requiresReview = majorChange && (job.status === "live" || job.status === "paused");
  return { ok: true, requiresReview, cities };
}

/**
 * Next status after an edit: risk auto-hold wins, then re-review for major changes, else unchanged.
 */
export function statusAfterEdit(current: JobStatus, requiresReview: boolean, riskRecommended: JobStatus): JobStatus {
  if (riskRecommended === "flagged") return "flagged";
  if (requiresReview) return "pending_review";
  return current;
}

export type RefreshDecision = { ok: true; credits: number } | { ok: false; error: string };

/** Refresh = 1 job credit → posted_at = now, valid_through = now + 30d, expired → live (PRD §8.2 / v2.1 §6). */
export function decideJobRefresh(job: Pick<JobRecord, "status" | "is_free_post">): RefreshDecision {
  if (job.is_free_post) {
    return { ok: false, error: "Free posts can't be refreshed. Upgrade this post with 1 Job Credit instead." };
  }
  if (!REFRESHABLE.has(job.status)) {
    return { ok: false, error: "Only live or expired paid jobs can be refreshed." };
  }
  return { ok: true, credits: 1 };
}

export function sanitizeScreeningQuestions(questions: JobEditInput["screeningQuestions"]): ScreeningQuestion[] {
  return questions.map((q) => ({
    id: q.id,
    prompt: q.prompt,
    type: q.type,
    required: q.required,
    ...(q.type === "yes_no" && q.knockout_value ? { knockout_value: q.knockout_value.toLowerCase() } : {}),
  }));
}
