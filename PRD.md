# PRD: India Job Portal (working name "JobPortal" — configurable via `NEXT_PUBLIC_APP_NAME`)

Version 2.1 (Patched & Build-Ready) · 16 Dec 2026 (IST) · Owner: Configurable (`APP_OWNER_NAME` / solo-operator execution)

> **Change log (v2.0 → v2.1)**
> - **Fixed entity/GST state hardcoding:** Removed hardcoded `Kevin Singh` / `Karnataka` assumptions; seller legal name, GSTIN, state code (`BILLING_STATE_CODE`, e.g., `10` Bihar / `29` Karnataka), and brand name are now environment-driven (`src/lib/config.ts`).
> - **Fixed solo-operator scope:** Replaced "team" moderation assumptions with automation-first gating (auto-approve low-risk jobs from proof-of-control verified companies; manual review only for first posts, free-email signups, high risk scores, and reports).
> - **Fixed company verification security hole:** Publicly copyable identifiers (CIN, GSTIN string alone, LinkedIn URL) can no longer verify a company on their own. Proof-of-control is mandatory (work-email domain OTP, DNS TXT/meta tag, or GST OTP / penny-drop).
> - **Fixed team auto-join flaw:** Work-email domain match now creates a **pending join request** requiring existing `owner`/`admin` approval.
> - **Fixed credit ledger SQL bug:** Added `grant_id` FK and `credit_allocations` join table so splitting one consumption across multiple earliest-expiring buckets never violates the `UNIQUE` constraint.
> - **Fixed entitlement drift:** Replaced mutable `plan_entitlements(plan_id)` with versioned `plan_versions` + `subscriptions.entitlements_snapshot` captured at purchase/renewal.
> - **Aligned pricing with MVP deliverables:** Phase 1a launches Free + Pay-per-Job Credit Packs (`₹499` / `₹1,299` / `₹3,999`) via Razorpay Orders only. Phase 1b adds Growth (`₹2,999/mo`) and Pro (`₹7,999/mo`) Subscriptions once featured slots, seats, and DB unlocks ship.
> - **Resolved internal contradictions:** Single source of truth for Free visible applicants (`20`, stored in DB/config), basic knockout screening Qs moved into MVP, default expiry aligned to `30 days`, Free post enforced by `rolling 30-day cooldown + max 1 active`, MRR math corrected, slogan softened to match actual enforcement.
> - **Added missing compliance/security specs:** DPDP Rules 2025 Rule 6 (1-year logs) & Rule 7 (72-hour detailed DPBI report), Nov 2026 Consent Manager phase tense updated, SSRF protections, XSS dual-layer sanitization, TRAI DLT note (email OTP + Google OAuth first), GSTIN lookup API cost, split sending subdomains (`mail.` vs `alerts.`), Recruitee Feb 2027 deadline action (excluded unauthenticated adapter from MVP), Zoho Recruit endpoint placeholder flagged, standalone Python VPS worker instead of serverless fan-out.
> - **Added missing sections:** Unit economics & monthly burn estimate, GTM/distribution channels, NFRs (performance, availability, backups), realistic Phase 1a/1b timeline (14 weeks total).

---

## 1. Summary

A job portal for India where:
- **Job seekers never pay.** Browse, search, apply, track applications, save jobs, set alerts, and manage DPDP consent/data rights for free.
- **Jobs come from two sources:**
  1. **Direct employer postings** paid via credit packs (Phase 1a) or monthly/annual plans (Phase 1b).
  2. **Daily imports** from legal public ATS feeds (Greenhouse, Lever, Ashby, Workable, SmartRecruiters, Keka) and `schema.org/JobPosting` careers pages. Imported jobs redirect via `/out/[jobId]` to apply on the employer's site. **Never scrape LinkedIn, Naukri, Internshala, Apna, or Foundit.**
