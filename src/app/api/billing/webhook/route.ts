import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { verifyRazorpayWebhookSignature } from "@/lib/razorpay";
import { fulfillPaidOrder } from "@/lib/repository";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

interface RazorpayWebhookBody {
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
        amount?: number;
        method?: string;
        status?: string;
      };
    };
    order?: {
      entity?: {
        id?: string;
        amount_paid?: number;
        status?: string;
      };
    };
  };
}

/**
 * Razorpay webhook handler (PRD v2.1 §8 & §9).
 * - Verifies HMAC-SHA256 signature on raw body (timing-safe)
 * - Records event_id idempotently in webhook_events
 * - Fulfills order.paid / payment.captured transactionally with GST invoice PDF + credit ledger grant
 */
export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-razorpay-signature");
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;

  if (!verifyRazorpayWebhookSignature(rawBody, signature, secret)) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  }

  let payload: RazorpayWebhookBody;
  try {
    payload = JSON.parse(rawBody) as RazorpayWebhookBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const eventType = payload.event || "unknown";
  const paymentEntity = payload.payload?.payment?.entity;
  const orderEntity = payload.payload?.order?.entity;
  const headerEventId = req.headers.get("x-razorpay-event-id");
  const eventId =
    headerEventId ||
    `${eventType}:${paymentEntity?.id || orderEntity?.id || crypto.createHash("sha256").update(rawBody).digest("hex").slice(0, 24)}`;

  const admin = createSupabaseAdminClient();
  if (admin) {
    const { error } = await admin.from("webhook_events").insert({
      provider: "razorpay",
      event_id: eventId,
      event_type: eventType,
      payload,
    });
    if (error?.code === "23505") {
      return NextResponse.json({ ok: true, duplicate: true });
    }
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  }

  try {
    if ((eventType === "order.paid" || eventType === "payment.captured") && paymentEntity?.id && paymentEntity.order_id) {
      if (paymentEntity.status === "captured" || eventType === "order.paid") {
        await fulfillPaidOrder({
          razorpayOrderId: paymentEntity.order_id,
          razorpayPaymentId: paymentEntity.id,
          paymentMethod: paymentEntity.method || "unknown",
          amountPaise: Number(paymentEntity.amount || orderEntity?.amount_paid || 0),
          rawPayload: payload as unknown as Record<string, unknown>,
        });
      }
    }

    if (admin) {
      await admin
        .from("webhook_events")
        .update({ processed_at: new Date().toISOString() })
        .eq("provider", "razorpay")
        .eq("event_id", eventId);
    }
    return NextResponse.json({ ok: true, event: eventType });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Fulfillment error";
    if (admin) {
      await admin
        .from("webhook_events")
        .update({ error: message })
        .eq("provider", "razorpay")
        .eq("event_id", eventId);
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
