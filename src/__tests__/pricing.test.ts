import { describe, expect, it } from "vitest";
import {
  calculateRequiredJobCredits,
  checkFreePostEligibility,
  computeUpgradedExpiry,
} from "@/lib/pricing";

describe("pricing, credit consumption & Free-tier cooldown", () => {
  it("enforces max 1 city on Free posts", () => {
    expect(calculateRequiredJobCredits(1, true)).toBe(0);
    expect(() => calculateRequiredJobCredits(2, true)).toThrow();
  });

  it("charges ceil(cities / 3) credits on paid posts", () => {
    expect(calculateRequiredJobCredits(1, false)).toBe(1);
    expect(calculateRequiredJobCredits(3, false)).toBe(1);
    expect(calculateRequiredJobCredits(4, false)).toBe(2);
    expect(calculateRequiredJobCredits(6, false)).toBe(2);
    expect(calculateRequiredJobCredits(7, false)).toBe(3);
  });

  it("blocks Dec 31 + Jan 1 double free post via rolling 30-day cooldown", () => {
    const res = checkFreePostEligibility({
      activeFreeJobsCount: 0,
      lastFreePostAt: "2026-12-31T10:00:00Z",
      now: new Date("2027-01-01T10:00:00Z"),
    });
    expect(res.eligible).toBe(false);
    expect(res.reason).toContain("29 days");
  });

  it("blocks a second concurrent active free job", () => {
    const res = checkFreePostEligibility({
      activeFreeJobsCount: 1,
      lastFreePostAt: null,
    });
    expect(res.eligible).toBe(false);
  });

  it("extends expiry on Free -> Paid upgrade to at least now + 30 days", () => {
    const now = new Date("2026-12-16T00:00:00Z");
    const upgraded = computeUpgradedExpiry("2026-12-20T00:00:00Z", now);
    expect(new Date(upgraded).getTime()).toBe(new Date("2027-01-15T00:00:00Z").getTime());
  });
});
