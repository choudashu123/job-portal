import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth";
import { jobEditSchema } from "@/lib/job-edit";
import { editEmployerJob, updateEmployerJobStatus } from "@/lib/repository";

const actionSchema = z.object({
  action: z.enum(["pause", "close", "reopen"]),
});

/** Employer job lifecycle: pause / close / reopen (rules in src/lib/job-lifecycle.ts). */
export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSessionContext();
  if (!session.userId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const parsed = actionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid job action. Use pause, close, or reopen." }, { status: 400 });
  }

  const { id } = await context.params;
  const res = await updateEmployerJobStatus({
    jobId: id,
    action: parsed.data.action,
    actorUserId: session.userId,
    isAdmin: session.isAdmin,
  });

  if (!res.ok) {
    return NextResponse.json({ error: res.error || "Job update failed." }, { status: res.notFound ? 404 : 409 });
  }
  return NextResponse.json({ job: res.job });
}

/** Edit a job. Title/location changes on live or paused jobs go back to moderation (src/lib/job-edit.ts). */
export async function PUT(req: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSessionContext();
  if (!session.userId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  const parsed = jobEditSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return NextResponse.json(
      { error: first ? `${first.path.join(".") || "job"}: ${first.message}` : "Invalid job details." },
      { status: 400 }
    );
  }
  const { id } = await context.params;
  const res = await editEmployerJob({
    jobId: id,
    actorUserId: session.userId,
    actorEmail: session.email,
    isAdmin: session.isAdmin,
    edit: parsed.data,
  });
  if (!res.ok) {
    return NextResponse.json({ error: res.error || "Could not save job." }, { status: res.notFound ? 404 : 409 });
  }
  return NextResponse.json({ job: res.job, requiresReview: res.requiresReview });
}
