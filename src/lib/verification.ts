import { isFreeEmailDomain } from "@/lib/risk-score";
import type { VerificationMethod } from "@/lib/types";

export const PROOF_OF_CONTROL_METHODS = new Set<VerificationMethod>([
  "work_email_domain",
  "dns_txt",
  "meta_tag",
  "gst_otp",
  "penny_drop",
]);

export function isProofOfControlMethod(method: VerificationMethod): boolean {
  return PROOF_OF_CONTROL_METHODS.has(method);
}

export function extractDomainFromEmail(email: string): string | null {
  const parts = email.trim().toLowerCase().split("@");
  if (parts.length !== 2 || !parts[1] || !parts[1].includes(".")) return null;
  return parts[1];
}

export function extractDomainFromWebsite(website: string): string | null {
  try {
    const normalized = website.trim().startsWith("http") ? website.trim() : `https://${website.trim()}`;
    const url = new URL(normalized);
    return url.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

export interface VerificationSubmission {
  method: VerificationMethod;
  companyDomain: string | null;
  email?: string;
}

export function validateVerificationSubmission(sub: VerificationSubmission): {
  valid: boolean;
  isProofOfControl: boolean;
  error?: string;
} {
  const poc = isProofOfControlMethod(sub.method);

  if (sub.method === "work_email_domain") {
    if (!sub.email) {
      return { valid: false, isProofOfControl: poc, error: "Work email is required." };
    }
    const emailDomain = extractDomainFromEmail(sub.email);
    if (!emailDomain || isFreeEmailDomain(emailDomain)) {
      return {
        valid: false,
        isProofOfControl: poc,
        error: "Free webmail domains (Gmail, Yahoo, Outlook) cannot prove company domain ownership.",
      };
    }
    const targetDomain = (sub.companyDomain || "").toLowerCase().replace(/^www\./, "");
    if (!targetDomain || (emailDomain !== targetDomain && !emailDomain.endsWith(`.${targetDomain}`))) {
      return {
        valid: false,
        isProofOfControl: poc,
        error: `Work email domain (${emailDomain}) must match company website domain (${targetDomain || "unset"}).`,
      };
    }
  }

  return { valid: true, isProofOfControl: poc };
}

/**
 * Prevents the v2.0 bypass where public CIN + LinkedIn URL + Gmail verified an impersonator.
 * Requires >= 1 approved proof-of-control method before marking a company `verified`.
 */
export function canGrantCompanyVerification(approvedMethods: VerificationMethod[]): boolean {
  return approvedMethods.some((method) => isProofOfControlMethod(method));
}

export function shouldRequireJoinApproval(email: string, companyDomain: string | null): boolean {
  if (!companyDomain) return false;
  const emailDomain = extractDomainFromEmail(email);
  if (!emailDomain || isFreeEmailDomain(emailDomain)) return false;
  const target = companyDomain.toLowerCase().replace(/^www\./, "");
  return emailDomain === target || emailDomain.endsWith(`.${target}`);
}
