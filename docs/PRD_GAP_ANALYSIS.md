# PRD Gap Analysis — v0.3.0 vs PRD v2.0 (original) & v2.1 (patched)

> Evaluated 21 Dec 2026 against `Job-Portal-PRD.md` (v2.0, 12 Dec 2026) and the repo's `PRD.md` (v2.1, 16 Dec 2026).
> Where the two conflict, **v2.1 wins** (it is the reviewed, build-ready revision; see §1).
> Legend: ✅ built · 🆕 built in v0.3.0 · 🟡 partial · ❌ missing (in MVP scope) · ⏭ deferred by v2.1 to Phase 1b/2

## 0. Verdict

The core architecture matches the PRD. That covers the Next.js App Router, Supabase with RLS everywhere, service-role RPCs for multi-row writes, an append-only credit ledger, GST invoicing, a Python import worker and DPDP consent records. It is sound and production-shaped.

Before v0.3.0, the **account layer was the main hole**. Seekers could sign in but had no profile, no resume management and no way to correct their data. OTP sign-ins skipped the DPDP consent record. The apply form trusted a client-typed email. Employers could post but could not edit or refresh. v0.3.0 closes those gaps (🆕 rows below). The remaining MVP gaps are mostly **notifications, admin money operations (refunds, manual grants), and production hardening** (rate limits, CSP, webhook failure events). They are ranked in §9.

## 1. PRD v2.0 ↔ v2.1 conflicts (decided in favour of v2.1)

| Topic | v2.0 (original) | v2.1 (implemented) | Why |
| --- | --- | --- | --- |
| Free visible applicants | 25 | **20** (single config value) | Internshala parity; one source of truth |
| Company verification | "any 2 of" (incl. CIN, LinkedIn) | **≥1 proof-of-control** (work-email OTP, DNS TXT/meta, GST OTP/penny drop); CIN/LinkedIn are supporting only | Public identifiers are copyable, so they are a security hole |
| Same-domain team join | auto-join | **pending request + owner/admin approval** | Prevents takeover via a same-domain email |
| Subscriptions (Growth/Pro) | MVP | **Phase 1b** (MVP = Free + credit packs via Orders) | Smaller MVP; RBI e-mandate complexity |
| Screening questions | Phase 3 | **MVP** (knockout) | Employers' #1 complaint is poor-fit volume |
| Scam auto-takedown | report button | 1 report alerts only; ≥3 reports auto-pause (unique verified reporters = todo) | Anti-griefing |
| Sign-up methods | email OTP / Google / **phone OTP** | email OTP + Google (phone deferred) | TRAI DLT SMS cost |

## 2. Accounts, auth & identity

| PRD requirement | Status | Notes / where |
| --- | --- | --- |
| Email OTP + magic link sign-in | ✅ | `LoginForm.tsx`, Supabase Auth |
| Google OAuth | ✅ | Needs provider enabled in Supabase dashboard |
| Phone OTP | ⏭ | v2.1 decision (DLT cost) |
| 18+ gate | 🟡 | Attestation checkbox, no DOB check (adequate for MVP; revisit before DPDP May 2027) |
| Consent at sign-up (`account_core`) | 🆕 | Was recorded only on the OAuth/magic-link callback. The OTP path now calls `/api/account/bootstrap` |
| Role model (seeker / employer / admin) | ✅ | `profiles.role` defaults to seeker; employer = `company_members`; admin = `profiles.role='admin'` or `ADMIN_EMAILS`; never `user_metadata` |
| **Account page: profile (name, phone, city)** | 🆕 | `/account`, `PATCH /api/account/profile` |
| **Seeker profile: headline, experience, skills, notice, CTC, degree, preferred cities** | 🆕 | Stored in `seeker_profiles`, with validation in `src/lib/account.ts` |
| **Resume upload / replace / remove / view (private bucket)** | 🆕 | Upload goes to `resumes/<uid>/<uuid>` under storage RLS, the server verifies the object exists, opening uses a 60-second signed URL, and old files are deleted unless an application still references them |
| **Resume-DB visibility opt-in with DPDP consent log** | 🆕 | `resume_db_visibility` consent granted/withdrawn; the DB search itself is ⏭ 1b |
| DPDP correction right | 🆕 | Via `/account` |
| DPDP access (export) / erasure | ✅ | `/api/seeker/dpdp/*` with confirmation dialog |
| Sign out | ✅ | Header + `/account` |
| Post-login open-redirect protection | 🆕 | `safeRedirectPath` blocks `//x` and `/\x` |
| Auth callback error handling | 🆕 | An expired link returns to `/login` with a message |
| Inactive-account deletion (3 yrs) | ❌ | Cron + notice email needed before May 2027 |

