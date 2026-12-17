import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyToJob,
  getEmployerDashboardData,
  getJobBySlug,
  getMaskedApplicantsForJob,
  getSeekerDashboardData,
  getSeekerJobStates,
  listLiveJobs,
  publishEmployerJob,
  toggleSavedJob,
  updateApplicationStatus,
} from "@/lib/repository";

let tmpDir = "";
const savedEnv = {
  JOB_PORTAL_DATA_FILE: process.env.JOB_PORTAL_DATA_FILE,
  KV_REST_API_URL: process.env.KV_REST_API_URL,
  KV_REST_API_TOKEN: process.env.KV_REST_API_TOKEN,
  UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
  UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
};

function clearStoreCache() {
  const g = globalThis as unknown as { __jobPortalStoreCache?: Map<string, unknown> };
  g.__jobPortalStoreCache?.clear();
}

beforeEach(() => {
  delete process.env.KV_REST_API_URL;
  delete process.env.KV_REST_API_TOKEN;
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "job-portal-flow-test-"));
  process.env.JOB_PORTAL_DATA_FILE = path.join(tmpDir, "portal-store.json");
  clearStoreCache();
});

afterEach(() => {
  vi.unstubAllGlobals();
  for (const [key, val] of Object.entries(savedEnv)) {
    if (val === undefined) delete process.env[key];
    else process.env[key] = val;
  }
  clearStoreCache();
  if (tmpDir && fs.existsSync(tmpDir)) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

describe("Local persistent architecture floor (post, save, apply, status tracking)", () => {
  it("persists employer job posts, rejects invalid salary ranges, and lists live jobs after cache reset", async () => {
    const badRange = await publishEmployerJob({
      actorUserId: "demo-user",
      title: "QA Engineer",
      descriptionHtml: "<p>Automated and manual testing for checkout workflows.</p>",
      employmentType: "full_time",
      workMode: "hybrid",
      cities: ["Bengaluru"],
      currency: "INR",
      salaryMin: 2_000_000,
      salaryMax: 1_000_000,
      salaryPeriod: "year",
      experienceMin: 2,
      experienceMax: 4,
      noticePeriodMaxDays: 30,
      bondDisclosure: "none",
      skills: ["Playwright"],
      category: "engineering",
      isFreePost: false,
      screeningQuestions: [],
    });
    expect(badRange.ok).toBe(false);
    expect(badRange.error).toContain("Maximum salary");

    const published = await publishEmployerJob({
      actorUserId: "demo-user",
      title: "Platform Reliability Engineer",
      descriptionHtml: "<p>Build resilient Next.js and Postgres systems in India.</p>",
      employmentType: "full_time",
      workMode: "remote",
      cities: ["Remote"],
      currency: "INR",
      salaryMin: 1_800_000,
      salaryMax: 2_600_000,
      salaryPeriod: "year",
      experienceMin: 2,
      experienceMax: 5,
      noticePeriodMaxDays: 30,
      bondDisclosure: "none",
      skills: ["Postgres", "TypeScript"],
      category: "engineering",
      isFreePost: false,
      screeningQuestions: [],
    });
    expect(published.ok).toBe(true);
    expect(published.job?.status).toBe("live");

    // Simulate process reload by clearing in-memory cache and re-reading from disk
    clearStoreCache();
    const live = await listLiveJobs();
    expect(live.some((j) => j.id === published.job?.id)).toBe(true);

    const empDash = await getEmployerDashboardData("demo-user");
    expect(empDash.creditsAvailable).toBe(1);
    expect(empDash.jobs.some((j) => j.id === published.job?.id)).toBe(true);
  });

  it("lets seeker save, unsave, apply once to job-1, and receive employer status updates persistently", async () => {
    // Save & unsave job-1
    const saved = await toggleSavedJob({ jobId: "job-1", seekerId: "demo-seeker-1", saved: true });
    expect(saved).toEqual({ ok: true, saved: true });

    clearStoreCache();
    let states = await getSeekerJobStates("demo-user", ["job-1"]);
    expect(states.savedJobIds).toContain("job-1");
    expect(states.applicationsByJobId["job-1"]).toBeUndefined();

    // Apply to job-1
    const applyRes = await applyToJob({
      jobId: "job-1",
      seekerId: "demo-seeker-1",
      seekerName: "Aarav Sharma",
      seekerEmail: "aarav@example.in",
      seekerPhone: "+91 98111 22233",
      seekerHeadline: "4 yrs Next.js + Postgres",
      seekerCity: "Patna",
      noticePeriodDays: 15,
      answers: { "sq-1": "yes", "sq-2": "15" },
    });
    expect(applyRes.ok).toBe(true);
    expect(applyRes.application?.status).toBe("applied");

    // Duplicate apply rejected
    const dupRes = await applyToJob({
      jobId: "job-1",
      seekerId: "demo-seeker-1",
      seekerName: "Aarav Sharma",
      seekerEmail: "aarav@example.in",
      answers: { "sq-1": "yes", "sq-2": "15" },
    });
    expect(dupRes.ok).toBe(false);

    // Employer updates application status -> seeker sees update after cache reset
    const appId = applyRes.application!.id;
    const updated = await updateApplicationStatus(appId, "interview", "demo-user");
    expect(updated?.status).toBe("interview");

    clearStoreCache();
    const seekerDash = await getSeekerDashboardData("demo-user");
    const tracked = seekerDash.applications.find((a) => a.id === appId);
    expect(tracked).toBeDefined();
    expect(tracked?.status).toBe("interview");
    expect(tracked?.job_slug).toBe((await getJobBySlug("senior-nextjs-engineer-kestrel-pay-bengaluru"))?.slug);

    const empApps = await getMaskedApplicantsForJob("job-1", "demo-user", true);
    expect(empApps?.applicants.some((a) => a.id === appId && a.status === "interview")).toBe(true);

    // Unsave job-1
    const unsaved = await toggleSavedJob({ jobId: "job-1", seekerId: "demo-seeker-1", saved: false });
    expect(unsaved).toEqual({ ok: true, saved: false });
    states = await getSeekerJobStates("demo-user", ["job-1"]);
    expect(states.savedJobIds).not.toContain("job-1");
  });

  it("persists state through Upstash KV REST CAS loop with conflict retry when KV env is active", async () => {
    delete process.env.JOB_PORTAL_DATA_FILE;
    process.env.KV_REST_API_URL = "https://mock-kv.upstash.io";
    process.env.KV_REST_API_TOKEN = "mock-token";

    let stored: string | null = null;
    let firstEvalConflict = true;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const cmd = JSON.parse(String(init?.body || "[]")) as string[];
        if (cmd[0] === "GET") {
          return new Response(JSON.stringify({ result: stored }), { status: 200 });
        }
        if (cmd[0] === "SET") {
          if (stored === null) stored = cmd[2];
          return new Response(JSON.stringify({ result: "OK" }), { status: 200 });
        }
        if (cmd[0] === "EVAL") {
          if (firstEvalConflict) {
            firstEvalConflict = false;
            return new Response(JSON.stringify({ result: "CONFLICT" }), { status: 200 });
          }
          if (stored === cmd[4]) {
            stored = cmd[5];
            return new Response(JSON.stringify({ result: "OK" }), { status: 200 });
          }
          return new Response(JSON.stringify({ result: "CONFLICT" }), { status: 200 });
        }
        return new Response(JSON.stringify({ error: "Unsupported" }), { status: 400 });
      })
    );

    const saved = await toggleSavedJob({ jobId: "job-1", seekerId: "demo-seeker-1", saved: true });
    expect(saved).toEqual({ ok: true, saved: true });
    expect(stored).not.toBeNull();

    const states = await getSeekerJobStates("demo-user", ["job-1"]);
    expect(states.savedJobIds).toContain("job-1");
  });
});
