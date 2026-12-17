import { NextResponse } from "next/server";
import { isRazorpayConfigured, isSupabaseConfigured, isTurnstileConfigured } from "@/lib/config";
import { isKvStoreConfigured } from "@/lib/local-store";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const supabase = isSupabaseConfigured();
  const kv = isKvStoreConfigured();
  let db = "skipped";
  if (supabase) {
    const admin = createSupabaseAdminClient();
    const { error } = admin ? await admin.from("plans").select("code").limit(1) : { error: { message: "No client" } };
    db = error ? "error" : "ok";
  }

  return NextResponse.json(
    {
      ok: !supabase || db === "ok",
      mode: supabase ? "production" : "preview",
      services: {
        storage: supabase ? "postgres" : kv ? "upstash-kv" : "local-file",
        supabase: db,
        razorpay: isRazorpayConfigured() ? "configured" : "demo",
        resend: process.env.RESEND_API_KEY ? "configured" : "dry-run",
        turnstile: isTurnstileConfigured() ? "configured" : "off",
      },
    },
    { status: !supabase || db === "ok" ? 200 : 503 }
  );
}
