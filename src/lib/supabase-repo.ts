import crypto from "node:crypto";
import { APP_CONFIG } from "@/lib/config";
import { sendEmail } from "@/lib/email";
import { INDIAN_STATES, formatInrFromPaise } from "@/lib/gst";
import { generateGstInvoicePdf } from "@/lib/invoice-pdf";
import { maskApplicantsForEmployer, type MaskedApplicantView } from "@/lib/masking";
import { normalizeAnnualInr, normalizeCity, slugify } from "@/lib/normalize";
import type { EmployerJobAction } from "@/lib/job-lifecycle";
import { calculateRequiredJobCredits, checkFreePostEligibility, getCreditPackByCode } from "@/lib/pricing";
import { assessJobRisk } from "@/lib/risk-score";
import { sanitizeJobHtml, stripHtmlToText } from "@/lib/sanitize";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type {
  ApplicationRecord,
  ApplicationStatus,
  CompanyRecord,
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
    html: `<p>Hi ${input.seekerName.trim()},</p><p>Your application for <strong>${job.title}</strong> at <strong>${job.company?.name || "the employer"}</strong> was submitted with a frozen JD snapshot.</p><p>Track updates anytime in your <a href="${APP_CONFIG.appUrl}/seeker">Seeker Dashboard</a>.</p>`,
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
      html: `<p>New report submitted (${input.reason}):</p><p>${input.details}</p><p><a href="${APP_CONFIG.appUrl}/admin">Open Moderation Queue</a></p>`,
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
  status: ApplicationStatus,
  actorUserId: string
) {
  const db = requireAdminDb();
  const { data: appRow } = await db
    .from("applications")
    .select("*, job:jobs(id, title, company_id, company:companies(name)), profile:profiles(full_name, email)")
    .eq("id", applicationId)
    .maybeSingle();

  if (!appRow || !appRow.job) return null;
  const job = appRow.job as unknown as { id: string; title: string; company_id: string; company?: { name: string } };

  const { data: member } = await db
    .from("company_members")
    .select("role")
    .eq("company_id", job.company_id)
    .eq("user_id", actorUserId)
    .maybeSingle();
  if (!member) return null;

  const nowIso = new Date().toISOString();
  const updatePayload: Record<string, unknown> = {
    status,
    status_updated_at: nowIso,
  };
  if (!appRow.first_viewed_at && status !== "applied") {
    updatePayload.first_viewed_at = nowIso;
  }

  const { data: updated, error } = await db
    .from("applications")
    .update(updatePayload)
    .eq("id", applicationId)
    .select("*")
    .single();

  if (error || !updated) return null;

  const seekerProfile = appRow.profile as unknown as { full_name?: string; email?: string } | null;
  if (seekerProfile?.email && ["shortlisted", "interview", "offer", "hired", "rejected"].includes(status)) {
    await sendEmail({
      to: seekerProfile.email,
      stream: "transactional",
      subject: `Application update: ${job.title} (${status})`,
      html: `<p>Hi ${seekerProfile.full_name || "there"},</p><p><strong>${job.company?.name || "The employer"}</strong> updated your application status for <strong>${job.title}</strong> to <strong style="text-transform:capitalize;">${status}</strong>.</p><p><a href="${APP_CONFIG.appUrl}/seeker">View application status</a></p>`,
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
          html: `<p>Thank you for your purchase on ${APP_CONFIG.appName}.</p><p><strong>Invoice:</strong> ${invoice.invoice_number}<br/><strong>Amount:</strong> ${formatInrFromPaise(invoice.total_paise)} (incl. 18% GST)<br/><strong>Credits added:</strong> ${fulfilled.credits_added ?? ""}</p><p><a href="${APP_CONFIG.appUrl}/employer/billing">Download GST Invoice PDF</a></p>`,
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
      html: `<p><strong>${company.name}</strong> submitted <code>${input.method}</code> (PoC: ${validation.isProofOfControl}).</p><p><a href="${APP_CONFIG.appUrl}/admin">Review in Admin Console</a></p>`,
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
