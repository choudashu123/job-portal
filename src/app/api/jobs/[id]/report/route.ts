import { NextResponse } from "next/server";
import { z } from "zod";
import { createJobReport } from "@/lib/repository";

const reportSchema = z.object({
  reason: z.enum(["fee_scam", "impersonation", "expired_dead_link", "mlm_or_banned", "misleading_salary", "other"]),
  details: z.string().min(5).max(1000),
  reporterEmail: z.string().email().optional().or(z.literal("")),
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

  const report = await createJobReport({
    jobId: id,
    companyId: null,
    reporterEmail: parsed.data.reporterEmail || null,
    reason: parsed.data.reason,
    details: parsed.data.details,
  });

  return NextResponse.json({ report }, { status: 201 });
}
