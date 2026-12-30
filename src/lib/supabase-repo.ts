import crypto from "node:crypto";
import { APP_CONFIG } from "@/lib/config";
import { sendEmail } from "@/lib/email";
import { INDIAN_STATES, formatInrFromPaise } from "@/lib/gst";
import { escapeHtml } from "@/lib/html";
import { generateGstInvoicePdf } from "@/lib/invoice-pdf";
import { maskApplicantsForEmployer, type MaskedApplicantView } from "@/lib/masking";
import { normalizeAnnualInr, normalizeCity, slugify } from "@/lib/normalize";
import type { EmployerJobAction } from "@/lib/job-lifecycle";
import { calculateRequiredJobCredits, checkFreePostEligibility, getCreditPackByCode } from "@/lib/pricing";
import { assessJobRisk } from "@/lib/risk-score";
import { sanitizeJobHtml, stripHtmlToText } from "@/lib/sanitize";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { DPDP_PURPOSES, emptyAccountProfile, isValidResumePath, type AccountProfileUpdate } from "@/lib/account";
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
  JobSourceRecord,
  ReportReason,
  ReportRecord,
  SalaryPeriod,
  ScreeningQuestion,
  TeamJoinRequestRecord,
  VerificationMethod,
  WorkMode,
} from "@/lib/types";
import { extractDomainFromWebsite, shouldRequireJoinApproval, validateVerificationSubmission } from "@/lib/verification";

/** Thrown when an employer tries to change an application they may not touch (withdrawn / locked #21+). */
export class ApplicationLockedError extends Error {}

function requireAdminDb() {
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase is not configured.");
  return admin;
}

export async function sbGetUserCompanyMembership(userId: string): Promise<{
  company: CompanyRecord;
  memberRole: "owner" | "admin" | "recruiter";
} | null> {
  const db = requireAdminDb();
  const { data } = await db
    .from("company_members")
    .select("role, company:companies(*)")
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!data || !data.company) return null;
  return {
    company: data.company as unknown as CompanyRecord,
    memberRole: data.role as "owner" | "admin" | "recruiter",
  };
}

export async function sbIsCompanyMember(userId: string, companyId: string): Promise<boolean> {
  const db = requireAdminDb();
  const { data } = await db
    .from("company_members")
    .select("role")
    .eq("company_id", companyId)
    .eq("user_id", userId)
    .maybeSingle();
  return Boolean(data);
}

export async function sbOnboardEmployerCompany(input: {
  userId: string;
  userEmail: string;
  name: string;
  website: string;
  legalName: string | null;
  gstin: string | null;
  billingStateCode: string;
  description: string | null;
  isAgency: boolean;
}): Promise<{ ok: boolean; mode?: "created" | "join_request"; company_name?: string; error?: string }> {
  const db = requireAdminDb();
  const domain = extractDomainFromWebsite(input.website);
  const requireJoinApproval = shouldRequireJoinApproval(input.userEmail, domain);

  const { data, error } = await db.rpc("rpc_onboard_employer_company", {
    p_user_id: input.userId,
    p_user_email: input.userEmail,
    p_name: input.name,
    p_slug: slugify(input.name) || "company",
    p_website: input.website,
    p_domain: domain || "",
    p_description: input.description,
    p_legal_name: input.legalName,
    p_gstin: input.gstin,
    p_billing_state_code: input.billingStateCode.padStart(2, "0"),
    p_is_agency: input.isAgency,
    p_require_join_approval: requireJoinApproval,
  });

  if (error) {
    return { ok: false, error: error.message };
  }
  const res = data as { mode: "created" | "join_request"; company_name: string };
  return { ok: true, mode: res.mode, company_name: res.company_name };
}

export async function sbApplyToJob(input: {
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
  const db = requireAdminDb();

  const { data: jobRow } = await db
    .from("jobs")
    .select("*, company:companies(id, name)")
    .eq("id", input.jobId)
    .maybeSingle();

  const job = jobRow as unknown as (JobRecord & { company?: { id: string; name: string } }) | null;
  if (!job || job.status !== "live" || job.apply_type !== "native" || new Date(job.valid_through).getTime() <= Date.now()) {
    return { ok: false, error: "Job is not open for native applications." };
  }

  if (input.resumePath && !input.resumePath.startsWith(`${input.seekerId}/`)) {
    return { ok: false, error: "Invalid resume attachment path." };
  }

  await db
    .from("profiles")
    .update({
      full_name: input.seekerName.trim(),
      phone: input.seekerPhone?.trim() || null,
      city: input.seekerCity?.trim() || null,
    })
    .eq("id", input.seekerId);

  await db.from("seeker_profiles").upsert(
    {
      user_id: input.seekerId,
      headline: input.seekerHeadline?.trim() || "Job Seeker",
      current_city: input.seekerCity?.trim() || null,
      notice_period_days: input.noticePeriodDays ?? null,
      ...(input.resumePath ? { resume_path: input.resumePath } : {}),
    },
    { onConflict: "user_id" }
  );

  await db.from("consents").insert({
    user_id: input.seekerId,
    purpose: "job_application",
    notice_version: APP_CONFIG.noticeVersion,
  });

  const jdSnapshot = {
    title: job.title,
    salary_min: job.salary_min,
    salary_max: job.salary_max,
    currency: job.currency,
    salary_period: job.salary_period,
    bond_disclosure: job.bond_disclosure,
    work_mode: job.work_mode,
    description_text: job.description_text,
  };

  const { data: appRow, error } = await db
    .from("applications")
    .insert({
      job_id: job.id,
      seeker_id: input.seekerId,
      status: "applied",
      answers: input.answers,
      resume_snapshot_path: input.resumePath || null,
      jd_snapshot: jdSnapshot,
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "You have already applied to this role." };
    }
    return { ok: false, error: error.message };
  }

  await sendEmail({
    to: input.seekerEmail.trim().toLowerCase(),
    stream: "transactional",
    subject: `Application received: ${job.title} at ${job.company?.name || "Employer"}`,
    html: `<p>Hi ${escapeHtml(input.seekerName.trim())},</p><p>Your application for <strong>${escapeHtml(job.title)}</strong> at <strong>${escapeHtml(job.company?.name || "the employer")}</strong> was submitted with a frozen JD snapshot.</p><p>Track updates anytime in your <a href="${APP_CONFIG.appUrl}/seeker">Seeker Dashboard</a>.</p>`,
  }).catch(() => undefined);

  return {
    ok: true,
    application: {
      id: appRow.id,
      job_id: appRow.job_id,
      job_title: job.title,
      job_slug: job.slug,
      company_name: job.company?.name || "Employer",
      seeker_id: input.seekerId,
      seeker_name: input.seekerName.trim(),
      seeker_email: input.seekerEmail.trim().toLowerCase(),
      seeker_phone: input.seekerPhone?.trim() || null,
      seeker_headline: input.seekerHeadline?.trim() || "Job Seeker",
      seeker_city: input.seekerCity?.trim() || null,
      notice_period_days: input.noticePeriodDays ?? null,
      resume_url: null,
      status: appRow.status,
      answers: appRow.answers,
      jd_snapshot: jdSnapshot,
      created_at: appRow.created_at,
      status_updated_at: appRow.status_updated_at,
    },
  };
}

