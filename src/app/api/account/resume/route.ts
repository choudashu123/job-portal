import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth";
import { getAccountResumeUrl, setAccountResume } from "@/lib/repository";

const putSchema = z.object({
  path: z.string().min(10).max(300),
  fileName: z.string().trim().max(120).optional().nullable(),
});

/** Opens the signed-in seeker's own resume via a 60-second signed URL (never a public link). */
export async function GET() {
  const session = await getSessionContext();
  if (!session.userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const url = await getAccountResumeUrl(session.userId);
  if (!url) return NextResponse.json({ error: "No stored resume file (demo mode keeps the file name only)." }, { status: 404 });
  return NextResponse.redirect(url, { status: 302 });
}

/** Records a resume the browser just uploaded to the private `resumes/<user_id>/` folder. */
export async function PUT(req: Request) {
  const session = await getSessionContext();
  if (!session.userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const parsed = putSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid resume details." }, { status: 400 });
  const res = await setAccountResume(session.userId, parsed.data.path, parsed.data.fileName ?? null);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  const session = await getSessionContext();
  if (!session.userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const res = await setAccountResume(session.userId, null, null);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}
