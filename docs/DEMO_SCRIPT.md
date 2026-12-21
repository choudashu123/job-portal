# docs/DEMO_SCRIPT.md — 5-minute boss demo (v0.2.0)

Runs entirely in **demo mode** (no credentials needed): `pnpm install && pnpm dev` → http://localhost:3000.
To reset demo data, delete `.data/portal-store.json` (or set a fresh `JOB_PORTAL_DATA_FILE`).

## What changed since v0.1.0 (one line each, one screenshot per bullet)

1. **Employer job lifecycle:** Pause / Close / Reopen buttons replace the "Close it or use a Job Credit" dead end.
2. **Knockout screening visible:** the Applicants table shows each candidate's answers and a green or red Pass/Fail badge, with a filter.
3. **Actionable reports:** the Admin Reports queue offers Reviewing / Dismiss / Remove job + strike. Rejecting a job requires a reason.
4. **Safety polish:** flagged, rejected and draft jobs are hidden from public URLs. Account erasure has a confirmation dialog. A GSTIN must match its state. Invoice PDFs handle Unicode and long names.
5. **Engineering kit:** CI (typecheck, lint, test, build, worker tests), a working ESLint setup, and agent handoff docs (`AGENTS.md`, `docs/PLAN.md`).

## Walkthrough

### 1. Employer (≈2 min) — `/employer`
1. Point at the **Free post eligibility** card ("You already have 1 active Free job post…").
2. In **Your job posts**, the Free internship row shows **Pause** and **Close**. Click **Close**, then **Confirm close**. The status badge turns *closed*.
3. Click **Reopen**. The job returns to *pending review* (re-moderation), which shows that the trust loop is intact.
4. Open **Manage applicants** on *Senior Next.js & TypeScript Engineer*:
   - Rohan shows **Knockout pass** and Priya shows **Knockout fail**, with their answers.
   - Click the **Fail (1)** filter pill.
5. Optional: the Free internship's applicants page still shows applicants #21–#23 **locked**, with no answers or contact details in the payload.

### 2. Admin (≈2 min) — `/admin`
1. **Moderation queue:** the flagged "Work From Home Typing" job → **Preview JD (admin only)**. The **Reject** button stays disabled until you choose a reason.
2. **Reports:** the fee-scam report → **Reviewing** → **Remove job + strike** → **Confirm**. The report leaves the queue, the job becomes *rejected* with a moderation note, and the company's strike count goes up.
3. Open the reported job's public URL in a private window (Supabase mode): it now returns **404** (demo mode always views as admin).

### 3. Seeker and billing (≈1 min)
1. `/seeker` → **Request account erasure** opens a dialog that requires typing `DELETE`. Cancel it.
2. `/employer/billing` → type GSTIN `29AABCK1234F1Z5`. The state locks to Karnataka (29). Complete the demo purchase, then download the invoice PDF.

## Talking points
- Every rule is enforced **server-side** and mirrored in SQL RPCs (`0006`) for production. It is not just UI.
- Demo path tested by 53 unit tests. The SQL was verified on a scratch Postgres 17 (apply → exercise → rollback → re-apply).
- Production stays gated: staging uses eu-west-1, and prod waits for ap-south-1, a verified Resend domain, live Razorpay and Turnstile.
