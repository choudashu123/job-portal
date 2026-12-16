import { APP_CONFIG } from "@/lib/config";

export interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  stream: "transactional" | "alerts";
  unsubscribeUrl?: string;
}

/**
 * Split-subdomain email sender (PRD v2.1 §12):
 * - `transactional` sends from `mail.` (OTPs, invoices, status updates)
 * - `alerts` sends from `alerts.` with RFC 8058 one-click List-Unsubscribe headers
 */
export async function sendEmail(payload: EmailPayload): Promise<{ sent: boolean; id?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  const from =
    payload.stream === "alerts" ? APP_CONFIG.email.alertsFrom : APP_CONFIG.email.transactionalFrom;

  const headers: Record<string, string> = {};
  if (payload.stream === "alerts" && payload.unsubscribeUrl) {
    headers["List-Unsubscribe"] = `<${payload.unsubscribeUrl}>`;
    headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
  }

  if (!apiKey) {
    console.info(`[email:dry-run] stream=${payload.stream} from=${from} to=${payload.to} subject=${payload.subject}`);
    return { sent: false };
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [payload.to],
      subject: payload.subject,
      html: payload.html,
      headers,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    console.error(`[email:error] status=${res.status} body=${body}`);
    return { sent: false };
  }

  const data = (await res.json()) as { id?: string };
  return { sent: true, id: data.id };
}
