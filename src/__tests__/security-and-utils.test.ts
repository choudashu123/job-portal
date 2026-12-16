import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyRazorpayPaymentSignature, verifyRazorpayWebhookSignature } from "@/lib/razorpay";
import { sanitizeJobHtml } from "@/lib/sanitize";
import { formatSalaryDisplay, normalizeAnnualInr, normalizeCity } from "@/lib/normalize";

describe("Razorpay HMAC, HTML sanitization & normalization", () => {
  it("verifies Razorpay webhook HMAC-SHA256 signatures and rejects tampering", () => {
    const secret = "test_webhook_secret";
    const raw = JSON.stringify({ event: "order.paid", payload: { order: { id: "order_123" } } });
    const sig = crypto.createHmac("sha256", secret).update(raw).digest("hex");

    expect(verifyRazorpayWebhookSignature(raw, sig, secret)).toBe(true);
    expect(verifyRazorpayWebhookSignature(raw + " ", sig, secret)).toBe(false);
    expect(verifyRazorpayWebhookSignature(raw, "bad", secret)).toBe(false);
  });

  it("verifies checkout payment signature", () => {
    const secret = "test_key_secret";
    const sig = crypto.createHmac("sha256", secret).update("order_1|pay_1").digest("hex");
    expect(verifyRazorpayPaymentSignature("order_1", "pay_1", sig, secret)).toBe(true);
    expect(verifyRazorpayPaymentSignature("order_1", "pay_2", sig, secret)).toBe(false);
  });

  it("sanitizes unsafe HTML tags, event handlers, and javascript: links", () => {
    const cleaned = sanitizeJobHtml(
      '<p onclick="alert(1)">Hello</p><script>evil()</script><a href="javascript:alert(1)">Bad</a><a href="https://example.com">Good</a>'
    );
    expect(cleaned).not.toContain("<script");
    expect(cleaned).not.toContain("onclick");
    expect(cleaned).not.toContain("javascript:");
    expect(cleaned).toContain('rel="noopener noreferrer nofollow"');
  });

  it("normalizes Indian city aliases & salary formats", () => {
    expect(normalizeCity("Bangalore").city).toBe("Bengaluru");
    expect(normalizeCity("Gurgaon").city).toBe("Gurugram");
    expect(normalizeCity("Bhagalpur").state_code).toBe("10");
    expect(normalizeAnnualInr(35000, "stipend_month", "INR")).toBe(420000);
    expect(normalizeAnnualInr(100000, "year", "USD")).toBeNull();
    expect(formatSalaryDisplay(2400000, 3600000, "INR", "year")).toBe("₹24 LPA – ₹36 LPA");
  });
});
