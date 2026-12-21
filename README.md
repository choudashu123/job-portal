# India Job Portal (PRD v2.1 + Phase 1a Implementation)

Clean, solo-operator-ready build matching the patched [PRD.md](./PRD.md) (`v2.1`). Current release: **v0.3.0**.

> **Agents / contributors start here:** [`AGENTS.md`](./AGENTS.md) (rules, commands, architecture, Definition of Done) →
> [`docs/PLAN.md`](./docs/PLAN.md) (live plan + handoff log) → [`docs/SERVICES_AND_ENV.md`](./docs/SERVICES_AND_ENV.md)
> (service wiring, no secrets) → [`docs/DEMO_SCRIPT.md`](./docs/DEMO_SCRIPT.md) (5-minute demo) →
> [`docs/PRD_GAP_ANALYSIS.md`](./docs/PRD_GAP_ANALYSIS.md) (PRD requirement-by-requirement status). Original spec: [`docs/PRD-v2.0-original.md`](./docs/PRD-v2.0-original.md); build spec: [`PRD.md`](./PRD.md) (v2.1).

## What's Inside

- **`PRD.md`** — Patched v2.1 specification fixing all v2.0 blockers (configurable GST state/owner, proof-of-control verification, pending team join requests, multi-bucket ledger `grant_id` FK, versioned entitlements, DPDP Rule 6/7, NFRs, unit economics, GTM, Phase 1a/1b split).
- **`supabase/migrations/` & `supabase/rollbacks/`** — 8 paired Postgres migrations (`0001`–`0008`) + exact `.down.sql` rollbacks (RLS enabled on every `public` table, `private` schema `SECURITY DEFINER` helpers, multi-bucket FIFO `consume_credits_tx`, atomic `<=16`-char GST FY invoice series, `UNIQUE(job_id, seeker_id)` + `jd_snapshot`, `FOR UPDATE` locks).
- **`src/`** — Next.js 15 App Router + TypeScript + Tailwind v4 web app with:
  - Seeker discovery, filters, city alias normalization, safe `/out/[jobId]` attribution redirect, `JobPosting` JSON-LD **only** for native employer-posted jobs (`noindex, follow` on external ATS listings), native apply with knockout screening Qs + JD snapshot, scam reporting (`<dialog closedby="any">`), daily alerts, DPDP data export/erasure.
  - Employer dashboard, proof-of-control verification, pending team join requests, job posting with automated fake-job risk score, applicant pipeline with **server-side** Free-tier masking (first **20** visible, contacts stripped from JSON), Razorpay Orders checkout (Phase 1a credit packs: ₹499 / ₹1,299 / ₹3,999 + 18% GST), GST PDF invoices (`pdf-lib`), Phase 1b preview.
  - Accounts: `/account` profile + seeker profile + private resume management + DPDP resume-DB opt-in; apply prefilled from profile; seekers can withdraw applications; search filters for experience/salary with sort + pagination.
  - Employer job lifecycle (Edit with re-review rules, Refresh for 1 credit, Pause / Close / Reopen with server-enforced transitions), team page and applicant knockout Pass/Fail badges with screening answers.
  - Solo-operator Admin console (risk-sorted moderation queue with required reject reasons + JD preview, actionable scam reports — Reviewing / Dismiss / Remove job + strike, proof-of-control guardrail test, ATS import source toggles).
- **`worker/`** — Standalone Python VPS ATS import engine (Greenhouse, Lever, Ashby, Workable, SmartRecruiters, Keka, `schema.org/JobPosting`, SSRF DNS/IP blocker, strict India filter rejecting Indiana/Pakistan, DPDP PII cleaner, dedupe precedence, Recruitee unauthenticated disabled ahead of 10 Feb 2027 deadline).

## Quick Start (Local Preview Mode)

```bash
pnpm install
pnpm check        # typecheck + lint + test + build (same as CI)
pnpm dev
```

| Script | Purpose |
| --- | --- |
| `pnpm dev` / `pnpm build` / `pnpm start` | Next.js dev / production build / serve |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm lint` | ESLint 9 flat config (`next/core-web-vitals`, `next/typescript`) |
| `pnpm test` | Vitest unit + local-flow tests |
| `pnpm check` | All of the above (CI gate: `.github/workflows/ci.yml`, plus worker unittest) |

Without Supabase/Razorpay env vars, the app runs in **clearly labeled local preview mode** with seeded demo jobs (including 23 applicants on the Free internship post so you can verify #21–#23 locking and contact masking immediately).

## Connect Supabase & Razorpay

1. Copy `.env.example` to `.env.local` and set your legal entity, `BILLING_STATE_CODE` (`10` Bihar, `29` Karnataka, etc.), Supabase keys (`ap-south-1` Mumbai), Razorpay keys, Resend keys (split `mail.` vs `alerts.` subdomains), and `ADMIN_EMAILS`.
2. Apply migrations in order (`0001` → `0008`) via Supabase CLI or SQL Editor (**never apply to production without explicit review/backup**). Each has an exact rollback in `supabase/rollbacks/`. Full runbook: [`docs/SERVICES_AND_ENV.md`](./docs/SERVICES_AND_ENV.md).
3. Run the Python import worker tests and dry-run:

```bash
cd worker
python3 -m unittest discover -s tests -v
python3 -m importer.cli --seed seeds/sample_sources.json --dry-run
```

## Multi-agent workflow

- Branch from `staging` as `feat/<topic>` or `agent/<tool>-<topic>`; open a PR → CI must pass → owner promotes `staging` → `main`.
- Never force-push `main`; never apply SQL to production Supabase without explicit owner confirmation.
- Before handing off, update the checklist and **Handoff Log** in [`docs/PLAN.md`](./docs/PLAN.md).