## 3. Job seeker flows (PRD v2.0 §7.1, v2.1 §5 Phase 1a)

| Requirement | Status | Notes |
| --- | --- | --- |
| Search: full-text | ✅ | `search_tsv` websearch in Supabase |
| Typo tolerance (`pg_trgm`) | ❌ | Extension installed, not used in the query |
| Filters: city, work mode, type, posted date, source | ✅ | |
| **Filters: experience, min salary** | 🆕 | `searchLiveJobs` |
| Filter: company | ❌ | Company pages exist at `/companies/[slug]` |
| **Sort (newest / salary) + pagination** | 🆕 | 20 per page with an exact count |
| Ranking = relevance × freshness × featured × verified | 🟡 | Featured, then newest |
| Job page: source badge, "posted X days ago", verified method, salary/bond transparency | ✅ | |
| Non-public jobs hidden; JSON-LD only for native live jobs, escaped | ✅ | v0.2.0 |
| Native apply + knockout screening + JD snapshot | ✅ | |
| **Apply prefilled from profile; reuses saved resume** | 🆕 | |
| **Apply uses the verified account email (not client-typed)** | 🆕 | Prevents mail to arbitrary addresses |
| Server-side validation of required screening answers + stored `knockout_passed` | ❌ | Scoring is computed on read; enforce on apply in 0009 |
| External apply via `/out/[id]` with click logging | ✅ | |
| Interstitial + "Did you apply?" → tracker "Applied externally" | ❌ | v2.0 §7.1 step 3; needs a small table |
| Saved jobs | ✅ | Demo store shares `savedJobIds` across seekers (demo-only quirk) |
| Application tracker with status | ✅ | |
| **Withdraw application** | 🆕 | Seeker-only; employers can't change withdrawn applications |
| Daily/weekly alerts + one-click unsubscribe | ✅ | Cron `/api/cron/alerts` |
| Status-change emails (shortlisted/interview/offer/hired/rejected) | ✅ | "Viewed" and "job closed" emails ❌ |
| In-app notifications | ❌ | `notifications` table exists, unused |
| Report job | ✅ | |

## 4. Employer flows (PRD v2.0 §7.2)

| Requirement | Status | Notes |
| --- | --- | --- |
| Sign up (work email; free-email flagged) | 🟡 | Same login; free email raises the job risk score instead of flagging the account |
| Create company / pending join requests / approval | ✅ | |
| **Team page (members, roles, pending requests)** | 🆕 | `/employer/team`; remove member / change role ❌; seat limits ⏭ 1b |
| Proof-of-control verification submit (DNS TXT / meta / work email) | ✅ | Automated DNS/meta checker ❌ (admin confirms manually) |
| Free first post (rolling 30d, 1 active, 15d, 1 city, 20 visible, masked) | ✅ | |
| Moderation + auto-approve low-risk verified repeat employers | ✅ | |
| Credit packs via Razorpay Orders + webhook → ledger + GST invoice | ✅ | Needs Razorpay keys (demo checkout otherwise) |
| GSTIN ↔ state match; GSTIN → legal-name autofill | ✅ / ❌ | Autofill needs a paid GSP API |
| Post job | ✅ | Form supports 1 screening question; edit supports up to 5 🆕 |
| **Edit job (minor edits stay live; title/location → re-review; risk re-scored)** | 🆕 | `/employer/jobs/[id]/edit`, `PUT /api/employer/jobs/[id]` |
| Pause / close / reopen | ✅ | v0.2.0 |
| **Refresh (1 credit, +30 days, to top)** | 🆕 | `rpc_refresh_job` (**migration 0008**) |
| Upgrade Free job (1 credit) | ✅ | |
| Applicant pipeline, knockout badges, pass/fail filter | ✅ | |
| **Employers can't mutate locked (#21+) Free-tier applicants** | 🆕 | Closed a masking bypass |
| Status filter pills, recruiter notes, reject templates | ❌ | `applications.employer_notes` column exists |
| CSV export, featured/urgent add-ons, claim-your-company | ⏭ | Phase 1b |
| Billing page: credits, ledger, invoices | ✅ | |
| Emails: new applicant, job expiring (3d/1d), credits expiring, job rejected with reason | ❌ | Only seeker status emails exist |

