import type { JobStatus, VerificationStatus } from "@/lib/types";

export const FREE_EMAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.co.in",
  "hotmail.com",
  "outlook.com",
  "live.com",
  "rediffmail.com",
  "icloud.com",
  "proton.me",
  "protonmail.com",
]);

export function isFreeEmailDomain(emailOrDomain: string): boolean {
  const domain = emailOrDomain.includes("@")
    ? emailOrDomain.split("@")[1]?.trim().toLowerCase() || ""
    : emailOrDomain.trim().toLowerCase();
  return FREE_EMAIL_DOMAINS.has(domain);
}

export interface RiskInput {
  title: string;
  descriptionText: string;
  posterEmail?: string;
  companyVerificationStatus: VerificationStatus;
  companyApprovedJobsCount: number;
  isAgency?: boolean;
  bondDisclosure?: "none" | "disclosed" | "unknown";
  salaryAnnualInrMax?: number | null;
  employmentType?: string;
  stipendMonthlyInr?: number | null;
}

export interface RiskAssessment {
  score: number;
  reasons: string[];
  recommendedStatus: Extract<JobStatus, "live" | "pending_review" | "flagged">;
}

const FEE_SCAM_PATTERNS: Array<[RegExp, number, string]> = [
  [/\b(registration fee|security deposit|refundable deposit|laptop deposit|training fee|certificate fee|processing fee|interview fee|joining fee)\b/i, 45, "Mentions upfront fee or deposit"],
  [/\b(pay\s*(?:rs\.?|inr|₹)?\s*\d+|send money|upfront payment|wire transfer)\b/i, 40, "Requests payment from applicant"],
];

const MESSAGING_PATTERNS: Array<[RegExp, number, string]> = [
  [/\b(whatsapp\s*only|dm on telegram|t\.me\/|chat on whatsapp|telegram\s*only)\b/i, 30, "WhatsApp/Telegram-only hiring contact"],
  [/\b(bit\.ly|tinyurl\.com|cutt\.ly|rb\.gy|shorturl\.at)\b/i, 25, "Contains shortened URL"],
];

const BANNED_CATEGORY_PATTERNS: Array<[RegExp, number, string]> = [
  [/\b(mlm|multi[- ]level marketing|network marketing|chain marketing|betting|gambling|casino|rummy)\b/i, 50, "Matches banned category (MLM/gambling)"],
  [/\b(easy money|earn\s*₹?\s*\d{4,}\s*daily|typing job|copy paste job|captcha work)\b/i, 45, "Classic work-from-home scam phrasing"],
];

/**
 * Deterministic risk scoring engine powering solo-operator automation-first moderation (PRD v2.1 §7.3).
 * - Verified company with >=1 prior approved job + risk < 25 + non-free email + non-agency -> auto-approve (`live`)
 * - First post / unverified / free email / agency / risk 25..59 -> `pending_review`
 * - Risk >= 60 -> `flagged` (auto-hold)
 */
export function assessJobRisk(input: RiskInput): RiskAssessment {
  let score = 0;
  const reasons: string[] = [];
  const combined = `${input.title}\n${input.descriptionText}`;

  for (const [pattern, weight, label] of [...FEE_SCAM_PATTERNS, ...MESSAGING_PATTERNS, ...BANNED_CATEGORY_PATTERNS]) {
    if (pattern.test(combined)) {
      score += weight;
      reasons.push(label);
    }
  }

  if (input.posterEmail && isFreeEmailDomain(input.posterEmail)) {
    score += 20;
    reasons.push("Posted using free webmail domain");
  }

  if (input.companyVerificationStatus !== "verified") {
    score += 20;
    reasons.push("Company not yet verified via proof-of-control");
  }

  if (input.isAgency) {
    score += 15;
    reasons.push("Agency listing requires client-consent review");
  }

  if (input.bondDisclosure === "unknown") {
    score += 10;
    reasons.push("Bond/agreement disclosure missing");
  }

  if (input.employmentType === "internship" && (input.stipendMonthlyInr === null || input.stipendMonthlyInr === undefined || input.stipendMonthlyInr <= 0)) {
    score += 15;
    reasons.push("Internship missing paid monthly stipend disclosure");
  }

  if (input.salaryAnnualInrMax && input.salaryAnnualInrMax > 15_000_000 && /\b(fresher|entry|0-1|trainee|intern)\b/i.test(input.title)) {
    score += 25;
    reasons.push("Unusually high salary claimed for entry-level title");
  }

  const clamped = Math.min(100, score);
  const canAutoApprove =
    clamped < 25 &&
    input.companyVerificationStatus === "verified" &&
    input.companyApprovedJobsCount >= 1 &&
    !input.isAgency &&
    !(input.posterEmail && isFreeEmailDomain(input.posterEmail));

  const recommendedStatus: RiskAssessment["recommendedStatus"] =
    clamped >= 60 ? "flagged" : canAutoApprove ? "live" : "pending_review";

  return { score: clamped, reasons, recommendedStatus };
}
