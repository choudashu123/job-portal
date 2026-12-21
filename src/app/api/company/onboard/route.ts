import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth";
import { gstinMatchesState, INDIAN_STATES, isValidGstin } from "@/lib/gst";
import { onboardEmployerCompany } from "@/lib/repository";

const onboardSchema = z.object({
  name: z.string().min(2).max(120),
  website: z.string().url(),
  legalName: z.string().max(160).nullable().optional(),
  gstin: z.string().max(15).nullable().optional(),
  billingStateCode: z.string().refine((v) => v.padStart(2, "0") in INDIAN_STATES, "Invalid Indian state code"),
  description: z.string().max(1000).nullable().optional(),
  isAgency: z.boolean().default(false),
});

export async function POST(req: Request) {
  const session = await getSessionContext();
  if (!session.userId || !session.email) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const parsed = onboardSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid company details.", issues: parsed.error.flatten() }, { status: 400 });
  }

  const cleanGstin = parsed.data.gstin?.trim().toUpperCase() || null;
  if (cleanGstin && !isValidGstin(cleanGstin)) {
    return NextResponse.json({ error: "Invalid 15-character GSTIN." }, { status: 400 });
  }
  if (!gstinMatchesState(cleanGstin, parsed.data.billingStateCode)) {
    return NextResponse.json(
      { error: `Billing state must match the GSTIN state code (${cleanGstin?.slice(0, 2)}).` },
      { status: 400 }
    );
  }

  const res = await onboardEmployerCompany({
    userId: session.userId,
    userEmail: session.email,
    name: parsed.data.name,
    website: parsed.data.website,
    legalName: parsed.data.legalName ?? null,
    gstin: cleanGstin,
    billingStateCode: parsed.data.billingStateCode,
    description: parsed.data.description ?? null,
    isAgency: parsed.data.isAgency,
  });

  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: 400 });
  }
  return NextResponse.json(res, { status: 201 });
}
