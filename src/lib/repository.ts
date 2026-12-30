import crypto from "node:crypto";
import { APP_CONFIG, isSupabaseConfigured } from "@/lib/config";
import type { DemoStore } from "@/lib/demo-data";
import { sendEmail } from "@/lib/email";
import { calculateGst, formatGstDocNumber, getIndianFinancialYear } from "@/lib/gst";
import { escapeHtml } from "@/lib/html";
import {
  applyAccountUpdate,
  DPDP_PURPOSES,
  emptyAccountProfile,
  isValidResumePath,
  type AccountProfileUpdate,
} from "@/lib/account";
import {
  decideJobEdit,
  decideJobRefresh,
  sanitizeScreeningQuestions,
  statusAfterEdit,
  type JobEditInput,
} from "@/lib/job-edit";
import { decideEmployerJobTransition, type EmployerJobAction } from "@/lib/job-lifecycle";
import { mutateLocalStore, readLocalStore, resolveLocalSeekerId } from "@/lib/local-store";
import { maskApplicantsForEmployer } from "@/lib/masking";
import { normalizeAnnualInr, normalizeCity, slugify } from "@/lib/normalize";
import {
  calculateRequiredJobCredits,
  checkFreePostEligibility,
  computeUpgradedExpiry,
  getCreditPackByCode,
} from "@/lib/pricing";
import { assessJobRisk } from "@/lib/risk-score";
import { sanitizeJobHtml, stripHtmlToText } from "@/lib/sanitize";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import * as sb from "@/lib/supabase-repo";
import type {
  AccountProfile,
  ApplicationRecord,
  ApplicationStatus,
  CompanyMemberRecord,
  CompanyRecord,
  CompanyVerificationRecord,
  CreditLedgerEntry,
  EmploymentType,
  InvoiceRecord,
  JobAlertRecord,
  JobRecord,
  ReportReason,
  ReportRecord,
  SalaryPeriod,
  ScreeningQuestion,
  TeamJoinRequestRecord,
  VerificationMethod,
  WorkMode,
} from "@/lib/types";
import { canGrantCompanyVerification, validateVerificationSubmission } from "@/lib/verification";
import { validateSafeExternalHttpsUrl } from "@/lib/url-safety";

export function attachCompany(job: JobRecord, companies: CompanyRecord[]): JobRecord {
  const company = companies.find((c) => c.id === job.company_id);
  return { ...job, company };
}

export interface JobSearchParams {
  q?: string;
  city?: string;
  work_mode?: string;
  employment_type?: string;
  source?: "all" | "employer" | "imported";
  posted_within?: number;
}

export async function listLiveJobs(params: JobSearchParams = {}): Promise<JobRecord[]> {
  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    if (admin) {
      let query = admin
        .from("jobs")
        .select("*, company:companies(*)")
        .eq("status", "live")
        .gt("valid_through", new Date().toISOString())
        .order("featured_until", { ascending: false, nullsFirst: false })
        .order("posted_at", { ascending: false })
        .limit(100);

      if (params.city) {
        const normalized = normalizeCity(params.city).city;
        query = query.ilike("primary_city", normalized);
      }
      if (params.work_mode) query = query.eq("work_mode", params.work_mode);
      if (params.employment_type) query = query.eq("employment_type", params.employment_type);
      if (params.source === "employer") query = query.eq("apply_type", "native");
      if (params.source === "imported") query = query.eq("apply_type", "external");
      if (params.posted_within && params.posted_within > 0) {
        const cutoff = new Date(Date.now() - params.posted_within * 86_400_000).toISOString();
        query = query.gte("posted_at", cutoff);
      }
      if (params.q && params.q.trim()) {
        query = query.textSearch("search_tsv", params.q.trim(), { type: "websearch" });
      }

      const { data, error } = await query;
      if (!error && data) {
        return data as unknown as JobRecord[];
      }
      throw new Error(error?.message || "Failed to query live jobs.");
    }
  }

  const store = await readLocalStore();
  const nowMs = Date.now();
  const qLower = (params.q || "").trim().toLowerCase();
  const cityNorm = params.city ? normalizeCity(params.city).city.toLowerCase() : "";

  return store.jobs
    .filter((j) => j.status === "live" && new Date(j.valid_through).getTime() > nowMs)
    .filter((j) => {
      if (qLower) {
        const companyName = store.companies.find((c) => c.id === j.company_id)?.name.toLowerCase() || "";
        const haystack = `${j.title} ${j.description_text} ${j.skills.join(" ")} ${companyName} ${j.primary_city}`.toLowerCase();
        if (!haystack.includes(qLower)) return false;
      }
      if (cityNorm && j.primary_city.toLowerCase() !== cityNorm && !j.locations.some((l) => l.city.toLowerCase() === cityNorm)) {
        return false;
      }
      if (params.work_mode && j.work_mode !== params.work_mode) return false;
      if (params.employment_type && j.employment_type !== params.employment_type) return false;
      if (params.source === "employer" && j.apply_type !== "native") return false;
      if (params.source === "imported" && j.apply_type !== "external") return false;
      if (params.posted_within && params.posted_within > 0) {
        const ageDays = (nowMs - new Date(j.posted_at).getTime()) / 86_400_000;
        if (ageDays > params.posted_within) return false;
      }
      return true;
    })
    .map((j) => attachCompany(j, store.companies))
    .sort((a, b) => {
      const aFeatured = a.featured_until && new Date(a.featured_until).getTime() > nowMs ? 1 : 0;
      const bFeatured = b.featured_until && new Date(b.featured_until).getTime() > nowMs ? 1 : 0;
      if (aFeatured !== bFeatured) return bFeatured - aFeatured;
      return new Date(b.posted_at).getTime() - new Date(a.posted_at).getTime();
    });
}

export async function getJobBySlug(slug: string): Promise<JobRecord | null> {
  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    if (admin) {
      const { data } = await admin
        .from("jobs")
        .select("*, company:companies(*)")
        .eq("slug", slug)
        .maybeSingle();
      return (data as unknown as JobRecord) || null;
    }
  }
  const store = await readLocalStore();
  const job = store.jobs.find((j) => j.slug === slug);
  return job ? attachCompany(job, store.companies) : null;
}

export async function getJobById(id: string): Promise<JobRecord | null> {
  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    if (admin) {
      const { data } = await admin
        .from("jobs")
        .select("*, company:companies(*)")
        .eq("id", id)
        .maybeSingle();
      return (data as unknown as JobRecord) || null;
    }
  }
  const store = await readLocalStore();
  const job = store.jobs.find((j) => j.id === id);
  return job ? attachCompany(job, store.companies) : null;
}

export async function getCompanyBySlug(slug: string): Promise<{ company: CompanyRecord; jobs: JobRecord[] } | null> {
  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    if (admin) {
      const { data: company } = await admin.from("companies").select("*").eq("slug", slug).maybeSingle();
      if (!company) return null;
      const { data: jobs } = await admin
        .from("jobs")
        .select("*")
        .eq("company_id", company.id)
        .eq("status", "live")
        .gt("valid_through", new Date().toISOString())
        .order("posted_at", { ascending: false });
      return {
        company: company as CompanyRecord,
        jobs: ((jobs || []) as JobRecord[]).map((j) => ({ ...j, company: company as CompanyRecord })),
      };
    }
  }
  const store = await readLocalStore();
  const company = store.companies.find((c) => c.slug === slug);
  if (!company) return null;
  const jobs = store.jobs
    .filter((j) => j.company_id === company.id && j.status === "live")
    .map((j) => ({ ...j, company }));
  return { company, jobs };
}

/** True when the user belongs to the company's employer workspace (used for non-public job previews). */
export async function isCompanyMember(userId: string | null | undefined, companyId: string): Promise<boolean> {
  if (!userId) return false;
  if (isSupabaseConfigured()) {
    return sb.sbIsCompanyMember(userId, companyId);
  }
  const store = await readLocalStore();
  return userId === "demo-user" && companyId === store.demoEmployerCompanyId;
}

