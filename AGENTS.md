# AGENTS.md — India Job Portal

Universal entrypoint for any coding agent or IDE assistant (Claude Code, Codex, Cursor, Copilot, Gemini CLI,
Antigravity, opencode, …). Read this file first, then [`docs/PLAN.md`](docs/PLAN.md) (live plan + handoff log)
and [`docs/SERVICES_AND_ENV.md`](docs/SERVICES_AND_ENV.md) (service wiring). The product spec is [`PRD.md`](PRD.md) (v2.1).

## Product in one paragraph

A trust-first Indian job portal for tech startups. Seekers browse native employer posts plus jobs imported from
public ATS boards (Greenhouse, Lever, Ashby, SmartRecruiters, Keka, schema.org), apply with knockout
screening questions and a frozen JD snapshot, and keep DPDP Act 2023 rights (export and erasure). Employers prove
company control, post Free jobs (1 city, 15 days, 20 visible applicants, contacts masked) or paid Job Credits
(Razorpay, 18% GST invoices), and manage an applicant pipeline. A solo admin runs a risk-sorted moderation queue,
company verification, scam reports and ATS sources.

## Tech stack

- Next.js 15 App Router, React 19, TypeScript (strict), Tailwind v4, Zod
- Supabase (Postgres + Auth + Storage), with RLS on every `public` table. Privileged writes go through `service_role` RPCs.
- Razorpay Orders + webhooks; Resend email; Cloudflare Turnstile; Vercel hosting (+ Upstash KV for demo persistence)
- `worker/`: Python 3.11+ ATS import worker (VPS cron), using the stdlib plus optional `psycopg`

## Commands (run from repo root)

| Purpose | Command |
| --- | --- |
| Install | `pnpm install --frozen-lockfile` |
| Dev server (demo mode without env) | `pnpm dev` |
| Typecheck | `pnpm typecheck` |
| Lint (ESLint 9 flat config, `next/core-web-vitals` + `next/typescript`) | `pnpm lint` |
| Unit tests (Vitest) | `pnpm test` |
| Production build | `pnpm build` |
| Everything CI runs (web) | `pnpm check` |
| Worker tests | `cd worker && python3 -m unittest discover -s tests -v` |
| Worker dry run | `cd worker && python3 -m importer.cli --seed seeds/sample_sources.json --dry-run` |

## Architecture map

```
src/app/                 App Router pages + route handlers (src/app/api/**/route.ts)
src/components/          Client/server UI components (*Client.tsx = interactive)
src/lib/repository.ts    Data facade: demo/local store implementation  ─┐ must stay in
src/lib/supabase-repo.ts Production implementation (Supabase + RPCs)   ─┘ feature parity
src/lib/local-store.ts   Demo persistence (.data JSON file or Upstash KV CAS loop)
src/lib/demo-data.ts     Seed data for demo mode (23 applicants on Free job-2, flagged scam job, etc.)
src/lib/job-lifecycle.ts Employer pause/close/reopen rules (mirrored in SQL rpc_update_employer_job_status)
src/lib/job-visibility.ts Who may view /jobs/[slug]; indexability; safe JSON-LD serializer
src/lib/screening.ts     Knockout scoring of screening answers
src/lib/account.ts       Account/profile validation, resume-path rules, DPDP consent purposes
src/lib/job-edit.ts      Employer edit (re-review) + refresh rules (mirrored in SQL rpc_refresh_job)
src/lib/redirect.ts      Client-safe post-login redirect guard
docs/PRD_GAP_ANALYSIS.md Requirement-by-requirement status vs PRD v2.0 (docs/PRD-v2.0-original.md) and v2.1 (PRD.md)
src/lib/masking.ts       Server-side Free-tier applicant masking (never CSS blur)
src/lib/gst.ts, invoice-pdf.ts, pricing.ts  Billing math, GST invoice PDFs, credit packs, Free eligibility
supabase/migrations/     000N_*.sql, always paired with supabase/rollbacks/000N_*.down.sql
worker/                  Python ATS importer (adapters, SSRF guard, India filter, cleaner, dedupe, db)
```

**Mode switch:** `isSupabaseConfigured()` (in `src/lib/config.ts`) selects production (Supabase) or demo mode.
In demo mode `getSessionContext()` returns a demo admin user, so every role is clickable for demos.

## Non-negotiable invariants (do not break; flag in PR if you must change)

1. **RLS everywhere.** Every `public` table has RLS enabled. Clients never write privileged columns. Server routes
   use the service-role client only after their own auth check, and multi-row mutations go through `rpc_*` functions
   that are granted to `service_role` only.
2. **Never trust `user_metadata`** for roles. Admin = `profiles.role = 'admin'` or `ADMIN_EMAILS`.
3. **Free tier = 20 visible applicants** (`APP_CONFIG.freeTier.visibleApplicants`). Contacts and resumes are
   *omitted from JSON* on Free posts. Locked applicants (#21+) expose no PII or screening answers.
4. **Proof-of-control verification:** CIN, GSTIN string, Udyam or LinkedIn alone can never verify a company.
   At least one of `work_email_domain | dns_txt | meta_tag | gst_otp | penny_drop` is required.
5. **GST:** invoice numbers are `<= 16` chars (`formatGstDocNumber`). CGST+SGST is used intra-state and IGST
   inter-state. A buyer GSTIN's first 2 digits must equal the place-of-supply state (`gstinMatchesState`).
   PDF text must pass through `toWinAnsiSafe`.
6. **No scraping** of LinkedIn, Naukri, Indeed or any board without a public feed or API. Imports come only from public ATS
   endpoints and schema.org JobPosting, honour robots.txt and pass the SSRF guard (`worker/importer/ssrf.py`, `src/lib/url-safety.ts`).
7. **Public job pages:** only `live`, `closed` and `expired` jobs are public. `draft/pending_review/flagged/rejected/paused`
   return 404 unless the viewer is a company member or an admin. JSON-LD is emitted only for live, unexpired native jobs
   and must use `serializeJsonLd`.
8. **Employers can never set an application to `withdrawn`** (seeker-only).
9. **Secrets never enter git, chat, docs or logs.** Use `.env.local` and dashboards only (see SERVICES_AND_ENV.md).
10. **DB changes ship as pairs:** `supabase/migrations/000N_name.sql` plus `supabase/rollbacks/000N_name.down.sql`.
    Never apply SQL to the production Supabase project without explicit owner confirmation.

## Branch and promotion workflow

```
feat/* | agent/*  ──PR + CI──▶  staging (Vercel Preview + staging Supabase eu-west-1 + Razorpay test)
                                    │ owner approval + smoke test (docs/DEMO_SCRIPT.md)
                                    ▼
                                  main (Vercel Production + ap-south-1 Supabase + live Razorpay)
```

- Work on `feat/<topic>` or `agent/<tool>-<topic>`. Never force-push `main` or `staging`.
- Do not push to a remote unless the owner has confirmed the target repository (see docs/PLAN.md "Open decisions").

## Definition of Done (every change)

- [ ] `pnpm typecheck && pnpm lint && pnpm test && pnpm build` pass locally. Worker tests pass if `worker/` changed.
- [ ] New behaviour has unit tests. Demo (repository.ts) and production (supabase-repo.ts + SQL) paths stay in parity.
- [ ] SQL changes include a rollback, and you have tested them on a scratch Postgres where possible.
- [ ] Docs updated: `docs/PLAN.md` checklist plus a **Handoff Log** row (date, agent/tool, branch, commit, checks, next step).
- [ ] No secrets, no scraped sources, Free cap still 20, invoice numbers still <= 16 chars.
