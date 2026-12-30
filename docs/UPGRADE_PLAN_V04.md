# Upgrade Plan — v0.4.0 → v1.0 (Solo Operator Execution)

> Created: 2026-12-30 · Branch: `feat/v0.4.0-upgrade-and-extension`  
> Target: Show immediate, honest, tested progress today while sequencing the remaining work into small shippable milestones.

## 1. Ready-to-Send Boss Update (5 bullets)

- Shipped **v0.4.0** on branch `feat/v0.4.0-upgrade-and-extension` (builds on staging `v0.3.0` live at `job-portal-mocha-rho-31.vercel.app`).
- **Employer hiring workflow upgraded:** multi-question screening builder (up to 5 knockout questions + experience/notice/category/bond details) on job creation, plus **pipeline status filter pills, candidate search, and internal recruiter notes** (strictly blocked on locked #21+ Free-tier applicants).
- **Admin import ops upgraded:** added **Add ATS Source** form (`POST /api/admin/sources`) with strict SSRF/HTTPS validation and duplicate checks across Greenhouse, Lever, Ashby, Workable, SmartRecruiters, Keka, and schema.org.
- **Security & worker hardening:** added HSTS + baseline CSP headers, `escapeHtml()` across all email templates, expired-link blocking on `/out/[jobId]`, fail-closed demo admin on hosted deploys, `/robots.txt` hardening, `html.parser` allowlist sanitizer + SmartRecruiters apply-URL fix + redirect hop cap + city aliases in the Python ATS worker.
- **Added Chrome Extension (`extension/`):** lightweight MV3 **JobPortal QuickFill & Clipper** that auto-fills job applications (with optional portal profile sync), parses raw JD text into job-post forms, and clips `schema.org/JobPosting` listings locally.

## 2. Shipped Today (`v0.4.0` — zero DB migration risk)

| Area | Change | Files |
| --- | --- | --- |
| Employer UX | Multi-question screening (≤5), experience, notice, category & bond details on job create | `src/components/EmployerJobForm.tsx` |
| Applicant pipeline | Status filter pills, search box, internal `employer_notes` (masked when locked) | `src/components/ApplicantsClient.tsx`, `src/lib/masking.ts`, `src/app/api/employer/applicants/[applicationId]/route.ts`, `src/lib/repository.ts`, `src/lib/supabase-repo.ts` |
| Admin ATS Ops | `POST /api/admin/sources` + inline Add Source form (SSRF-safe, Recruitee blocked) | `src/app/api/admin/sources/route.ts`, `src/components/AdminQueueClient.tsx` |
| Security | HSTS + CSP, `escapeHtml()` in all emails, fail-closed demo admin, `/out/[jobId]` expiry check, `robots.txt` | `next.config.ts`, `src/lib/html.ts`, `src/lib/auth.ts`, `src/app/out/[jobId]/route.ts`, `src/app/robots.ts`, `src/app/api/cron/alerts/route.ts` |
| Geo aliases | Added Vadodara/Baroda, Mysuru/Mysore, Thiruvananthapuram/Trivandrum, Visakhapatnam/Vizag, Secunderabad, Nagpur, Surat (+ `blr`/`hyd`/`madras`/`cochin` in worker) | `src/lib/normalize.ts`, `worker/importer/india_filter.py` |
| Python Worker | `html.parser` strict allowlist sanitizer, SmartRecruiters public apply URL fix, per-job URL validation isolation, single 3-hop redirect cap | `worker/importer/cleaner.py`, `worker/importer/adapters.py`, `worker/importer/ssrf.py`, `worker/tests/test_importer.py` |
| Browser Extension | MV3 **JobPortal QuickFill & Clipper** (Apply Fill + Job Fill w/ JD parser + Clip Job + context menus + real icons + CWS doc) | `extension/` |

## 3. Next Upgrade Milestones (Sequenced)

### `v0.4.1` — Staging Live Wiring & Notifications (2–3 days)
- [ ] Configure Supabase Auth Custom SMTP (`smtp.resend.com:465`), Redirect URLs, and leaked password protection on `jsbcaszcysytakagbyyf`.
- [ ] Grant Vercel GitHub App access to `choudashu123/job-portal` and create `staging` branch.
- [ ] Add Razorpay **test mode** keys + webhook (`order.paid`, `payment.captured`, `payment.failed`, `refund.processed`) and Cloudflare Turnstile widget.
- [ ] Run end-to-end smoke test on live staging (auth, `/account`, resume upload, apply, withdraw, notes, edit, refresh, add source, invoice PDF).
- [ ] Ship **Notifications v1**: employer new-applicant digest, job expiring 3d/1d, job rejected with reason, seeker "viewed", and in-app `notifications` bell.

### `v0.5.0` — Database Hardening (`0010_hardening_and_ops.sql`) & Money Ops (1 week)
- [ ] Paired migration `0010` + rollback:
  - `rpc_apply_to_job_tx`: server-side required screening validation + persisted `knockout_passed`.
  - `rpc_fulfill_razorpay_order`: strict idempotency on `v_order.status = 'paid'`.
  - `rpc_submit_job_report`: auto-pause only on ≥3 **unique authenticated** reporters.
  - `rpc_anonymize_seeker_account`: clear `resume_snapshot_path`, notifications, report/join-request emails; sole-owner guard.
  - `rpc_refund_order`: refunds + GST credit notes (`credit_notes` table).
  - Unique pending index on `company_verifications`; tighten PostgREST grants.
- [ ] Webhook reprocessing for `processed_at IS NULL` + `payment.failed` / `refund.processed` handlers.
- [ ] Admin manual credit grants (`admin_grant` ledger row with mandatory reason) & invoice PDF retry on download.
- [ ] Upstash Redis rate limiting on `/api/jobs`, `/api/jobs/[id]/apply`, `/api/alerts`, and scam report endpoints.
- [ ] External apply interstitial + "Did you apply?" tracker entry.

### `v0.6.0` — Cold-Start Supply & Extension v0.2 (1–2 weeks)
- [ ] Curated seed list of **500–1,000 Indian startup public ATS boards** (Greenhouse/Lever/Ashby/Workable/SmartRecruiters/Keka) — zero scraping.
- [ ] Worker `db.py` resurrect/miss_count/expire RPC/`remote_india_eligible` + daily dead-link checker.
- [ ] Programmatic SEO city × role hubs + dynamic OG images + cursor pagination on `/jobs` and `cron/alerts`.
- [ ] Extension v0.2: save/manage custom job templates, optional one-click "Send clipped job to Admin ATS Sources" (for admins), Workday/Ashby multi-step helpers, and Chrome Web Store screenshots + privacy page URL.

### `v1.0.0` — Production Launch Gate (`ap-south-1`)
- [ ] Provision production Supabase in **Mumbai (`ap-south-1`)**; run migrations `0001`–`0010` (never `seed_demo.sql`).
- [ ] Verify Resend sending domain (`mail.` + `alerts.` subdomains, SPF/DKIM/DMARC).
- [ ] Switch Vercel Production to live Razorpay + live Turnstile + production `CRON_SECRET`.
- [ ] Add Playwright E2E CI smoke, Sentry error tracking, and PostHog analytics.
- [ ] Merge `staging` → `main` after owner sign-off.
