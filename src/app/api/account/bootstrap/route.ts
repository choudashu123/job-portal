import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { ensureAccountConsent } from "@/lib/repository";

/** Called right after OTP sign-in (which bypasses /auth/callback) to record the DPDP account_core consent. */
export async function POST() {
  const session = await getSessionContext();
  if (!session.userId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  await ensureAccountConsent(session.userId);
  return NextResponse.json({ ok: true });
}
