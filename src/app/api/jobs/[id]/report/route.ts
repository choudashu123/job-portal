import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth";
import { createJobReport } from "@/lib/repository";
import { verifyTurnstileToken } from "@/lib/turnstile";

const reportSchema = z.object({
  reason: z.enum(["fee_scam", "impersonation", "expired_dead_link", "mlm_or_banned", "misleading_salary", "other"]),
  details: z.string().min(5).max(1000),
  reporterEmail: z.string().email().optional().or(z.literal("")),
  turnstileToken: z.string().max(2048).optional().nullable(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const parsed = reportSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Please select a reason and describe the issue." }, { status: 400 });
  }

  const remoteIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
  const captcha = await verifyTurnstileToken(parsed.data.turnstileToken, remoteIp);
  if (!captcha.ok) {
    return NextResponse.json({ error: captcha.error }, { status: 400 });
  }

  const session = await getSessionContext();
  const report = await createJobReport({
    jobId: id,
    companyId: null,
    reporterId: session.isDemoMode ? null : session.userId,
    reporterEmail: parsed.data.reporterEmail || session.email || null,
    reason: parsed.data.reason,
    details: parsed.data.details,
  });

  return NextResponse.json({ report }, { status: 201 });
}
