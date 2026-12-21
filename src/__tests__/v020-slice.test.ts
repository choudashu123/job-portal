import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { gstinMatchesState, gstinStateCode } from "@/lib/gst";
import { generateGstInvoicePdf, toWinAnsiSafe } from "@/lib/invoice-pdf";
import { availableEmployerJobActions, decideEmployerJobTransition } from "@/lib/job-lifecycle";
import { canViewJobPage, isIndexableJob, serializeJsonLd } from "@/lib/job-visibility";
import { maskApplicantsForEmployer } from "@/lib/masking";
import {
  getAdminDashboardData,
  getEmployerDashboardData,
  getJobById,
  getMaskedApplicantsForJob,
  moderateJob,
  ModerationConflictError,
  resolveReport,
  updateEmployerJobStatus,
} from "@/lib/repository";
import { evaluateKnockout } from "@/lib/screening";
import type { ApplicationRecord, InvoiceRecord, JobStatus, ScreeningQuestion } from "@/lib/types";

const future = new Date(Date.now() + 5 * 86_400_000).toISOString();
const past = new Date(Date.now() - 86_400_000).toISOString();
const noCtx = { openReportCount: 0, otherActiveFreeJobs: 0 };

describe("Employer job lifecycle transitions", () => {
  const job = (status: JobStatus, extra: Partial<{ valid_through: string; is_free_post: boolean }> = {}) => ({
    status,
    valid_through: extra.valid_through ?? future,
    is_free_post: extra.is_free_post ?? false,
  });

  it("allows pause/close/reopen along the documented paths", () => {
    expect(decideEmployerJobTransition(job("live"), "pause", noCtx)).toEqual({ ok: true, nextStatus: "paused" });
    expect(decideEmployerJobTransition(job("live"), "close", noCtx)).toEqual({ ok: true, nextStatus: "closed" });
    expect(decideEmployerJobTransition(job("pending_review"), "close", noCtx)).toEqual({ ok: true, nextStatus: "closed" });
    expect(decideEmployerJobTransition(job("paused"), "reopen", noCtx)).toEqual({ ok: true, nextStatus: "live" });
    // Reopening a closed job sends it back through moderation
    expect(decideEmployerJobTransition(job("closed"), "reopen", noCtx)).toEqual({ ok: true, nextStatus: "pending_review" });
  });

  it("blocks moderation-owned, expired, reported, and duplicate-free reopen cases", () => {
    expect(decideEmployerJobTransition(job("flagged"), "close", noCtx).ok).toBe(false);
    expect(decideEmployerJobTransition(job("rejected"), "reopen", noCtx).ok).toBe(false);
    expect(decideEmployerJobTransition(job("paused"), "pause", noCtx).ok).toBe(false);
    expect(decideEmployerJobTransition(job("paused", { valid_through: past }), "reopen", noCtx).ok).toBe(false);
    expect(decideEmployerJobTransition(job("paused"), "reopen", { ...noCtx, openReportCount: 1 }).ok).toBe(false);
    expect(
      decideEmployerJobTransition(job("closed", { is_free_post: true }), "reopen", { ...noCtx, otherActiveFreeJobs: 1 }).ok
    ).toBe(false);
  });

  it("offers UI actions that match allowed transitions", () => {
    expect(availableEmployerJobActions("live")).toEqual(["pause", "close"]);
    expect(availableEmployerJobActions("paused")).toEqual(["reopen", "close"]);
    expect(availableEmployerJobActions("flagged")).toEqual([]);
    expect(availableEmployerJobActions("rejected")).toEqual([]);
  });
});

