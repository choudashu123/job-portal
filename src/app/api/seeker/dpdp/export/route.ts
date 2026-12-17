import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { exportSeekerDpdpData } from "@/lib/repository";

export async function GET() {
  const session = await getSessionContext();
  if (!session.userId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  const payload = await exportSeekerDpdpData(session.userId);
  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": 'attachment; filename="dpdp-data-export.json"',
      "Cache-Control": "no-store",
    },
  });
}