export async function recordExternalClick(jobId: string, seekerId?: string | null): Promise<void> {
  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    if (admin) {
      await admin.from("external_apply_clicks").insert({ job_id: jobId, seeker_id: seekerId ?? null });
      return;
    }
  }
  await mutateLocalStore((store) => {
    store.externalClicks.push({ job_id: jobId, clicked_at: new Date().toISOString() });
  });
}

export async function applyToJob(input: {
  jobId: string;
  seekerId: string;
  seekerName: string;
  seekerEmail: string;
  seekerPhone?: string | null;
  seekerHeadline?: string;
  seekerCity?: string | null;
  noticePeriodDays?: number | null;
  resumePath?: string | null;
  answers: Record<string, string>;
}): Promise<{ ok: boolean; application?: ApplicationRecord; error?: string }> {
  if (isSupabaseConfigured()) {
    return sb.sbApplyToJob(input);
  }

  const res = await mutateLocalStore<{ ok: boolean; application?: ApplicationRecord; error?: string }>((store) => {
    const seekerId = resolveLocalSeekerId(store, input.seekerId);
    const job = store.jobs.find((j) => j.id === input.jobId);
    if (!job || job.status !== "live" || job.apply_type !== "native" || new Date(job.valid_through).getTime() <= Date.now()) {
      return { ok: false, error: "Job is not open for native applications." };
    }
    if (store.applications.some((a) => a.job_id === job.id && a.seeker_id === seekerId)) {
      return { ok: false, error: "You have already applied to this role." };
    }
    const company = store.companies.find((c) => c.id === job.company_id);
    const nowIso = new Date().toISOString();
    const application: ApplicationRecord = {
      id: `app-${crypto.randomUUID().slice(0, 8)}`,
      job_id: job.id,
      job_title: job.title,
      job_slug: job.slug,
      company_name: company?.name || "Employer",
      seeker_id: seekerId,
      seeker_name: input.seekerName.trim(),
      seeker_email: input.seekerEmail.trim().toLowerCase(),
      seeker_phone: input.seekerPhone?.trim() || null,
      seeker_headline: input.seekerHeadline?.trim() || "Job Seeker",
      seeker_city: input.seekerCity?.trim() || null,
      notice_period_days: input.noticePeriodDays ?? null,
      resume_url: null,
      status: "applied",
      answers: input.answers,
      jd_snapshot: {
        title: job.title,
        salary_min: job.salary_min,
        salary_max: job.salary_max,
        currency: job.currency,
        salary_period: job.salary_period,
        bond_disclosure: job.bond_disclosure,
        work_mode: job.work_mode,
        description_text: job.description_text,
      },
      created_at: nowIso,
      status_updated_at: nowIso,
    };
    store.applications.unshift(application);
    return { ok: true, application };
  });

  if (res.ok && res.application) {
    await sendEmail({
      to: res.application.seeker_email,
      stream: "transactional",
      subject: `Application received: ${res.application.job_title || "Role"} at ${res.application.company_name || "Employer"}`,
      html: `<p>Hi ${escapeHtml(res.application.seeker_name)},</p><p>Your application for <strong>${escapeHtml(res.application.job_title || "the role")}</strong> at <strong>${escapeHtml(res.application.company_name || "the employer")}</strong> was saved with a frozen JD snapshot.</p><p>Track updates anytime in your <a href="${APP_CONFIG.appUrl}/seeker">Seeker Dashboard</a>.</p>`,
    }).catch(() => undefined);
  }
  return res;
}

export async function createJobReport(input: {
  jobId: string | null;
  companyId: string | null;
  reporterId?: string | null;
  reporterEmail?: string | null;
  reason: ReportReason;
  details: string;
}): Promise<ReportRecord> {
  if (isSupabaseConfigured()) {
    return sb.sbCreateJobReport(input);
  }

  return mutateLocalStore((store) => {
    const job = input.jobId ? store.jobs.find((j) => j.id === input.jobId) : undefined;
    const record: ReportRecord = {
      id: `rep-${crypto.randomUUID().slice(0, 8)}`,
      job_id: input.jobId,
      company_id: input.companyId ?? job?.company_id ?? null,
      job_title: job?.title,
      reporter_email: input.reporterEmail?.trim() || null,
      reason: input.reason,
      details: input.details.trim(),
      status: "open",
      created_at: new Date().toISOString(),
    };
    store.reports.unshift(record);
    if (job) {
      job.report_count += 1;
      if (job.report_count >= 3 && job.status === "live") {
        job.status = "paused";
      }
    }
    return record;
  });
}

export function getCreditBalance(store: DemoStore, companyId: string, creditType: CreditLedgerEntry["credit_type"] = "job"): number {
  const nowMs = Date.now();
  const activeGrantIds = new Set(
    store.ledger
      .filter((e) => e.company_id === companyId && e.credit_type === creditType && e.delta > 0 && (!e.expires_at || new Date(e.expires_at).getTime() > nowMs))
      .map((e) => e.id)
  );
  return store.ledger
    .filter((e) => {
      if (e.company_id !== companyId || e.credit_type !== creditType) return false;
      if (e.delta > 0) return activeGrantIds.has(e.id);
      return !e.grant_id || activeGrantIds.has(e.grant_id);
    })
    .reduce((acc, e) => acc + e.delta, 0);
}

function consumeDemoCredits(
  store: DemoStore,
  companyId: string,
  qty: number,
  sourceRef: string,
  notes: string
): { ok: boolean; error?: string } {
  if (qty <= 0) return { ok: true };
  const nowMs = Date.now();
  const grants = store.ledger
    .filter(
      (e) =>
        e.company_id === companyId &&
        e.credit_type === "job" &&
        e.delta > 0 &&
        (!e.expires_at || new Date(e.expires_at).getTime() > nowMs)
    )
    .sort((a, b) => {
      const ea = a.expires_at ? new Date(a.expires_at).getTime() : Number.MAX_SAFE_INTEGER;
      const eb = b.expires_at ? new Date(b.expires_at).getTime() : Number.MAX_SAFE_INTEGER;
      return ea - eb;
    });

  const bucketAvailability = grants
    .map((g) => {
      const used = store.ledger.filter((e) => e.grant_id === g.id).reduce((acc, e) => acc + e.delta, 0);
      return { grant: g, available: g.delta + used };
    })
    .filter((b) => b.available > 0);

  const totalAvailable = bucketAvailability.reduce((acc, b) => acc + b.available, 0);
  if (totalAvailable < qty) {
    return { ok: false, error: `Insufficient job credits (need ${qty}, available ${totalAvailable}).` };
  }

  let remaining = qty;
  for (const b of bucketAvailability) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, b.available);
    store.ledger.push({
      id: `led-${crypto.randomUUID().slice(0, 8)}`,
      company_id: companyId,
      credit_type: "job",
      delta: -take,
      reason: "consume",
      source_ref: sourceRef,
      grant_id: b.grant.id,
      expires_at: null,
      notes,
      created_at: new Date().toISOString(),
    });
    remaining -= take;
  }
  return { ok: true };
}

export async function onboardEmployerCompany(input: {
  userId: string;
  userEmail: string;
  name: string;
  website: string;
  legalName: string | null;
  gstin: string | null;
  billingStateCode: string;
  description: string | null;
  isAgency: boolean;
}) {
  if (isSupabaseConfigured()) {
    return sb.sbOnboardEmployerCompany(input);
  }
  return { ok: true, mode: "created" as const, company_name: input.name };
}