export async function sbCreateJobReport(input: {
  jobId: string | null;
  companyId: string | null;
  reporterId?: string | null;
  reporterEmail?: string | null;
  reason: ReportReason;
  details: string;
}): Promise<ReportRecord> {
  const db = requireAdminDb();
  const { data, error } = await db.rpc("rpc_submit_job_report", {
    p_job_id: input.jobId,
    p_company_id: input.companyId,
    p_reporter_id: input.reporterId ?? null,
    p_reporter_email: input.reporterEmail || null,
    p_reason: input.reason,
    p_details: input.details,
  });
  if (error) throw new Error(error.message);

  const adminEmail = (process.env.ADMIN_EMAILS || "").split(",")[0]?.trim();
  if (adminEmail) {
    await sendEmail({
      to: adminEmail,
      stream: "transactional",
      subject: `[Report] ${input.reason} on job ${input.jobId || "company"}`,
      html: `<p>New report submitted (${escapeHtml(input.reason)}):</p><p>${escapeHtml(input.details)}</p><p><a href="${APP_CONFIG.appUrl}/admin">Open Moderation Queue</a></p>`,
    }).catch(() => undefined);
  }

  return data as unknown as ReportRecord;
}

function computeActiveLedgerBalance(entries: CreditLedgerEntry[], creditType: CreditLedgerEntry["credit_type"] = "job"): number {
  const nowMs = Date.now();
  const activeGrantIds = new Set(
    entries
      .filter((e) => e.credit_type === creditType && e.delta > 0 && (!e.expires_at || new Date(e.expires_at).getTime() > nowMs))
      .map((e) => e.id)
  );
  return entries
    .filter((e) => {
      if (e.credit_type !== creditType) return false;
      if (e.delta > 0) return activeGrantIds.has(e.id);
      return !e.grant_id || activeGrantIds.has(e.grant_id);
    })
    .reduce((acc, e) => acc + e.delta, 0);
}

function mapDbInvoice(row: Record<string, unknown>, description = "Job Credit Pack"): InvoiceRecord {
  const stateCode = String(row.buyer_state_code || "10").padStart(2, "0");
  return {
    id: String(row.id),
    invoice_number: String(row.invoice_number),
    financial_year: String(row.financial_year),
    company_id: String(row.company_id),
    seller_name: APP_CONFIG.billing.sellerName,
    seller_gstin: (row.seller_gstin as string | null) ?? (APP_CONFIG.billing.sellerGstin || null),
    seller_state_code: String(row.seller_state_code || APP_CONFIG.billing.sellerStateCode).padStart(2, "0"),
    seller_address: APP_CONFIG.billing.sellerAddress,
    buyer_name: String(row.buyer_name),
    buyer_gstin: (row.buyer_gstin as string | null) ?? null,
    buyer_state_code: stateCode,
    buyer_address: String(row.buyer_address || ""),
    place_of_supply: INDIAN_STATES[stateCode] ? `${INDIAN_STATES[stateCode]} (${stateCode})` : String(row.place_of_supply || stateCode),
    is_b2b: Boolean(row.is_b2b),
    reverse_charge: Boolean(row.reverse_charge),
    sac_code: String(row.sac_code || APP_CONFIG.billing.sacCode),
    description,
    taxable_paise: Number(row.taxable_paise),
    cgst_paise: Number(row.cgst_paise),
    sgst_paise: Number(row.sgst_paise),
    igst_paise: Number(row.igst_paise),
    total_paise: Number(row.total_paise),
    issued_at: String(row.issued_at),
  };
}

export async function sbGetEmployerDashboardData(userId: string) {
  const db = requireAdminDb();
  const membership = await sbGetUserCompanyMembership(userId);

  if (!membership) {
    const { data: pendingRequests } = await db
      .from("team_join_requests")
      .select("*, company:companies(name)")
      .eq("user_id", userId)
      .eq("status", "pending");
    return {
      needsOnboarding: true as const,
      pendingMyJoinRequests: (pendingRequests || []) as Array<TeamJoinRequestRecord & { company?: { name: string } }>,
      company: null,
      jobs: [] as JobRecord[],
      creditsAvailable: 0,
      ledger: [] as CreditLedgerEntry[],
      invoices: [] as InvoiceRecord[],
      joinRequests: [] as TeamJoinRequestRecord[],
      applicantCounts: {} as Record<string, number>,
      freeEligibility: { eligible: false, reason: "Complete company setup first." },
    };
  }

  const { company } = membership;
  const [{ data: jobsData }, { data: ledgerData }, { data: invoicesData }, { data: joinReqData }] =
    await Promise.all([
      db.from("jobs").select("*").eq("company_id", company.id).order("posted_at", { ascending: false }),
      db.from("credit_ledger").select("*").eq("company_id", company.id).order("created_at", { ascending: false }),
      db.from("invoices").select("*").eq("company_id", company.id).order("issued_at", { ascending: false }),
      db.from("team_join_requests").select("*").eq("company_id", company.id).eq("status", "pending").order("created_at", { ascending: false }),
    ]);

  const jobs = (jobsData || []) as unknown as JobRecord[];
  const ledger = (ledgerData || []) as unknown as CreditLedgerEntry[];
  const jobIds = jobs.map((j) => j.id);

  const applicantCounts: Record<string, number> = {};
  if (jobIds.length > 0) {
    const { data: appRows } = await db.from("applications").select("job_id").in("job_id", jobIds);
    for (const r of appRows || []) {
      applicantCounts[r.job_id] = (applicantCounts[r.job_id] || 0) + 1;
    }
  }

  const activeFreeJobsCount = jobs.filter((j) => j.is_free_post && (j.status === "live" || j.status === "pending_review")).length;
  const lastFreeJob = jobs.filter((j) => j.is_free_post).sort((a, b) => b.posted_at.localeCompare(a.posted_at))[0];

  return {
    needsOnboarding: false as const,
    pendingMyJoinRequests: [],
    company,
    jobs,
    creditsAvailable: computeActiveLedgerBalance(ledger, "job"),
    ledger,
    invoices: (invoicesData || []).map((row) => mapDbInvoice(row as Record<string, unknown>)),
    joinRequests: (joinReqData || []) as unknown as TeamJoinRequestRecord[],
    applicantCounts,
    freeEligibility: checkFreePostEligibility({
      activeFreeJobsCount,
      lastFreePostAt: lastFreeJob?.posted_at ?? null,
    }),
  };
}

