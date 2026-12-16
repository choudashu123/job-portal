import { describe, expect, it } from "vitest";
import { maskApplicantsForEmployer } from "@/lib/masking";
import type { ApplicationRecord } from "@/lib/types";

function makeApp(i: number): ApplicationRecord {
  return {
    id: `app-${i}`,
    job_id: "job-free",
    seeker_id: `seeker-${i}`,
    seeker_name: `User ${i}`,
    seeker_email: `user${i}@example.in`,
    seeker_phone: `+91 90000 ${String(i).padStart(5, "0")}`,
    seeker_headline: "Engineer",
    seeker_city: "Bengaluru",
    notice_period_days: 30,
    resume_url: `https://storage.local/${i}.pdf`,
    status: "applied",
    answers: { q1: "yes" },
    jd_snapshot: {
      title: "Role",
      salary_min: null,
      salary_max: null,
      currency: "INR",
      salary_period: "year",
      bond_disclosure: "none",
      work_mode: "remote",
      description_text: "Desc",
    },
    created_at: new Date(Date.now() - (30 - i) * 3600_000).toISOString(),
    status_updated_at: new Date().toISOString(),
  };
}

describe("server-side applicant masking (Free cap = 20)", () => {
  it("strips contacts on Free plan and locks applicants beyond #20", () => {
    const apps = Array.from({ length: 24 }, (_, i) => makeApp(i + 1));
    const masked = maskApplicantsForEmployer(apps, { isFreePost: true });

    expect(masked.totalCount).toBe(24);
    expect(masked.visibleCount).toBe(20);
    expect(masked.lockedCount).toBe(4);
    expect(masked.applicants[0].seeker_email).toBeNull();
    expect(masked.applicants[0].seeker_phone).toBeNull();
    expect(masked.applicants[0].resume_url).toBeNull();
    expect(masked.applicants[0].locked).toBe(false);
    expect(masked.applicants[20].locked).toBe(true);
    expect(masked.applicants[20].answers).toBeNull();
  });

  it("reveals all applicants & contacts on paid jobs", () => {
    const apps = Array.from({ length: 24 }, (_, i) => makeApp(i + 1));
    const res = maskApplicantsForEmployer(apps, { isFreePost: false });
    expect(res.lockedCount).toBe(0);
    expect(res.applicants[0].seeker_email).toBe("user1@example.in");
    expect(res.applicants[23].seeker_phone).toBe("+91 90000 00024");
  });
});
