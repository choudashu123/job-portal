import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth";
import { reviewJoinRequest } from "@/lib/repository";

const reviewSchema = z.object({
  requestId: z.string().min(1),
  decision: z.enum(["approved", "rejected"]),
});

export async function PATCH(req: Request) {
  const session = await getSessionContext();
  if (!session.userId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  const parsed = reviewSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid join request decision." }, { status: 400 });
  }
  const updated = await reviewJoinRequest(parsed.data.requestId, parsed.data.decision, session.userId);
  if (!updated) return NextResponse.json({ error: "Request not found or unauthorized." }, { status: 404 });
  return NextResponse.json({ request: updated });
}