describe("Knockout screening evaluation", () => {
  const questions: ScreeningQuestion[] = [
    { id: "sq-1", prompt: "2+ years Next.js?", type: "yes_no", required: true, knockout_value: "yes" },
    { id: "sq-2", prompt: "Notice period (days)?", type: "number", required: false },
  ];

  it("passes matching yes/no answers case-insensitively and leaves unscored answers neutral", () => {
    const res = evaluateKnockout(questions, { "sq-1": " YES ", "sq-2": "30" });
    expect(res.passed).toBe(true);
    expect(res.answers.find((a) => a.id === "sq-2")?.passed).toBeNull();
  });

  it("fails on wrong knockout answer or missing required answer", () => {
    expect(evaluateKnockout(questions, { "sq-1": "no" }).passed).toBe(false);
    const missing = evaluateKnockout(questions, {});
    expect(missing.passed).toBe(false);
    expect(missing.failedPrompts).toEqual(["2+ years Next.js?"]);
  });

  it("returns null when the job has no knockout rules", () => {
    expect(evaluateKnockout([], { a: "b" }).passed).toBeNull();
    expect(evaluateKnockout([{ id: "t", prompt: "Portfolio", type: "text", required: false }], { t: "x" }).passed).toBeNull();
  });

  it("is applied by server-side masking and withheld for locked (#21+) applicants", () => {
    const base: Omit<ApplicationRecord, "id" | "created_at" | "answers"> = {
      job_id: "j",
      seeker_id: "s",
      seeker_name: "A",
      seeker_email: "a@example.in",
      seeker_phone: null,
      seeker_headline: "h",
      seeker_city: null,
      notice_period_days: null,
      resume_url: null,
      status: "applied",
      jd_snapshot: {
        title: "t",
        salary_min: null,
        salary_max: null,
        currency: "INR",
        salary_period: "year",
        bond_disclosure: "none",
        work_mode: "remote",
        description_text: "",
      },
      status_updated_at: new Date().toISOString(),
    };
    const apps: ApplicationRecord[] = [
      { ...base, id: "a1", created_at: "2026-01-01T00:00:00Z", answers: { "sq-1": "yes" } },
      { ...base, id: "a2", created_at: "2026-01-02T00:00:00Z", answers: { "sq-1": "no" } },
    ];
    const res = maskApplicantsForEmployer(apps, { isFreePost: true, visibleApplicantsCap: 1, screeningQuestions: questions });
    expect(res.applicants[0].knockout_passed).toBe(true);
    expect(res.applicants[0].screening?.[0].answer).toBe("yes");
    expect(res.applicants[1].locked).toBe(true);
    expect(res.applicants[1].knockout_passed).toBeNull();
    expect(res.applicants[1].screening).toBeNull();
  });
});

describe("Public job visibility + JSON-LD safety", () => {
  it("hides non-public statuses from anonymous viewers but not owners/admins", () => {
    const anon = { isAdmin: false, isCompanyMember: false };
    for (const status of ["draft", "pending_review", "flagged", "rejected", "paused"] as JobStatus[]) {
      expect(canViewJobPage({ status }, anon)).toBe(false);
      expect(canViewJobPage({ status }, { isAdmin: false, isCompanyMember: true })).toBe(true);
      expect(canViewJobPage({ status }, { isAdmin: true, isCompanyMember: false })).toBe(true);
    }
    for (const status of ["live", "closed", "expired"] as JobStatus[]) {
      expect(canViewJobPage({ status }, anon)).toBe(true);
    }
  });

  it("indexes only live, unexpired native jobs", () => {
    expect(isIndexableJob({ status: "live", valid_through: future, apply_type: "native" })).toBe(true);
    expect(isIndexableJob({ status: "live", valid_through: past, apply_type: "native" })).toBe(false);
    expect(isIndexableJob({ status: "live", valid_through: future, apply_type: "external" })).toBe(false);
    expect(isIndexableJob({ status: "closed", valid_through: future, apply_type: "native" })).toBe(false);
  });

  it("escapes </script> breakouts in JSON-LD", () => {
    const out = serializeJsonLd({ title: "</script><script>alert(1)</script>&" });
    expect(out).not.toContain("<");
    expect(out).not.toContain(">");
    expect(JSON.parse(out).title).toBe("</script><script>alert(1)</script>&");
  });
});

describe("GSTIN ↔ place-of-supply match", () => {
  it("extracts state codes and enforces the match only for registered buyers", () => {
    expect(gstinStateCode("29AABCK1234F1Z5")).toBe("29");
    expect(gstinStateCode("99AABCK1234F1Z5")).toBeNull();
    expect(gstinMatchesState("29AABCK1234F1Z5", "29")).toBe(true);
    expect(gstinMatchesState("29AABCK1234F1Z5", "10")).toBe(false);
    expect(gstinMatchesState("10AABCK1234F1Z5", "10")).toBe(true);
    expect(gstinMatchesState(null, "10")).toBe(true);
    expect(gstinMatchesState("", "27")).toBe(true);
  });
});

describe("Invoice PDF WinAnsi safety + wrapping", () => {
  it("folds unsupported characters instead of throwing", () => {
    expect(toWinAnsiSafe("Śrī Gaṇeśa — “Tech” ₹999")).toBe('Sri Ganesa - "Tech" INR 999');
    expect(toWinAnsiSafe("नमस्ते Pvt 日本 Ltd 🚀")).toBe("? Pvt ? Ltd ?");
  });

  it("renders invoices with Unicode buyers and very long names/addresses", async () => {
    const invoice: InvoiceRecord = {
      id: "inv-x",
      invoice_number: "JP/26-27/00042",
      financial_year: "26-27",
      company_id: "c",
      seller_name: "JobPortal India",
      seller_gstin: null,
      seller_state_code: "10",
      seller_address: "Bhagalpur, Bihar, India",
      buyer_name: `Śrī Gaṇeśa नमस्ते Technologies ${"Extraordinarily".repeat(12)} Private Limited`,
      buyer_gstin: "29AABCK1234F1Z5",
      buyer_state_code: "29",
      buyer_address: "Flat 4B, “Prestige” Towers — Indiranagar 100ft Road, Bengaluru, Karnataka 560038 ₹ 🚀 ".repeat(3),
      place_of_supply: "Karnataka (29)",
      is_b2b: true,
      reverse_charge: false,
      sac_code: "998599",
      description: "10 Job Credits Pack (180d validity) — includes featured boost ✨",
      taxable_paise: 999_900,
      cgst_paise: 0,
      sgst_paise: 0,
      igst_paise: 179_982,
      total_paise: 1_179_882,
      issued_at: new Date().toISOString(),
    };
    const bytes = await generateGstInvoicePdf(invoice);
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
    expect(bytes.length).toBeGreaterThan(1000);
  });
});

