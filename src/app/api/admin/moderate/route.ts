import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth";
import { ModerationConflictError, moderateJob, resolveReport, verifyCompanyAdmin } from "@/lib/repository";

const moderateSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("job"),
    id: z.string().min(1),
    action: z.enum(["approve", "reject"]),
    reason: z.string().trim().max(300).optional(),
  }),
  z.object({
    kind: z.literal("company"),
    id: z.string().min(1),
    decision: z.enum(["verified", "rejected"]),
    approvedMethods: z.array(
      z.enum([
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
      ])
    ),
  }),
  z.object({
    kind: z.literal("report"),
    id: z.string().min(1),
    action: z.enum(["reviewing", "dismiss", "remove"]),
    note: z.string().trim().max(300).optional(),
  }),
]);

export async function POST(req: Request) {
  const session = await getSessionContext();
  if (!session.isAdmin || !session.userId) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }
  const parsed = moderateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid moderation action." }, { status: 400 });
  }

  if (parsed.data.kind === "job") {
    if (parsed.data.action === "reject" && (parsed.data.reason?.length ?? 0) < 3) {
      return NextResponse.json({ error: "A rejection reason is required." }, { status: 400 });
    }
    try {
      const job = await moderateJob(parsed.data.id, parsed.data.action, parsed.data.reason, session.userId);
      if (!job) return NextResponse.json({ error: "Job not found." }, { status: 404 });
      return NextResponse.json({ job });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Moderation failed.";
      const conflict = err instanceof ModerationConflictError || /already/i.test(message);
      return NextResponse.json({ error: message }, { status: conflict ? 409 : 400 });
    }
  }

  if (parsed.data.kind === "report") {
    const res = await resolveReport({
      reportId: parsed.data.id,
      action: parsed.data.action,
      note: parsed.data.note,
      actorUserId: session.userId,
    });
    if (!res.ok) {
      return NextResponse.json({ error: res.error || "Report action failed." }, { status: res.notFound ? 404 : 409 });
    }
    return NextResponse.json(res);
  }

  const res = await verifyCompanyAdmin(parsed.data.id, parsed.data.decision, parsed.data.approvedMethods, session.userId);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json(res);
}