- **Positioning:** "Real jobs from verified employers and official company career pages. Seekers never pay. Status-tracked applications with published employer response rates."
- **Pricing (all +18% GST):**
  - **Phase 1a (Launch):** 1 Free post per rolling 30 days (max 1 active, 15 days live, 1 city, first **20** applicants visible, contacts masked), then Job Credits: **₹499** (1), **₹1,299** (3, ₹433/job), **₹3,999** (10, ₹400/job).
  - **Phase 1b (Growth/Pro Subscriptions):** Growth **₹2,999/mo** (or ₹29,990/yr one-time) and Pro **₹7,999/mo** (or ₹79,990/yr one-time), plus Featured/Urgent/Extra-location add-ons and Resume DB unlocks.
- **Payments:** Razorpay Orders (Phase 1a) + Subscriptions (Phase 1b) with HMAC-verified idempotent webhooks, daily reconciliation cron, and GST-compliant tax invoice PDFs (`≤16`-char FY serial series).
- **Entity & Niche Configuration:** Brand (`NEXT_PUBLIC_APP_NAME`), seller GST state (`BILLING_STATE_CODE`), seller legal details, SAC code (default `998599`, confirm with CA), and target niche (`JOB_PORTAL_NICHE`, default `tech-startups`) are env-configured so the platform can launch cleanly for tech/startups first without rewriting core logic.

---

## 2. Goals, Non-Goals & Resolved Decisions

**Phase 1a + 1b Goals (first 6 months post-launch)**
- Ship working Phase 1a MVP in **4–6 weeks** (solo developer): imported ATS jobs, city/role SEO pages, seeker alerts, verified employer posting, Free + Credit Packs via Razorpay Orders, GST PDF invoices, automated risk-scoring + admin queue.
- **20,000+ live, fresh (≤30 days old)** India jobs from ATS imports.
- **100 verified employers**, **55–75 paying employers** (blended ARPU ₹1,000–₹1,400/mo → **₹75,000/mo gross revenue** target; note: realistic early MRR with 25 payers is **₹25,000–₹35,000/mo**).
- **Zero unreviewed high-risk/unverified jobs** reaching seekers (`<0.1%` confirmed fake-job rate overall).

**Non-Goals for MVP**
- Native mobile apps (responsive web first, PWA later).
- Phone SMS OTP in Phase 1a (requires TRAI DLT registration + per-SMS cost; use Email OTP + Google OAuth first).
- AI/video interviews, assessments, payroll, background checks.
- Paid seeker plans or resume-writing upsells (permanently banned by product promise).
- Resume Database (Resdex-style) in Phase 1a (ships in Phase 1b/2 with explicit DPDP opt-in).
- Unauthenticated Recruitee adapter (token auth mandatory **10 Feb 2027**).

**Locked Default Decisions (replacing v2.0 Open Questions)**
1. **Niche first:** Tech/startups & MNC India engineering/product roles (`JOB_PORTAL_NICHE=tech-startups`), matching Greenhouse/Lever/Ashby/SmartRecruiters/Keka density.
2. **Pricing:** Phase 1a launches Free + ₹499 / ₹1,299 / ₹3,999 packs (+18% GST). Subscriptions unlock in Phase 1b with bundled Featured + DB perks.
3. **Internships:** Allowed if paid with minimum stipend disclosed (`stipend_monthly` type, no unpaid/fee-charging listings).
4. **Agencies/consultants:** Allowed only with named client + written consent upload; flagged for manual review.
5. **Geography:** India primary (`currency = INR`); optional `remote_india_eligible` flag supports global remote roles open to Indian residents (currency column on `jobs`).
6. **Aggregator filler:** Disabled at launch; direct employer + ATS + `schema.org` only to preserve trust and SEO quality.

---

## 3. Personas

| Persona | Profile | Goal | Pain Today |
|---|---|---|---|
| **Job Seeker** | Fresher–8 yrs, tier 1–3 India, mobile-first on 4G | Real fresh jobs, quick apply, tracked status, zero spam | Fee scams, expired jobs, ghosting, useless paid seeker plans |
| **Employer / Recruiter** | Startup founder, SMB HR, verified agency | Relevant applicants fast at predictable low cost | Naukri cost & noise, poor-fit spam (750 apps / 10 qualified), opaque fees |
| **Solo Operator (Admin)** | Single founder running moderation, imports, billing | Zero-incident trust with <1 hr/day manual ops | Manual review of every post does not scale past ~50 employers |

