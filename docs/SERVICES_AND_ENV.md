# docs/SERVICES_AND_ENV.md — Service Wiring Runbook

> **Variable names and dashboard steps only. Never put secret values in this file, in git, or in chat.**
> Paste secrets into `.env.local` (local) and the Vercel / Supabase / GitHub dashboards only.

## Environments

| Env | Web | Database | Payments | Email |
| --- | --- | --- | --- | --- |
| Local | `pnpm dev` → `http://localhost:3000` | none (demo store `.data/portal-store.json`) **or** staging Supabase | demo checkout | dry-run logs |
| Staging / Preview | Vercel Preview (branch `staging`, PRs) | Supabase `jsbcaszcysytakagbyyf` (**eu-west-1**) | Razorpay **test** keys | Resend (test sender until domain verified) |
| Production | Vercel Production (`main`) | new Supabase project in **ap-south-1 (Mumbai)** | Razorpay **live** keys | Resend verified `mail.` + `alerts.` subdomains |

The app selects Supabase mode only when **all three** are set: `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `NEXT_PUBLIC_SUPABASE_ANON_KEY`), and `SUPABASE_SECRET_KEY`
(or `SUPABASE_SERVICE_ROLE_KEY`). Otherwise it runs in demo mode with a demo admin session.

## Variable contract (see `.env.example`)

| Variable | Scope | Where to get it |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_APP_URL` | public | your choice / deployed URL |
| `NEXT_PUBLIC_SUPABASE_URL` | public | Supabase → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | public | Supabase → API keys (publishable) |
| `SUPABASE_SECRET_KEY` | **secret, server only** | Supabase → API keys (secret) |
| `DATABASE_URL` | **secret**, worker only | Supabase → Connect → Session pooler URI |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | **secret** (key id is sent to the browser at checkout) | Razorpay → Settings → API Keys (Test mode first) |
| `RAZORPAY_WEBHOOK_SECRET` | **secret** | Razorpay → Webhooks (you choose it) |
| `RESEND_API_KEY` | **secret** | Resend → API Keys |
| `EMAIL_DOMAIN`, `EMAIL_FROM_TRANSACTIONAL`, `EMAIL_FROM_ALERTS`, `EMAIL_REPLY_TO` | server | verified Resend domain |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` | public / **secret** | Cloudflare → Turnstile |
| `ADMIN_EMAILS` | server | e.g. `dev@viralinbound.in` |
| `CRON_SECRET` | **secret** | generate: `openssl rand -hex 32` |
| `BILLING_SELLER_NAME`, `BILLING_SELLER_GSTIN`, `BILLING_STATE_CODE`, `BILLING_SELLER_ADDRESS`, `BILLING_INVOICE_PREFIX`, `BILLING_SAC_CODE` | server | your legal entity (SAC `998599`) |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` | **secret** | Vercel → Storage → Upstash (demo persistence only) |

## 1. Supabase (staging first)

1. Open project `jsbcaszcysytakagbyyf` → SQL Editor (or `supabase db push` after `supabase link`).
2. Back up (staging is empty today), then apply **in order**: `0001_initial_schema` → `0002_billing_and_ledger` →
   `0003_rls_and_functions` → `0004_seed_plans` → `0005_production_rpcs` → `0006_job_lifecycle_and_reports` →
   `0007_service_role_grants` → `0008_refresh_job`.
   Rollbacks live in `supabase/rollbacks/` and run in reverse order.
3. Auth → Providers: enable Email (OTP 6-digit + magic link); Google OAuth is optional.
4. Auth → URL Configuration: Site URL = staging URL. Redirect URLs: `http://localhost:3000/auth/callback`,
   `https://<preview>.vercel.app/auth/callback`, and later the production URL.
5. Storage: confirm the private buckets `resumes` and `invoices` exist (they are created by the migrations).
6. After the first login as admin, run the following in the SQL Editor (staging): `update public.profiles set role = 'admin' where email = 'dev@viralinbound.in';`
7. Production: create a **new project in ap-south-1**, then repeat steps 2–6 only after the owner confirms.

## 2. Resend

1. Domains → Add `mail.<domain>` (transactional) and `alerts.<domain>` (digests). Add the SPF, DKIM and DMARC DNS records, then verify.
2. Until the domain is verified, Resend delivers only to the account email (`dev@viralinbound.in`) from `onboarding@resend.dev`.
3. Supabase Auth → SMTP Settings → Custom SMTP: host `smtp.resend.com`, port `465`, user `resend`,
   password = the Resend API key (enter it in the dashboard only). Sender = `no-reply@mail.<domain>`.
4. Test: sign in with OTP on staging and confirm the email arrives.

## 3. Razorpay (test mode first)

1. Dashboard → switch to **Test Mode** → API Keys → generate. Put the values in `.env.local` and Vercel Preview.
2. Webhooks → URL `https://<preview>.vercel.app/api/billing/webhook` (use a tunnel for local testing). Events: `order.paid`,
   `payment.captured`, `payment.failed`, `refund.processed`. Set `RAZORPAY_WEBHOOK_SECRET`.
3. Test with Razorpay test cards or UPI `success@razorpay`. Confirm that the credits and the GST invoice PDF appear.

## 4. Cloudflare Turnstile

Create a widget for the localhost, preview and prod hostnames, then set both keys. It is optional locally and required before public launch.

## 5. Vercel

- Project `prj_UHBxOXXcgEBr471gqlWHJ4qQ2IMG` (`ashutoshchoudharyjob-gmailcoms-projects/job-portal`): add the variables above per environment (Preview = staging values, Production = prod values).
- Add `CRON_SECRET`, which `vercel.json` cron calls to `/api/cron/expire` and `/api/cron/alerts` must present.
- Keep the Upstash KV variables only where demo mode is intended. Once Supabase variables are present, Supabase takes precedence.

## 6. Python ATS worker (VPS)

```bash
cd worker && python3 -m venv .venv && . .venv/bin/activate && pip install -e '.[db]'
export DATABASE_URL=...   # set in the VPS environment / secrets manager, never in git
python3 -m importer.cli --seed seeds/sample_sources.json --dry-run
```
Schedule it with `worker/cron.example`. The worker must call the SSRF guard and must never scrape non-public boards.

## Verification checklist

- [ ] `GET /api/health` shows Supabase OK, storage = postgres, Resend and Razorpay configured
- [ ] OTP email received through Resend SMTP
- [ ] Admin console loads for `ADMIN_EMAILS`; non-admins see "Admin access required"
- [ ] Test-mode payment creates an invoice (≤ 16-char number) and credits
