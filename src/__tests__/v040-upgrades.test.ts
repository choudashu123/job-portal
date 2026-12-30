import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { escapeHtml } from "@/lib/html";
import { maskApplicantsForEmployer } from "@/lib/masking";
import { normalizeCity } from "@/lib/normalize";
import {
  ApplicationLockedError,
  createImportSource,
  getMaskedApplicantsForJob,
  updateApplicationStatus,
} from "@/lib/repository";
import type { ApplicationRecord } from "@/lib/types";

describe("v0.4.0 security & utility upgrades", () => {
  it("escapes untrusted HTML for email bodies", () => {
    expect(escapeHtml(`<script>alert("x")</script> & 'ok'`)).toBe(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;ok&#39;"
    );
    expect(escapeHtml(null)).toBe("");
    expect(escapeHtml(42)).toBe("42");
  });

  it("normalizes newly added Indian city aliases", () => {
    expect(normalizeCity("Baroda").city).toBe("Vadodara");
    expect(normalizeCity("mysore").city).toBe("Mysuru");
    expect(normalizeCity("Trivandrum").city).toBe("Thiruvananthapuram");
    expect(normalizeCity("vizag").state_code).toBe("37");
    expect(normalizeCity("Secunderabad").city).toBe("Hyderabad");
    expect(normalizeCity("Nagpur").state_code).toBe("27");
    expect(normalizeCity("Surat").state_code).toBe("24");
  });

  it("omits employer_notes on locked (#21+) Free-tier applicants", () => {
    const apps: ApplicationRecord[] = Array.from({ length: 22 }, (_, i) => ({
      id: `app-${i + 1}`,
      job_id: "job-free",
      seeker_id: `seeker-${i + 1}`,
      seeker_name: `Candidate ${i + 1}`,
      seeker_email: `c${i + 1}@example.in`,
      seeker_phone: "+91 90000 00000",
      seeker_headline: "Dev",
      seeker_city: "Bengaluru",
      notice_period_days: 15,
      resume_url: null,
      status: "applied",
      answers: {},
      employer_notes: `Private note ${i + 1}`,
      jd_snapshot: {
        title: "Intern",
        salary_min: 10000,
        salary_max: 15000,
        currency: "INR",
        salary_period: "stipend_month",
        bond_disclosure: "none",
        work_mode: "remote",
        description_text: "Test",
      },
      created_at: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
      status_updated_at: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
    }));

    const masked = maskApplicantsForEmployer(apps, { isFreePost: true });
    expect(masked.applicants[0].employer_notes).toBe("Private note 1");
    expect(masked.applicants[19].employer_notes).toBe("Private note 20");
    expect(masked.applicants[20].locked).toBe(true);
    expect(masked.applicants[20].employer_notes).toBeNull();
    expect(masked.applicants[21].employer_notes).toBeNull();
  });
});

describe("v0.4.0 local demo flows (notes + ATS source creation)", () => {
  let tmpDir = "";
  const saved = {
    file: process.env.JOB_PORTAL_DATA_FILE,
    kvUrl: process.env.KV_REST_API_URL,
    upUrl: process.env.UPSTASH_REDIS_REST_URL,
  };

  beforeEach(() => {
    delete process.env.KV_REST_API_URL;
    delete process.env.UPSTASH_REDIS_REST_URL;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "job-portal-v040-"));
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

  it("saves recruiter notes on unlocked applicants and blocks locked applicants", async () => {
    const updated = await updateApplicationStatus("app-free-1", undefined, "demo-user", "Strong TypeScript background");
    expect(updated?.employer_notes).toBe("Strong TypeScript background");

    const view = await getMaskedApplicantsForJob("job-2", "demo-user");
    const first = view?.applicants.find((a) => a.id === "app-free-1");
    expect(first?.employer_notes).toBe("Strong TypeScript background");

    await expect(updateApplicationStatus("app-free-21", undefined, "demo-user", "Should fail")).rejects.toBeInstanceOf(
      ApplicationLockedError
    );
  });

  it("validates and creates ATS import sources (SSRF-safe + deduped)", async () => {
    const badFeed = await createImportSource({
      sourceType: "schema_org",
      companyName: "Evil Co",
      feedUrl: "http://169.254.169.254/latest/meta-data/",
    });
    expect(badFeed.ok).toBe(false);

    const badToken = await createImportSource({
      sourceType: "greenhouse",
      companyName: "Bad Token",
      boardToken: "../evil",
    });
    expect(badToken.ok).toBe(false);

    const created = await createImportSource({
      sourceType: "greenhouse",
      companyName: "Razorpay Demo",
      boardToken: "razorpay-demo",
    });
    expect(created.ok).toBe(true);

    const dup = await createImportSource({
      sourceType: "greenhouse",
      companyName: "Razorpay Demo 2",
      boardToken: "RAZORPAY-DEMO",
    });
    expect(dup.ok).toBe(false);
  });
});
