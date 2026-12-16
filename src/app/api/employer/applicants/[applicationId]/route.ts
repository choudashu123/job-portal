import { NextResponse } from "next/server";
import { z } from "zod";
import { updateApplicationStatus } from "@/lib/repository";

const statusSchema = z.object({
  status: z.enum(["applied", "viewed", "shortlisted", "interview", "offer", "hired", "rejected", "withdrawn"]),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ applicationId: string }> }
) {
  const { applicationId } = await context.params;
  const parsed = statusSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid application status." }, { status: 400 });
  }
  const updated = await updateApplicationStatus(applicationId, parsed.data.status);
  if (!updated) return NextResponse.json({ error: "Application not found." }, { status: 404 });
  return NextResponse.json({ application: updated });
}
