import { describe, expect, it } from "vitest";
import { APP_CONFIG, isRazorpayConfigured, isSupabaseConfigured, isTurnstileConfigured } from "@/lib/config";
import { verifyTurnstileToken } from "@/lib/turnstile";

describe("Production config defaults and Turnstile fallback", () => {
  it("defaults support, grievance, and split notification emails to JobPortal-specific addresses", () => {
    expect(APP_CONFIG.supportEmail).toBe("support@jobportal.in");
    expect(APP_CONFIG.grievanceEmail).toBe("grievance@jobportal.in");
    expect(APP_CONFIG.email.domain).toBe("jobportal.in");
    expect(APP_CONFIG.email.transactionalFrom).toBe("JobPortal <no-reply@mail.jobportal.in>");
    expect(APP_CONFIG.email.alertsFrom).toBe("JobPortal Alerts <alerts@alerts.jobportal.in>");
    expect(APP_CONFIG.email.replyTo).toBe("support@jobportal.in");
  });

  it("reports external services unconfigured cleanly in local preview mode", async () => {
    expect(isSupabaseConfigured()).toBe(false);
    expect(isRazorpayConfigured()).toBe(false);
    expect(isTurnstileConfigured()).toBe(false);
    const captcha = await verifyTurnstileToken(null);
    expect(captcha.ok).toBe(true);
  });
});
