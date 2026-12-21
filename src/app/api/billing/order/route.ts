import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth";
import { APP_CONFIG, isRazorpayConfigured, isSupabaseConfigured } from "@/lib/config";
import { calculateGst, gstinMatchesState, INDIAN_STATES, isValidGstin } from "@/lib/gst";
import { getCreditPackByCode } from "@/lib/pricing";
import { createRazorpayClient } from "@/lib/razorpay";
import { createBillingOrder, getEmployerDashboardData, purchaseCreditPackDemo } from "@/lib/repository";

const orderSchema = z.object({
  packCode: z.string().min(1),
  buyerName: z.string().min(2).max(150),
  buyerGstin: z.string().optional().nullable(),
  buyerStateCode: z.string().refine((v) => v.padStart(2, "0") in INDIAN_STATES, "Select a valid Indian state"),
  buyerAddress: z.string().max(300).default(""),
});

export async function POST(req: Request) {
  const session = await getSessionContext();
  if (!session.userId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const parsed = orderSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed.", issues: parsed.error.flatten() }, { status: 400 });
  }

  const pack = getCreditPackByCode(parsed.data.packCode);
  if (!pack) {
    return NextResponse.json({ error: "Invalid Phase 1a credit pack." }, { status: 400 });
  }

  const cleanGstin = parsed.data.buyerGstin?.trim().toUpperCase() || null;
  if (cleanGstin && !isValidGstin(cleanGstin)) {
    return NextResponse.json({ error: "Invalid GSTIN format (expected 15-character valid state GSTIN)." }, { status: 400 });
  }
  if (!gstinMatchesState(cleanGstin, parsed.data.buyerStateCode)) {
    return NextResponse.json(
      { error: `Place of supply must match the GSTIN state code (${cleanGstin?.slice(0, 2)}).` },
      { status: 400 }
    );
  }

  if (isSupabaseConfigured()) {
    const dash = await getEmployerDashboardData(session.userId);
    if (dash.needsOnboarding || !dash.company) {
      return NextResponse.json({ error: "Complete employer company setup before purchasing credits." }, { status: 400 });
    }
  }

  const gst = calculateGst(pack.amountPaise, parsed.data.buyerStateCode, APP_CONFIG.billing.sellerStateCode);

  if (isRazorpayConfigured()) {
    const rzp = createRazorpayClient();
    if (!rzp) return NextResponse.json({ error: "Payment gateway misconfigured." }, { status: 500 });

    const rzpOrder = await rzp.orders.create({
      amount: gst.totalPaise,
      currency: "INR",
      receipt: `rcpt_${Date.now()}`,
      notes: {
        pack_code: pack.code,
        buyer_state_code: parsed.data.buyerStateCode,
        buyer_gstin: cleanGstin || "",
      },
    });

    const persisted = await createBillingOrder({
      userId: session.userId,
      packCode: pack.code,
      buyerName: parsed.data.buyerName,
      buyerGstin: cleanGstin,
      buyerStateCode: parsed.data.buyerStateCode,
      buyerAddress: parsed.data.buyerAddress,
      subtotalPaise: gst.taxablePaise,
      gstPaise: gst.gstPaise,
      totalPaise: gst.totalPaise,
      razorpayOrderId: rzpOrder.id,
    });

    if (!persisted.ok) {
      return NextResponse.json({ error: persisted.error || "Could not create billing order." }, { status: 400 });
    }

    return NextResponse.json({
      mode: "razorpay",
      orderId: persisted.orderId,
      razorpayOrderId: rzpOrder.id,
      keyId: process.env.RAZORPAY_KEY_ID,
      gst,
      pack,
      message: "Complete payment in Razorpay Checkout.",
    });
  }

  const demo = await purchaseCreditPackDemo({
    packCode: pack.code,
    buyerName: parsed.data.buyerName,
    buyerGstin: cleanGstin,
    buyerStateCode: parsed.data.buyerStateCode,
    buyerAddress: parsed.data.buyerAddress,
  });

  if (!demo.ok) return NextResponse.json({ error: demo.error }, { status: 400 });
  return NextResponse.json(
    {
      mode: "demo",
      invoice: demo.invoice,
      creditsAdded: demo.creditsAdded,
      gst,
    },
    { status: 201 }
  );
}
