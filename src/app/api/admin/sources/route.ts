import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth";
import { getAdminDashboardData, toggleImportSource } from "@/lib/repository";

const toggleSchema = z.object({
  id: z.string().min(1),
  active: z.boolean(),
});

export async function GET() {
  const session = await getSessionContext();
  if (!session.isAdmin) return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  const data = await getAdminDashboardData();
  return NextResponse.json({ sources: data.sources });
}

export async function PATCH(req: Request) {
  const session = await getSessionContext();
  if (!session.isAdmin) return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  const parsed = toggleSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const source = await toggleImportSource(parsed.data.id, parsed.data.active);
  if (!source) return NextResponse.json({ error: "Source not found." }, { status: 404 });
  return NextResponse.json({ source });
}
