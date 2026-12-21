import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth";
import { withdrawApplication } from "@/lib/repository";

const schema = z.object({ action: z.literal("withdraw") });

/** Seeker-only: withdraw one of your own applications (employers can never set "withdrawn"). */
export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSessionContext();
  if (!session.userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid action." }, { status: 400 });

  const { id } = await context.params;
  const res = await withdrawApplication(id, session.userId);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.notFound ? 404 : 409 });
  return NextResponse.json({ status: res.status });
}