describe("Local demo flows: lifecycle, knockout badges, report resolution, moderation guard", () => {
  let tmpDir = "";
  const saved = { file: process.env.JOB_PORTAL_DATA_FILE, kvUrl: process.env.KV_REST_API_URL, upUrl: process.env.UPSTASH_REDIS_REST_URL };

  beforeEach(() => {
    delete process.env.KV_REST_API_URL;
    delete process.env.UPSTASH_REDIS_REST_URL;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "job-portal-v020-"));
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

  it("closes, cannot pause, and reopens the Free post (back to moderation)", async () => {
    const before = await getEmployerDashboardData("demo-user");
    expect(before.freeEligibility.eligible).toBe(false);

    const closed = await updateEmployerJobStatus({ jobId: "job-2", action: "close", actorUserId: "demo-user" });
    expect(closed).toMatchObject({ ok: true, job: { status: "closed" } });

    const pauseClosed = await updateEmployerJobStatus({ jobId: "job-2", action: "pause", actorUserId: "demo-user" });
    expect(pauseClosed.ok).toBe(false);

    const reopened = await updateEmployerJobStatus({ jobId: "job-2", action: "reopen", actorUserId: "demo-user" });
    expect(reopened).toMatchObject({ ok: true, job: { status: "pending_review" } });

    const missing = await updateEmployerJobStatus({ jobId: "nope", action: "close", actorUserId: "demo-user" });
    expect(missing).toMatchObject({ ok: false, notFound: true });
  });

  it("pauses and reopens a paid live job", async () => {
    expect((await updateEmployerJobStatus({ jobId: "job-1", action: "pause", actorUserId: "demo-user" })).job?.status).toBe("paused");
    expect((await updateEmployerJobStatus({ jobId: "job-1", action: "reopen", actorUserId: "demo-user" })).job?.status).toBe("live");
  });

  it("shows knockout Pass and Fail applicants on the paid demo job", async () => {
    const data = await getMaskedApplicantsForJob("job-1", "demo-user", true);
    const byName = Object.fromEntries((data?.applicants ?? []).map((a) => [a.seeker_name, a.knockout_passed]));
    expect(byName["Rohan Mehta"]).toBe(true);
    expect(byName["Priya Nair"]).toBe(false);
  });

  it("removes a reported scam job with a strike and closes the report queue item", async () => {
    const reviewing = await resolveReport({ reportId: "rep-1", action: "reviewing", actorUserId: "demo-user" });
    expect(reviewing.report?.status).toBe("reviewing");

    const removed = await resolveReport({ reportId: "rep-1", action: "remove", note: "Telegram deposit", actorUserId: "demo-user" });
    expect(removed.ok).toBe(true);
    expect(removed.job?.status).toBe("rejected");
    expect(removed.job?.rejection_reason).toContain("fee scam");
    expect(removed.job?.company?.strikes).toBe(2);

    const again = await resolveReport({ reportId: "rep-1", action: "dismiss", actorUserId: "demo-user" });
    expect(again.ok).toBe(false);

    const admin = await getAdminDashboardData();
    expect(admin.openReports.some((r) => r.id === "rep-1")).toBe(false);
    expect(admin.pendingJobs.some((j) => j.id === "job-flagged-1")).toBe(false);
  });

  it("refuses to moderate a job twice (no double approved_jobs_count)", async () => {
    await updateEmployerJobStatus({ jobId: "job-2", action: "close", actorUserId: "demo-user" });
    await updateEmployerJobStatus({ jobId: "job-2", action: "reopen", actorUserId: "demo-user" });
    const before = (await getJobById("job-2"))?.company?.approved_jobs_count ?? 0;

    const approved = await moderateJob("job-2", "approve", undefined, "demo-user");
    expect(approved?.status).toBe("live");
    await expect(moderateJob("job-2", "approve", undefined, "demo-user")).rejects.toBeInstanceOf(ModerationConflictError);
    expect((await getJobById("job-2"))?.company?.approved_jobs_count).toBe(before + 1);
  });
});
