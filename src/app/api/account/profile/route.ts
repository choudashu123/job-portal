import { NextResponse } from "next/server";
import { accountProfileUpdateSchema, normalizeAccountUpdate } from "@/lib/account";
import { getSessionContext } from "@/lib/auth";
import { getAccountProfile, updateAccountProfile } from "@/lib/repository";

export async function GET() {
  const session = await getSessionContext();
  if (!session.userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  return NextResponse.json({ profile: await getAccountProfile(session.userId, session.email) });
}

export async function PATCH(req: Request) {
  const session = await getSessionContext();
  if (!session.userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const parsed = accountProfileUpdateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return NextResponse.json(
      { error: first ? `${first.path.join(".") || "profile"}: ${first.message}` : "Invalid profile data." },
      { status: 400 }
    );
  }
  const res = await updateAccountProfile(session.userId, session.email, normalizeAccountUpdate(parsed.data));
  if (!res.ok) return NextResponse.json({ error: res.error || "Could not save profile." }, { status: 400 });
  return NextResponse.json({ profile: res.profile });
}
