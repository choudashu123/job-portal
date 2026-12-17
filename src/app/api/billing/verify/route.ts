import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth";
import { isRazorpayConfigured, isSupabaseConfigured } from "@/lib/config";
import { createRazorpayClient, verifyRazorpayPaymentSignature } from "@/lib/razorpay";
import { fulfillPaidOrder } from "@/lib/repository";

const verifySchema = z.object({
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
});

export async function POST(req: Request) {
  const session = await getSessionContext();
  if (!session.userId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  if (!isRazorpayConfigured() || !isSupabaseConfigured()) {
    return NextResponse.json({ error: "Razorpay + Supabase must be configured." }, { status: 400 });
  }

  const parsed = verifySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payment verification payload." }, { status: 400 });
  }

  const keySecret = process.env.RAZORPAY_KEY_SECRET!;
  const sigValid = verifyRazorpayPaymentSignature(
    parsed.data.razorpay_order_id,
    parsed.data.razorpay_payment_id,
    parsed.data.razorpay_signature,
    keySecret
  );
  if (!sigValid) {
    return NextResponse.json({ error: "Invalid Razorpay payment signature." }, { status: 401 });
  }

  const rzp = createRazorpayClient();
  if (!rzp) {
    return NextResponse.json({ error: "Payment gateway misconfigured." }, { status: 500 });
  }

  // Server-to-server payment confirmation from Razorpay API before fulfilling
  const payment = await rzp.payments.fetch(parsed.data.razorpay_payment_id);
  if (payment.order_id !== parsed.data.razorpay_order_id) {
    return NextResponse.json({ error: "Payment does not match order." }, { status: 400 });
  }
  if (payment.status !== "captured") {
    return NextResponse.json(
      { ok: false, status: payment.status, message: "Payment pending capture; credits will unlock via webhook." },
      { status: 202 }
    );
  }

  const fulfilled = await fulfillPaidOrder({
    razorpayOrderId: parsed.data.razorpay_order_id,
    razorpayPaymentId: parsed.data.razorpay_payment_id,
    paymentMethod: String(payment.method || "unknown"),
    amountPaise: Number(payment.amount),
    rawPayload: payment as unknown as Record<string, unknown>,
  });

  return NextResponse.json({ ok: true, ...fulfilled });
}
