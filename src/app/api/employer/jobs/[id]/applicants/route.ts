import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { getMaskedApplicantsForJob, upgradeFreeJob } from "@/lib/repository";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionContext();
  if (!session.userId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  const { id } = await context.params;
  const data = await getMaskedApplicantsForJob(id, session.userId, session.isAdmin);
  if (!data) return NextResponse.json({ error: "Job not found or unauthorized." }, { status: 404 });
  return NextResponse.json(data);
}

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionContext();
  if (!session.userId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  const { id } = await context.params;
  const res = await upgradeFreeJob(id, session.userId);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json({ job: res.job });
}
