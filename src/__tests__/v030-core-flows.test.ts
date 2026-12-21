import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  accountProfileUpdateSchema,
  emptyAccountProfile,
  isValidResumePath,
  normalizeAccountUpdate,
  profileCompleteness,
} from "@/lib/account";
import { decideJobEdit, decideJobRefresh, jobEditSchema, statusAfterEdit, type JobEditInput } from "@/lib/job-edit";
import { safeRedirectPath } from "@/lib/redirect";
import {
  ApplicationLockedError,
  ensureAccountConsent,
  editEmployerJob,
  getAccountProfile,
  getAdminBillingAudit,
  getAdminDashboardData,
  getCompanyTeam,
  getEmployerDashboardData,
  getJobById,
  getSeekerDashboardData,
  refreshEmployerJob,
  searchLiveJobs,
  setAccountResume,
  submitVerification,
  updateAccountProfile,
  updateApplicationStatus,
  verifyCompanyAdmin,
  withdrawApplication,
} from "@/lib/repository";
import type { JobRecord } from "@/lib/types";

const UUID = "123e4567-e89b-12d3-a456-426614174000";

describe("Account profile validation", () => {
  it("validates, trims and normalises profile input", () => {
    const parsed = accountProfileUpdateSchema.parse({
      fullName: "  Ananya Verma ",
      phone: "+91 98765 43210",
      city: "bangalore",
      skills: ["TypeScript", "typescript", "Next.js"],
      preferredCities: ["Gurgaon", "Remote"],
      experienceYears: 2.345,
      noticePeriodDays: 30,
      currentCtcInr: 900000,
      dbVisibilityOptIn: true,
    });
    const n = normalizeAccountUpdate(parsed);
    expect(n.fullName).toBe("Ananya Verma");
    expect(n.city).toBe("Bengaluru");
    expect(n.skills).toEqual(["TypeScript", "Next.js"]);
    expect(n.preferredCities).toContain("Gurugram");
    expect(n.experienceYears).toBe(2.3);
    expect(n.expectedCtcInr).toBeNull();
  });

  it("rejects bad phone numbers, short names and out-of-range values", () => {
    expect(accountProfileUpdateSchema.safeParse({ fullName: "A" }).success).toBe(false);
    expect(accountProfileUpdateSchema.safeParse({ fullName: "Ok Name", phone: "call me" }).success).toBe(false);
    expect(accountProfileUpdateSchema.safeParse({ fullName: "Ok Name", noticePeriodDays: 400 }).success).toBe(false);
  });

  it("only accepts resume keys inside the owner's folder with allowed extensions", () => {
    expect(isValidResumePath("user-1", `user-1/${UUID}.pdf`)).toBe(true);
    expect(isValidResumePath("user-1", `user-1/${UUID}.docx`)).toBe(true);
    expect(isValidResumePath("user-1", `user-2/${UUID}.pdf`)).toBe(false);
    expect(isValidResumePath("user-1", `user-1/../user-2/${UUID}.pdf`)).toBe(false);
    expect(isValidResumePath("user-1", `user-1/${UUID}.exe`)).toBe(false);
  });

  it("computes profile completeness", () => {
    const empty = profileCompleteness(emptyAccountProfile("u", "u@x.in"));
    expect(empty.percent).toBe(0);
    expect(empty.missing).toContain("Resume");
  });
});

describe("Post-login redirect guard", () => {
  it("allows same-origin paths only", () => {
    expect(safeRedirectPath("/employer?x=1")).toBe("/employer?x=1");
    expect(safeRedirectPath("//evil.com")).toBe("/seeker");
    expect(safeRedirectPath("/\\evil.com")).toBe("/seeker");
    expect(safeRedirectPath("https://evil.com")).toBe("/seeker");
    expect(safeRedirectPath("/a\nb")).toBe("/seeker");
    expect(safeRedirectPath(null, "/x")).toBe("/x");
  });
});

