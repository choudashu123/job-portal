import { describe, expect, it } from "vitest";
import { assessJobRisk } from "@/lib/risk-score";

describe("risk scoring & solo-operator automation", () => {
  it("auto-approves low-risk jobs from verified repeat employers", () => {
    const res = assessJobRisk({
      title: "Senior Backend Engineer (Go)",
      descriptionText: "Build distributed APIs in Bengaluru. Full-time role with ESOPs.",
      posterEmail: "hr@acme.in",
      companyVerificationStatus: "verified",
      companyApprovedJobsCount: 2,
      bondDisclosure: "none",
    });
    expect(res.score).toBe(0);
    expect(res.recommendedStatus).toBe("live");
  });

  it("sends first post from verified company to manual review", () => {
    const res = assessJobRisk({
      title: "Frontend Engineer",
      descriptionText: "React and TypeScript role.",
      posterEmail: "founder@startup.in",
      companyVerificationStatus: "verified",
      companyApprovedJobsCount: 0,
      bondDisclosure: "none",
    });
    expect(res.recommendedStatus).toBe("pending_review");
  });

  it("auto-flags fee scams, WhatsApp-only, and MLM posts", () => {
    const res = assessJobRisk({
      title: "Work from home typing job",
      descriptionText: "Pay ₹1,500 refundable registration fee. WhatsApp only to apply.",
      posterEmail: "hr.jobs@gmail.com",
      companyVerificationStatus: "unverified",
      companyApprovedJobsCount: 0,
      bondDisclosure: "unknown",
    });
    expect(res.score).toBeGreaterThanOrEqual(60);
    expect(res.recommendedStatus).toBe("flagged");
    expect(res.reasons.length).toBeGreaterThanOrEqual(3);
  });
});
