import { NextResponse } from "next/server";
import { z } from "zod";
import { reviewJoinRequest } from "@/lib/repository";

const reviewSchema = z.object({
  requestId: z.string().min(1),
  decision: z.enum(["approved", "rejected"]),
});

export async function PATCH(req: Request) {
  const parsed = reviewSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid join request decision." }, { status: 400 });
  }
  const updated = await reviewJoinRequest(parsed.data.requestId, parsed.data.decision);
  if (!updated) return NextResponse.json({ error: "Request not found." }, { status: 404 });
  return NextResponse.json({ request: updated });
}
