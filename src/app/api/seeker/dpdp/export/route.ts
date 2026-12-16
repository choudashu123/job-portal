import { NextResponse } from "next/server";
import { exportSeekerDpdpData } from "@/lib/repository";

export async function GET() {
  const payload = await exportSeekerDpdpData();
  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": 'attachment; filename="dpdp-data-export.json"',
      "Cache-Control": "no-store",
    },
  });
}