export async function getEmployerDashboardData(userId?: string | null) {
  if (isSupabaseConfigured()) {
    if (!userId) throw new Error("Authentication required.");
    return sb.sbGetEmployerDashboardData(userId);
  }

  const store = await readLocalStore();
  const companyId = store.demoEmployerCompanyId;
  const company = store.companies.find((c) => c.id === companyId)!;
  const jobs = store.jobs.filter((j) => j.company_id === companyId);
  const creditsAvailable = getCreditBalance(store, companyId, "job");
  const ledger = store.ledger.filter((l) => l.company_id === companyId).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const invoices = store.invoices.filter((i) => i.company_id === companyId).sort((a, b) => b.issued_at.localeCompare(a.issued_at));
  const joinRequests = store.joinRequests.filter((r) => r.company_id === companyId && r.status === "pending");
  const applicantCounts = Object.fromEntries(jobs.map((j) => [j.id, store.applications.filter((a) => a.job_id === j.id).length]));

  const activeFreeJobsCount = jobs.filter((j) => j.is_free_post && (j.status === "live" || j.status === "pending_review")).length;
  const lastFreeJob = jobs.filter((j) => j.is_free_post).sort((a, b) => b.posted_at.localeCompare(a.posted_at))[0];

  return {
    needsOnboarding: false as const,
    pendingMyJoinRequests: [],
    company,
    jobs,
    creditsAvailable,
    ledger,
    invoices,
    joinRequests,
    applicantCounts,
    freeEligibility: checkFreePostEligibility({
      activeFreeJobsCount,
      lastFreePostAt: lastFreeJob?.posted_at ?? null,
    }),
  };
}

export async function publishEmployerJob(input: {
  actorUserId: string;
  companyId?: string;
  posterEmail?: string;
  title: string;
  descriptionHtml: string;
  employmentType: EmploymentType;
  workMode: WorkMode;
  cities: string[];
  currency: string;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryPeriod: SalaryPeriod;
  experienceMin: number;
  experienceMax: number | null;
  noticePeriodMaxDays: number | null;
  bondDisclosure: "none" | "disclosed" | "unknown";
  bondDetails?: string | null;
  skills: string[];
  category: string;
  isFreePost: boolean;
  screeningQuestions: ScreeningQuestion[];
}): Promise<{ ok: boolean; job?: JobRecord; error?: string }> {
  if (input.salaryMin !== null && input.salaryMax !== null && input.salaryMax < input.salaryMin) {
    return { ok: false, error: "Maximum salary must be greater than or equal to minimum salary." };
  }
  if (input.experienceMax !== null && input.experienceMax < input.experienceMin) {
    return { ok: false, error: "Maximum experience must be greater than or equal to minimum experience." };
  }

  if (isSupabaseConfigured()) {
    return sb.sbPublishEmployerJob(input);
  }

  return mutateLocalStore((store) => {
    const companyId = input.companyId || store.demoEmployerCompanyId;
    const company = store.companies.find((c) => c.id === companyId);
    if (!company) return { ok: false, error: "Company not found." };
    if (company.is_suspended) return { ok: false, error: "Company is suspended from posting jobs." };

    const cleanCities = input.cities.map((c) => c.trim()).filter(Boolean);
    if (cleanCities.length === 0) return { ok: false, error: "Select at least one city or Remote." };

    let requiredCredits = 0;
    try {
      requiredCredits = calculateRequiredJobCredits(cleanCities.length, input.isFreePost);
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Invalid city selection." };
    }

    if (input.isFreePost) {
      const activeFree = store.jobs.filter(
        (j) => j.company_id === companyId && j.is_free_post && (j.status === "live" || j.status === "pending_review")
      ).length;
      const lastFree = store.jobs
        .filter((j) => j.company_id === companyId && j.is_free_post)
        .sort((a, b) => b.posted_at.localeCompare(a.posted_at))[0];
      const elig = checkFreePostEligibility({
        activeFreeJobsCount: activeFree,
        lastFreePostAt: lastFree?.posted_at ?? null,
      });
      if (!elig.eligible) return { ok: false, error: elig.reason };
    }

    const sanitizedHtml = sanitizeJobHtml(input.descriptionHtml);
    const plainText = stripHtmlToText(sanitizedHtml);
    const annualMax = normalizeAnnualInr(input.salaryMax, input.salaryPeriod, input.currency);
    const annualMin = normalizeAnnualInr(input.salaryMin, input.salaryPeriod, input.currency);
    const stipendMonthly =
      input.employmentType === "internship" && input.salaryPeriod === "stipend_month" ? input.salaryMin : null;

    const risk = assessJobRisk({
      title: input.title,
      descriptionText: plainText,
      posterEmail: input.posterEmail,
      companyVerificationStatus: company.verification_status,
      companyApprovedJobsCount: company.approved_jobs_count,
      isAgency: company.is_agency,
      bondDisclosure: input.bondDisclosure,
      salaryAnnualInrMax: annualMax,
      employmentType: input.employmentType,
      stipendMonthlyInr: stipendMonthly,
    });

    const jobId = `job-${crypto.randomUUID().slice(0, 8)}`;
    if (!input.isFreePost) {
      const consumed = consumeDemoCredits(store, companyId, requiredCredits, `publish:${jobId}`, `Published ${input.title}`);
      if (!consumed.ok) return { ok: false, error: consumed.error };
    }

    const now = new Date();
    const validityDays = input.isFreePost ? APP_CONFIG.freeTier.validityDays : APP_CONFIG.paidTier.validityDays;
    const locations = cleanCities.map((c) => normalizeCity(c));
    const job: JobRecord = {
      id: jobId,
      company_id: companyId,
      source_type: "employer",
      slug: `${slugify(input.title)}-${slugify(company.name)}-${jobId.slice(-4)}`,
      title: input.title.trim(),
      department: null,
      description_html: sanitizedHtml,
      description_text: plainText,
      employment_type: input.employmentType,
      work_mode: input.workMode,
      locations,
      primary_city: locations[0].city,
      country_code: "IN",
      remote_india_eligible: input.workMode === "remote",
      currency: input.currency.toUpperCase(),
      salary_min: input.salaryMin,
      salary_max: input.salaryMax,
      salary_period: input.salaryPeriod,
      salary_annual_inr_min: annualMin,
      salary_annual_inr_max: annualMax,
      stipend_monthly_inr: stipendMonthly,
      experience_min: input.experienceMin,
      experience_max: input.experienceMax,
      notice_period_max_days: input.noticePeriodMaxDays,
      shift_type: "day",
      degree_requirement: null,
      bond_disclosure: input.bondDisclosure,
      bond_details: input.bondDetails?.trim() || null,
      skills: input.skills,
      category: input.category,
      screening_questions: input.screeningQuestions,
      apply_type: "native",
      apply_url: null,
      is_free_post: input.isFreePost,
      visible_applicants_cap: input.isFreePost ? APP_CONFIG.freeTier.visibleApplicants : null,
      contacts_masked: input.isFreePost ? APP_CONFIG.freeTier.contactsMasked : false,
      is_urgent: false,
      featured_until: null,
      status: risk.recommendedStatus,
      risk_score: risk.score,
      risk_reasons: risk.reasons,
      rejection_reason: null,
      report_count: 0,
      posted_at: now.toISOString(),
      valid_through: new Date(now.getTime() + validityDays * 86_400_000).toISOString(),
      last_seen_at: now.toISOString(),
    };

    store.jobs.unshift(job);
    return { ok: true, job };
  });
}

export async function getMaskedApplicantsForJob(jobId: string, actorUserId?: string | null, isAdmin = false) {
  if (isSupabaseConfigured()) {
    if (!actorUserId) return null;
    return sb.sbGetMaskedApplicantsForJob(jobId, actorUserId, isAdmin);
  }

  const store = await readLocalStore();
  const job = store.jobs.find((j) => j.id === jobId);
  if (!job) return null;
  const apps = store.applications.filter((a) => a.job_id === jobId);
  const masked = maskApplicantsForEmployer(apps, {
    isFreePost: job.is_free_post,
    visibleApplicantsCap: job.visible_applicants_cap,
    contactsMasked: job.contacts_masked,
    screeningQuestions: job.screening_questions,
  });
  return { job, ...masked };
}