## 5. Admin (PRD v2.0 §7.3)

| Requirement | Status | Notes |
| --- | --- | --- |
| Risk-sorted moderation queue, reject with reason, JD preview | ✅ | v0.2.0 |
| "Request changes" action | ❌ | |
| **Verification queue with submitted evidence + Reject** | 🆕 | Verify is disabled unless a proof-of-control method was submitted |
| Reports queue: reviewing / dismiss / remove + strike; 3 strikes → suspended | ✅ | |
| Import manager: list, health, last-run counts, pause | ✅ | Add/test source ❌ |
| **Billing & ledger audit (invoices, CGST/SGST vs IGST, balances)** | 🆕 | Admin → "Billing & Ledger" tab |
| Refunds + credit notes; manual credit grants (ledger `admin_grant`) | ❌ | Tables exist (`credit_notes`) |
| Plans & prices editor (versioned) | ❌ | `plan_versions` exist; seed-only for now |

## 6. Payments & billing architecture (PRD §9)

| Requirement | Status |
| --- | --- |
| Ledger is the truth; balances = sums; FIFO earliest-expiry consumption | ✅ (`consume_credits_tx`, `credit_allocations`) |
| Webhook-driven, HMAC-verified, idempotent (`webhook_events`) | ✅ |
| `payment.failed` / `refund.processed` handling; reprocess failed rows | ❌ |
| Daily Razorpay reconciliation cron | ❌ |
| GST invoice ≤16-char FY series, CGST/SGST vs IGST, PDF | ✅ |
| Subscriptions (Growth/Pro), UPI Autopay, pre-debit notices | ⏭ 1b |

## 7. Import engine (PRD §10–11)

The adapters (Greenhouse, Lever, Ashby, Workable, SmartRecruiters, Keka, schema.org), India filter, PII cleaner, dedupe, 2-miss expiry and SSRF guard are all ✅ in `worker/`. Known bugs are tracked in PLAN Phase 4 (SmartRecruiters apply URL, regex sanitizer, alias gaps, redirect cap). The seed list of 500–1,000 real India boards is ❌ and is the real cold-start work.

## 8. Trust, security & compliance

| Requirement | Status |
| --- | --- |
| RLS on every table; privileged writes via service-role RPCs; no `user_metadata` trust | ✅ (+0007 grants) |
| Turnstile on auth/apply/report | ✅ when keys are set |
| Rate limits on apply/report/search/alerts | ❌ (Upstash already wired) |
| CSP + HSTS headers | ❌ |
| `escapeHtml` in all email templates | ❌ |
| Seeker contact hidden until apply; employer reply-rate shown | ✅ / 🟡 (fields exist, not computed) |
| Terms, privacy, grievance officer pages | ✅ |
| `audit_log` (≥1 yr) | ✅ |

## 9. Recommended next builds (ranked by user impact × risk)

1. **Apply 0008 to staging Supabase**, then smoke-test the v0.3.0 flows live (account, resume upload, withdraw, edit, refresh).
2. **Notifications v1:** employer "new applicant" digest, "job expiring in 3d/1d", "job rejected with reason", seeker "viewed". Write to `notifications` for an in-app bell.
3. **Apply hardening (0009):** validate required screening answers server-side, persist `knockout_passed`, use an atomic `rpc_apply_to_job_tx`, and auto-pause only on ≥3 unique verified reporters.
4. **Admin money ops:** refund + GST credit note, manual credit grant (ledger `admin_grant` with reason), webhook `payment.failed` / `refund.processed`.
5. **Production hardening:** Upstash rate limits, CSP/HSTS, `escapeHtml` in emails, Razorpay reconciliation cron.
6. **External apply tracking** ("Did you apply?" → tracker) and **applicant notes/status filters**.
7. **Seed list** of real India ATS boards + worker Phase 4 fixes, which drive the 20k-jobs goal.
8. Phase 1b: subscriptions, featured/urgent, seats, CSV, resume DB search, claim-your-company.
