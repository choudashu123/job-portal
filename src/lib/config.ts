const rawAppName = process.env.NEXT_PUBLIC_APP_NAME || "JobPortal";
const safeEmailBrand = rawAppName.replace(/[<>"]/g, "").trim() || "JobPortal";
const emailDomain = (process.env.EMAIL_DOMAIN || "jobportal.in").trim().toLowerCase();
const defaultSupportEmail = process.env.SUPPORT_EMAIL || `support@${emailDomain}`;
const resolvedAppUrl =
  process.env.NEXT_PUBLIC_APP_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : "http://localhost:3000");

export const APP_CONFIG = {
  appName: rawAppName,
  appUrl: resolvedAppUrl.replace(/\/+$/, ""),
  niche: process.env.JOB_PORTAL_NICHE || "tech-startups",
  grievanceEmail: process.env.GRIEVANCE_EMAIL || `grievance@${emailDomain}`,
  supportEmail: defaultSupportEmail,
  noticeVersion: "2026-12-v2.1",
  billing: {
    sellerName: process.env.BILLING_SELLER_NAME || "JobPortal India",
    sellerGstin: process.env.BILLING_SELLER_GSTIN || "",
    sellerStateCode: (process.env.BILLING_STATE_CODE || "10").padStart(2, "0"),
    sellerAddress: process.env.BILLING_SELLER_ADDRESS || "Bhagalpur, Bihar, India",
    invoicePrefix: (process.env.BILLING_INVOICE_PREFIX || "JP").slice(0, 4).toUpperCase(),
    sacCode: process.env.BILLING_SAC_CODE || "998599",
    gstRatePct: 18,
    eInvoiceThresholdInr: 50_000_000,
    rbiMandateAfaFreeLimitPaise: 1_500_000, // INR 15,000
  },
  freeTier: {
    maxActiveJobs: 1,
    cooldownDays: 30,
    validityDays: 15,
    maxCitiesIncluded: 1,
    visibleApplicants: 20, // Single source of truth (PRD v2.1)
    contactsMasked: true,
  },
  paidTier: {
    validityDays: 30,
    maxCitiesIncluded: 3,
    contactsMasked: false,
  },
  retention: {
    auditLogMinDays: 365, // DPDP Rules 2025 Rule 6
    gstRecordsYears: 8,   // Statutory tax retention exception
    defaultJobExpiryDays: 30,
    missExpiryThreshold: 2,
    breachReportHours: 72, // DPDP Rules 2025 Rule 7
  },
  email: {
    domain: emailDomain,
    transactionalFrom:
      process.env.EMAIL_FROM_TRANSACTIONAL || `${safeEmailBrand} <no-reply@mail.${emailDomain}>`,
    alertsFrom:
      process.env.EMAIL_FROM_ALERTS || `${safeEmailBrand} Alerts <alerts@alerts.${emailDomain}>`,
    replyTo: process.env.EMAIL_REPLY_TO || defaultSupportEmail,
  },
} as const;

export function getSupabaseUrl(): string | undefined {
  return process.env.NEXT_PUBLIC_SUPABASE_URL || undefined;
}

export function getSupabasePublishableKey(): string | undefined {
  return process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || undefined;
}

export function getSupabaseSecretKey(): string | undefined {
  return process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || undefined;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(getSupabaseUrl() && getSupabasePublishableKey() && getSupabaseSecretKey());
}

export function isRazorpayConfigured(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

export function isTurnstileConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY);
}
