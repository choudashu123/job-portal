import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth";
import { toggleSavedJob } from "@/lib/repository";

const saveSchema = z
  .object({
    saved: z.boolean().optional(),
  })
  .optional();

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionContext();
  const seekerId = session.isDemoMode ? "demo-seeker-1" : session.userId;
  if (!seekerId) {
    return NextResponse.json({ error: "Please sign in to save jobs." }, { status: 401 });
  }

  const { id } = await context.params;
  const rawBody = await req.json().catch(() => undefined);
  const parsed = saveSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid save request." }, { status: 400 });
  }

  const res = await toggleSavedJob({
    jobId: id,
    seekerId,
    saved: parsed.data?.saved,
  });

  if (!res.ok) {
    const status = res.error === "Job not found." ? 404 : 400;
    return NextResponse.json({ error: res.error || "Could not update saved job." }, { status });
  }

  return NextResponse.json({ ok: true, saved: res.saved });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionContext();
  const seekerId = session.isDemoMode ? "demo-seeker-1" : session.userId;
  if (!seekerId) {
    return NextResponse.json({ error: "Please sign in to manage saved jobs." }, { status: 401 });
  }

  const { id } = await context.params;
  const res = await toggleSavedJob({
    jobId: id,
    seekerId,
    saved: false,
  });

  if (!res.ok) {
    const status = res.error === "Job not found." ? 404 : 400;
    return NextResponse.json({ error: res.error || "Could not remove saved job." }, { status });
  }

  return NextResponse.json({ ok: true, saved: false });
}
