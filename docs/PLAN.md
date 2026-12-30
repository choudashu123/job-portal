# docs/PLAN.md — Living Plan & Agent Handoff Log

> Source of truth for *what's next*. Any agent may revise this file; keep checklists honest.
> Legend: `[ ]` not started · `[~]` in progress / partial · `[x]` done. Rules and commands: [`AGENTS.md`](../AGENTS.md).

**Current version:** `v0.4.0` (pipeline filters/notes, multi-Q screening create, Admin Add ATS source, security/worker hardening, MV3 QuickFill extension — see [`UPGRADE_PLAN_V04.md`](UPGRADE_PLAN_V04.md)) · **Current phase:** Phase 1 staging live (`0001`–`0009` + `seed_demo.sql` applied on `jsbcaszcysytakagbyyf`, `v0.3.0` deployed on Vercel; `v0.4.0` on branch `feat/v0.4.0-upgrade-and-extension`).

---

## Open decisions (owner)

| # | Decision | Status |
| --- | --- | --- |
| 1 | Supabase region | **Decided:** use `jsbcaszcysytakagbyyf` (`eu-west-1`) as **staging/demo**; create `ap-south-1` (Mumbai) project for production before launch. |
| 2 | Resend sending domain (`viralinbound.in` vs `jobportal.in`) | Open. Until verified, mail can go only to `dev@viralinbound.in` via `onboarding@resend.dev`. |
| 3 | GitHub remote | **Decided:** private repo `choudashu123/job-portal` (`main` + `feat/v0.2.0-boss-slice` pushed). |
| 4 | Razorpay test mode / Turnstile now vs after demo | Open. |
| 5 | Auto-suspend a company at **3 upheld report strikes** (implemented in v0.2.0; PRD is silent) | Confirm or change `STRIKE_SUSPENSION_THRESHOLD` + SQL in `0006`. |
| 6 | Reopening a *closed* job sends it back to `pending_review` (re-moderation); reopening *paused* goes straight to `live` | Confirm. |

---

