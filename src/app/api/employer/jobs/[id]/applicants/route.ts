import { NextResponse } from "next/server";
import { getMaskedApplicantsForJob, upgradeFreeJob } from "@/lib/repository";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const data = await getMaskedApplicantsForJob(id);
  if (!data) return NextResponse.json({ error: "Job not found." }, { status: 404 });
  return NextResponse.json(data);
}

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const res = await upgradeFreeJob(id);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
  return NextResponse.json({ job: res.job });
}
