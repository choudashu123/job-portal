import { describe, expect, it } from "vitest";
import {
  canGrantCompanyVerification,
  shouldRequireJoinApproval,
  validateVerificationSubmission,
} from "@/lib/verification";

describe("proof-of-control company verification & team join guard", () => {
  it("blocks verification when only public IDs (CIN/GSTIN string/LinkedIn) are provided", () => {
    expect(canGrantCompanyVerification(["cin_record", "gstin_record", "linkedin_url"])).toBe(false);
    expect(canGrantCompanyVerification(["work_email_domain"])).toBe(true);
    expect(canGrantCompanyVerification(["dns_txt", "linkedin_url"])).toBe(true);
  });

  it("rejects free webmail domains for work_email_domain verification", () => {
    const res = validateVerificationSubmission({
      method: "work_email_domain",
      companyDomain: "acme.in",
      email: "acme.hr@gmail.com",
    });
    expect(res.valid).toBe(false);
  });

  it("rejects mismatched corporate email domains", () => {
    const res = validateVerificationSubmission({
      method: "work_email_domain",
      companyDomain: "ltts.com",
      email: "recruiter@fake-ltts.com",
    });
    expect(res.valid).toBe(false);
  });

  it("requires explicit approval for same-domain team join requests", () => {
    expect(shouldRequireJoinApproval("newrecruiter@acme.in", "acme.in")).toBe(true);
    expect(shouldRequireJoinApproval("random@gmail.com", "acme.in")).toBe(false);
  });
});