---

## 4. Competitive Pricing & Complaint Research Summary

### 4.1 Market Benchmarks (ex-GST, verified Dec 2026)
- **Naukri:** Free (7d, 50 applies, masked contacts), Standard ₹400 (15d), Classified ₹850 (30d), Hot Vacancy ₹1,650 (30d), SMB bundles ₹3,500–₹6,000 (2–5 jobs + CV views).
- **Internshala:** Free (1/mo, 30d, first **20** apps visible), Single Premium ₹2,999, Unlimited ₹11,999/mo to ₹89,999/yr.
- **Apna:** Packs ₹1,949 (3), ₹3,649 (6), ₹7,099 (13), Unlimited single-city ₹2,499/mo.
- **Wellfound / Cutshort:** Free startup tier (Wellfound) to ₹30,000/mo flat (Cutshort Freedom).

### 4.2 Core User Complaints Driving Product Requirements
- **Fee scams / impersonation (Naukri, Internshala, Apna):** Fake HR asking ₹500–₹2,500 "refundable" test/laptop/training fees → **Mandates proof-of-control verification + money-keyword auto-hold + public scam-report page.**
- **Paid seeker plans seen as predatory (Naukri Fast Forward, Foundit):** Expired scraped links behind paywalls → **Seeker side permanently free.**
- **Spam calls & ghosting:** Unmasked phone numbers + zero reply → **Seeker contacts hidden server-side until apply (and masked on Free employer plan); auto-mark `Viewed`; publish company reply rate & median response time.**
- **Poor-fit application flood (employers):** 750 apps / 10 qualified → **3–5 knockout screening questions included in MVP.**
- **Stale listings:** Seekers ignore posts >30 days old → **30-day default expiry, 2-miss auto-expiry, "Posted X days ago", dead-link checks.**

---

## 5. Scope & Phased Roadmap (Solo-Developer Realistic: 14 Weeks)

### Phase 0 — Setup (Weeks 1–2)
- Finalize domain, brand (`NEXT_PUBLIC_APP_NAME`), business entity + GSTIN (`BILLING_STATE_CODE`), CA review of SAC (`998599` vs `998365`/`998439`) and Terms/Privacy/Grievance Officer.
- Razorpay KYC, Supabase project (Mumbai `ap-south-1`), Vercel project, tiny VPS for Python import worker, split email subdomains (`mail.` transactional, `alerts.` bulk digests, SPF/DKIM/DMARC).
- Seed initial 500–1,000 India-verified ATS boards (Greenhouse, Lever, Ashby, Workable, SmartRecruiters, Keka).

### Phase 1a — Launch MVP (Weeks 3–8, 6 weeks build)
- **Seeker:** Email OTP + Google OAuth sign-up, profile (skills, notice period, optional CTC, resume PDF private bucket), FTS + trigram search & filters, job detail with source badge + freshness + bond/salary transparency, native apply with **knockout screening Qs** + JD snapshot, safe `/out/[jobId]` external redirect + click logging, saved jobs, application tracker, daily job alerts (`alerts.` subdomain + RFC 8058 unsubscribe), scam reporting, DPDP export & erasure/anonymization.
- **Employer:** Sign-up, company profile, **proof-of-control verification**, **pending team join requests** (owner/admin approval required), Free post (rolling 30d, max 1 active, 15d live, 1 city, first **20** apps visible, contacts stripped server-side), Razorpay Orders checkout for **1 / 3 / 10 Credit Packs**, multi-city credit rule, GSTIN billing + private GST PDF invoices, applicant status pipeline (`applied`→`viewed`→`shortlisted`→`interview`→`offer`/`hired`/`rejected`).
- **Import Engine (Python VPS Worker):** Greenhouse, Lever, Ashby, Workable, SmartRecruiters, Keka + SSRF-safe `schema.org/JobPosting` parser; India country/city filter; DPDP recruiter PII cleaner; fingerprint dedupe; 2-miss & 30-day expiry; daily cron at `02:00 IST`; `source_runs` reporting.
- **Trust & Admin:** Automated fake-job risk score, automation-first moderation queue (auto-approve low-risk jobs from verified domains), company verification queue, scam reports queue, import source health manager, billing/ledger audit view.