export async function updateApplicationStatus(
  applicationId: string,
  status: ApplicationStatus | undefined,
  actorUserId?: string | null,
  employerNotes?: string | null
) {
  if (isSupabaseConfigured()) {
    if (!actorUserId) return null;
    return sb.sbUpdateApplicationStatus(applicationId, status, actorUserId, employerNotes);
  }

  const updated = await mutateLocalStore<ApplicationRecord | null>((store) => {
    const app = store.applications.find((a) => a.id === applicationId);
    if (!app) return null;
    if (status && app.status === "withdrawn") {
      throw new sb.ApplicationLockedError("The candidate withdrew this application; its status can't be changed.");
    }
    const job = store.jobs.find((j) => j.id === app.job_id);
    if (job?.is_free_post) {
      const cap = job.visible_applicants_cap ?? APP_CONFIG.freeTier.visibleApplicants;
      const earlier = store.applications.filter(
        (a) => a.job_id === job.id && new Date(a.created_at).getTime() < new Date(app.created_at).getTime()
      ).length;
      if (earlier >= cap) {
        throw new sb.ApplicationLockedError(`Applicant is locked beyond #${cap} on a Free post. Upgrade the job to manage them.`);
      }
    }
    if (status) {
      app.status = status;
      app.status_updated_at = new Date().toISOString();
    }
    if (employerNotes !== undefined) {
      app.employer_notes = employerNotes ? employerNotes.trim().slice(0, 1000) : null;
    }
    return app;
  });

  if (updated?.seeker_email && status && ["shortlisted", "interview", "offer", "hired", "rejected"].includes(status)) {
    await sendEmail({
      to: updated.seeker_email,
      stream: "transactional",
      subject: `Application update: ${updated.job_title || updated.jd_snapshot.title} (${status})`,
      html: `<p>Hi ${escapeHtml(updated.seeker_name || "there")},</p><p><strong>${escapeHtml(updated.company_name || "The employer")}</strong> updated your application status for <strong>${escapeHtml(updated.job_title || updated.jd_snapshot.title)}</strong> to <strong style="text-transform:capitalize;">${escapeHtml(status)}</strong>.</p><p><a href="${APP_CONFIG.appUrl}/seeker">View application status</a></p>`,
    }).catch(() => undefined);
  }

  return updated;
}

export async function updateEmployerJobStatus(input: {
  jobId: string;
  action: EmployerJobAction;
  actorUserId?: string | null;
  isAdmin?: boolean;
}): Promise<{ ok: boolean; job?: JobRecord; error?: string; notFound?: boolean }> {
  if (isSupabaseConfigured()) {
    if (!input.actorUserId) return { ok: false, error: "Authentication required." };
    return sb.sbUpdateEmployerJobStatus(input.jobId, input.action, input.actorUserId);
  }

  return mutateLocalStore((store) => {
    const job = store.jobs.find((j) => j.id === input.jobId);
    if (!job) return { ok: false, notFound: true, error: "Job not found." };
    if (!input.isAdmin && job.company_id !== store.demoEmployerCompanyId) {
      return { ok: false, notFound: true, error: "Job not found." };
    }

    const decision = decideEmployerJobTransition(job, input.action, {
      openReportCount: store.reports.filter(
        (r) => r.job_id === job.id && (r.status === "open" || r.status === "reviewing")
      ).length,
      otherActiveFreeJobs: store.jobs.filter(
        (j) =>
          j.id !== job.id &&
          j.company_id === job.company_id &&
          j.is_free_post &&
          (j.status === "live" || j.status === "pending_review")
      ).length,
    });
    if (!decision.ok) return { ok: false, error: decision.error };

    job.status = decision.nextStatus;
    job.last_seen_at = new Date().toISOString();
    return { ok: true, job: attachCompany(job, store.companies) };
  });
}

export async function upgradeFreeJob(jobId: string, actorUserId?: string | null): Promise<{ ok: boolean; job?: JobRecord; error?: string }> {
  if (isSupabaseConfigured()) {
    if (!actorUserId) return { ok: false, error: "Authentication required." };
    return sb.sbUpgradeFreeJob(jobId, actorUserId);
  }

  return mutateLocalStore((store) => {
    const job = store.jobs.find((j) => j.id === jobId);
    if (!job) return { ok: false, error: "Job not found." };
    if (!job.is_free_post) return { ok: false, error: "Job is already on a paid tier." };

    const consumed = consumeDemoCredits(store, job.company_id, 1, `upgrade:${job.id}`, `Upgraded Free job: ${job.title}`);
    if (!consumed.ok) return { ok: false, error: consumed.error };

    job.is_free_post = false;
    job.visible_applicants_cap = null;
    job.contacts_masked = false;
    job.valid_through = computeUpgradedExpiry(job.valid_through);
    return { ok: true, job };
  });
}

export async function createBillingOrder(input: {
  userId: string;
  packCode: string;
  buyerName: string;
  buyerGstin: string | null;
  buyerStateCode: string;
  buyerAddress: string;
  subtotalPaise: number;
  gstPaise: number;
  totalPaise: number;
  razorpayOrderId: string;
}) {
  if (isSupabaseConfigured()) {
    return sb.sbCreateBillingOrder(input);
  }
  return { ok: true, orderId: input.razorpayOrderId };
}

export async function fulfillPaidOrder(input: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  paymentMethod: string;
  amountPaise: number;
  rawPayload: Record<string, unknown>;
}) {
  return sb.sbFulfillPaidOrder(input);
}

export async function purchaseCreditPackDemo(input: {
  packCode: string;
  buyerName: string;
  buyerGstin?: string | null;
  buyerStateCode: string;
  buyerAddress: string;
}): Promise<{ ok: boolean; invoice?: InvoiceRecord; creditsAdded?: number; error?: string }> {
  return mutateLocalStore((store) => {
    const pack = getCreditPackByCode(input.packCode);
    if (!pack) return { ok: false, error: "Unknown credit pack." };

    const gst = calculateGst(pack.amountPaise, input.buyerStateCode, APP_CONFIG.billing.sellerStateCode);
    const fy = getIndianFinancialYear(new Date());
    store.invoiceSeq += 1;
    const invoiceNumber = formatGstDocNumber(APP_CONFIG.billing.invoicePrefix, fy, store.invoiceSeq);

    const now = new Date();
    const invoice: InvoiceRecord = {
      id: `inv-${crypto.randomUUID().slice(0, 8)}`,
      invoice_number: invoiceNumber,
      financial_year: fy,
      company_id: store.demoEmployerCompanyId,
      seller_name: APP_CONFIG.billing.sellerName,
      seller_gstin: APP_CONFIG.billing.sellerGstin || null,
      seller_state_code: APP_CONFIG.billing.sellerStateCode,
      seller_address: APP_CONFIG.billing.sellerAddress,
      buyer_name: input.buyerName.trim(),
      buyer_gstin: input.buyerGstin?.trim().toUpperCase() || null,
      buyer_state_code: input.buyerStateCode.padStart(2, "0"),
      buyer_address: input.buyerAddress.trim(),
      place_of_supply: gst.placeOfSupply,
      is_b2b: Boolean(input.buyerGstin?.trim()),
      reverse_charge: false,
      sac_code: APP_CONFIG.billing.sacCode,
      description: `${pack.name} (${pack.validityDays}d validity)`,
      taxable_paise: gst.taxablePaise,
      cgst_paise: gst.cgstPaise,
      sgst_paise: gst.sgstPaise,
      igst_paise: gst.igstPaise,
      total_paise: gst.totalPaise,
      issued_at: now.toISOString(),
    };

    store.invoices.unshift(invoice);
    store.ledger.push({
      id: `led-${crypto.randomUUID().slice(0, 8)}`,
      company_id: store.demoEmployerCompanyId,
      credit_type: "job",
      delta: pack.credits,
      reason: "purchase",
      source_ref: `invoice:${invoice.invoice_number}`,
      grant_id: null,
      expires_at: new Date(now.getTime() + pack.validityDays * 86_400_000).toISOString(),
      notes: `${pack.name} (demo checkout)`,
      created_at: now.toISOString(),
    });

    return { ok: true, invoice, creditsAdded: pack.credits };
  });
}

