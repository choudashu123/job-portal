import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth";
import { updateEmployerJobStatus } from "@/lib/repository";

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