### Phase 1b — Subscriptions & Scale Monetization (Weeks 9–14)
- Razorpay Subscriptions (**Growth ₹2,999/mo**, **Pro ₹7,999/mo**; annual sold as one-time orders to stay clear of ₹15k RBI AFA rule).
- Featured Job (₹299 / 7d), Urgent Hiring Tag (₹149), Extra Seat (₹499/seat/mo).
- Team seats (2–5), CSV export, employer branding page, Claim-your-company flow (converts imported companies → verified native posting).
- Note on **UPI Autopay upgrades:** Razorpay does not allow modifying an existing UPI Autopay mandate amount in-place; mid-cycle plan changes either defer to period end or cancel-and-recreate the mandate.
- Resume Database (opt-in only, DPDP consent logged, 90-day free re-view per company).

### Phase 2 — Growth (Months 4–6)
- Typesense/Meilisearch + `pgvector` match score, AI JD writer, NCS One integration (pending govt approval), WhatsApp alerts (Meta WABA templates), PWA, campus/internship verification module, optional Zoho Recruit adapter (once official tenant feed auth is confirmed).

---

## 6. Pricing, Entitlements & Exact Credit Rules

All prices **ex-GST (18%)**. Every rule is enforced server-side from versioned `plan_versions` / `plan_entitlements` (and snapshotted on `subscriptions`).

| Tier / Pack | Phase | Price (+GST) | Live / Validity | Cities | Applicants Visible | Contacts | Seats |
|---|---|---|---|---|---|---|---|
| **Free** | 1a | ₹0 | 15 days (1 active, rolling 30d cooldown) | 1 | First **20** | Stripped server-side | 1 |
| **1 Job Credit** | 1a | ₹499 | 30d live / 90d credit validity | Up to 3 | Unlimited | Visible on that job | 1 |
| **3 Job Credits** | 1a | ₹1,299 (₹433/job) | 30d live / 90d credit validity | Up to 3 | Unlimited | Visible on that job | 1 |
| **10 Job Credits** | 1a | ₹3,999 (₹400/job) | 30d live / 365d credit validity | Up to 3 | Unlimited | Visible on that job | 1 |
| **Growth** | 1b | ₹2,999/mo or ₹29,990/yr* | Up to 5 active, 30d each | Up to 3 | Unlimited | Visible + 100 DB unlocks/mo | 2 |
| **Pro** | 1b | ₹7,999/mo or ₹79,990/yr* | Up to 20 active (fair use 50 posts/30d), 30d each | Up to 3 | Unlimited + CSV | Visible + 500 DB unlocks/mo + 2 featured/mo | 5 |

\*Annual plans are **one-time orders** (manual renewal reminders at 30/7/1 days) so no charge exceeds RBI's ₹15,000 AFA-free mandate limit (`Growth monthly incl. GST = ₹3,538.82`, `Pro monthly incl. GST = ₹9,438.82`). Do not bundle add-ons onto a recurring mandate that would push total debit ≥ ₹15,000.