export async function getInvoiceForDownload(id: string, actorUserId?: string | null, isAdmin = false) {
  if (isSupabaseConfigured()) {
    if (!actorUserId) return null;
    return sb.sbGetInvoiceById(id, actorUserId, isAdmin);
  }
  const invoice = (await readLocalStore()).invoices.find((i) => i.id === id) || null;
  return invoice ? { invoice, pdfPath: null } : null;
}

export async function submitVerification(input: {
  userId?: string | null;
  companyId?: string;
  method: VerificationMethod;
  email?: string;
}): Promise<{ ok: boolean; isProofOfControl?: boolean; message?: string; challengeToken?: string; error?: string }> {
  if (isSupabaseConfigured()) {
    if (!input.userId) return { ok: false, error: "Authentication required." };
    return sb.sbSubmitVerification({ userId: input.userId, method: input.method, email: input.email });
  }

  const store = await readLocalStore();
  const company = store.companies.find((c) => c.id === (input.companyId || store.demoEmployerCompanyId));
  if (!company) return { ok: false, error: "Company not found." };

  const validation = validateVerificationSubmission({
    method: input.method,
    companyDomain: company.domain,
    email: input.email,
  });
  if (!validation.valid) {
    return { ok: false, error: validation.error };
  }

  const challengeToken = validation.isProofOfControl ? `jpv_${crypto.randomBytes(10).toString("hex")}` : undefined;
  await mutateLocalStore((s) => {
    s.verifications.unshift({
      id: `ver-${crypto.randomUUID().slice(0, 8)}`,
      company_id: company.id,
      method: input.method,
      is_proof_of_control: validation.isProofOfControl,
      evidence: { email: input.email || null, domain: company.domain },
      challenge_token: challengeToken ?? null,
      status: "pending",
      created_at: new Date().toISOString(),
    });
    const c = s.companies.find((x) => x.id === company.id);
    if (c && c.verification_status === "unverified") c.verification_status = "pending";
  });

  return {
    ok: true,
    isProofOfControl: validation.isProofOfControl,
    challengeToken,
    message: validation.isProofOfControl
      ? `Submitted ${input.method} proof-of-control challenge. Pending admin confirmation.`
      : `Stored supporting identifier (${input.method}). Note: at least 1 proof-of-control check is still required before verification.`,
  };
}

export async function reviewJoinRequest(requestId: string, decision: "approved" | "rejected", actorUserId?: string | null) {
  if (isSupabaseConfigured()) {
    if (!actorUserId) return null;
    return sb.sbReviewJoinRequest(requestId, decision, actorUserId);
  }

  return mutateLocalStore((store) => {
    const req = store.joinRequests.find((r) => r.id === requestId);
    if (!req) return null;
    req.status = decision;
    return req;
  });
}