describe("Job edit and refresh rules", () => {
  const job = (over: Partial<JobRecord> = {}) =>
    ({
      status: "live",
      title: "Backend Engineer",
      is_free_post: false,
      locations: [{ city: "Pune", state: "", state_code: "", country: "IN" }],
      ...over,
    }) as Pick<JobRecord, "status" | "title" | "is_free_post" | "locations">;
  const input = (over: Partial<JobEditInput> = {}): JobEditInput =>
    jobEditSchema.parse({
      title: "Backend Engineer",
      descriptionHtml: "<p>Build reliable payment APIs in Go and Postgres.</p>",
      employmentType: "full_time",
      workMode: "hybrid",
      cities: ["Pune"],
      salaryMin: 1_000_000,
      salaryMax: 1_800_000,
      salaryPeriod: "year",
      experienceMin: 2,
      experienceMax: 5,
      noticePeriodMaxDays: 30,
      bondDisclosure: "none",
      skills: ["Go"],
      category: "engineering",
      screeningQuestions: [],
      ...over,
    });

  it("keeps minor edits live and sends title/location changes to review", () => {
    expect(decideJobEdit(job(), input({ salaryMax: 2_000_000 }))).toMatchObject({ ok: true, requiresReview: false });
    expect(decideJobEdit(job(), input({ title: "Senior Backend Engineer" }))).toMatchObject({ ok: true, requiresReview: true });
    expect(decideJobEdit(job(), input({ cities: ["Pune", "Mumbai"] }))).toMatchObject({ ok: true, requiresReview: true });
    // casing/whitespace-only title changes are not "major"
    expect(decideJobEdit(job(), input({ title: "backend   engineer" }))).toMatchObject({ requiresReview: false });
    // pending jobs are already in review
    expect(decideJobEdit(job({ status: "pending_review" }), input({ title: "New" + "x".repeat(3) }))).toMatchObject({ requiresReview: false });
  });

  it("enforces city tiers, editable statuses and valid ranges", () => {
    expect(decideJobEdit(job({ is_free_post: true }), input({ cities: ["Pune", "Mumbai"] })).ok).toBe(false);
    expect(decideJobEdit(job(), input({ cities: ["Pune", "Mumbai", "Delhi", "Chennai"] })).ok).toBe(false);
    expect(decideJobEdit(job({ status: "closed" }), input()).ok).toBe(false);
    expect(decideJobEdit(job({ status: "flagged" }), input()).ok).toBe(false);
    expect(decideJobEdit(job(), input({ salaryMin: 5, salaryMax: 1 })).ok).toBe(false);
  });

  it("lets the risk auto-hold override other statuses", () => {
    expect(statusAfterEdit("live", false, "flagged")).toBe("flagged");
    expect(statusAfterEdit("live", true, "live")).toBe("pending_review");
    expect(statusAfterEdit("paused", false, "pending_review")).toBe("paused");
  });

  it("refreshes only paid live/expired jobs", () => {
    expect(decideJobRefresh({ status: "live", is_free_post: false })).toEqual({ ok: true, credits: 1 });
    expect(decideJobRefresh({ status: "expired", is_free_post: false }).ok).toBe(true);
    expect(decideJobRefresh({ status: "live", is_free_post: true }).ok).toBe(false);
    expect(decideJobRefresh({ status: "paused", is_free_post: false }).ok).toBe(false);
  });
});

