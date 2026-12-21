import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth";
import { applyToJob } from "@/lib/repository";
import { verifyTurnstileToken } from "@/lib/turnstile";

const applySchema = z.object({
  seekerName: z.string().min(2).max(100),
  seekerEmail: z.string().email(),
  seekerPhone: z.string().max(20).optional().nullable(),
  seekerHeadline: z.string().max(140).optional(),
  seekerCity: z.string().max(60).optional().nullable(),
  noticePeriodDays: z.number().int().min(0).max(180).optional().nullable(),
  resumePath: z.string().max(300).optional().nullable(),
  turnstileToken: z.string().max(2048).optional().nullable(),
  answers: z.record(z.string(), z.string().max(500)).default({}),
  consentGiven: z.literal(true, {
    errorMap: () => ({ message: "DPDP consent is required to submit your application." }),
  }),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const session = await getSessionContext();
  const parsed = applySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid application data.", issues: parsed.error.flatten() }, { status: 400 });
  }

  const seekerId = session.isDemoMode ? "demo-seeker-1" : session.userId;
  if (!seekerId) {
    return NextResponse.json({ error: "Please sign in to apply." }, { status: 401 });
  }

  const remoteIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
  const captcha = await verifyTurnstileToken(parsed.data.turnstileToken, remoteIp);
  if (!captcha.ok) {
    return NextResponse.json({ error: captcha.error }, { status: 400 });
  }

  const res = await applyToJob({
    jobId: id,
    seekerId,
    seekerName: parsed.data.seekerName,
    // Signed-in users apply with their verified account email (prevents sending mail to arbitrary addresses).
    seekerEmail: session.isDemoMode ? parsed.data.seekerEmail : session.email || parsed.data.seekerEmail,
    seekerPhone: parsed.data.seekerPhone,
    seekerHeadline: parsed.data.seekerHeadline,
    seekerCity: parsed.data.seekerCity,
    noticePeriodDays: parsed.data.noticePeriodDays,
    resumePath: parsed.data.resumePath,
    answers: parsed.data.answers,
  });

  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: 409 });
  }
  return NextResponse.json({ application: res.application }, { status: 201 });
}
