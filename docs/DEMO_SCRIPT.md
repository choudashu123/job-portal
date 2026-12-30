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

---

## v0.3.0 additions (≈2 min) — core account & portal flows

1. **Account:** open `/account` (header → *Account*). Profile completeness is 86% with "Add: Resume". Upload a resume (demo mode records only the file name), tick **Resume Database** opt-in, then click Save. On `/seeker` → Privacy you'll see `resume_db_visibility` granted; untick and save again to see it withdrawn.
2. **Apply prefill:** open *Senior Next.js & TypeScript Engineer*. The apply form is prefilled from the profile ("Prefilled from your profile · Edit profile").
3. **Withdraw:** on `/seeker`, click **Withdraw** then **Confirm withdraw** on the internship application. On the employer's applicants page it shows *Withdrawn by candidate*, and the API refuses any further status change.
4. **Search:** on `/jobs`, set *Min salary ₹10 LPA+* and *Sort: Salary high → low*. The results narrow and pagination appears when there are more than 20 results.
5. **Employer edit & refresh:** on `/employer`, click **Edit** on the paid job. Change the salary and it stays live; change the title and it says "back in moderation review". **Refresh (1 credit)** moves a paid job to the top with 30 more days, and the credits card drops by 1. Free posts can't be refreshed; they must be upgraded instead.
6. **Team:** `/employer/team` lists members with roles, plus pending join requests (owner/admin approval).
7. **Admin:** the *Verification* queue shows submitted evidence. QuickHire's LinkedIn-only submission can't be verified (the button is disabled), but **Reject** works. The **Billing & Ledger** tab shows invoices with the CGST/SGST/IGST split, the credit ledger and per-company balances.

---

## v0.4.0 additions (≈2 min) — pipeline notes, ATS ops & QuickFill extension

1. **Multi-question job post:** open `/employer/jobs/new`. Add a second screening question, set experience min/max, notice period, category, and optional bond details.
2. **Pipeline filters & recruiter notes:** open **Manage applicants** on a role. Filter by status pills (`Applied`, `Shortlisted`, etc.), search candidates, and save an internal recruiter note (locked #21+ Free-tier applicants stay strictly blocked).
3. **Admin Add ATS Source:** open `/admin` → **ATS Sources**. Add a Greenhouse/Lever/Ashby token or HTTPS Keka/schema.org feed URL — SSRF/HTTPS checks and duplicate blocking run server-side.
4. **Chrome Extension (`extension/`):** load `extension/` unpacked in `chrome://extensions`:
   - **Apply Fill:** save your profile (or click **Sync Profile** while logged in) and click **Auto-Fill This Application** on `/jobs/[slug]` or any public ATS form.
   - **Job Fill:** click a preset or paste raw JD text → **Parse JD** → **Fill Job Post Form** on `/employer/jobs/new`.
   - **Clip Job:** click **Clip Active Job Page** on any job listing to save `schema.org/JobPosting` metadata locally and export JSON.
