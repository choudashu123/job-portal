export type AppRole = "seeker" | "employer" | "admin";
export type CompanySource = "employer" | "import";
export type VerificationStatus = "unverified" | "pending" | "verified" | "rejected";
export type VerificationMethod =
  | "work_email_domain"
  | "dns_txt"
  | "meta_tag"
  | "gst_otp"
  | "penny_drop"
  | "gstin_record"
  | "cin_record"
  | "udyam_record"
  | "linkedin_url"
  | "agency_consent_pdf"
  | "manual_call";

export type WorkMode = "onsite" | "remote" | "hybrid";
export type EmploymentType = "full_time" | "part_time" | "internship" | "contract" | "apprenticeship";
export type SalaryPeriod = "year" | "month" | "hour" | "stipend_month";
export type ApplyType = "native" | "external";
export type JobStatus =
  | "draft"
  | "pending_review"
  | "flagged"
  | "live"
  | "paused"
  | "expired"
  | "closed"
  | "rejected";
export type ApplicationStatus =
  | "applied"
  | "viewed"
  | "shortlisted"
  | "interview"
  | "offer"
  | "hired"
  | "rejected"
  | "withdrawn";
export type ReportReason =
  | "fee_scam"
  | "impersonation"
  | "expired_dead_link"
  | "mlm_or_banned"
  | "misleading_salary"
  | "other";

export interface JobLocation {
  city: string;
  state: string;
  state_code: string;
  country: string;
}

export interface ScreeningQuestion {
  id: string;
  prompt: string;
  type: "yes_no" | "text" | "number";
  required: boolean;
  knockout_value?: string;
}

export interface CompanyRecord {
  id: string;
  name: string;
  slug: string;
  source: CompanySource;
  claimed: boolean;
  website: string | null;
  domain: string | null;
  description: string | null;
  gstin: string | null;
  legal_name: string | null;
  billing_state_code: string | null;
  is_agency: boolean;
  verification_status: VerificationStatus;
  verified_methods: VerificationMethod[];
  risk_score: number;
  strikes: number;
  is_suspended: boolean;
  approved_jobs_count: number;
  reply_rate_pct: number | null;
  median_response_hours: number | null;
}

export interface JobRecord {
  id: string;
  company_id: string;
  company?: CompanyRecord;
  source_type: string;
  slug: string;
  title: string;
  department: string | null;
  description_html: string;
  description_text: string;
  employment_type: EmploymentType;
  work_mode: WorkMode;
  locations: JobLocation[];
  primary_city: string;
  country_code: string;
  remote_india_eligible: boolean;
  currency: string;
  salary_min: number | null;
  salary_max: number | null;
  salary_period: SalaryPeriod;
  salary_annual_inr_min: number | null;
  salary_annual_inr_max: number | null;
  stipend_monthly_inr: number | null;
  experience_min: number;
  experience_max: number | null;
  notice_period_max_days: number | null;
  shift_type: "day" | "rotational" | "night" | "flexible";
  degree_requirement: string | null;
  bond_disclosure: "none" | "disclosed" | "unknown";
  bond_details: string | null;
  skills: string[];
  category: string;
  screening_questions: ScreeningQuestion[];
  apply_type: ApplyType;
  apply_url: string | null;
  is_free_post: boolean;
  visible_applicants_cap: number | null;
  contacts_masked: boolean;
  is_urgent: boolean;
  featured_until: string | null;
  status: JobStatus;
  risk_score: number;
  risk_reasons: string[];
  rejection_reason: string | null;
  report_count: number;
  posted_at: string;
  valid_through: string;
  last_seen_at: string;
}

export interface ApplicationRecord {
  id: string;
  job_id: string;
  job_title?: string;
  job_slug?: string;
  company_name?: string;
  seeker_id: string;
  seeker_name: string;
  seeker_email: string;
  seeker_phone: string | null;
  seeker_headline: string;
  seeker_city: string | null;
  notice_period_days: number | null;
  resume_url: string | null;
  status: ApplicationStatus;
  answers: Record<string, string>;
  employer_notes?: string | null;
  jd_snapshot: {
    title: string;
    salary_min: number | null;
    salary_max: number | null;
    currency: string;
    salary_period: SalaryPeriod;
    bond_disclosure: "none" | "disclosed" | "unknown";
    work_mode: WorkMode;
    description_text: string;
  };
  created_at: string;
  status_updated_at: string;
}

export interface CreditLedgerEntry {
  id: string;
  company_id: string;
  credit_type: "job" | "db_unlock" | "featured" | "urgent" | "seat";
  delta: number;
  reason: "purchase" | "plan_grant" | "consume" | "refund" | "expire" | "admin_grant";
  source_ref: string;
  grant_id: string | null;
  expires_at: string | null;
  notes: string | null;
  created_at: string;
}

export interface InvoiceRecord {
  id: string;
  invoice_number: string;
  financial_year: string;
  company_id: string;
  seller_name: string;
  seller_gstin: string | null;
  seller_state_code: string;
  seller_address: string;
  buyer_name: string;
  buyer_gstin: string | null;
  buyer_state_code: string;
  buyer_address: string;
  place_of_supply: string;
  is_b2b: boolean;
  reverse_charge: boolean;
  sac_code: string;
  description: string;
  taxable_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
  total_paise: number;
  issued_at: string;
}

export interface ReportRecord {
  id: string;
  job_id: string | null;
  company_id: string | null;
  job_title?: string;
  reporter_email: string | null;
  reason: ReportReason;
  details: string;
  status: "open" | "reviewing" | "resolved_removed" | "resolved_dismissed";
  created_at: string;
}

export interface TeamJoinRequestRecord {
  id: string;
  company_id: string;
  user_id: string;
  email: string;
  status: "pending" | "approved" | "rejected";
  created_at: string;
}

export interface JobSourceRecord {
  id: string;
  source_type: string;
  company_name: string;
  board_token: string | null;
  feed_url: string | null;
  active: boolean;
  robots_ok: boolean;
  consecutive_failures: number;
  last_run_at: string | null;
  last_status: string | null;
  last_fetched: number;
  last_inserted: number;
  last_expired: number;
}

export interface JobAlertRecord {
  id: string;
  seeker_id: string;
  query: { q?: string; city?: string; work_mode?: string; employment_type?: string };
  frequency: "daily" | "weekly";
  active: boolean;
  unsubscribe_token: string;
  created_at: string;
}

/** Combined account view: profiles + seeker_profiles (one row each per auth user). */
export interface AccountProfile {
  user_id: string;
  email: string;
  full_name: string;
  phone: string | null;
  city: string | null;
  headline: string;
  experience_years: number;
  skills: string[];
  preferred_cities: string[];
  notice_period_days: number | null;
  current_ctc_inr: number | null;
  expected_ctc_inr: number | null;
  highest_degree: string | null;
  /** Private storage key `<user_id>/<uuid>.<ext>`; never a public URL. */
  resume_path: string | null;
  resume_file_name: string | null;
  /** DPDP opt-in for the (Phase 1b) resume database. Default false. */
  db_visibility_opt_in: boolean;
  updated_at: string | null;
}

export interface CompanyVerificationRecord {
  id: string;
  company_id: string;
  method: VerificationMethod;
  is_proof_of_control: boolean;
  evidence: Record<string, unknown>;
  challenge_token: string | null;
  status: VerificationStatus;
  created_at: string;
}

export interface CompanyMemberRecord {
  user_id: string;
  full_name: string;
  email: string;
  role: "owner" | "admin" | "recruiter";
  joined_at: string;
}
