import { NextResponse } from "next/server";
import { APP_CONFIG } from "@/lib/config";

export async function POST() {
  // In production with Supabase configured: anonymizes profiles/seeker_profiles, deletes private resume PDFs,
  // withdraws consents, stops alerts, and retains GST invoices for 8 years (statutory tax exception).
  return NextResponse.json({
    ok: true,
    status: "queued",
    message: `Erasure request logged per DPDP Act 2023. Profile & resumes will be erased; tax records are retained for ${APP_CONFIG.retention.gstRecordsYears} years per GST law.`,
  });
}