**Exact Consumption & Upgrade Rules**
- **Publish paid job (1–3 cities):** 1 job credit (or 1 active-job slot on Growth/Pro).
- **Multi-city surcharge:** Paid jobs: **4–6 cities = 2 credits**, **7–9 cities = 3 credits** (`ceil(cities / 3)`). On Growth/Pro, extra cities consume 1 extra credit (or count as additional active slots if no pack credits exist). Free jobs: **1 city only**.
- **Refresh:** 1 job credit (moves to top, resets `valid_through = now() + 30 days`).
- **Upgrading a live Free job (`₹499` / 1 credit):** Uncaps applicants (reveals #21+), unmasks contacts, and resets `valid_through` to `max(current_valid_through, now() + 30 days)`.
- **Consumption order:** Earliest-expiring positive bucket first (`credit_allocations` tracks exact grant→consume split).
- **Refund & scam policy:** Full refund (with GST Credit Note) within 7 days if a single credit pack is completely unused and job was never published. Rejected **scam/banned-category** listings forfeit credits (no refund; dispute/chargeback evidence archived from `audit_log`). Subscriptions cancel at period end, no partial refunds.

---

## 7. Security, Verification & Trust Architecture

### 7.1 Proof-of-Control Company Verification
Public identifiers alone (CIN, GSTIN string, LinkedIn URL) **cannot** verify a company. Every verification requires:
- **Required (≥1 proof-of-control method):**
  1. Work-email OTP matching the company website domain (free webmail domains rejected for this method).
  2. DNS TXT record (`jobportal-verify=<token>`) or HTML `<meta name="jobportal-verify" content="<token>">` on the company domain.
  3. Paid GST OTP verification / bank penny-drop matching legal entity name (Phase 1b automated GSP).
- **Supporting (optional, boosts trust score):** GSTIN format check, CIN/LLPIN, Udyam number, LinkedIn company page URL, agency written client consent PDF.

### 7.2 Team Join Request Protection
- Signing up with an email matching an existing verified company's domain **never** grants automatic access. It creates a `team_join_requests` row (`pending`) requiring explicit approval by an existing `owner` or `admin`.

### 7.3 Solo-Operator Automation-First Moderation
- **Auto-approve (`live`)**: Company `verification_status = 'verified'` AND has ≥1 previously approved job AND `risk_score < 25` AND not a free email / agency / banned category.
- **Manual review (`pending_review`)**: First job from any company, unverified company, free email domain, `risk_score >= 25`, agency posting, or title/location edit on a live job.
- **Auto-hold (`flagged`)**: `risk_score >= 60` (e.g., fee/deposit/security charge words, Telegram/WhatsApp-only contact, MLM keywords, shortener URLs, undisclosed bond).
- **Scam report protection:** Reports increment a weighted counter; 1 report alerts admin but **does not auto-takedown** (prevents competitor griefing). ≥3 unique verified-account reports auto-pause pending review.

### 7.4 Application & Web Security Controls
- **Server-side masking:** On Free plan, API responses omit `email`, `phone`, and `resume_signed_url` for all applicants; applicants beyond index 20 return locked stubs only (`id`, `applied_at`, `match_bucket`, `locked: true`).
- **JD Snapshot:** `applications.jd_snapshot` freezes title, salary, bond, work mode, and description at apply time so employers cannot bait-and-switch candidates.
- **XSS prevention:** Allowlist HTML sanitizer (`sanitize-html`) executed on **both** ingest and render; no raw `dangerouslySetInnerHTML` on unsanitized strings.
- **SSRF & Open Redirect prevention:**
  - `/out/[jobId]` redirects exclusively to DB-stored `https://` `apply_url` (never accepts `?url=` query parameters).
  - Python fetcher worker & link checker resolve DNS before connecting and reject loopback, RFC1918 private ranges, link-local (`169.254.169.254`), multicast, and IPv6 local addresses; cap redirects (3) and response size (5 MB).
- **Storage & RLS:** Private Supabase Storage buckets for resumes and GST invoice PDFs, UUID object paths, short-lived signed URLs after membership/RLS checks. RLS enabled on every table in `public`; `SECURITY DEFINER` helpers live in `private` schema with `SET search_path = ''` and `EXECUTE` revoked from `PUBLIC`, `anon`, and `authenticated`. Never trust `user_metadata` in RLS.
- **Rate limiting & anti-bot:** Cloudflare Turnstile on auth/report forms; per-IP and per-user rate limits on apply, report, and search APIs.

---

## 8. Database, Ledger & GST Invoicing Architecture

Key migrations in `supabase/migrations/` (with exact rollbacks in `supabase/rollbacks/`):
1. `0001_initial_schema.sql`: `pg_trgm`, `pgcrypto`, `private` schema, `companies` (ALWAYS created for imported companies too: `claimed = false`, `source = 'import'`), `company_members`, `team_join_requests`, `company_verifications`, `job_sources`, `source_runs`, `jobs` (`company_id NOT NULL`, `currency`, `salary_annual_inr_min/max`, `stipend_monthly_inr`, `notice_period_max_days`, `bond_disclosure`, `shift_type`, `degree_req`, `screening_questions jsonb`, generated `search_tsv` + GIN index), `applications` (`UNIQUE(job_id, seeker_id)`, `jd_snapshot`), `external_apply_clicks`, `saved_jobs`, `job_alerts`, `notifications`, `reports`, `blocked_domains`, `consents`, `audit_log`.
2. `0002_billing_and_ledger.sql`: `plans`, `plan_versions`, `plan_prices`, `plan_entitlements(plan_version_id, ...)`, `subscriptions` (`entitlements_snapshot jsonb`), `orders`, `order_items` (enforced FK to `plan_prices`), `payments` (`CHECK (num_nonnulls(order_id, subscription_id) = 1)`), `billing_sequences`, `invoices` (`<=16` char FY series `JP/26-27/00001`, 2-digit seller/buyer state codes, `sac_code`, `reverse_charge`, `cgst_paise`/`sgst_paise`/`igst_paise`, private `pdf_path`), `credit_notes` (full GST breakdown + serial series + `razorpay_refund_id`), `credit_ledger` (`grant_id` nullable FK referencing source grant row, `CHECK (delta != 0)`, `UNIQUE(company_id, credit_type, reason, source_ref, coalesce_grant_id)`), `credit_allocations(grant_id, consume_id, qty)`, `webhook_events`.
3. `0003_rls_and_functions.sql`: Complete RLS policies using `(select auth.uid())`, `TO authenticated`/`TO anon`, `USING` + `WITH CHECK` on updates; transactional Postgres functions (`publish_job_tx` with `FOR UPDATE` company lock, `consume_credits_tx` multi-bucket FIFO expiry allocator, `next_gst_invoice_number`, `apply_to_job_tx`, `approve_join_request_tx`, `expire_stale_records`).
4. `0004_seed_plans.sql`: Phase 1a active Free + Credit Packs + Phase 1b Growth/Pro versions + Indian city alias normalization table.

**GST & RBI Notes (Confirm with CA before launch)**
- Tax rate: **18%** (`CGST 9% + SGST 9%` intra-state matching `BILLING_STATE_CODE`; `IGST 18%` inter-state).
- SAC code: Evaluate `998599` (business support / portal listings), `998365` (internet ad space / featured slots), `998439` (online content/DB); `998511` applies only to active headhunting/recruitment consultancy.
- E-invoicing (IRN): Mandatory once PAN-level aggregate annual turnover crosses **₹5 crore** ("once in, always in").
- GST registration: Mandatory above **₹20 lakh** turnover (services); register early so B2B employers can claim Input Tax Credit.
- **GSTIN lookup/autofill API:** No free government JSON API exists; budget ~₹1–₹5/check via a GSP (e.g., Sandbox/Surepass/Cashfree verification API).

---

## 9. Import Engine & SEO Strategy

### 9.1 Standalone Python VPS Worker (`worker/`)
- **Why not serverless:** 1,000–3,000 sources hit Edge Function/Vercel timeouts, cold starts, and egress limits. One small VPS (₹400–₹800/mo) running Python matches `kalil0321/ats-scrapers` (MIT) natively and writes directly via Postgres pooler.
- **MVP adapters (Phase 1a):** Greenhouse, Lever, Ashby, Workable, SmartRecruiters, Keka (note: `org_guid` extraction can break per tenant), plus `schema.org/JobPosting` JSON-LD parser.
- **Deferred / flagged:**
  - **Recruitee:** Mandatory token auth hits **10 Feb 2027** — excluded from unauthenticated MVP adapters.
  - **Workday (`wday/cxs/...`):** Undocumented internal CXS endpoint (pagination caps/bot blocks) — add only as best-effort Phase 1b adapter.
  - **Zoho Recruit:** Verify public tenant JSON endpoint before implementing; no unauthenticated universal API documented.
- **Pipeline guarantees:** `robots.txt` check, polite User-Agent with contact email, per-host rate limit (1–2 req/s), SSRF validation, India country/city filter (rejects Indiana, Punjab-Pakistan), DPDP cleaner (strips recruiter emails/phones), cross-source dedupe fingerprint (precedence: `employer > ats > schema_org > aggregator`), **2-miss & 30-day default expiry**, weekly HEAD/GET dead-link check, `source_runs` report + alert after 3 consecutive failures.

### 9.2 SEO & Google Indexing API
- **`JobPosting` JSON-LD:** Emit **only** on employer-posted (`apply_type = 'native'`) single-job pages. Remove schema or return `410` immediately on expiry.
- **Google Indexing API:** Default quota is **200 URLs/day** (submit quota form before scaling); call **only** for `JobPosting` pages (`URL_UPDATED` / `URL_DELETED`).
- **Imported single-job pages:** Mark `noindex, follow` on bare external-redirect listings OR enrich with verified company data, normalized salary bands, and related roles; **index programmatic city/role hub pages** (`/jobs?city=bengaluru`, `/jobs/react-developer-bengaluru`). Avoid thin reposted affiliate pages.

---

## 10. Compliance (DPDP Act 2023 + Rules 2025, IT Rules, Consumer Protection)

- **DPDP Rules 2025 timeline:** Phase 1 (DPBI setup) **13 Nov 2025**; Phase 2 (Consent Managers) **13 Nov 2026** (active); Phase 3 (full duties & penalties up to ₹250 crore) **13 May 2027**. Build compliant from Day 1.
- **Itemized notice & consent (Rule 3):** Separate, granular consent records stored in `consents` (applying, job alerts, optional resume DB opt-in). Block under-18 sign-ups.
- **Security & logs (Rule 6):** Encryption in transit/at rest, access controls, and **minimum 1-year retention of processing/access/security logs** (`audit_log`).
- **Breach reporting (Rule 7):** Notify affected users promptly + file detailed breach report with DPBI within **72 hours**.
- **Erasure cascade:** Seeker deletion anonymizes `profiles`/`seeker_profiles`, deletes resume PDFs from Storage, stops alerts, and withdraws consents — while retaining GST `invoices`/`credit_notes` for **6–8 years** under statutory tax retention exception.
- **IT Act / Intermediary Rules 2021:** Published Terms, Privacy Policy, Grievance Officer email & SLA.
- **Consumer Protection (E-Commerce) Rules:** Ex-GST + GST breakdown shown clearly prior to checkout; no dark-pattern auto-renew.

---

## 11. Unit Economics, Monthly Burn & GTM Plan

### 11.1 Estimated Monthly Operating Cost (Phase 1a, solo operator)
| Line Item | Est. Cost / mo (INR) | Notes |
|---|---|---|
| Vercel (Hobby → Pro) | ₹0 – ₹1,700 | Upgrade to Pro for commercial traffic |
| Supabase (Mumbai `ap-south-1`) | ₹0 – ₹2,100 | Free dev → Pro ($25/mo) at launch for PITR backups |
| Import Worker VPS | ₹400 – ₹800 | 1–2 vCPU / 2 GB RAM (e.g., Hetzner/DO BLR) |
| Email (Resend / AWS SES) | ₹0 – ₹1,000 | Split `mail.` (transactional) & `alerts.` (bulk) |
| Cloudflare Turnstile + DNS | ₹0 | Free tier |
| Domain + Monitoring (Sentry/PostHog) | ₹150 – ₹500 | Amortized yearly domain + free monitoring tiers |
| GSTIN Check API (optional GSP) | ₹100 – ₹500 | Pay-per-verification (~₹1–5/check) |
| **Total Fixed Monthly Burn** | **₹650 – ₹6,600** | Breaks even at **2–14 paid job credits/mo** |
| One-time pre-launch | ₹8,000 – ₹25,000 | GST registration + CA/lawyer Terms & Privacy review |

### 11.2 Distribution / GTM (Replacing "SEO Only" Assumption)
- **Month 1–2:** Launch with 5,000+ fresh imported India tech jobs; seed 20–50 startups with 1 free featured credit in exchange for testimonials; share curated fresh-role lists weekly on r/developersIndia (non-spam value posts), LinkedIn/X founder channels, and college TPO WhatsApp/Telegram groups.
- **Month 3–6:** Programmatic city × skill SEO pages, automated weekly "Fresh Jobs Under 7 Days" digest (`alerts.` subdomain), Claim-your-company outreach to imported employers already receiving outbound click volume.

---

## 12. Non-Functional Requirements (NFRs)

- **Performance:** Search API p95 `< 300ms` (Postgres GIN + partial indexes on `status = 'live'`); SSR job detail TTFB `< 500ms`; mobile LCP `< 2.5s` on throttled 4G.
- **Availability & Backups:** 99.5% target uptime; Supabase daily backups + PITR before paid launch; idempotent webhooks + daily Razorpay reconciliation.
- **Email Deliverability:** Separate `mail.` (OTPs, invoices, status alerts) and `alerts.` (daily/weekly digests); SPF + DKIM + DMARC (`p=quarantine`/`reject`); RFC 8058 `List-Unsubscribe` header on all bulk alerts.
- **Observability:** Sentry error tracking, `source_runs` dashboard (alert if any source fails 3 consecutive days), PostHog funnels (search → view → apply/out-click, signup → verify → post → pay).

---

## 13. Success Metrics (6 Months Post-Launch)

| Metric | Target | Notes |
|---|---|---|
| Live imported India jobs (≤30d old) | 20,000+ | Aligned with 30-day freshness window |
| Live jobs seen in last 48h | > 95% | Worker health KPI |
| Working external apply links | > 98% | Weekly SSRF-safe sample check |
| Monthly active seekers | 10k–25k | Depends on GTM execution (not SEO alone) |
| Weekly alert signups (leading KPI) | 500–1,000+ | Core retention & employer sales metric |
| Verified / paying employers | 100 / 55–75 | Needed for ₹75k/mo gross at ₹1k–₹1.4k ARPU |
| Early MRR checkpoint (at 25 payers) | ₹25k–₹35k | Realistic mix of credits + plans |
| Confirmed fake jobs reaching seekers | < 0.1% | Zero unreviewed high-risk/unverified live |
| Scam reports resolved ≤ 48h | > 95% | Solo-operator SLA |
| Native employer reply rate | > 40% | Displayed publicly on company profiles |

---

## 14. Reference Tech Stack & Open-Source Assets

- **Web App:** Next.js (App Router) + TypeScript + Tailwind CSS v4 + `zod` + `sanitize-html` + `pdf-lib` + `lucide-react` + `@supabase/ssr`.
- **Database/Auth/Storage:** Supabase Postgres (`ap-south-1`), Auth (Email OTP + Google OAuth), Private Storage buckets, RLS.
- **Payments:** Razorpay (Phase 1a: Orders + webhooks; Phase 1b: Subscriptions + UPI Autopay caveats).
- **Import Worker:** Python 3.12+ standalone VPS worker (`httpx` / `stdlib` + SSRF validator + `pytest`), referencing `kalil0321/ats-scrapers` (MIT) and ideas from `rishilahoti/ashby-job-scraper` (`MIT + Commons Clause` — do **not** resell).
- **Safety rules for coding agents:** Migrations in `supabase/migrations/`, exact rollbacks in `supabase/rollbacks/`, never apply SQL directly to production without explicit owner confirmation.
