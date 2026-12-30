import { NextResponse } from "next/server";
import { APP_CONFIG, isSupabaseConfigured } from "@/lib/config";
import { sendEmail } from "@/lib/email";
import { escapeHtml } from "@/lib/html";
import { normalizeCity } from "@/lib/normalize";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

function isAuthorizedCron(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const auth = req.headers.get("authorization");
  return auth === `Bearer ${secret}`;
}

async function runAlertDigest(req: Request) {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ error: "Unauthorized cron call." }, { status: 401 });
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: true, skipped: "Supabase not configured." });
  }

  const admin = createSupabaseAdminClient()!;
  const { data: alerts } = await admin
    .from("job_alerts")
    .select("*, profile:profiles(email, full_name, is_anonymized)")
    .eq("active", true)
    .limit(500);

  const now = Date.now();
  let sent = 0;

  for (const alert of alerts || []) {
    const profile = alert.profile as unknown as { email?: string; full_name?: string; is_anonymized?: boolean } | null;
    if (!profile?.email || profile.is_anonymized) continue;

    const minAgeHours = alert.frequency === "weekly" ? 160 : 20;
    if (alert.last_sent_at && (now - new Date(alert.last_sent_at).getTime()) / 3_600_000 < minAgeHours) {
      continue;
    }

    const since = alert.last_sent_at || new Date(now - (alert.frequency === "weekly" ? 7 : 1) * 86_400_000).toISOString();
    const qObj = (alert.query || {}) as { q?: string; city?: string; work_mode?: string; employment_type?: string };

    let jobQuery = admin
      .from("jobs")
      .select("title, slug, primary_city, company:companies(name)")
      .eq("status", "live")
      .gt("valid_through", new Date().toISOString())
      .gte("posted_at", since)
      .order("posted_at", { ascending: false })
      .limit(10);

    if (qObj.city) jobQuery = jobQuery.ilike("primary_city", normalizeCity(qObj.city).city);
    if (qObj.work_mode) jobQuery = jobQuery.eq("work_mode", qObj.work_mode);
    if (qObj.employment_type) jobQuery = jobQuery.eq("employment_type", qObj.employment_type);
    if (qObj.q) jobQuery = jobQuery.textSearch("search_tsv", qObj.q, { type: "websearch" });

    const { data: matches } = await jobQuery;
    if (!matches || matches.length === 0) continue;

    const unsubscribeUrl = `${APP_CONFIG.appUrl}/api/alerts/unsubscribe?token=${encodeURIComponent(alert.unsubscribe_token)}`;
    const listHtml = matches
      .map((m) => {
        const cname = escapeHtml((m.company as unknown as { name?: string } | null)?.name || "Employer");
        const safeSlug = encodeURIComponent(String(m.slug));
        return `<li><a href="${APP_CONFIG.appUrl}/jobs/${safeSlug}">${escapeHtml(String(m.title))}</a> — ${cname} (${escapeHtml(String(m.primary_city))})</li>`;
      })
      .join("");

    const emailRes = await sendEmail({
      to: profile.email,
      stream: "alerts",
      unsubscribeUrl,
      subject: `${matches.length} fresh India job${matches.length === 1 ? "" : "s"} matching your alert`,
      html: `<p>Hi ${escapeHtml(profile.full_name || "there")},</p><p>Fresh verified roles matching your alert:</p><ul>${listHtml}</ul><p style="font-size:12px;color:#64748b"><a href="${escapeHtml(unsubscribeUrl)}">Unsubscribe from this alert</a></p>`,
    });

    if (emailRes.sent) {
      sent += 1;
      await admin.from("job_alerts").update({ last_sent_at: new Date().toISOString() }).eq("id", alert.id);
    }
  }

  return NextResponse.json({ ok: true, alertsSent: sent });
}

export async function GET(req: Request) {
  return runAlertDigest(req);
}

export async function POST(req: Request) {
  return runAlertDigest(req);
}