export async function getSeekerDashboardData(userId?: string | null) {
  if (isSupabaseConfigured()) {
    if (!userId) throw new Error("Authentication required.");
    return sb.sbGetSeekerDashboardData(userId);
  }

  const store = await readLocalStore();
  const seekerId = resolveLocalSeekerId(store, userId);
  const slugByJobId = new Map(store.jobs.map((j) => [j.id, j.slug]));
  const applications = store.applications
    .filter((a) => a.seeker_id === seekerId)
    .map((a) => ({
      ...a,
      job_slug: a.job_slug ?? slugByJobId.get(a.job_id),
    }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  return {
    applications,
    savedJobs: store.jobs
      .filter((j) => store.savedJobIds.includes(j.id))
      .map((j) => attachCompany(j, store.companies)),
    alerts: store.alerts.filter((a) => a.seeker_id === seekerId),
    consents: store.consents.filter((c) => c.user_id === seekerId),
  };
}

export async function getSeekerJobStates(
  userId?: string | null,
  jobIds?: string[]
): Promise<{
  savedJobIds: string[];
  applicationsByJobId: Record<
    string,
    { id: string; status: ApplicationStatus; created_at: string; status_updated_at: string }
  >;
}> {
  if (!userId) {
    return { savedJobIds: [], applicationsByJobId: {} };
  }
  if (isSupabaseConfigured()) {
    return sb.sbGetSeekerJobStates(userId, jobIds);
  }

  const store = await readLocalStore();
  const seekerId = resolveLocalSeekerId(store, userId);
  const filterSet = jobIds && jobIds.length > 0 ? new Set(jobIds) : null;
  const savedJobIds = store.savedJobIds.filter((id) => !filterSet || filterSet.has(id));
  const applicationsByJobId: Record<
    string,
    { id: string; status: ApplicationStatus; created_at: string; status_updated_at: string }
  > = {};

  for (const app of store.applications) {
    if (app.seeker_id !== seekerId) continue;
    if (filterSet && !filterSet.has(app.job_id)) continue;
    applicationsByJobId[app.job_id] = {
      id: app.id,
      status: app.status,
      created_at: app.created_at,
      status_updated_at: app.status_updated_at,
    };
  }

  return { savedJobIds, applicationsByJobId };
}

export async function getSeekerJobState(userId: string | null | undefined, jobId: string) {
  const states = await getSeekerJobStates(userId, [jobId]);
  return {
    saved: states.savedJobIds.includes(jobId),
    application: states.applicationsByJobId[jobId] ?? null,
  };
}

export async function toggleSavedJob(input: {
  jobId: string;
  seekerId: string;
  saved?: boolean;
}): Promise<{ ok: boolean; saved: boolean; error?: string }> {
  if (isSupabaseConfigured()) {
    return sb.sbToggleSavedJob(input);
  }

  return mutateLocalStore((store) => {
    const job = store.jobs.find((j) => j.id === input.jobId);
    if (!job) return { ok: false, saved: false, error: "Job not found." };

    const currentlySaved = store.savedJobIds.includes(input.jobId);
    const targetSaved = typeof input.saved === "boolean" ? input.saved : !currentlySaved;

    if (targetSaved && !currentlySaved) {
      store.savedJobIds.unshift(input.jobId);
    } else if (!targetSaved && currentlySaved) {
      store.savedJobIds = store.savedJobIds.filter((id) => id !== input.jobId);
    }
    return { ok: true, saved: targetSaved };
  });
}

export async function createJobAlert(query: JobAlertRecord["query"], frequency: "daily" | "weekly", userId?: string | null) {
  if (isSupabaseConfigured()) {
    if (!userId) throw new Error("Authentication required.");
    return sb.sbCreateJobAlert(userId, query, frequency);
  }

  return mutateLocalStore((store) => {
    const seekerId = resolveLocalSeekerId(store, userId);
    const alert: JobAlertRecord = {
      id: `alt-${crypto.randomUUID().slice(0, 8)}`,
      seeker_id: seekerId,
      query,
      frequency,
      active: true,
      unsubscribe_token: crypto.randomBytes(16).toString("hex"),
      created_at: new Date().toISOString(),
    };
    store.alerts.unshift(alert);
    return alert;
  });
}

export async function deleteJobAlert(alertId: string, userId?: string | null) {
  if (isSupabaseConfigured()) {
    if (!userId) throw new Error("Authentication required.");
    return sb.sbDeleteJobAlert(userId, alertId);
  }

  await mutateLocalStore((store) => {
    store.alerts = store.alerts.filter((a) => a.id !== alertId);
  });
}

export async function unsubscribeAlertByToken(token: string): Promise<boolean> {
  if (isSupabaseConfigured()) {
    return sb.sbUnsubscribeAlertByToken(token);
  }
  return mutateLocalStore((store) => {
    const target = store.alerts.find((a) => a.unsubscribe_token === token);
    if (!target) return false;
    target.active = false;
    return true;
  });
}

export async function exportSeekerDpdpData(userId?: string | null) {
  const data = await getSeekerDashboardData(userId);
  return {
    exported_at: new Date().toISOString(),
    notice_version: APP_CONFIG.noticeVersion,
    dpdp_act_basis: "DPDP Act 2023 + Rules 2025 (Data Principal Access Right)",
    ...data,
  };
}

export async function eraseSeekerAccount(userId?: string | null) {
  if (isSupabaseConfigured()) {
    if (!userId) throw new Error("Authentication required.");
    return sb.sbEraseSeekerAccount(userId);
  }
  return { ok: true, demo: true };
}

export async function getAdminDashboardData() {
  if (isSupabaseConfigured()) {
    const data = await sb.sbGetAdminDashboardData();
    const verifications = await sb.sbGetPendingVerifications(data.pendingCompanies.map((c) => c.id));
    return { ...data, verifications };
  }

  const store = await readLocalStore();
  const pendingJobs = store.jobs
    .filter((j) => j.status === "pending_review" || j.status === "flagged")
    .sort((a, b) => b.risk_score - a.risk_score)
    .map((j) => attachCompany(j, store.companies));
  const pendingCompanies = store.companies.filter((c) => c.verification_status === "pending" || c.verification_status === "unverified");
  const openReports = store.reports.filter((r) => r.status === "open" || r.status === "reviewing");

  return {
    pendingJobs,
    pendingCompanies,
    openReports,
    verifications: store.verifications.filter(
      (v) => v.status === "pending" && pendingCompanies.some((c) => c.id === v.company_id)
    ),
    sources: store.sources,
    metrics: {
      liveJobs: store.jobs.filter((j) => j.status === "live").length,
      flaggedJobs: store.jobs.filter((j) => j.status === "flagged").length,
      externalClicks: store.externalClicks.length,
      invoicesIssued: store.invoices.length,
      grossRevenuePaise: store.invoices.reduce((acc, inv) => acc + inv.total_paise, 0),
    },
  };
}

export class ModerationConflictError extends Error {}

export type ReportResolutionAction = "reviewing" | "dismiss" | "remove";

export async function resolveReport(input: {
  reportId: string;
  action: ReportResolutionAction;
  note?: string;
  actorUserId?: string | null;
}): Promise<{ ok: boolean; report?: ReportRecord; job?: JobRecord | null; error?: string; notFound?: boolean }> {
  if (isSupabaseConfigured()) {
    if (!input.actorUserId) return { ok: false, error: "Admin authentication required." };
    return sb.sbResolveReport(input.reportId, input.action, input.note ?? "", input.actorUserId);
  }

  return mutateLocalStore((store) => {
    const report = store.reports.find((r) => r.id === input.reportId);
    if (!report) return { ok: false, notFound: true, error: "Report not found." };
    if (report.status !== "open" && report.status !== "reviewing") {
      return { ok: false, error: `Report already ${report.status.replace("_", " ")}.` };
    }

    if (input.action === "reviewing") {
      report.status = "reviewing";
      return { ok: true, report, job: null };
    }

    if (input.action === "dismiss") {
      report.status = "resolved_dismissed";
      return { ok: true, report, job: null };
    }

    // remove: take the job down, strike the company, and close every open report on that job.
    const job = report.job_id ? store.jobs.find((j) => j.id === report.job_id) : undefined;
    const companyId = job?.company_id ?? report.company_id;
    const company = companyId ? store.companies.find((c) => c.id === companyId) : undefined;
    const removalReason = `Removed after report (${report.reason.replaceAll("_", " ")})${input.note?.trim() ? `: ${input.note.trim()}` : ""}`;

    if (job && job.status !== "rejected") {
      job.status = "rejected";
      job.rejection_reason = removalReason.slice(0, 300);
    }
    if (company) {
      company.strikes += 1;
      if (company.strikes >= STRIKE_SUSPENSION_THRESHOLD) company.is_suspended = true;
    }
    for (const r of store.reports) {
      const sameTarget = job ? r.job_id === job.id : r.id === report.id;
      if (sameTarget && (r.status === "open" || r.status === "reviewing")) {
        r.status = "resolved_removed";
      }
    }
    return { ok: true, report, job: job ? attachCompany(job, store.companies) : null };
  });
}

/** Companies are suspended from posting after this many upheld scam/quality strikes. */
export const STRIKE_SUSPENSION_THRESHOLD = 3;

export async function moderateJob(jobId: string, action: "approve" | "reject", reason?: string, actorUserId?: string | null) {
  if (isSupabaseConfigured()) {
    if (!actorUserId) throw new Error("Admin authentication required.");
    return sb.sbModerateJob(jobId, action, reason, actorUserId);
  }

  return mutateLocalStore((store) => {
    const job = store.jobs.find((j) => j.id === jobId);
    if (!job) return null;
    // Only queue items can be moderated; prevents double-incrementing approved_jobs_count on repeat clicks.
    if (job.status !== "pending_review" && job.status !== "flagged") {
      throw new ModerationConflictError(`Job is already ${job.status}; refresh the queue.`);
    }
    if (action === "approve") {
      job.status = "live";
      job.rejection_reason = null;
      const company = store.companies.find((c) => c.id === job.company_id);
      if (company) company.approved_jobs_count += 1;
    } else {
      job.status = "rejected";
      job.rejection_reason = reason || "Rejected by moderation for policy violation.";
    }
    return job;
  });
}

export async function verifyCompanyAdmin(
  companyId: string,
  decision: "verified" | "rejected",
  approvedMethods: VerificationMethod[],
  actorUserId?: string | null
) {
  if (isSupabaseConfigured()) {
    if (!actorUserId) return { ok: false, error: "Admin authentication required." };
    return sb.sbVerifyCompanyAdmin(companyId, decision, approvedMethods, actorUserId);
  }

  return mutateLocalStore((store) => {
    const company = store.companies.find((c) => c.id === companyId);
    if (!company) return { ok: false, error: "Company not found." };
    if (decision === "verified" && !canGrantCompanyVerification(approvedMethods)) {
      return {
        ok: false,
        error: "Blocked: at least 1 proof-of-control verification method is required (CIN/GSTIN string/LinkedIn URL alone cannot verify).",
      };
    }
    company.verification_status = decision;
    company.verified_methods = decision === "verified" ? approvedMethods : [];
    for (const v of store.verifications) {
      if (v.company_id === companyId && v.status === "pending") v.status = decision;
    }
    return { ok: true, company };
  });
}

export async function toggleImportSource(sourceId: string, active: boolean) {
  if (isSupabaseConfigured()) {
    return sb.sbToggleImportSource(sourceId, active);
  }

  return mutateLocalStore((store) => {
    const source = store.sources.find((s) => s.id === sourceId);
    if (!source) return null;
    source.active = active;
    return source;
  });
}

export async function createImportSource(input: {
  sourceType: "greenhouse" | "lever" | "ashby" | "workable" | "smartrecruiters" | "keka" | "schema_org";
  companyName: string;
  boardToken?: string | null;
  feedUrl?: string | null;
}) {
  const needsFeedUrl = input.sourceType === "keka" || input.sourceType === "schema_org";
  const cleanedToken = input.boardToken?.trim() || null;
  const cleanedFeedUrl = input.feedUrl?.trim() || null;

  if (needsFeedUrl) {
    if (!cleanedFeedUrl || !validateSafeExternalHttpsUrl(cleanedFeedUrl)) {
      return { ok: false as const, error: "Provide a valid public HTTPS feed URL." };
    }
  } else if (!cleanedToken || !/^[a-zA-Z0-9._-]{2,80}$/.test(cleanedToken)) {
    return { ok: false as const, error: "Provide a valid board token (letters, digits, '.', '_' or '-')." };
  }

  if (cleanedFeedUrl && !validateSafeExternalHttpsUrl(cleanedFeedUrl)) {
    return { ok: false as const, error: "Feed URL must be a valid public HTTPS URL." };
  }

  if (isSupabaseConfigured()) {
    return sb.sbCreateImportSource({
      sourceType: input.sourceType,
      companyName: input.companyName.trim(),
      boardToken: cleanedToken,
      feedUrl: cleanedFeedUrl,
    });
  }

  return mutateLocalStore((store) => {
    const duplicate = store.sources.find(
      (s) =>
        s.source_type === input.sourceType &&
        (cleanedToken ? s.board_token?.toLowerCase() === cleanedToken.toLowerCase() : s.feed_url === cleanedFeedUrl)
    );
    if (duplicate) {
      return { ok: false as const, error: "An ATS source with that adapter and token/URL already exists." };
    }
    const source = {
      id: `src-${crypto.randomUUID().slice(0, 8)}`,
      source_type: input.sourceType,
      company_name: input.companyName.trim(),
      board_token: cleanedToken,
      feed_url: cleanedFeedUrl,
      active: true,
      robots_ok: true,
      consecutive_failures: 0,
      last_run_at: null,
      last_status: "pending",
      last_fetched: 0,
      last_inserted: 0,
      last_expired: 0,
    };
    store.sources.unshift(source);
    return { ok: true as const, source };
  });
}

// ---------------------------------------------------------------------------
// v0.3.0 — Account & profile
// ---------------------------------------------------------------------------

export { ApplicationLockedError } from "@/lib/supabase-repo";

/** Records the DPDP `account_core` consent once per user (called after OTP and OAuth sign-in). */
export async function ensureAccountConsent(userId: string): Promise<void> {
  if (isSupabaseConfigured()) return sb.sbEnsureAccountConsent(userId);
  await mutateLocalStore((store) => {
    const seekerId = resolveLocalSeekerId(store, userId);
    const has = store.consents.some(
      (c) => c.user_id === seekerId && c.purpose === DPDP_PURPOSES.accountCore && !c.withdrawn_at
    );
    if (!has) {
      store.consents.push({
        user_id: seekerId,
        purpose: DPDP_PURPOSES.accountCore,
        notice_version: APP_CONFIG.noticeVersion,
        given_at: new Date().toISOString(),
        withdrawn_at: null,
      });
    }
  });
}

export async function getAccountProfile(userId: string, email: string | null): Promise<AccountProfile> {
  if (isSupabaseConfigured()) return sb.sbGetAccountProfile(userId, email || "");
  const store = await readLocalStore();
  const seekerId = resolveLocalSeekerId(store, userId);
  return store.accountProfiles[seekerId] ?? emptyAccountProfile(seekerId, email || "");
}

export async function updateAccountProfile(
  userId: string,
  email: string | null,
  input: AccountProfileUpdate
): Promise<{ ok: boolean; profile?: AccountProfile; error?: string }> {
  if (isSupabaseConfigured()) return sb.sbUpdateAccountProfile(userId, email || "", input);
  return mutateLocalStore((store) => {
    const seekerId = resolveLocalSeekerId(store, userId);
    const before = store.accountProfiles[seekerId] ?? emptyAccountProfile(seekerId, email || "");
    const after = applyAccountUpdate(before, input);
    store.accountProfiles[seekerId] = after;
    const nowIso = new Date().toISOString();
    if (after.db_visibility_opt_in && !before.db_visibility_opt_in) {
      store.consents.push({
        user_id: seekerId,
        purpose: DPDP_PURPOSES.resumeDatabase,
        notice_version: APP_CONFIG.noticeVersion,
        given_at: nowIso,
        withdrawn_at: null,
      });
    } else if (!after.db_visibility_opt_in && before.db_visibility_opt_in) {
      for (const c of store.consents) {
        if (c.user_id === seekerId && c.purpose === DPDP_PURPOSES.resumeDatabase && !c.withdrawn_at) c.withdrawn_at = nowIso;
      }
    }
    return { ok: true, profile: after };
  });
}

/** Saves (or clears with `null`) the seeker's default resume. Demo mode stores only the key + file name. */
export async function setAccountResume(
  userId: string,
  path: string | null,
  fileName: string | null
): Promise<{ ok: boolean; error?: string }> {
  if (isSupabaseConfigured()) return sb.sbSetResume(userId, path);
  return mutateLocalStore((store) => {
    const seekerId = resolveLocalSeekerId(store, userId);
    if (path !== null && !isValidResumePath(seekerId, path)) return { ok: false, error: "Invalid resume storage path." };
    const current = store.accountProfiles[seekerId] ?? emptyAccountProfile(seekerId, "");
    store.accountProfiles[seekerId] = {
      ...current,
      resume_path: path,
      resume_file_name: path ? (fileName || "resume.pdf").slice(0, 120) : null,
      updated_at: new Date().toISOString(),
    };
    return { ok: true };
  });
}

export async function getAccountResumeUrl(userId: string): Promise<string | null> {
  if (isSupabaseConfigured()) return sb.sbGetResumeSignedUrl(userId);
  return null; // demo mode never stores files
}

// ---------------------------------------------------------------------------
// v0.3.0 — Seeker withdraw
// ---------------------------------------------------------------------------

const LOCAL_WITHDRAWABLE: ApplicationStatus[] = ["applied", "viewed", "shortlisted", "interview", "offer"];

export async function withdrawApplication(
  applicationId: string,
  userId: string
): Promise<{ ok: boolean; status?: ApplicationStatus; error?: string; notFound?: boolean }> {
  if (isSupabaseConfigured()) return sb.sbWithdrawApplication(applicationId, userId);
  return mutateLocalStore((store) => {
    const seekerId = resolveLocalSeekerId(store, userId);
    const app = store.applications.find((a) => a.id === applicationId && a.seeker_id === seekerId);
    if (!app) return { ok: false, notFound: true, error: "Application not found." };
    if (!LOCAL_WITHDRAWABLE.includes(app.status)) {
      return { ok: false, error: `This application is already ${app.status} and can't be withdrawn.` };
    }
    app.status = "withdrawn";
    app.status_updated_at = new Date().toISOString();
    return { ok: true, status: app.status };
  });
}

// ---------------------------------------------------------------------------
// v0.3.0 — Search with experience / salary / sort / pagination
// ---------------------------------------------------------------------------

export interface JobSearchQuery extends JobSearchParams {
  experience?: number;
  min_salary_lpa?: number;
  sort?: "newest" | "salary";
  page?: number;
  pageSize?: number;
}

export async function searchLiveJobs(
  params: JobSearchQuery
): Promise<{ jobs: JobRecord[]; total: number; page: number; pageSize: number; pageCount: number }> {
  const pageSize = Math.min(Math.max(params.pageSize ?? 20, 1), 50);
  const page = Math.max(1, Math.floor(params.page ?? 1));
  const minSalaryInr = params.min_salary_lpa && params.min_salary_lpa > 0 ? Math.round(params.min_salary_lpa * 100_000) : 0;

  if (isSupabaseConfigured()) {
    const { jobs, total } = await sb.sbSearchLiveJobs({
      ...params,
      min_salary_inr: minSalaryInr || undefined,
      page,
      pageSize,
    });
    return { jobs, total, page, pageSize, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
  }

  let all = await listLiveJobs(params);
  if (typeof params.experience === "number") all = all.filter((j) => j.experience_min <= params.experience!);
  if (minSalaryInr) all = all.filter((j) => (j.salary_annual_inr_max ?? 0) >= minSalaryInr);
  if (params.sort === "salary") {
    all = [...all].sort((a, b) => (b.salary_annual_inr_max ?? -1) - (a.salary_annual_inr_max ?? -1));
  }
  const total = all.length;
  const start = (page - 1) * pageSize;
  return {
    jobs: all.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

// ---------------------------------------------------------------------------
// v0.3.0 — Employer job edit / refresh / team
// ---------------------------------------------------------------------------

export async function getEmployerJobForEdit(jobId: string, userId: string, isAdmin = false): Promise<JobRecord | null> {
  if (isSupabaseConfigured()) {
    if (isAdmin) return getJobById(jobId);
    return sb.sbGetJobForMember(jobId, userId);
  }
  const store = await readLocalStore();
  const job = store.jobs.find((j) => j.id === jobId);
  if (!job) return null;
  if (!isAdmin && job.company_id !== store.demoEmployerCompanyId) return null;
  return attachCompany(job, store.companies);
}

function buildJobEditFields(job: JobRecord, company: CompanyRecord | undefined, input: JobEditInput, cities: string[], posterEmail?: string | null) {
  const sanitizedHtml = sanitizeJobHtml(input.descriptionHtml);
  const plainText = stripHtmlToText(sanitizedHtml);
  const annualMax = normalizeAnnualInr(input.salaryMax, input.salaryPeriod, job.currency);
  const annualMin = normalizeAnnualInr(input.salaryMin, input.salaryPeriod, job.currency);
  const stipendMonthly =
    input.employmentType === "internship" && input.salaryPeriod === "stipend_month" ? input.salaryMin : null;
  const risk = assessJobRisk({
    title: input.title,
    descriptionText: plainText,
    posterEmail: posterEmail ?? undefined,
    companyVerificationStatus: company?.verification_status ?? "unverified",
    companyApprovedJobsCount: company?.approved_jobs_count ?? 0,
    isAgency: company?.is_agency ?? false,
    bondDisclosure: input.bondDisclosure,
    salaryAnnualInrMax: annualMax,
    employmentType: input.employmentType,
    stipendMonthlyInr: stipendMonthly,
  });
  const locations = cities.map((c) => normalizeCity(c));
  return {
    risk,
    fields: {
      title: input.title.trim(),
      description_html: sanitizedHtml,
      description_text: plainText,
      employment_type: input.employmentType,
      work_mode: input.workMode,
      locations,
      primary_city: locations[0].city,
      remote_india_eligible: input.workMode === "remote",
      salary_min: input.salaryMin,
      salary_max: input.salaryMax,
      salary_period: input.salaryPeriod,
      salary_annual_inr_min: annualMin,
      salary_annual_inr_max: annualMax,
      stipend_monthly_inr: stipendMonthly,
      experience_min: input.experienceMin,
      experience_max: input.experienceMax,
      notice_period_max_days: input.noticePeriodMaxDays,
      bond_disclosure: input.bondDisclosure,
      bond_details: input.bondDetails?.trim() || null,
      skills: input.skills,
      category: input.category,
      screening_questions: sanitizeScreeningQuestions(input.screeningQuestions),
      risk_score: risk.score,
      risk_reasons: risk.reasons,
    } satisfies Partial<JobRecord>,
  };
}

export async function editEmployerJob(input: {
  jobId: string;
  actorUserId: string;
  actorEmail?: string | null;
  isAdmin?: boolean;
  edit: JobEditInput;
}): Promise<{ ok: boolean; job?: JobRecord; requiresReview?: boolean; error?: string; notFound?: boolean }> {
  const job = await getEmployerJobForEdit(input.jobId, input.actorUserId, input.isAdmin);
  if (!job) return { ok: false, notFound: true, error: "Job not found." };

  const decision = decideJobEdit(job, input.edit);
  if (!decision.ok) return { ok: false, error: decision.error };
  const { fields, risk } = buildJobEditFields(job, job.company, input.edit, decision.cities, input.actorEmail);
  const nextStatus = statusAfterEdit(job.status, decision.requiresReview, risk.recommendedStatus);

  if (isSupabaseConfigured()) {
    const res = await sb.sbUpdateEmployerJob(job.id, input.actorUserId, {
      expectedStatus: job.status,
      nextStatus,
      fields,
      requiresReview: decision.requiresReview,
    });
    return { ...res, requiresReview: decision.requiresReview };
  }

  return mutateLocalStore((store) => {
    const target = store.jobs.find((j) => j.id === job.id);
    if (!target || target.status !== job.status) {
      return { ok: false, error: "This job changed while you were editing. Reload and try again." };
    }
    Object.assign(target, fields, { status: nextStatus });
    return { ok: true, job: attachCompany(target, store.companies), requiresReview: decision.requiresReview };
  });
}

export async function refreshEmployerJob(input: {
  jobId: string;
  actorUserId: string;
  isAdmin?: boolean;
}): Promise<{ ok: boolean; job?: JobRecord; error?: string; notFound?: boolean }> {
  if (isSupabaseConfigured()) return sb.sbRefreshJob(input.jobId, input.actorUserId);
  return mutateLocalStore((store) => {
    const job = store.jobs.find((j) => j.id === input.jobId);
    if (!job || (!input.isAdmin && job.company_id !== store.demoEmployerCompanyId)) {
      return { ok: false, notFound: true, error: "Job not found." };
    }
    const decision = decideJobRefresh(job);
    if (!decision.ok) return { ok: false, error: decision.error };
    const consumed = consumeDemoCredits(store, job.company_id, decision.credits, `refresh:${job.id}:${Date.now()}`, `Refreshed ${job.title}`);
    if (!consumed.ok) return { ok: false, error: consumed.error };
    const now = new Date();
    job.posted_at = now.toISOString();
    job.last_seen_at = now.toISOString();
    job.valid_through = new Date(now.getTime() + APP_CONFIG.paidTier.validityDays * 86_400_000).toISOString();
    job.status = "live";
    return { ok: true, job: attachCompany(job, store.companies) };
  });
}

export async function getCompanyTeam(userId: string): Promise<{
  members: CompanyMemberRecord[];
  myRole: "owner" | "admin" | "recruiter";
  pendingRequests: TeamJoinRequestRecord[];
} | null> {
  if (isSupabaseConfigured()) return sb.sbGetCompanyTeam(userId);
  const store = await readLocalStore();
  return {
    members: [
      {
        user_id: "demo-user",
        full_name: "Demo Owner",
        email: "demo@example.in",
        role: "owner",
        joined_at: store.ledger[0]?.created_at ?? new Date().toISOString(),
      },
      ...store.joinRequests
        .filter((r) => r.company_id === store.demoEmployerCompanyId && r.status === "approved")
        .map((r) => ({ user_id: r.user_id, full_name: "", email: r.email, role: "recruiter" as const, joined_at: r.created_at })),
    ],
    myRole: "owner",
    pendingRequests: store.joinRequests.filter((r) => r.company_id === store.demoEmployerCompanyId && r.status === "pending"),
  };
}

// ---------------------------------------------------------------------------
// v0.3.0 — Admin billing & ledger audit
// ---------------------------------------------------------------------------

export interface AdminBillingAudit {
  invoices: InvoiceRecord[];
  ledger: CreditLedgerEntry[];
  companyNames: Record<string, string>;
  balances: Record<string, number>;
}

export async function getAdminBillingAudit(): Promise<AdminBillingAudit> {
  if (isSupabaseConfigured()) return sb.sbGetAdminBillingAudit();
  const store = await readLocalStore();
  const companyIds = [...new Set(store.ledger.map((l) => l.company_id))];
  return {
    invoices: [...store.invoices].sort((a, b) => b.issued_at.localeCompare(a.issued_at)),
    ledger: [...store.ledger].sort((a, b) => b.created_at.localeCompare(a.created_at)),
    companyNames: Object.fromEntries(store.companies.map((c) => [c.id, c.name])),
    balances: Object.fromEntries(companyIds.map((id) => [id, getCreditBalance(store, id, "job")])),
  };
}

export type { CompanyVerificationRecord };
