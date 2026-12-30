import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth";
import { ApplicationLockedError, updateApplicationStatus } from "@/lib/repository";

const updateSchema = z
  .object({
    // "withdrawn" is seeker-only; employers can never set it.
    status: z.enum(["applied", "viewed", "shortlisted", "interview", "offer", "hired", "rejected"]).optional(),
    employerNotes: z.string().max(1000).nullable().optional(),
  })
  .refine((d) => d.status !== undefined || d.employerNotes !== undefined, {
    message: "Provide a status or recruiter note update.",
  });

export async function PATCH(
  req: Request,
  context: { params: Promise<{ applicationId: string }> }
) {
  const session = await getSessionContext();
  if (!session.userId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  const { applicationId } = await context.params;
  const parsed = updateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid application update." }, { status: 400 });
  }
  let updated;
  try {
    updated = await updateApplicationStatus(
      applicationId,
      parsed.data.status,
      session.userId,
      parsed.data.employerNotes
    );
  } catch (err) {
    if (err instanceof ApplicationLockedError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    throw err;
  }
  if (!updated) return NextResponse.json({ error: "Application not found or unauthorized." }, { status: 404 });
  return NextResponse.json({ application: updated });
}
