import { APP_CONFIG } from "@/lib/config";

export interface Phase1aCreditPack {
  code: string;
  name: string;
  credits: number;
  amountPaise: number; // ex-GST
  validityDays: number;
  perJobInr: number;
  badge?: string;
}

export const PHASE_1A_CREDIT_PACKS: Phase1aCreditPack[] = [
  {
    code: "credit_1_v1",
    name: "Single Job Credit",
    credits: 1,
    amountPaise: 49900,
    validityDays: 90,
    perJobInr: 499,
  },
  {
    code: "credit_3_v1",
    name: "3 Job Credits Pack",
    credits: 3,
    amountPaise: 129900,
    validityDays: 90,
    perJobInr: 433,
    badge: "Save 13%",
  },
  {
    code: "credit_10_v1",
    name: "10 Job Credits Pack",
    credits: 10,
    amountPaise: 399900,
    validityDays: 365,
    perJobInr: 400,
    badge: "Best value",
  },
];

export const PHASE_1B_PLANS_PREVIEW = [
  {
    code: "growth",
    name: "Growth",
    monthlyInr: 2999,
    annualInr: 29990,
    summary: "Up to 5 active jobs, 2 seats, 100 DB unlocks/mo (launches Phase 1b with Resume DB)",
  },
  {
    code: "pro",
    name: "Pro",
    monthlyInr: 7999,
    annualInr: 79990,
    summary: "Up to 20 active jobs (50/30d fair use), 5 seats, CSV export, 2 featured/mo, 500 DB unlocks/mo",
  },
] as const;

export function getCreditPackByCode(code: string): Phase1aCreditPack | undefined {
  return PHASE_1A_CREDIT_PACKS.find((p) => p.code === code);
}

/**
 * Free jobs: max 1 city.
 * Paid jobs: 1 credit covers 1-3 cities, 2 credits cover 4-6, 3 cover 7-9 (`ceil(cities / 3)`).
 */
export function calculateRequiredJobCredits(cityCount: number, isFreePost: boolean): number {
  const count = Math.max(1, Math.floor(cityCount));
  if (isFreePost) {
    if (count > APP_CONFIG.freeTier.maxCitiesIncluded) {
      throw new Error(`Free job posts allow at most ${APP_CONFIG.freeTier.maxCitiesIncluded} city.`);
    }
    return 0;
  }
  return Math.ceil(count / APP_CONFIG.paidTier.maxCitiesIncluded);
}

export interface FreeEligibilityInput {
  activeFreeJobsCount: number;
  lastFreePostAt: string | null;
  now?: Date;
}

export function checkFreePostEligibility(input: FreeEligibilityInput): {
  eligible: boolean;
  reason?: string;
} {
  if (input.activeFreeJobsCount >= APP_CONFIG.freeTier.maxActiveJobs) {
    return {
      eligible: false,
      reason: "You already have 1 active Free job post. Close it or use a Job Credit.",
    };
  }
  if (input.lastFreePostAt) {
    const now = input.now ?? new Date();
    const elapsedDays = (now.getTime() - new Date(input.lastFreePostAt).getTime()) / (1000 * 60 * 60 * 24);
    if (elapsedDays < APP_CONFIG.freeTier.cooldownDays) {
      const daysLeft = Math.ceil(APP_CONFIG.freeTier.cooldownDays - elapsedDays);
      return {
        eligible: false,
        reason: `Free job cooldown active (${daysLeft} day${daysLeft === 1 ? "" : "s"} remaining in rolling 30-day window).`,
      };
    }
  }
  return { eligible: true };
}

/**
 * Upgrading a live Free job consumes 1 credit, uncaps applicants, unmasks contacts,
 * and extends valid_through to max(existing, now + 30 days).
 */
export function computeUpgradedExpiry(currentValidThrough: string, now: Date = new Date()): string {
  const current = new Date(currentValidThrough).getTime();
  const extended = now.getTime() + APP_CONFIG.paidTier.validityDays * 24 * 60 * 60 * 1000;
  return new Date(Math.max(current, extended)).toISOString();
}
