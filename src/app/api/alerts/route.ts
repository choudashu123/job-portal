import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth";
import { createJobAlert, deleteJobAlert, getSeekerDashboardData } from "@/lib/repository";

const createAlertSchema = z.object({
  q: z.string().max(100).optional(),
  city: z.string().max(60).optional(),
  work_mode: z.string().max(20).optional(),
  employment_type: z.string().max(20).optional(),
  frequency: z.enum(["daily", "weekly"]).default("daily"),
});

export async function GET() {
  const session = await getSessionContext();
  if (!session.userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const data = await getSeekerDashboardData(session.userId);
  return NextResponse.json({ alerts: data.alerts });
}

export async function POST(req: Request) {
  const session = await getSessionContext();
  if (!session.userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const parsed = createAlertSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid alert payload." }, { status: 400 });
  }
  const { frequency, ...query } = parsed.data;
  const alert = await createJobAlert(query, frequency, session.userId);
  return NextResponse.json({ alert }, { status: 201 });
}

export async function DELETE(req: Request) {
  const session = await getSessionContext();
  if (!session.userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing alert id." }, { status: 400 });
  await deleteJobAlert(id, session.userId);
  return NextResponse.json({ ok: true });
}
