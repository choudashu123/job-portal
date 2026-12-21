import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { refreshEmployerJob } from "@/lib/repository";

/** Refresh a paid job: 1 job credit → moves to top and resets validity to 30 days. */
export async function POST(_req: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSessionContext();
  if (!session.userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { id } = await context.params;
  const res = await refreshEmployerJob({ jobId: id, actorUserId: session.userId, isAdmin: session.isAdmin });
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.notFound ? 404 : 409 });
  return NextResponse.json({ job: res.job });
}
