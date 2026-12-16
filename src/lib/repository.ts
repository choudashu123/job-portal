import crypto from "node:crypto";
import { APP_CONFIG, isSupabaseConfigured } from "@/lib/config";
import { createInitialDemoStore, type DemoStore } from "@/lib/demo-data";
import { calculateGst, formatGstDocNumber, getIndianFinancialYear } from "@/lib/gst";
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
import { canGrantCompanyVerification, validateVerificationSubmission } from "@/lib/verification";

const globalForDemo = globalThis as unknown as { __jobPortalDemoStore?: DemoStore };

function getDemoStore(): DemoStore {
  if (!globalForDemo.__jobPortalDemoStore) {
    globalForDemo.__jobPortalDemoStore = createInitialDemoStore();
  }
  return globalForDemo.__jobPortalDemoStore;
}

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
    }
  }

  const store = getDemoStore();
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
      if (data) return data as unknown as JobRecord;
    }
  }
  const store = getDemoStore();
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
      if (data) return data as unknown as JobRecord;
    }
  }
  const store = getDemoStore();
  const job = store.jobs.find((j) => j.id === id);
  return job ? attachCompany(job, store.companies) : null;
}

export async function getCompanyBySlug(slug: string): Promise<{ company: CompanyRecord; jobs: JobRecord[] } | null> {
  const store = getDemoStore();
  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    if (admin) {
      const { data: company } = await admin.from("companies").select("*").eq("slug", slug).maybeSingle();
      if (company) {
        const { data: jobs } = await admin
          .from("jobs")
          .select("*")
          .eq("company_id", company.id)
          .eq("status", "live")
          .gt("valid_through", new Date().toISOString())
          .order("posted_at", { ascending: false });
        return { company: company as CompanyRecord, jobs: (jobs || []) as JobRecord[] };
      }
    }
  }
  const company = store.companies.find((c) => c.slug === slug);
  if (!company) return null;
  const jobs = store.jobs
    .filter((j) => j.company_id === company.id && j.status === "live")
    .map((j) => ({ ...j, company }));
  return { company, jobs };
}

