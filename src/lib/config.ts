export const APP_CONFIG = {
  appName: process.env.NEXT_PUBLIC_APP_NAME || "JobPortal",
  appUrl: (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, ""),
  niche: process.env.JOB_PORTAL_NICHE || "tech-startups",
  grievanceEmail: process.env.GRIEVANCE_EMAIL || "grievance@example.in",
  supportEmail: process.env.SUPPORT_EMAIL || "support@example.in",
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
    transactionalFrom: process.env.EMAIL_FROM_TRANSACTIONAL || "JobPortal <no-reply@mail.example.in>",
    alertsFrom: process.env.EMAIL_FROM_ALERTS || "JobPortal Alerts <alerts@alerts.example.in>",
  },
} as const;

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
      process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

export function isRazorpayConfigured(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}