export async function sbPublishEmployerJob(input: {
  actorUserId: string;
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
  const db = requireAdminDb();
  const membership = await sbGetUserCompanyMembership(input.actorUserId);
  if (!membership) {
    return { ok: false, error: "Create or join an employer workspace before posting jobs." };
  }
  const { company } = membership;

  const cleanCities = input.cities.map((c) => c.trim()).filter(Boolean);
  if (cleanCities.length === 0) return { ok: false, error: "Select at least one city or Remote." };

  let requiredCredits = 0;
  try {
    requiredCredits = calculateRequiredJobCredits(cleanCities.length, input.isFreePost);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Invalid city selection." };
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

  const validityDays = input.isFreePost ? APP_CONFIG.freeTier.validityDays : APP_CONFIG.paidTier.validityDays;
  const locations = cleanCities.map((c) => normalizeCity(c));

  const { data, error } = await db.rpc("rpc_publish_employer_job", {
    p_company_id: company.id,
    p_actor_id: input.actorUserId,
    p_slug: `${slugify(input.title)}-${slugify(company.name)}`,
    p_title: input.title.trim(),
    p_description_html: sanitizedHtml,
    p_description_text: plainText,
    p_employment_type: input.employmentType,
    p_work_mode: input.workMode,
    p_locations: locations,
    p_primary_city: locations[0].city,
    p_country_code: "IN",
    p_remote_india_eligible: input.workMode === "remote",
    p_currency: input.currency.toUpperCase(),
    p_salary_min: input.salaryMin,
    p_salary_max: input.salaryMax,
    p_salary_period: input.salaryPeriod,
    p_salary_annual_inr_min: annualMin,
    p_salary_annual_inr_max: annualMax,
    p_stipend_monthly_inr: stipendMonthly,
    p_experience_min: input.experienceMin,
    p_experience_max: input.experienceMax,
    p_notice_period_max_days: input.noticePeriodMaxDays,
    p_bond_disclosure: input.bondDisclosure,
    p_bond_details: input.bondDetails?.trim() || null,
    p_skills: input.skills,
    p_category: input.category,
    p_screening_questions: input.screeningQuestions,
    p_is_free_post: input.isFreePost,
    p_required_credits: requiredCredits,
    p_visible_applicants_cap: input.isFreePost ? APP_CONFIG.freeTier.visibleApplicants : null,
    p_contacts_masked: input.isFreePost ? APP_CONFIG.freeTier.contactsMasked : false,
    p_status: risk.recommendedStatus,
    p_risk_score: risk.score,
    p_risk_reasons: risk.reasons,
    p_validity_days: validityDays,
  });

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true, job: data as unknown as JobRecord };
}

export async function sbGetMaskedApplicantsForJob(
  jobId: string,
  actorUserId: string,
  isAdmin = false
): Promise<{
  job: JobRecord;
  totalCount: number;
  visibleCount: number;
  lockedCount: number;
  applicants: MaskedApplicantView[];
} | null> {
  const db = requireAdminDb();
  const { data: jobRow } = await db.from("jobs").select("*").eq("id", jobId).maybeSingle();
  if (!jobRow) return null;

  if (!isAdmin) {
    const { data: member } = await db
      .from("company_members")
      .select("role")
      .eq("company_id", jobRow.company_id)
      .eq("user_id", actorUserId)
      .maybeSingle();
    if (!member) return null;
  }

  const { data: rows } = await db
    .from("applications")
    .select("*, profile:profiles(full_name, email, phone, city, seeker_profiles(headline, current_city, notice_period_days, resume_path))")
    .eq("job_id", jobId)
    .order("created_at", { ascending: true });

  const records: ApplicationRecord[] = await Promise.all(
    (rows || []).map(async (r: Record<string, unknown>) => {
      const profile = (r.profile as Record<string, unknown> | null) || {};
      const spRaw = profile.seeker_profiles;
      const sp = (Array.isArray(spRaw) ? spRaw[0] : spRaw) as Record<string, unknown> | undefined;
      const resumePath = (r.resume_snapshot_path as string | null) || (sp?.resume_path as string | null) || null;

      let signedResumeUrl: string | null = null;
      if (resumePath && !jobRow.contacts_masked) {
        const { data: signed } = await db.storage.from("resumes").createSignedUrl(resumePath, 300);
        signedResumeUrl = signed?.signedUrl ?? null;
      }

      return {
        id: String(r.id),
        job_id: String(r.job_id),
        seeker_id: String(r.seeker_id),
        seeker_name: String(profile.full_name || "Candidate"),
        seeker_email: String(profile.email || ""),
        seeker_phone: (profile.phone as string | null) ?? null,
        seeker_headline: String(sp?.headline || "Job Seeker"),
        seeker_city: (sp?.current_city as string | null) ?? (profile.city as string | null) ?? null,
        notice_period_days: (sp?.notice_period_days as number | null) ?? null,
        resume_url: signedResumeUrl,
        status: r.status as ApplicationStatus,
        answers: (r.answers as Record<string, string>) || {},
        employer_notes: (r.employer_notes as string | null) ?? null,
        jd_snapshot: r.jd_snapshot as ApplicationRecord["jd_snapshot"],
        created_at: String(r.created_at),
        status_updated_at: String(r.status_updated_at),
      };
    })
  );

  const masked = maskApplicantsForEmployer(records, {
    isFreePost: Boolean(jobRow.is_free_post),
    visibleApplicantsCap: jobRow.visible_applicants_cap as number | null,
    contactsMasked: Boolean(jobRow.contacts_masked),
    screeningQuestions: (jobRow.screening_questions as ScreeningQuestion[] | null) ?? [],
  });

  return { job: jobRow as unknown as JobRecord, ...masked };
}

export async function sbUpdateApplicationStatus(
  applicationId: string,
  status: ApplicationStatus | undefined,
  actorUserId: string,
  employerNotes?: string | null
) {
  const db = requireAdminDb();
  const { data: appRow } = await db
    .from("applications")
    .select(
      "*, job:jobs(id, title, company_id, is_free_post, visible_applicants_cap, company:companies(name)), profile:profiles(full_name, email)"
    )
    .eq("id", applicationId)
    .maybeSingle();

  if (!appRow || !appRow.job) return null;
  const job = appRow.job as unknown as {
    id: string;
    title: string;
    company_id: string;
    is_free_post: boolean;
    visible_applicants_cap: number | null;
    company?: { name: string };
  };

  const { data: member } = await db
    .from("company_members")
    .select("role")
    .eq("company_id", job.company_id)
    .eq("user_id", actorUserId)
    .maybeSingle();
  if (!member) return null;

  if (status && appRow.status === "withdrawn") {
    throw new ApplicationLockedError("The candidate withdrew this application; its status can't be changed.");
  }
  if (job.is_free_post) {
    const cap = job.visible_applicants_cap ?? APP_CONFIG.freeTier.visibleApplicants;
    const { count: earlier } = await db
      .from("applications")
      .select("id", { count: "exact", head: true })
      .eq("job_id", job.id)
      .lt("created_at", String(appRow.created_at));
    if ((earlier ?? 0) >= cap) {
      throw new ApplicationLockedError(`Applicant is locked beyond #${cap} on a Free post. Upgrade the job to manage them.`);
    }
  }

  const nowIso = new Date().toISOString();
  const updatePayload: Record<string, unknown> = {};
  if (status) {
    updatePayload.status = status;
    updatePayload.status_updated_at = nowIso;
    if (!appRow.first_viewed_at && status !== "applied") {
      updatePayload.first_viewed_at = nowIso;
    }
  }
  if (employerNotes !== undefined) {
    updatePayload.employer_notes = employerNotes ? employerNotes.trim().slice(0, 1000) : null;
  }
  if (Object.keys(updatePayload).length === 0) return appRow;

  const { data: updated, error } = await db
    .from("applications")
    .update(updatePayload)
    .eq("id", applicationId)
    .select("*")
    .single();

  if (error || !updated) return null;

  const seekerProfile = appRow.profile as unknown as { full_name?: string; email?: string } | null;
  if (seekerProfile?.email && status && ["shortlisted", "interview", "offer", "hired", "rejected"].includes(status)) {
    await sendEmail({
      to: seekerProfile.email,
      stream: "transactional",
      subject: `Application update: ${job.title} (${status})`,
      html: `<p>Hi ${escapeHtml(seekerProfile.full_name || "there")},</p><p><strong>${escapeHtml(job.company?.name || "The employer")}</strong> updated your application status for <strong>${escapeHtml(job.title)}</strong> to <strong style="text-transform:capitalize;">${escapeHtml(status)}</strong>.</p><p><a href="${APP_CONFIG.appUrl}/seeker">View application status</a></p>`,
    }).catch(() => undefined);
  }

  return updated;
}

/**
 * Employer pause / close / reopen. Transition rules are enforced atomically inside
 * rpc_update_employer_job_status (0006) and mirror src/lib/job-lifecycle.ts.
 */
export async function sbUpdateEmployerJobStatus(
  jobId: string,
  action: EmployerJobAction,
  actorUserId: string
): Promise<{ ok: boolean; job?: JobRecord; error?: string; notFound?: boolean }> {
  const db = requireAdminDb();
  const { data: jobRow } = await db.from("jobs").select("id, company_id").eq("id", jobId).maybeSingle();
  if (!jobRow) return { ok: false, notFound: true, error: "Job not found." };

  const isMember = await sbIsCompanyMember(actorUserId, String(jobRow.company_id));
  if (!isMember) return { ok: false, notFound: true, error: "Job not found." };

  const { data, error } = await db.rpc("rpc_update_employer_job_status", {
    p_job_id: jobId,
    p_company_id: jobRow.company_id,
    p_actor_id: actorUserId,
    p_action: action,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true, job: data as unknown as JobRecord };
}

export async function sbUpgradeFreeJob(jobId: string, actorUserId: string) {
  const db = requireAdminDb();
  const membership = await sbGetUserCompanyMembership(actorUserId);
  if (!membership) return { ok: false, error: "Employer workspace not found." };

  const { data, error } = await db.rpc("rpc_upgrade_free_job", {
    p_job_id: jobId,
    p_company_id: membership.company.id,
    p_actor_id: actorUserId,
  });

  if (error) return { ok: false, error: error.message };
  return { ok: true, job: data as unknown as JobRecord };
}

export async function sbCreateBillingOrder(input: {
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
}): Promise<{ ok: boolean; orderId?: string; error?: string }> {
  const db = requireAdminDb();
  const membership = await sbGetUserCompanyMembership(input.userId);
  if (!membership) return { ok: false, error: "Complete employer company setup before purchasing credits." };

  const pack = getCreditPackByCode(input.packCode);
  if (!pack) return { ok: false, error: "Invalid Phase 1a credit pack." };

  const { data: priceRow } = await db
    .from("plan_prices")
    .select("id")
    .eq("code", pack.code)
    .maybeSingle();

  if (!priceRow) {
    return { ok: false, error: `Plan price '${pack.code}' missing in database (run 0004_seed_plans.sql).` };
  }

  const { data: order, error: orderErr } = await db
    .from("orders")
    .insert({
      company_id: membership.company.id,
      created_by: input.userId,
      subtotal_paise: input.subtotalPaise,
      gst_paise: input.gstPaise,
      total_paise: input.totalPaise,
      currency: "INR",
      billing_name: input.buyerName.trim(),
      billing_gstin: input.buyerGstin,
      billing_state_code: input.buyerStateCode.padStart(2, "0"),
      billing_address: input.buyerAddress.trim(),
      status: "created",
      razorpay_order_id: input.razorpayOrderId,
    })
    .select("id")
    .single();

  if (orderErr || !order) return { ok: false, error: orderErr?.message || "Failed to persist order." };

  const { error: itemErr } = await db.from("order_items").insert({
    order_id: order.id,
    plan_price_id: priceRow.id,
    description: `${pack.name} (${pack.validityDays}d validity)`,
    qty: 1,
    unit_price_paise: pack.amountPaise,
    gst_rate: APP_CONFIG.billing.gstRatePct,
    line_subtotal_paise: pack.amountPaise,
  });

  if (itemErr) return { ok: false, error: itemErr.message };
  return { ok: true, orderId: order.id };
}

export async function sbFulfillPaidOrder(input: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  paymentMethod: string;
  amountPaise: number;
  rawPayload: Record<string, unknown>;
}) {
  const db = requireAdminDb();
  const { data, error } = await db.rpc("rpc_fulfill_razorpay_order", {
    p_razorpay_order_id: input.razorpayOrderId,
    p_razorpay_payment_id: input.razorpayPaymentId,
    p_payment_method: input.paymentMethod,
    p_amount_paise: input.amountPaise,
    p_raw_payload: input.rawPayload,
    p_seller_gstin: APP_CONFIG.billing.sellerGstin,
    p_seller_state_code: APP_CONFIG.billing.sellerStateCode,
    p_invoice_prefix: APP_CONFIG.billing.invoicePrefix,
    p_sac_code: APP_CONFIG.billing.sacCode,
  });

  if (error) throw new Error(error.message);
  const fulfilled = data as {
    already_fulfilled: boolean;
    order_id: string;
    invoice_id: string;
    invoice_number: string;
    company_id: string;
    credits_added?: number;
  };

  if (fulfilled.invoice_id && !fulfilled.already_fulfilled) {
    const { data: invRow } = await db.from("invoices").select("*").eq("id", fulfilled.invoice_id).maybeSingle();
    const { data: itemRow } = await db
      .from("order_items")
      .select("description")
      .eq("order_id", fulfilled.order_id)
      .limit(1)
      .maybeSingle();

    if (invRow) {
      const invoice = mapDbInvoice(invRow as Record<string, unknown>, itemRow?.description || "Job Credit Pack");
      const pdfBytes = await generateGstInvoicePdf(invoice);
      const pdfPath = `${fulfilled.company_id}/${invoice.id}.pdf`;
      const { error: uploadErr } = await db.storage
        .from("invoices")
        .upload(pdfPath, pdfBytes, { contentType: "application/pdf", upsert: true });
      if (!uploadErr) {
        await db.from("invoices").update({ pdf_path: pdfPath }).eq("id", invoice.id);
      }

      const { data: orderRow } = await db
        .from("orders")
        .select("created_by, profile:profiles(email, full_name)")
        .eq("id", fulfilled.order_id)
        .maybeSingle();
      const buyerEmail = (orderRow?.profile as unknown as { email?: string } | null)?.email;
      if (buyerEmail) {
        await sendEmail({
          to: buyerEmail,
          stream: "transactional",
          subject: `Tax Invoice ${invoice.invoice_number} — ${formatInrFromPaise(invoice.total_paise)}`,
          html: `<p>Thank you for your purchase on ${escapeHtml(APP_CONFIG.appName)}.</p><p><strong>Invoice:</strong> ${escapeHtml(invoice.invoice_number)}<br/><strong>Amount:</strong> ${escapeHtml(formatInrFromPaise(invoice.total_paise))} (incl. 18% GST)<br/><strong>Credits added:</strong> ${escapeHtml(fulfilled.credits_added ?? "")}</p><p><a href="${APP_CONFIG.appUrl}/employer/billing">Download GST Invoice PDF</a></p>`,
        }).catch(() => undefined);
      }
    }
  }

  return fulfilled;
}

export async function sbGetInvoiceById(id: string, actorUserId: string, isAdmin = false): Promise<{
  invoice: InvoiceRecord;
  pdfPath: string | null;
} | null> {
  const db = requireAdminDb();
  const { data: row } = await db
    .from("invoices")
    .select("*, payment:payments(order_id)")
    .eq("id", id)
    .maybeSingle();
  if (!row) return null;

  if (!isAdmin) {
    const { data: member } = await db
      .from("company_members")
      .select("role")
      .eq("company_id", row.company_id)
      .eq("user_id", actorUserId)
      .maybeSingle();
    if (!member) return null;
  }

  const orderId = (row.payment as unknown as { order_id?: string } | null)?.order_id;
  let description = "Job Credit Pack";
  if (orderId) {
    const { data: item } = await db.from("order_items").select("description").eq("order_id", orderId).limit(1).maybeSingle();
    if (item?.description) description = item.description;
  }

  return {
    invoice: mapDbInvoice(row as Record<string, unknown>, description),
    pdfPath: (row.pdf_path as string | null) ?? null,
  };
}

export async function sbSubmitVerification(input: {
  userId: string;
  method: VerificationMethod;
  email?: string;
}): Promise<{ ok: boolean; isProofOfControl?: boolean; message?: string; challengeToken?: string; error?: string }> {
  const db = requireAdminDb();
  const membership = await sbGetUserCompanyMembership(input.userId);
  if (!membership) return { ok: false, error: "Create an employer workspace first." };
  if (membership.memberRole === "recruiter") {
    return { ok: false, error: "Only company owners or admins can submit verification." };
  }

  const { company } = membership;
  const validation = validateVerificationSubmission({
    method: input.method,
    companyDomain: company.domain,
    email: input.email,
  });
  if (!validation.valid) {
    return { ok: false, error: validation.error };
  }

  const challengeToken = validation.isProofOfControl ? `jpv_${crypto.randomBytes(10).toString("hex")}` : null;

  const { error } = await db.from("company_verifications").insert({
    company_id: company.id,
    method: input.method,
    is_proof_of_control: validation.isProofOfControl,
    evidence: { email: input.email || null, domain: company.domain },
    challenge_token: challengeToken,
    status: "pending",
    submitted_by: input.userId,
  });
  if (error) return { ok: false, error: error.message };

  await db
    .from("companies")
    .update({ verification_status: "pending" })
    .eq("id", company.id)
    .eq("verification_status", "unverified");

  const adminEmail = (process.env.ADMIN_EMAILS || "").split(",")[0]?.trim();
  if (adminEmail) {
    await sendEmail({
      to: adminEmail,
      stream: "transactional",
      subject: `Verification submitted: ${company.name} (${input.method})`,
      html: `<p><strong>${escapeHtml(company.name)}</strong> submitted <code>${escapeHtml(input.method)}</code> (PoC: ${validation.isProofOfControl}).</p><p><a href="${APP_CONFIG.appUrl}/admin">Review in Admin Console</a></p>`,
    }).catch(() => undefined);
  }

  return {
    ok: true,
    isProofOfControl: validation.isProofOfControl,
    challengeToken: challengeToken ?? undefined,
    message: validation.isProofOfControl
      ? input.method === "dns_txt"
        ? `Submitted DNS TXT challenge. Add TXT record "jobportal-verify=${challengeToken}" on ${company.domain}; pending admin verification.`
        : input.method === "meta_tag"
          ? `Submitted meta tag challenge. Add <meta name="jobportal-verify" content="${challengeToken}"> on ${company.domain}; pending admin verification.`
          : `Submitted ${input.method} proof-of-control challenge. Pending admin confirmation.`
      : `Stored supporting identifier (${input.method}). Note: at least 1 proof-of-control check is still required before verification.`,
  };
}

export async function sbReviewJoinRequest(requestId: string, decision: "approved" | "rejected", actorUserId: string) {
  const db = requireAdminDb();
  const { error } = await db.rpc("rpc_review_join_request", {
    p_request_id: requestId,
    p_decision: decision,
    p_reviewer_id: actorUserId,
  });
  if (error) return null;
  const { data } = await db.from("team_join_requests").select("*").eq("id", requestId).maybeSingle();
  return data as unknown as TeamJoinRequestRecord | null;
}

export async function sbGetSeekerDashboardData(userId: string) {
  const db = requireAdminDb();
  const [{ data: appsData }, { data: savedData }, { data: alertsData }, { data: consentsData }] =
    await Promise.all([
      db
        .from("applications")
        .select("*, job:jobs(title, slug, company:companies(name))")
        .eq("seeker_id", userId)
        .order("created_at", { ascending: false }),
      db
        .from("saved_jobs")
        .select("job:jobs(*, company:companies(*))")
        .eq("seeker_id", userId)
        .order("created_at", { ascending: false }),
      db.from("job_alerts").select("*").eq("seeker_id", userId).order("created_at", { ascending: false }),
      db.from("consents").select("*").eq("user_id", userId).order("given_at", { ascending: false }),
    ]);

  const applications: ApplicationRecord[] = (appsData || []).map((a: Record<string, unknown>) => {
    const job = a.job as { title?: string; slug?: string; company?: { name?: string } } | null;
    return {
      id: String(a.id),
      job_id: String(a.job_id),
      job_title: job?.title,
      job_slug: job?.slug,
      company_name: job?.company?.name || "Employer",
      seeker_id: String(a.seeker_id),
      seeker_name: "",
      seeker_email: "",
      seeker_phone: null,
      seeker_headline: "",
      seeker_city: null,
      notice_period_days: null,
      resume_url: null,
      status: a.status as ApplicationStatus,
      answers: (a.answers as Record<string, string>) || {},
      jd_snapshot: a.jd_snapshot as ApplicationRecord["jd_snapshot"],
      created_at: String(a.created_at),
      status_updated_at: String(a.status_updated_at),
    };
  });

  const savedJobs: JobRecord[] = (savedData || [])
    .map((s: Record<string, unknown>) => s.job as unknown as JobRecord)
    .filter(Boolean);

  return {
    applications,
    savedJobs,
    alerts: (alertsData || []) as unknown as JobAlertRecord[],
    consents: (consentsData || []) as Array<{
      purpose: string;
      notice_version: string;
      given_at: string;
      withdrawn_at: string | null;
    }>,
  };
}

export async function sbGetSeekerJobStates(
  userId: string,
  jobIds?: string[]
): Promise<{
  savedJobIds: string[];
  applicationsByJobId: Record<
    string,
    { id: string; status: ApplicationStatus; created_at: string; status_updated_at: string }
  >;
}> {
  const db = requireAdminDb();
  let savedQuery = db.from("saved_jobs").select("job_id").eq("seeker_id", userId);
  let appsQuery = db
    .from("applications")
    .select("id, job_id, status, created_at, status_updated_at")
    .eq("seeker_id", userId);

  if (jobIds && jobIds.length > 0) {
    savedQuery = savedQuery.in("job_id", jobIds);
    appsQuery = appsQuery.in("job_id", jobIds);
  }

  const [{ data: savedRows }, { data: appRows }] = await Promise.all([savedQuery, appsQuery]);

  const savedJobIds = (savedRows || []).map((r) => String(r.job_id));
  const applicationsByJobId: Record<
    string,
    { id: string; status: ApplicationStatus; created_at: string; status_updated_at: string }
  > = {};
  for (const r of appRows || []) {
    applicationsByJobId[String(r.job_id)] = {
      id: String(r.id),
      status: r.status as ApplicationStatus,
      created_at: String(r.created_at),
      status_updated_at: String(r.status_updated_at),
    };
  }

  return { savedJobIds, applicationsByJobId };
}

export async function sbToggleSavedJob(input: {
  jobId: string;
  seekerId: string;
  saved?: boolean;
}): Promise<{ ok: boolean; saved: boolean; error?: string }> {
  const db = requireAdminDb();
  const { data: jobRow } = await db.from("jobs").select("id").eq("id", input.jobId).maybeSingle();
  if (!jobRow) {
    return { ok: false, saved: false, error: "Job not found." };
  }

  let targetSaved = input.saved;
  if (typeof targetSaved !== "boolean") {
    const { data: existing } = await db
      .from("saved_jobs")
      .select("job_id")
      .eq("seeker_id", input.seekerId)
      .eq("job_id", input.jobId)
      .maybeSingle();
    targetSaved = !existing;
  }

  if (targetSaved) {
    const { error } = await db
      .from("saved_jobs")
      .upsert({ seeker_id: input.seekerId, job_id: input.jobId }, { onConflict: "seeker_id,job_id" });
    if (error) return { ok: false, saved: false, error: error.message };
    return { ok: true, saved: true };
  }

  const { error } = await db
    .from("saved_jobs")
    .delete()
    .eq("seeker_id", input.seekerId)
    .eq("job_id", input.jobId);
  if (error) return { ok: false, saved: true, error: error.message };
  return { ok: true, saved: false };
}

export async function sbCreateJobAlert(userId: string, query: JobAlertRecord["query"], frequency: "daily" | "weekly") {
  const db = requireAdminDb();
  await db.from("consents").insert({
    user_id: userId,
    purpose: "job_alerts",
    notice_version: APP_CONFIG.noticeVersion,
  });

  const { data, error } = await db
    .from("job_alerts")
    .insert({
      seeker_id: userId,
      query,
      frequency,
      active: true,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as unknown as JobAlertRecord;
}

export async function sbDeleteJobAlert(userId: string, alertId: string) {
  const db = requireAdminDb();
  await db.from("job_alerts").delete().eq("id", alertId).eq("seeker_id", userId);
}

export async function sbUnsubscribeAlertByToken(token: string): Promise<boolean> {
  const db = requireAdminDb();
  const { data } = await db
    .from("job_alerts")
    .update({ active: false })
    .eq("unsubscribe_token", token)
    .select("id");
  return Boolean(data && data.length > 0);
}

export async function sbEraseSeekerAccount(userId: string) {
  const db = requireAdminDb();
  const { data, error } = await db.rpc("rpc_anonymize_seeker_account", {
    p_user_id: userId,
  });
  if (error) throw new Error(error.message);

  // Remove private resume files from Supabase Storage
  const { data: files } = await db.storage.from("resumes").list(userId);
  if (files && files.length > 0) {
    const keys = files.map((f) => `${userId}/${f.name}`);
    await db.storage.from("resumes").remove(keys);
  }

  // Ban/anonymize auth identity so sessions cannot continue after erasure
  await db.auth.admin
    .updateUserById(userId, {
      email: `erased-${userId}@anonymized.invalid`,
      ban_duration: "876000h",
    })
    .catch(() => undefined);

  return data;
}

export async function sbGetAdminDashboardData() {
  const db = requireAdminDb();
  const [
    { data: pendingJobsData },
    { data: pendingCompaniesData },
    { data: openReportsData },
    { data: sourcesData },
    { data: runsData },
    { count: liveJobsCount },
    { count: flaggedJobsCount },
    { count: externalClicksCount },
    { data: invoiceTotals },
  ] = await Promise.all([
    db
      .from("jobs")
      .select("*, company:companies(*)")
      .in("status", ["pending_review", "flagged"])
      .order("risk_score", { ascending: false })
      .limit(100),
    db
      .from("companies")
      .select("*")
      .in("verification_status", ["pending", "unverified"])
      .order("created_at", { ascending: false })
      .limit(100),
    db
      .from("reports")
      .select("*, job:jobs(title)")
      .in("status", ["open", "reviewing"])
      .order("created_at", { ascending: false })
      .limit(100),
    db.from("job_sources").select("*").order("company_name", { ascending: true }),
    db.from("source_runs").select("*").order("started_at", { ascending: false }).limit(200),
    db.from("jobs").select("*", { count: "exact", head: true }).eq("status", "live"),
    db.from("jobs").select("*", { count: "exact", head: true }).eq("status", "flagged"),
    db.from("external_apply_clicks").select("*", { count: "exact", head: true }),
    db.from("invoices").select("total_paise"),
  ]);

  const latestRunBySource = new Map<string, Record<string, unknown>>();
  for (const run of runsData || []) {
    if (!latestRunBySource.has(run.source_id)) {
      latestRunBySource.set(run.source_id, run as Record<string, unknown>);
    }
  }

  const sources: JobSourceRecord[] = (sourcesData || []).map((s: Record<string, unknown>) => {
    const run = latestRunBySource.get(String(s.id));
    return {
      id: String(s.id),
      source_type: String(s.source_type),
      company_name: String(s.company_name),
      board_token: (s.board_token as string | null) ?? null,
      feed_url: (s.feed_url as string | null) ?? null,
      active: Boolean(s.active),
      robots_ok: Boolean(s.robots_ok),
      consecutive_failures: Number(s.consecutive_failures || 0),
      last_run_at: (s.last_run_at as string | null) ?? null,
      last_status: (s.last_status as string | null) ?? "never",
      last_fetched: Number(run?.fetched_count || 0),
      last_inserted: Number(run?.inserted_count || 0),
      last_expired: Number(run?.expired_count || 0),
    };
  });

  const openReports: ReportRecord[] = (openReportsData || []).map((r: Record<string, unknown>) => ({
    id: String(r.id),
    job_id: (r.job_id as string | null) ?? null,
    company_id: (r.company_id as string | null) ?? null,
    job_title: (r.job as { title?: string } | null)?.title,
    reporter_email: (r.reporter_email as string | null) ?? null,
    reason: r.reason as ReportReason,
    details: String(r.details || ""),
    status: r.status as ReportRecord["status"],
    created_at: String(r.created_at),
  }));

  const invoices = invoiceTotals || [];
  const grossRevenuePaise = invoices.reduce((acc, inv) => acc + Number(inv.total_paise || 0), 0);

  return {
    pendingJobs: (pendingJobsData || []) as unknown as JobRecord[],
    pendingCompanies: (pendingCompaniesData || []) as unknown as CompanyRecord[],
    openReports,
    sources,
    metrics: {
      liveJobs: liveJobsCount || 0,
      flaggedJobs: flaggedJobsCount || 0,
      externalClicks: externalClicksCount || 0,
      invoicesIssued: invoices.length,
      grossRevenuePaise,
    },
  };
}

export async function sbModerateJob(
  jobId: string,
  action: "approve" | "reject",
  reason: string | undefined,
  actorUserId: string
) {
  const db = requireAdminDb();
  const { data, error } = await db.rpc("rpc_moderate_job", {
    p_job_id: jobId,
    p_action: action,
    p_reason: reason ?? "",
    p_actor_id: actorUserId,
  });
  if (error) throw new Error(error.message);
  return (data as unknown as JobRecord | null) ?? null;
}

export async function sbResolveReport(
  reportId: string,
  action: "reviewing" | "dismiss" | "remove",
  note: string,
  actorUserId: string
): Promise<{ ok: boolean; report?: ReportRecord; job?: JobRecord | null; error?: string; notFound?: boolean }> {
  const db = requireAdminDb();
  const { data, error } = await db.rpc("rpc_resolve_report", {
    p_report_id: reportId,
    p_action: action,
    p_note: note,
    p_actor_id: actorUserId,
  });
  if (error) {
    if (/not found/i.test(error.message)) return { ok: false, notFound: true, error: "Report not found." };
    return { ok: false, error: error.message };
  }
  const res = data as { report: ReportRecord; job: JobRecord | null };
  return { ok: true, report: res.report, job: res.job };
}

export async function sbVerifyCompanyAdmin(
  companyId: string,
  decision: "verified" | "rejected",
  approvedMethods: VerificationMethod[],
  actorUserId: string
) {
  const db = requireAdminDb();
  const { data, error } = await db.rpc("rpc_verify_company", {
    p_company_id: companyId,
    p_decision: decision,
    p_approved_methods: approvedMethods,
    p_actor_id: actorUserId,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true, company: data as unknown as CompanyRecord };
}

export async function sbToggleImportSource(sourceId: string, active: boolean) {
  const db = requireAdminDb();
  const { data, error } = await db
    .from("job_sources")
    .update({ active })
    .eq("id", sourceId)
    .select("*")
    .maybeSingle();
  if (error || !data) return null;
  return data as unknown as JobSourceRecord;
}

export async function sbCreateImportSource(input: {
  sourceType: "greenhouse" | "lever" | "ashby" | "workable" | "smartrecruiters" | "keka" | "schema_org";
  companyName: string;
  boardToken: string | null;
  feedUrl: string | null;
}): Promise<{ ok: true; source: JobSourceRecord } | { ok: false; error: string }> {
  const db = requireAdminDb();
  const { data, error } = await db
    .from("job_sources")
    .insert({
      source_type: input.sourceType,
      company_name: input.companyName,
      board_token: input.boardToken,
      feed_url: input.feedUrl,
      country_filter: "IN",
      active: true,
      robots_ok: true,
      consecutive_failures: 0,
      last_status: "pending",
    })
    .select("*")
    .single();
  if (error || !data) {
    if (error?.code === "23505") {
      return { ok: false, error: "An ATS source with that adapter and token/URL already exists." };
    }
    return { ok: false, error: error?.message || "Failed to add ATS source." };
  }
  return {
    ok: true,
    source: {
      ...(data as unknown as JobSourceRecord),
      last_fetched: 0,
      last_inserted: 0,
      last_expired: 0,
    },
  };
}

// ---------------------------------------------------------------------------
// v0.3.0 — Account, withdraw, search, job edit/refresh, team, admin audit
// ---------------------------------------------------------------------------

export async function sbEnsureAccountConsent(userId: string): Promise<void> {
  const db = requireAdminDb();
  const { count } = await db
    .from("consents")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("purpose", DPDP_PURPOSES.accountCore)
    .is("withdrawn_at", null);
  if (!count) {
    await db.from("consents").insert({
      user_id: userId,
      purpose: DPDP_PURPOSES.accountCore,
      notice_version: APP_CONFIG.noticeVersion,
    });
  }
}

export async function sbGetAccountProfile(userId: string, email: string): Promise<AccountProfile> {
  const db = requireAdminDb();
  const [{ data: p }, { data: sp }] = await Promise.all([
    db.from("profiles").select("full_name, email, phone, city, updated_at").eq("id", userId).maybeSingle(),
    db.from("seeker_profiles").select("*").eq("user_id", userId).maybeSingle(),
  ]);
  const base = emptyAccountProfile(userId, String(p?.email || email || ""));
  return {
    ...base,
    full_name: String(p?.full_name || ""),
    phone: (p?.phone as string | null) ?? null,
    city: (p?.city as string | null) ?? (sp?.current_city as string | null) ?? null,
    headline: String(sp?.headline || ""),
    experience_years: Number(sp?.experience_years || 0),
    skills: (sp?.skills as string[] | null) ?? [],
    preferred_cities: (sp?.preferred_cities as string[] | null) ?? [],
    notice_period_days: (sp?.notice_period_days as number | null) ?? null,
    current_ctc_inr: sp?.current_ctc_inr != null ? Number(sp.current_ctc_inr) : null,
    expected_ctc_inr: sp?.expected_ctc_inr != null ? Number(sp.expected_ctc_inr) : null,
    highest_degree: (sp?.highest_degree as string | null) ?? null,
    resume_path: (sp?.resume_path as string | null) ?? null,
    resume_file_name: null,
    db_visibility_opt_in: Boolean(sp?.db_visibility_opt_in),
    updated_at: (sp?.updated_at as string | null) ?? (p?.updated_at as string | null) ?? null,
  };
}

export async function sbUpdateAccountProfile(
  userId: string,
  email: string,
  input: AccountProfileUpdate
): Promise<{ ok: boolean; profile?: AccountProfile; error?: string }> {
  const db = requireAdminDb();
  const before = await sbGetAccountProfile(userId, email);

  const { error: pErr } = await db
    .from("profiles")
    .update({ full_name: input.fullName, phone: input.phone, city: input.city })
    .eq("id", userId);
  if (pErr) return { ok: false, error: pErr.message };

  const { error: spErr } = await db.from("seeker_profiles").upsert(
    {
      user_id: userId,
      headline: input.headline,
      experience_years: input.experienceYears,
      skills: input.skills,
      current_city: input.city,
      preferred_cities: input.preferredCities,
      notice_period_days: input.noticePeriodDays,
      current_ctc_inr: input.currentCtcInr,
      expected_ctc_inr: input.expectedCtcInr,
      highest_degree: input.highestDegree,
      db_visibility_opt_in: input.dbVisibilityOptIn,
    },
    { onConflict: "user_id" }
  );
  if (spErr) return { ok: false, error: spErr.message };

  // DPDP Rule 3: granular, itemised consent records for the optional resume-database purpose
  if (input.dbVisibilityOptIn && !before.db_visibility_opt_in) {
    await db.from("consents").insert({
      user_id: userId,
      purpose: DPDP_PURPOSES.resumeDatabase,
      notice_version: APP_CONFIG.noticeVersion,
    });
  } else if (!input.dbVisibilityOptIn && before.db_visibility_opt_in) {
    await db
      .from("consents")
      .update({ withdrawn_at: new Date().toISOString() })
      .eq("user_id", userId)
      .eq("purpose", DPDP_PURPOSES.resumeDatabase)
      .is("withdrawn_at", null);
  }

  return { ok: true, profile: await sbGetAccountProfile(userId, email) };
}

export async function sbSetResume(
  userId: string,
  path: string | null
): Promise<{ ok: boolean; error?: string }> {
  const db = requireAdminDb();
  if (path !== null && !isValidResumePath(userId, path)) {
    return { ok: false, error: "Invalid resume storage path." };
  }
  if (path) {
    // The browser uploaded the object with the user's own session (storage RLS); confirm it exists.
    const folder = path.split("/")[0];
    const fileName = path.slice(folder.length + 1);
    const { data: listed } = await db.storage.from("resumes").list(folder, { search: fileName, limit: 1 });
    if (!listed || !listed.some((f) => f.name === fileName)) {
      return { ok: false, error: "Uploaded resume not found. Please upload again." };
    }
  }

  const { data: current } = await db.from("seeker_profiles").select("resume_path").eq("user_id", userId).maybeSingle();
  const { error } = await db
    .from("seeker_profiles")
    .upsert({ user_id: userId, resume_path: path }, { onConflict: "user_id" });
  if (error) return { ok: false, error: error.message };

  // Delete the previous file unless an application still references it (employers keep their snapshot).
  const oldPath = (current?.resume_path as string | null) ?? null;
  if (oldPath && oldPath !== path) {
    const { count } = await db
      .from("applications")
      .select("id", { count: "exact", head: true })
      .eq("resume_snapshot_path", oldPath);
    if (!count) await db.storage.from("resumes").remove([oldPath]);
  }
  return { ok: true };
}

export async function sbGetResumeSignedUrl(userId: string): Promise<string | null> {
  const db = requireAdminDb();
  const { data } = await db.from("seeker_profiles").select("resume_path").eq("user_id", userId).maybeSingle();
  const path = (data?.resume_path as string | null) ?? null;
  if (!path) return null;
  const { data: signed } = await db.storage.from("resumes").createSignedUrl(path, 60);
  return signed?.signedUrl ?? null;
}

const WITHDRAWABLE: ApplicationStatus[] = ["applied", "viewed", "shortlisted", "interview", "offer"];

export async function sbWithdrawApplication(
  applicationId: string,
  userId: string
): Promise<{ ok: boolean; status?: ApplicationStatus; error?: string; notFound?: boolean }> {
  const db = requireAdminDb();
  const { data: updated, error } = await db
    .from("applications")
    .update({ status: "withdrawn", status_updated_at: new Date().toISOString() })
    .eq("id", applicationId)
    .eq("seeker_id", userId)
    .in("status", WITHDRAWABLE)
    .select("id, status")
    .maybeSingle();
  if (error) return { ok: false, error: error.message };
  if (updated) return { ok: true, status: "withdrawn" };

  const { data: existing } = await db
    .from("applications")
    .select("status")
    .eq("id", applicationId)
    .eq("seeker_id", userId)
    .maybeSingle();
  if (!existing) return { ok: false, notFound: true, error: "Application not found." };
  return { ok: false, error: `This application is already ${existing.status} and can't be withdrawn.` };
}

export async function sbSearchLiveJobs(params: {
  q?: string;
  city?: string;
  work_mode?: string;
  employment_type?: string;
  source?: "all" | "employer" | "imported";
  posted_within?: number;
  experience?: number;
  min_salary_inr?: number;
  sort?: "newest" | "salary";
  page: number;
  pageSize: number;
}): Promise<{ jobs: JobRecord[]; total: number }> {
  const db = requireAdminDb();
  let query = db
    .from("jobs")
    .select("*, company:companies(*)", { count: "exact" })
    .eq("status", "live")
    .gt("valid_through", new Date().toISOString());

  if (params.city) query = query.ilike("primary_city", normalizeCity(params.city).city);
  if (params.work_mode) query = query.eq("work_mode", params.work_mode);
  if (params.employment_type) query = query.eq("employment_type", params.employment_type);
  if (params.source === "employer") query = query.eq("apply_type", "native");
  if (params.source === "imported") query = query.eq("apply_type", "external");
  if (params.posted_within && params.posted_within > 0) {
    query = query.gte("posted_at", new Date(Date.now() - params.posted_within * 86_400_000).toISOString());
  }
  if (typeof params.experience === "number") query = query.lte("experience_min", params.experience);
  if (params.min_salary_inr && params.min_salary_inr > 0) query = query.gte("salary_annual_inr_max", params.min_salary_inr);
  if (params.q && params.q.trim()) query = query.textSearch("search_tsv", params.q.trim(), { type: "websearch" });

  if (params.sort === "salary") {
    query = query.order("salary_annual_inr_max", { ascending: false, nullsFirst: false });
  } else {
    query = query.order("featured_until", { ascending: false, nullsFirst: false });
  }
  query = query.order("posted_at", { ascending: false });

  const from = (params.page - 1) * params.pageSize;
  const { data, error, count } = await query.range(from, from + params.pageSize - 1);
  if (error) throw new Error(error.message);
  return { jobs: (data || []) as unknown as JobRecord[], total: count ?? 0 };
}

export async function sbUpdateEmployerJob(
  jobId: string,
  actorUserId: string,
  patch: {
    expectedStatus: JobRecord["status"];
    nextStatus: JobRecord["status"];
    fields: Record<string, unknown>;
    requiresReview: boolean;
  }
): Promise<{ ok: boolean; job?: JobRecord; error?: string }> {
  const db = requireAdminDb();
  const { data, error } = await db
    .from("jobs")
    .update({ ...patch.fields, status: patch.nextStatus })
    .eq("id", jobId)
    .eq("status", patch.expectedStatus) // optimistic concurrency: fails if status changed meanwhile
    .select("*, company:companies(*)")
    .maybeSingle();
  if (error) return { ok: false, error: error.message };
  if (!data) return { ok: false, error: "This job changed while you were editing. Reload and try again." };

  await db.from("audit_log").insert({
    actor_id: actorUserId,
    actor_role: "employer",
    action: "job.edit",
    entity_type: "job",
    entity_id: jobId,
    after_state: { from: patch.expectedStatus, to: patch.nextStatus, requires_review: patch.requiresReview },
  });
  return { ok: true, job: data as unknown as JobRecord };
}

export async function sbGetJobForMember(jobId: string, userId: string): Promise<JobRecord | null> {
  const db = requireAdminDb();
  const { data } = await db.from("jobs").select("*, company:companies(*)").eq("id", jobId).maybeSingle();
  if (!data) return null;
  const member = await sbIsCompanyMember(userId, String(data.company_id));
  return member ? (data as unknown as JobRecord) : null;
}

export async function sbRefreshJob(
  jobId: string,
  actorUserId: string
): Promise<{ ok: boolean; job?: JobRecord; error?: string; notFound?: boolean }> {
  const db = requireAdminDb();
  const { data: jobRow } = await db.from("jobs").select("id, company_id").eq("id", jobId).maybeSingle();
  if (!jobRow || !(await sbIsCompanyMember(actorUserId, String(jobRow.company_id)))) {
    return { ok: false, notFound: true, error: "Job not found." };
  }
  const { data, error } = await db.rpc("rpc_refresh_job", {
    p_job_id: jobId,
    p_company_id: jobRow.company_id,
    p_actor_id: actorUserId,
  });
  if (error) {
    if (/function .*rpc_refresh_job/i.test(error.message)) {
      return { ok: false, error: "Refresh is not enabled yet: apply migration 0008_refresh_job.sql." };
    }
    return { ok: false, error: error.message };
  }
  return { ok: true, job: data as unknown as JobRecord };
}

export async function sbGetCompanyTeam(userId: string): Promise<{
  members: CompanyMemberRecord[];
  myRole: "owner" | "admin" | "recruiter";
  pendingRequests: TeamJoinRequestRecord[];
} | null> {
  const db = requireAdminDb();
  const membership = await sbGetUserCompanyMembership(userId);
  if (!membership) return null;
  const [{ data: rows }, { data: reqs }] = await Promise.all([
    db
      .from("company_members")
      .select("user_id, role, created_at, profile:profiles(full_name, email)")
      .eq("company_id", membership.company.id)
      .order("created_at", { ascending: true }),
    db
      .from("team_join_requests")
      .select("*")
      .eq("company_id", membership.company.id)
      .eq("status", "pending")
      .order("created_at", { ascending: false }),
  ]);
  const members: CompanyMemberRecord[] = (rows || []).map((r: Record<string, unknown>) => {
    const prof = (r.profile as { full_name?: string; email?: string } | null) ?? {};
    return {
      user_id: String(r.user_id),
      full_name: String(prof.full_name || ""),
      email: String(prof.email || ""),
      role: r.role as CompanyMemberRecord["role"],
      joined_at: String(r.created_at),
    };
  });
  return {
    members,
    myRole: membership.memberRole,
    pendingRequests: (reqs || []) as unknown as TeamJoinRequestRecord[],
  };
}

export async function sbGetAdminBillingAudit() {
  const db = requireAdminDb();
  const [{ data: invoiceRows }, { data: ledgerRows }, { data: companyRows }] = await Promise.all([
    db.from("invoices").select("*").order("issued_at", { ascending: false }).limit(200),
    db.from("credit_ledger").select("*").order("created_at", { ascending: false }).limit(500),
    db.from("companies").select("id, name"),
  ]);
  const names = new Map((companyRows || []).map((c) => [String(c.id), String(c.name)]));
  return {
    invoices: (invoiceRows || []).map((r) => mapDbInvoice(r as Record<string, unknown>)),
    ledger: (ledgerRows || []) as unknown as CreditLedgerEntry[],
    companyNames: Object.fromEntries(names),
    balances: Object.fromEntries(
      [...new Set((ledgerRows || []).map((l) => String(l.company_id)))].map((cid) => [
        cid,
        computeActiveLedgerBalance(
          ((ledgerRows || []) as unknown as CreditLedgerEntry[]).filter((l) => l.company_id === cid),
          "job"
        ),
      ])
    ) as Record<string, number>,
  };
}

export async function sbGetPendingVerifications(companyIds: string[]): Promise<CompanyVerificationRecord[]> {
  if (companyIds.length === 0) return [];
  const db = requireAdminDb();
  const { data } = await db
    .from("company_verifications")
    .select("id, company_id, method, is_proof_of_control, evidence, challenge_token, status, created_at")
    .in("company_id", companyIds)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(300);
  return (data || []) as unknown as CompanyVerificationRecord[];
}