export async function recordExternalClick(jobId: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    if (admin) {
      await admin.from("external_apply_clicks").insert({ job_id: jobId });
      return;
    }
  }
  getDemoStore().externalClicks.push({ job_id: jobId, clicked_at: new Date().toISOString() });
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
  answers: Record<string, string>;
}): Promise<{ ok: boolean; application?: ApplicationRecord; error?: string }> {
  const store = getDemoStore();
  const job = store.jobs.find((j) => j.id === input.jobId);
  if (!job || job.status !== "live" || job.apply_type !== "native") {
    return { ok: false, error: "Job is not open for native applications." };
  }
  if (store.applications.some((a) => a.job_id === job.id && a.seeker_id === input.seekerId)) {
    return { ok: false, error: "You have already applied to this role." };
  }
  const company = store.companies.find((c) => c.id === job.company_id);
  const nowIso = new Date().toISOString();
  const application: ApplicationRecord = {
    id: `app-${crypto.randomUUID().slice(0, 8)}`,
    job_id: job.id,
    job_title: job.title,
    company_name: company?.name || "Employer",
    seeker_id: input.seekerId,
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
}

export async function createJobReport(input: {
  jobId: string | null;
  companyId: string | null;
  reporterEmail?: string | null;
  reason: ReportReason;
  details: string;
}): Promise<ReportRecord> {
  const store = getDemoStore();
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
    // Weighted protection: single report alerts admin but never auto-removes; >=3 auto-pauses
    if (job.report_count >= 3 && job.status === "live") {
      job.status = "paused";
    }
  }
  return record;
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

/**
 * Multi-bucket FIFO credit consumption in memory mirroring private.consume_credits_tx().
 */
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

  const bucketAvailability = grants.map((g) => {
    const used = store.ledger
      .filter((e) => e.grant_id === g.id)
      .reduce((acc, e) => acc + e.delta, 0);
    return { grant: g, available: g.delta + used };
  }).filter((b) => b.available > 0);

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

export async function getEmployerDashboardData() {
  const store = getDemoStore();
  const companyId = store.demoEmployerCompanyId;
  const company = store.companies.find((c) => c.id === companyId)!;
  const jobs = store.jobs.filter((j) => j.company_id === companyId);
  const creditsAvailable = getCreditBalance(store, companyId, "job");
  const ledger = store.ledger.filter((l) => l.company_id === companyId).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const invoices = store.invoices.filter((i) => i.company_id === companyId).sort((a, b) => b.issued_at.localeCompare(a.issued_at));
  const joinRequests = store.joinRequests.filter((r) => r.company_id === companyId && r.status === "pending");
  const applicantCounts = Object.fromEntries(
    jobs.map((j) => [j.id, store.applications.filter((a) => a.job_id === j.id).length])
  );

  const activeFreeJobsCount = jobs.filter((j) => j.is_free_post && (j.status === "live" || j.status === "pending_review")).length;
  const lastFreeJob = jobs
    .filter((j) => j.is_free_post)
    .sort((a, b) => b.posted_at.localeCompare(a.posted_at))[0];

  return {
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
  const store = getDemoStore();
  const companyId = input.companyId || store.demoEmployerCompanyId;
  const company = store.companies.find((c) => c.id === companyId);
  if (!company) return { ok: false, error: "Company not found." };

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
}

export async function getMaskedApplicantsForJob(jobId: string) {
  const store = getDemoStore();
  const job = store.jobs.find((j) => j.id === jobId);
  if (!job) return null;
  const apps = store.applications.filter((a) => a.job_id === jobId);
  const masked = maskApplicantsForEmployer(apps, {
    isFreePost: job.is_free_post,
    visibleApplicantsCap: job.visible_applicants_cap,
    contactsMasked: job.contacts_masked,
  });
  return { job, ...masked };
}

export async function updateApplicationStatus(applicationId: string, status: ApplicationStatus) {
  const store = getDemoStore();
  const app = store.applications.find((a) => a.id === applicationId);
  if (!app) return null;
  app.status = status;
  app.status_updated_at = new Date().toISOString();
  return app;
}

export async function upgradeFreeJob(jobId: string): Promise<{ ok: boolean; job?: JobRecord; error?: string }> {
  const store = getDemoStore();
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
}

export async function purchaseCreditPackDemo(input: {
  packCode: string;
  buyerName: string;
  buyerGstin?: string | null;
  buyerStateCode: string;
  buyerAddress: string;
}): Promise<{ ok: boolean; invoice?: InvoiceRecord; creditsAdded?: number; error?: string }> {
  const store = getDemoStore();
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
}

export async function getInvoiceById(id: string): Promise<InvoiceRecord | null> {
  return getDemoStore().invoices.find((i) => i.id === id) || null;
}

export async function submitVerification(input: {
  companyId?: string;
  method: VerificationMethod;
  email?: string;
}): Promise<{ ok: boolean; isProofOfControl?: boolean; message?: string; error?: string }> {
  const store = getDemoStore();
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

  return {
    ok: true,
    isProofOfControl: validation.isProofOfControl,
    message: validation.isProofOfControl
      ? `Submitted ${input.method} proof-of-control challenge. Pending admin confirmation.`
      : `Stored supporting identifier (${input.method}). Note: at least 1 proof-of-control check is still required before verification.`,
  };
}

export async function reviewJoinRequest(requestId: string, decision: "approved" | "rejected") {
  const store = getDemoStore();
  const req = store.joinRequests.find((r) => r.id === requestId);
  if (!req) return null;
  req.status = decision;
  return req;
}

export async function getSeekerDashboardData() {
  const store = getDemoStore();
  const seekerId = store.demoSeekerId;
  return {
    applications: store.applications.filter((a) => a.seeker_id === seekerId),
    savedJobs: store.jobs
      .filter((j) => store.savedJobIds.includes(j.id))
      .map((j) => attachCompany(j, store.companies)),
    alerts: store.alerts.filter((a) => a.seeker_id === seekerId),
    consents: store.consents.filter((c) => c.user_id === seekerId),
  };
}

export async function createJobAlert(query: JobAlertRecord["query"], frequency: "daily" | "weekly") {
  const store = getDemoStore();
  const alert: JobAlertRecord = {
    id: `alt-${crypto.randomUUID().slice(0, 8)}`,
    seeker_id: store.demoSeekerId,
    query,
    frequency,
    active: true,
    unsubscribe_token: crypto.randomBytes(16).toString("hex"),
    created_at: new Date().toISOString(),
  };
  store.alerts.unshift(alert);
  return alert;
}

export async function deleteJobAlert(alertId: string) {
  const store = getDemoStore();
  store.alerts = store.alerts.filter((a) => a.id !== alertId);
}

export async function exportSeekerDpdpData() {
  const data = await getSeekerDashboardData();
  return {
    exported_at: new Date().toISOString(),
    notice_version: APP_CONFIG.noticeVersion,
    dpdp_act_basis: "DPDP Act 2023 + Rules 2025 (Data Principal Access Right)",
    ...data,
  };
}

export async function getAdminDashboardData() {
  const store = getDemoStore();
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

export async function moderateJob(jobId: string, action: "approve" | "reject", reason?: string) {
  const store = getDemoStore();
  const job = store.jobs.find((j) => j.id === jobId);
  if (!job) return null;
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
}

export async function verifyCompanyAdmin(companyId: string, decision: "verified" | "rejected", approvedMethods: VerificationMethod[]) {
  const store = getDemoStore();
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
  return { ok: true, company };
}

export async function toggleImportSource(sourceId: string, active: boolean) {
  const store = getDemoStore();
  const source = store.sources.find((s) => s.id === sourceId);
  if (!source) return null;
  source.active = active;
  return source;
}
