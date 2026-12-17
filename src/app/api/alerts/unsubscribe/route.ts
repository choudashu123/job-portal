import { NextResponse } from "next/server";
import { unsubscribeAlertByToken } from "@/lib/repository";

export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token")?.trim();
  if (!token) {
    return NextResponse.json({ error: "Missing unsubscribe token." }, { status: 400 });
  }
  const ok = await unsubscribeAlertByToken(token);
  if (!ok) {
    return NextResponse.json({ error: "Invalid or expired unsubscribe link." }, { status: 404 });
  }
  return new NextResponse(
    "<!doctype html><html><body style='font-family:sans-serif;max-width:520px;margin:48px auto;padding:16px'><h2>Unsubscribed</h2><p>You have been unsubscribed from this job alert.</p></body></html>",
    { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } }
  );
}

// RFC 8058 one-click List-Unsubscribe-Post handler
export async function POST(req: Request) {
  const token = new URL(req.url).searchParams.get("token")?.trim();
  if (!token) {
    return NextResponse.json({ error: "Missing unsubscribe token." }, { status: 400 });
  }
  const ok = await unsubscribeAlertByToken(token);
  return NextResponse.json({ ok }, { status: ok ? 200 : 404 });
}
