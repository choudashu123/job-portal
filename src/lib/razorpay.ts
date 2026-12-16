import crypto from "node:crypto";
import Razorpay from "razorpay";

/**
 * Verifies Razorpay webhook HMAC-SHA256 signature using timing-safe comparison.
 */
export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  webhookSecret: string | null | undefined
): boolean {
  if (!signatureHeader || !webhookSecret) return false;
  const expected = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody, "utf8")
    .digest("hex");

  const sigBuf = Buffer.from(signatureHeader.trim(), "hex");
  const expBuf = Buffer.from(expected, "hex");
  if (sigBuf.length !== expBuf.length || sigBuf.length === 0) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

/**
 * Verifies Razorpay Checkout payment signature (`order_id|payment_id`).
 */
export function verifyRazorpayPaymentSignature(
  orderId: string,
  paymentId: string,
  signature: string,
  keySecret: string
): boolean {
  const expected = crypto
    .createHmac("sha256", keySecret)
    .update(`${orderId}|${paymentId}`, "utf8")
    .digest("hex");
  const sigBuf = Buffer.from(signature.trim(), "hex");
  const expBuf = Buffer.from(expected, "hex");
  if (sigBuf.length !== expBuf.length || sigBuf.length === 0) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export function createRazorpayClient(): Razorpay | null {
  const key_id = process.env.RAZORPAY_KEY_ID;
  const key_secret = process.env.RAZORPAY_KEY_SECRET;
  if (!key_id || !key_secret) return null;
  return new Razorpay({ key_id, key_secret });
}