## Phase 0 — Multi-agent repo foundation & tooling
- [x] `AGENTS.md`, `CLAUDE.md`, `.github/copilot-instructions.md`, `docs/PLAN.md`, `docs/SERVICES_AND_ENV.md`, `docs/DEMO_SCRIPT.md`
- [x] `.github/workflows/ci.yml` (typecheck, lint, test, build, worker unittest)
- [x] ESLint 9 flat config (`eslint.config.mjs`, `next/core-web-vitals` + `next/typescript`); `pnpm lint` is clean
- [x] README updated (migrations `0001`–`0006`, scripts, agent workflow)
- [ ] Create `staging` branch on the confirmed remote + branch protection on `main` (blocked on decision #3)

## Phase 1 — Service wiring (staging = eu-west-1)
- [x] Apply migrations `0001` → `0009` to staging Supabase (`jsbcaszcysytakagbyyf`, 34 `public` tables with RLS, private `resumes` + `invoices` buckets, 13 `service_role` RPCs, explicit `service_role` DML/sequence grants, `pg_trgm` moved to `extensions`)
- [x] Opt-in `supabase/seed_demo.sql` (never prod) applied to staging: 4 login-capable role accounts (`dev@viralinbound.in` admin+owner, `employer@kestrelpay.example.in` employer admin, `agency@quickhire.example.in` agency owner, `ananya.verma@example.in` seeker), 4 companies, 6 jobs (5 live + 1 flagged), 25 applicants (23 on Free post), 1 report, 1 pending join request, 1 non-PoC verification, 3 ATS sources/runs, sample invoice `JP/26-27/00001` & 2 remaining job credits
- [~] Auth: Email OTP + magic link + **Password tab (`signInWithPassword`)** shipped on `/login`; configure Custom SMTP + redirect URLs for localhost / preview / prod in Supabase Dashboard for email OTP delivery
- [x] `ADMIN_EMAILS=dev@viralinbound.in` set on Vercel AND `public.profiles.role = 'admin'` set for `dev@viralinbound.in` on staging Supabase
- [ ] Resend: enter `RESEND_API_KEY` on Vercel + `.env.local`, domain verification (decision #2), Supabase Auth custom SMTP (`smtp.resend.com:465`), optional `RESEND_DEV_OVERRIDE_FROM` for non-prod
- [ ] Razorpay test keys + webhook (`order.paid`, `payment.captured`, `payment.failed`, `refund.processed`)
- [x] `CRON_SECRET`, `BILLING_*`, `EMAIL_*`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_APP_URL`, `SUPABASE_SECRET_KEY`, `RESEND_API_KEY` set on Vercel Production (Turnstile keys pending)
- [x] `/api/health` reports `ok: true`, `mode: "production"`, `storage: "postgres"`, `supabase: "ok"`, `resend: "configured"` (`razorpay: "demo"`, `turnstile: "off"`)
- [x] Fail-closed demo admin: on deployed hosts without Supabase, `getSessionContext()` must not grant `isAdmin` unless `ALLOW_DEMO_ADMIN=true` (**done v0.4.0**)

## Phase 2 — Security, data integrity & billing hardening (`0010_hardening_and_ops.sql`; `0008` = refresh RPC, `0009` = `pg_trgm` → `extensions`)
- [~] `rpc_moderate_job` transition guard + required reject reason (**done in 0006**); credit-forfeiture log on scam rejection (todo)
- [ ] `rpc_fulfill_razorpay_order`: `v_order.status='paid'` idempotency; human-readable `place_of_supply`
- [ ] `rpc_submit_job_report`: auto-pause only on ≥3 **unique authenticated** reporters
- [ ] `rpc_anonymize_seeker_account`: clear `resume_snapshot_path`, notifications, report/join-request emails; sole-owner guard
- [ ] `rpc_onboard_employer_company`: free-email domain collisions, multi-workspace cooldown bypass, rejected join requests
- [~] New RPCs: **`rpc_refresh_job` done (0008)**; edit ships as an optimistic-concurrency service-role update + audit row (single row); `rpc_apply_to_job_tx`, `rpc_refund_order` todo
- [ ] Tighten PostgREST grants; unique pending index on `company_verifications`
- [x] Non-public job slugs → 404 unless member/admin; `noindex` for non-indexable; JSON-LD `<`/`>`/`&` escaping
- [x] Shared `escapeHtml()` in all email templates (`src/lib/html.ts` applied across `repository.ts`, `supabase-repo.ts`, `cron/alerts`) (**done v0.4.0**)
- [ ] Webhook: reprocess `processed_at IS NULL`; handle `payment.failed` + `refund.processed`
- [x] GSTIN state = place-of-supply in `billing/order` + `company/onboard`; checkout auto-syncs state from GSTIN
- [ ] Verify order ownership in `billing/verify`; retry missing invoice PDF on download
- [x] Invoice PDF WinAnsi sanitisation + text wrapping; Razorpay merchant title = `APP_CONFIG.appName`
- [~] Employers can't set `withdrawn` (**done**); block mutating locked (#21+) or seeker-withdrawn applicants (**done v0.3.0**); validate required screening answers + persist `knockout_passed` on apply (todo)
- [~] **Done v0.3.0:** `/auth/callback` open-redirect (`safeRedirectPath`) + exchange error handling; OTP `account_core` consent (`/api/account/bootstrap`); apply uses verified session email. **Done v0.4.0:** `/out/[jobId]` `valid_through > now`. **Todo:** demo `getCompanyBySlug` expiry filter; `sbEraseSeekerAccount` error check; PostgREST 1000-row caps; `cron/alerts` pagination
- [x] `robots.ts` `/employer`, `/account`, `/login`; HSTS + baseline CSP in `next.config.ts`; 7 missing city aliases (**done v0.4.0**)
- [ ] per-seeker demo `savedJobIds`; stale module-level `now` in `demo-data.ts`

## Phase 3 — Phase 1a boss-demo features
- [x] Employer lifecycle: Pause / Close / Reopen (v0.2.0); **Edit** (minor edits live, title/location → re-review, risk re-scored, ≤5 screening Qs) + **Refresh** (+30d for 1 credit, `rpc_refresh_job`) (v0.3.0)
- [x] Applicants: **screening answers + knockout Pass/Fail badges + pass/fail filter, pipeline status filter pills, search, and internal recruiter notes (`employer_notes`) done (v0.4.0)**
- [x] Multi-question screening in `EmployerJobForm` (≤5 Qs: yes_no/text/number), experience, notice, category, bond details (**done v0.4.0**)
- [x] Seeker: erasure dialog (v0.2.0); **`/account` profile editor, resume upload/replace/remove/view, resume-DB opt-in consent, apply prefill, Withdraw application, `/jobs` experience/salary filters + sort + pagination** (v0.3.0)
- [~] Admin: report actions, reject reasons, JD preview (v0.2.0); **verification evidence + Reject, Billing & Ledger audit tab** (v0.3.0); **Add ATS source (`POST /api/admin/sources`) done (v0.4.0)**; run logs, refunds, manual credit grants todo
- [x] Employer **Team page** (`/employer/team`: members, roles, pending requests) (v0.3.0); remove member / change role todo
- [ ] Notifications v1: employer new-applicant digest, job expiring 3d/1d, job rejected with reason, seeker "viewed"; in-app `notifications` bell
- [ ] External apply interstitial + "Did you apply?" tracker entry; applicant notes + status filter pills
- [ ] Verification UX: pending submissions, copyable DNS TXT/meta, live SSRF-safe verifier, fix "Claim company" link

## Phase 4 — Python ATS worker fixes (`worker/`)
- [x] SmartRecruiters apply URL fix + per-job URL validation isolation (**done v0.4.0**); `db.py` resurrect/miss_count/expire RPC/`remote_india_eligible` todo
- [x] `html.parser` allowlist sanitizer; India filter aliases (`hyd`, `blr`, `madras`, `cochin`, `vadodara`, `baroda`, `mysuru`, `secunderabad`); single 3-hop redirect cap (**done v0.4.0**)
- [x] Tests for all of the above + dry run against `worker/seeds/sample_sources.json` (**6/6 unit tests passing, v0.4.0**)

## Phase 5 — Verification, demo & release gate
- [x] v0.2.0 automated suite green (see handoff log)
- [x] v0.3.0 automated suite green: 69 tests; migrations 0001→0008 on scratch Postgres 17
- [x] v0.4.0 automated suite green: 74 tests, worker 6/6 tests, MV3 extension manifest/JS/icons validated; `docs/UPGRADE_PLAN_V04.md` added
- [ ] Live E2E smoke against staging Supabase + Resend (+ Razorpay test)
- [ ] **Production stays gated** until owner confirms: `main` merge, `ap-south-1` Supabase, verified Resend domain, live Razorpay, Turnstile

---

## Next-stage improvement radar (pick small, standalone PRs)

| Version | Opportunities |
| --- | --- |
| `v0.2.x` quick UX & trust | Seeker Withdraw + status timeline · `/jobs` sort + experience/min-salary filters · real "Claim this company" form · Admin Billing & Ledger Audit tab · email HTML polish + plain-text fallback |
| `v0.3.x` live services & reliability | SSRF-safe DNS TXT / meta verifier · Razorpay daily reconciliation cron · invoice PDF retry/backfill · Upstash rate limiting on jobs/apply/report/alerts · Playwright E2E in CI |
| `v0.4.x` data & SEO | City × role hub pages + OG images · curated Indian ATS seed list + dead-link checker · Indexing API for native JobPosting · cursor pagination (`/jobs`, `cron/alerts`) |
| `v0.5.x` monetisation (Phase 1b) | Razorpay Subscriptions (Growth/Pro) · Featured/Urgent add-ons · multi-seat RBAC + CSV export · opt-in Resume DB · GST credit notes + 7-day refunds |
| `v1.x` scale | Sentry + PostHog + ATS failure alerts · PWA/offline saved jobs · Typesense/pgvector match · WhatsApp alerts · AI JD assistant |
| Ongoing hygiene | Paired migrations/rollbacks · repository ↔ supabase-repo parity · no direct PostgREST writes / unescaped HTML / `user_metadata` trust · zero secrets, zero scraping, Free cap 20, invoice # ≤ 16 chars |

---

## Agent handoff log

| Date (IST) | Agent / tool | Branch | Commit | Checks run | Notes / next action |
| --- | --- | --- | --- | --- | --- |
| 2026-12-21 | DeepSeek Harness (Claude) | `feat/v0.2.0-boss-slice` | see `git log` (v0.2.0 commit) | `pnpm typecheck` ✅ · `pnpm lint` ✅ · `pnpm test` 53/53 ✅ · `pnpm build` ✅ · worker unittest 5/5 ✅ · migrations 0001→0006 + 0006 rollback/re-apply on scratch Postgres 17 ✅ · HTTP smoke (demo mode) ✅ | Shipped Section 4 slice (lifecycle, knockout badges, report resolution, safety polish, agent kit). **Next:** owner decisions #2–#6; apply 0001–0006 to staging Supabase; Phase 2 `0007`. |
| 2026-12-21 | Antigravity | `feat/v0.2.0-boss-slice` | `bbffa49` + docs commit | Migrations `0001`→`0006` on `jsbcaszcysytakagbyyf` ✅ · RLS + seed + buckets verified ✅ · `get_advisors` checked (`pg_trgm` in `public` warn noted for `0007`) · GitHub `choudashu123/job-portal` pushed ✅ · Vercel `job-portal` (`prj_UHBxOXXcgEBr471gqlWHJ4qQ2IMG`) created & env vars set | Fixed ref typo `jsbcasczcysytakagbyyf`→`jsbcaszcysytakagbyyf`. **Next:** user enters `SUPABASE_SECRET_KEY` + `RESEND_API_KEY` (dashboard/.env.local), grants Vercel GitHub App access to `choudashu123/job-portal`, configures Supabase Auth SMTP + URLs, and promotes admin after first login. |
| 2026-12-21 | Antigravity | `feat/v0.2.0-boss-slice` | `0ec9070` + `0007` commit | Deployed `https://job-portal-mocha-rho-31.vercel.app` ✅ · Migration `0007_service_role_grants` + rollback applied ✅ · `/api/health` = `mode: production`, `storage: postgres`, `supabase: ok`, `resend: configured` ✅ · `get_advisors` unchanged | Caught & fixed missing `service_role` DML/sequence grants from Supabase 2026 opt-in Data API defaults (Phase 2 hardening renumbered `0008`). **Next:** configure Supabase Auth SMTP + redirect URLs, add secrets to Preview/`.env.local` if testing locally, promote `dev@viralinbound.in` after first login, grant Vercel GitHub App access, add Razorpay/Turnstile/Resend DNS later. |
| 2026-12-21 | DeepSeek Harness (Claude) | `feat/v0.2.0-boss-slice` | v0.3.0 commit (see `git log`) | `pnpm typecheck` ✅ · `pnpm lint` ✅ · `pnpm test` 69/69 ✅ · `pnpm build` ✅ · worker 5/5 ✅ · migrations 0001→0008 (incl. owner's 0007) on scratch Postgres 17 + `rpc_refresh_job` exercised (credit consume, no-credit / free / non-member errors) + rollback/re-apply ✅ · HTTP smoke (demo) ✅ | PRD v2.0/v2.1 gap audit → `docs/PRD_GAP_ANALYSIS.md`. Built `/account` (profile, resume, resume-DB consent), OTP consent bootstrap, safe login redirects, apply prefill + session email, withdraw, search filters/sort/pagination, job edit + refresh (**0008**), team page, admin billing audit + verification evidence/reject, locked/withdrawn applicant guards. Caught `consents_purpose_check` → purpose `resume_db_visibility`. **Next:** owner applies `0008` to staging; gap-analysis §9 items 2–5. |
| 2026-12-21 | Antigravity | `feat/v0.3.0-core-flows` | `dcba621` + `0009`/seed commit | Migrations `0008` + `0009` on `jsbcaszcysytakagbyyf` ✅ · `supabase/seed_demo.sql` applied (27 auth_users, 1 admin, 4 companies, 6 jobs, 25 apps, 1 invoice, 2 credits) ✅ · Security Advisor `0014_extension_in_public` cleared ✅ · v0.3.0 live on Vercel ✅ | Added passwordless confirmed `dev@viralinbound.in` admin (`profiles.role='admin'`, Kestrel Pay `owner`), `seed_demo.sql` (staging only), and `0009_move_pg_trgm_to_extensions`. **Next:** configure Supabase Auth Custom SMTP + Redirect URLs + leaked password protection; grant Vercel GitHub App access; Resend DNS, Razorpay, Turnstile, `ap-south-1` prod. |
| 2026-12-21 | Antigravity | `feat/v0.3.0-core-flows` | Password login + accounts commit | `pnpm check` (typecheck + lint + test + build) · GoTrue `signInWithPassword` smoke across all 4 staging accounts · `README.md` updated · Vercel prod redeployed | Added accessible `Email OTP` / `Password` tabs on `LoginForm.tsx` (following Modern Web Guidance), seeded 4 role accounts in staging (`seed_demo.sql`, passwords generated out-of-band and never committed), updated `README.md` with URLs, account roles, and test routes. |
| 2026-12-30 | Antigravity | `feat/v0.4.0-upgrade-and-extension` | v0.4.0 commit (see `git log`) | `pnpm check` ✅ (typecheck, lint, 74/74 tests, build) · worker unittest 6/6 + dry-run ✅ · extension `node --check` + manifest/PNG check ✅ | Shipped v0.4.0 upgrade plan (`docs/UPGRADE_PLAN_V04.md`), employer multi-Q screening create, applicant status pills/search/recruiter notes (masked on locked #21+), Admin Add ATS Source (`POST /api/admin/sources`), security hardening (HSTS+CSP, `escapeHtml`, fail-closed demo admin, `/out` expiry, `robots.txt`), geo aliases, worker sanitizer/SmartRecruiters/redirect fixes, and MV3 Chrome extension (`extension/`). **Next:** deploy preview/merge after review; staging SMTP/Razorpay/Turnstile; `0010` hardening migration. |
