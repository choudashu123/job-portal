import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { APP_CONFIG } from "@/lib/config";
import { slugify } from "@/lib/normalize";
import { getJobById, recordExternalClick } from "@/lib/repository";
import { buildAttributedOutUrl } from "@/lib/url-safety";

export async function GET(
  _req: Request,
  context: { params: Promise<{ jobId: string }> }
) {
  const { jobId } = await context.params;
  const job = await getJobById(jobId);

  const expired = job ? new Date(job.valid_through).getTime() <= Date.now() : true;
  if (!job || job.status !== "live" || expired || job.apply_type !== "external" || !job.apply_url) {
    return NextResponse.json({ error: "External job link not found or expired." }, { status: 404 });
  }

  // Redirect strictly to validated DB-stored https URL (never accepts ?url= query params!)
  const safeTarget = buildAttributedOutUrl(job.apply_url, slugify(APP_CONFIG.appName) || "jobportal");
  if (!safeTarget) {
    return NextResponse.json({ error: "Blocked unsafe external URL." }, { status: 400 });
  }

  const session = await getSessionContext();
  await recordExternalClick(job.id, session.isDemoMode ? null : session.userId);
  return NextResponse.redirect(safeTarget, { status: 302 });
}
