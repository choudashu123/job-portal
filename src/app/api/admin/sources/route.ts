import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth";
import { createImportSource, getAdminDashboardData, toggleImportSource } from "@/lib/repository";

const toggleSchema = z.object({
  id: z.string().min(1),
  active: z.boolean(),
});

const createSourceSchema = z.object({
  sourceType: z.enum(["greenhouse", "lever", "ashby", "workable", "smartrecruiters", "keka", "schema_org"]),
  companyName: z.string().trim().min(2).max(120),
  boardToken: z.string().trim().max(80).optional().nullable(),
  feedUrl: z.string().trim().max(500).optional().nullable(),
});

export async function GET() {
  const session = await getSessionContext();
  if (!session.isAdmin) return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  const data = await getAdminDashboardData();
  return NextResponse.json({ sources: data.sources });
}

export async function POST(req: Request) {
  const session = await getSessionContext();
  if (!session.isAdmin) return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  const parsed = createSourceSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid source details." }, { status: 400 });
  }
  const result = await createImportSource(parsed.data);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json({ source: result.source }, { status: 201 });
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
