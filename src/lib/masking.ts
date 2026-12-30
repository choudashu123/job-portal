import { APP_CONFIG } from "@/lib/config";
import { evaluateKnockout, type ScreeningAnswerView } from "@/lib/screening";
import type { ApplicationRecord, ApplicationStatus, ScreeningQuestion } from "@/lib/types";

export interface MaskedApplicantView {
  id: string;
  job_id: string;
  index: number;
  locked: boolean;
  status: ApplicationStatus;
  created_at: string;
  status_updated_at: string;
  seeker_name: string;
  seeker_email: string | null;
  seeker_phone: string | null;
  seeker_headline: string;
  seeker_city: string | null;
  notice_period_days: number | null;
  resume_url: string | null;
  answers: Record<string, string> | null;
  /** Recruiter notes visible only to employer/admin for unlocked applicants. */
  employer_notes: string | null;
  /** Screening answers paired with prompts + per-question knockout result (null when locked). */
  screening: ScreeningAnswerView[] | null;
  /** true = passed all knockout rules, false = failed ≥1, null = no rules / locked. */
  knockout_passed: boolean | null;
  contacts_masked: boolean;
}

/**
 * Server-side applicant masking (PRD v2.1 §7.4).
 * Never relies on CSS blur: omits email, phone, and resume URLs from the JSON payload on Free tier,
 * and returns locked stubs for applicants beyond `visible_applicants` (default 20).
 */
export function maskApplicantsForEmployer(
  applicants: ApplicationRecord[],
  options: {
    isFreePost: boolean;
    visibleApplicantsCap?: number | null;
    contactsMasked?: boolean;
    screeningQuestions?: ScreeningQuestion[] | null;
  }
): {
  totalCount: number;
  visibleCount: number;
  lockedCount: number;
  applicants: MaskedApplicantView[];
} {
  const cap = options.visibleApplicantsCap ?? (options.isFreePost ? APP_CONFIG.freeTier.visibleApplicants : null);
  const stripContacts = options.contactsMasked ?? options.isFreePost;

  // Deterministic oldest-first ordering so applicant #1..#20 stay stable as new applications arrive
  const ordered = [...applicants].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );

  const views: MaskedApplicantView[] = ordered.map((app, i) => {
    const isLocked = cap !== null && i >= cap;
    if (isLocked) {
      return {
        id: app.id,
        job_id: app.job_id,
        index: i + 1,
        locked: true,
        status: app.status,
        created_at: app.created_at,
        status_updated_at: app.status_updated_at,
        seeker_name: `Locked Applicant #${i + 1}`,
        seeker_email: null,
        seeker_phone: null,
        seeker_headline: "Upgrade this job post to unlock profile & contact details",
        seeker_city: null,
        notice_period_days: null,
        resume_url: null,
        answers: null,
        employer_notes: null,
        screening: null,
        knockout_passed: null,
        contacts_masked: true,
      };
    }

    const knockout = evaluateKnockout(options.screeningQuestions, app.answers);
    return {
      id: app.id,
      job_id: app.job_id,
      index: i + 1,
      locked: false,
      status: app.status,
      created_at: app.created_at,
      status_updated_at: app.status_updated_at,
      seeker_name: app.seeker_name,
      seeker_email: stripContacts ? null : app.seeker_email,
      seeker_phone: stripContacts ? null : app.seeker_phone,
      seeker_headline: app.seeker_headline,
      seeker_city: app.seeker_city,
      notice_period_days: app.notice_period_days,
      resume_url: stripContacts ? null : app.resume_url,
      answers: app.answers,
      employer_notes: app.employer_notes ?? null,
      screening: knockout.answers,
      knockout_passed: knockout.passed,
      contacts_masked: stripContacts,
    };
  });

  const lockedCount = views.filter((v) => v.locked).length;
  return {
    totalCount: views.length,
    visibleCount: views.length - lockedCount,
    lockedCount,
    applicants: views,
  };
}