describe("Local demo flows (v0.3.0)", () => {
  let tmpDir = "";
  const saved = { file: process.env.JOB_PORTAL_DATA_FILE, kvUrl: process.env.KV_REST_API_URL, upUrl: process.env.UPSTASH_REDIS_REST_URL };

  beforeEach(() => {
    delete process.env.KV_REST_API_URL;
    delete process.env.UPSTASH_REDIS_REST_URL;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "job-portal-v030-"));
    process.env.JOB_PORTAL_DATA_FILE = path.join(tmpDir, "portal-store.json");
    (globalThis as unknown as { __jobPortalStoreCache?: Map<string, unknown> }).__jobPortalStoreCache?.clear();
  });

  afterEach(() => {
    if (saved.file === undefined) delete process.env.JOB_PORTAL_DATA_FILE;
    else process.env.JOB_PORTAL_DATA_FILE = saved.file;
    if (saved.kvUrl !== undefined) process.env.KV_REST_API_URL = saved.kvUrl;
    if (saved.upUrl !== undefined) process.env.UPSTASH_REDIS_REST_URL = saved.upUrl;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("saves a profile, logs/withdraws the resume-DB consent and stores a resume", async () => {
    const before = await getAccountProfile("demo-user", null);
    expect(before.full_name).toBe("Ananya Verma");

    const upd = accountProfileUpdateSchema.parse({ fullName: "Ananya V", skills: ["Go"], dbVisibilityOptIn: true });
    const res = await updateAccountProfile("demo-user", null, normalizeAccountUpdate(upd));
    expect(res.profile?.db_visibility_opt_in).toBe(true);
    let consents = (await getSeekerDashboardData("demo-user")).consents;
    expect(consents.some((c) => c.purpose === "resume_db_visibility" && !c.withdrawn_at)).toBe(true);

    const off = accountProfileUpdateSchema.parse({ fullName: "Ananya V", dbVisibilityOptIn: false });
    await updateAccountProfile("demo-user", null, normalizeAccountUpdate(off));
    consents = (await getSeekerDashboardData("demo-user")).consents;
    expect(consents.find((c) => c.purpose === "resume_db_visibility")?.withdrawn_at).toBeTruthy();

    expect((await setAccountResume("demo-user", `demo-seeker-1/${UUID}.pdf`, "cv.pdf")).ok).toBe(true);
    expect((await setAccountResume("demo-user", `someone-else/${UUID}.pdf`, "x.pdf")).ok).toBe(false);
    expect((await getAccountProfile("demo-user", null)).resume_file_name).toBe("cv.pdf");

    await ensureAccountConsent("demo-user");
    await ensureAccountConsent("demo-user");
    consents = (await getSeekerDashboardData("demo-user")).consents;
    expect(consents.filter((c) => c.purpose === "account_core").length).toBe(1);
  });

  it("lets a seeker withdraw, then blocks employer status changes on it", async () => {
    const res = await withdrawApplication("app-free-1", "demo-user");
    expect(res).toMatchObject({ ok: true, status: "withdrawn" });
    expect((await withdrawApplication("app-free-1", "demo-user")).ok).toBe(false);
    expect((await withdrawApplication("app-free-2", "demo-user")).notFound).toBe(true); // not this seeker's
    await expect(updateApplicationStatus("app-free-1", "shortlisted", "demo-user")).rejects.toBeInstanceOf(ApplicationLockedError);
  });

  it("blocks employer status changes on locked Free-tier applicants (#21+)", async () => {
    await expect(updateApplicationStatus("app-free-21", "rejected", "demo-user")).rejects.toBeInstanceOf(ApplicationLockedError);
    expect((await updateApplicationStatus("app-free-20", "viewed", "demo-user"))?.status).toBe("viewed");
  });

  it("filters, sorts and paginates search results", async () => {
    const all = await searchLiveJobs({ pageSize: 2 });
    expect(all.jobs.length).toBeLessThanOrEqual(2);
    expect(all.pageCount).toBe(Math.ceil(all.total / 2));
    const page2 = await searchLiveJobs({ pageSize: 2, page: 2 });
    expect(page2.jobs.every((j) => !all.jobs.some((a) => a.id === j.id))).toBe(true);

    const fresher = await searchLiveJobs({ experience: 0 });
    expect(fresher.jobs.every((j) => j.experience_min <= 0)).toBe(true);
    const rich = await searchLiveJobs({ min_salary_lpa: 20 });
    expect(rich.jobs.every((j) => (j.salary_annual_inr_max ?? 0) >= 2_000_000)).toBe(true);
    const bySalary = await searchLiveJobs({ sort: "salary" });
    const maxes = bySalary.jobs.map((j) => j.salary_annual_inr_max ?? -1);
    expect([...maxes].sort((a, b) => b - a)).toEqual(maxes);
  });

  it("edits a job: minor edit stays live, title change goes to review, scam words auto-hold", async () => {
    const job1 = (await getJobById("job-1"))!;
    const base: JobEditInput = jobEditSchema.parse({
      title: job1.title,
      descriptionHtml: job1.description_html,
      employmentType: job1.employment_type,
      workMode: job1.work_mode,
      cities: job1.locations.map((l) => l.city),
      salaryMin: job1.salary_min,
      salaryMax: 4_000_000,
      salaryPeriod: job1.salary_period,
      experienceMin: job1.experience_min,
      experienceMax: job1.experience_max,
      noticePeriodMaxDays: job1.notice_period_max_days,
      bondDisclosure: job1.bond_disclosure,
      skills: job1.skills,
      category: job1.category,
      screeningQuestions: job1.screening_questions,
    });
    const minor = await editEmployerJob({ jobId: "job-1", actorUserId: "demo-user", edit: base });
    expect(minor).toMatchObject({ ok: true, requiresReview: false, job: { status: "live", salary_max: 4_000_000 } });

    const xss = await editEmployerJob({
      jobId: "job-1",
      actorUserId: "demo-user",
      edit: { ...base, descriptionHtml: "<p>Safe description text here</p><script>alert(1)</script><img src=x onerror=alert(1)>" },
    });
    expect(xss.ok).toBe(true);
    expect(xss.job?.description_html).not.toMatch(/<script|onerror/);

    const major = await editEmployerJob({ jobId: "job-1", actorUserId: "demo-user", edit: { ...base, title: "Staff Next.js Engineer" } });
    expect(major).toMatchObject({ ok: true, requiresReview: true, job: { status: "pending_review" } });

    const scam = await editEmployerJob({
      jobId: "job-1",
      actorUserId: "demo-user",
      edit: { ...base, title: "Staff Next.js Engineer", descriptionHtml: "<p>Pay a refundable registration fee deposit. Contact on Telegram only.</p>" },
    });
    expect(scam.job?.status).toBe("flagged");

  });

  it("refreshes a paid job for 1 credit and refuses Free posts", async () => {
    const before = (await getEmployerDashboardData("demo-user")).creditsAvailable;
    const res = await refreshEmployerJob({ jobId: "job-1", actorUserId: "demo-user" });
    expect(res.ok).toBe(true);
    expect(new Date(res.job!.valid_through).getTime()).toBeGreaterThan(Date.now() + 29 * 86_400_000);
    expect((await getEmployerDashboardData("demo-user")).creditsAvailable).toBe(before - 1);
    expect((await refreshEmployerJob({ jobId: "job-2", actorUserId: "demo-user" })).ok).toBe(false);
  });

  it("returns team members, billing audit and verification evidence for admins", async () => {
    const team = await getCompanyTeam("demo-user");
    expect(team?.myRole).toBe("owner");
    expect(team?.pendingRequests.length).toBeGreaterThan(0);

    const audit = await getAdminBillingAudit();
    expect(audit.invoices.length).toBeGreaterThan(0);
    expect(audit.balances["cmp-kestrel"]).toBe(2);

    let admin = await getAdminDashboardData();
    expect(admin.verifications.some((v) => v.company_id === "cmp-sketchy" && !v.is_proof_of_control)).toBe(true);
    // LinkedIn-only evidence can never verify
    expect((await verifyCompanyAdmin("cmp-sketchy", "verified", ["linkedin_url"], "demo-user")).ok).toBe(false);
    expect((await verifyCompanyAdmin("cmp-sketchy", "rejected", [], "demo-user")).ok).toBe(true);
    admin = await getAdminDashboardData();
    expect(admin.verifications.some((v) => v.company_id === "cmp-sketchy")).toBe(false);

    const sub = await submitVerification({ userId: "demo-user", method: "dns_txt" });
    expect(sub.ok).toBe(true);
    expect(sub.challengeToken).toMatch(/^jpv_/);
  });
});
