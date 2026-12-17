import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth";
import { submitVerification } from "@/lib/repository";

const verifySchema = z.object({
  method: z.enum([
    "work_email_domain",
    "dns_txt",
    "meta_tag",
    "gst_otp",
    "penny_drop",
    "gstin_record",
    "cin_record",
    "udyam_record",
    "linkedin_url",
    "agency_consent_pdf",
    "manual_call",
  ]),
  email: z.string().email().optional(),
});

export async function POST(req: Request) {
  const session = await getSessionContext();
  if (!session.userId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  const parsed = verifySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid verification submission." }, { status: 400 });
  }
  const res = await submitVerification({ ...parsed.data, userId: session.userId });
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json(res, { status: 201 });
}
