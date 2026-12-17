import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { APP_CONFIG } from "@/lib/config";
import { eraseSeekerAccount } from "@/lib/repository";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST() {
  const session = await getSessionContext();
  if (!session.userId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  await eraseSeekerAccount(session.userId);

  if (!session.isDemoMode) {
    const supabase = await createSupabaseServerClient();
    await supabase?.auth.signOut();
  }

  return NextResponse.json({
    ok: true,
    status: session.isDemoMode ? "queued" : "erased",
    message: `Erasure completed per DPDP Act 2023. Profile & resumes erased; GST records are retained for ${APP_CONFIG.retention.gstRecordsYears} years per statutory tax law.`,
  });
}
