import { NextResponse } from "next/server";
import { verifyRazorpayWebhookSignature } from "@/lib/razorpay";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * Razorpay webhook handler (PRD v2.1 §8 & §9).
 * - Verifies HMAC-SHA256 signature on raw body (timing-safe)
 * - Stores event_id idempotently in webhook_events before processing
 * - Credits & GST invoices are granted strictly here (never on client redirect!)
 */
export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-razorpay-signature");
  const eventId = req.headers.get("x-razorpay-event-id") || "";
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;

  if (!verifyRazorpayWebhookSignature(rawBody, signature, secret)) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  }

  let payload: { event?: string; payload?: Record<string, unknown> };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const eventType = payload.event || "unknown";
  const admin = createSupabaseAdminClient();
  if (admin && eventId) {
    const { error } = await admin.from("webhook_events").insert({
      provider: "razorpay",
      event_id: eventId,
      event_type: eventType,
      payload,
    });
    if (error?.code === "23505") {
      // Already processed/recorded — acknowledge idempotently so Razorpay stops retrying
      return NextResponse.json({ ok: true, duplicate: true });
    }
  }

  // Note: Fulfill order.paid / payment.captured inside a single transactional service-role RPC
  // that marks orders='paid', inserts payments, calls private.next_gst_doc_number('invoice', prefix),
  // generates private GST PDF invoice, and writes positive credit_ledger bucket.
  return NextResponse.json({ ok: true, event: eventType });
}
