# PRD: India Job Portal (working name "JobPortal")

Owner: Kevin Singh · Version 2.0 (final draft) · 12 Dec 2026 (IST) · Adds user-complaint research, job-data options, import-engine plan and GitHub reverse-engineering review

---

## 1. Summary

A job portal for India where:
- **Job seekers use it free.** Browse, search, apply, track applications, get alerts.
- **Jobs come from two places:**
  1. **Employers post jobs** and pay through credit packs or a monthly/annual plan (Naukri + Internshala style).
  2. **Jobs imported daily** by a scheduled job (cron) from legal public sources.
- **Recommended job source:** do **not** scrape LinkedIn. Import from the public job feeds that company hiring tools (ATS) publish (Greenhouse, Lever, Ashby, Workable, SmartRecruiters, Recruitee, Keka, Zoho Recruit, Workday), plus company careers pages that carry schema.org `JobPosting` markup, plus the government NCS One network. Imported jobs send the seeker to "Apply on company site".
- **Pricing in one line:** first job free every month, then pay per job (₹499) or subscribe (₹2,999/month Growth, ₹7,999/month Pro), plus add-ons like Featured Job and Resume Database unlocks. All prices + 18% GST.
- **Payments:** Razorpay (Subscriptions + one-time orders), with GST invoices.
- **Positioning (new in v2):** "Real jobs, from verified employers and company career pages. Seekers never pay. Every application gets a status update." Research shows the big complaints are fake jobs, fee scams, spam calls, stale listings, silence after applying, and paid "premium" services for seekers (section 5).
- **Import engine:** yes, we need one, but it fetches public employer feeds. It does not scrape Naukri, Internshala or LinkedIn (section 10).

"Reverse engineering" in this PRD means studying Naukri, Internshala and others **from the outside**: public pricing pages, help docs, sign-up and posting flows, plan limits and upgrade prompts. We do not copy their code, and we do not bypass any login or access control.

## 2. Goals and non-goals

**Goals (first 6 months after launch)**
- Launch a working MVP with seeker apply, employer posting, paid plans and daily imports.
- 20,000+ live, fresh (under 30 days old) jobs in India from imports.
- 100 verified employers, 25 paying.
- Zero fake-job incidents that reach seekers unreviewed.

**Non-goals for MVP**
- Mobile apps (responsive web first, PWA later).
- AI interview, video interview, assessments.
- Seeker paid plans (seekers stay free).
- Payroll, background checks, agency marketplace.

## 3. Personas

| Persona | Who | Wants | Pain today |
|---|---|---|---|
| Job seeker | Fresher or 0–8 yrs, tier 1–3 cities, mobile first | Real, fresh jobs; one-click apply; status updates | Fake jobs, expired listings, no reply after applying |
| Employer / recruiter | Startup founder, SMB HR, small agency | Get good applicants fast at low cost | Naukri feels costly; free tiers are limited (masked contacts, few applies) |
| Admin / moderator | Kevin's team | Keep listings real; handle payments, refunds, abuse | Manual checks don't scale |

## 4. Market research (outside-in study)

### 4.1 Naukri (Info Edge) — recruiter side

Sources: Naukri recruiter job posting guide (https://www.naukri.com/blog/recruiter-job-posting/), Naukri Jan 2026 release via The Tribune (https://www.tribuneindia.com/news/business/from-free-to-premium-how-naukri-supports-business-hiring-needs/), Weekday summary of Naukri pages (https://www.weekday.works/post/naukri-job-posting), Resdex page (https://www.naukri.com/recruit/buy-resume-database-access-packages), Resdex quota guide (https://www.naukri.com/blog/recruiter-resdex/), Hirin.ai Resdex review (https://www.hirin.ai/blog/naukri-resdex/).

**Job posting plans (2026, prices + GST)**

| Plan | Price | Live for | Key limits / perks |
|---|---|---|---|
| Free job | ₹0 | 7 days (applies kept 15 days) | 1 active free job per month, 250-char description, 1 location, 50 applies, contacts masked |
| Standard | ₹400 | 15 days | Entry paid tier, 250 chars, 1 location, ~200 applies |
| Classified | ₹850 | 30 days | 250 chars, up to 3 locations, unlimited applies, contacts visible; 4–6 locations = 2 credits |
| Hot Vacancy | ₹1,650 | 30 days (applies kept 90 days) | Full description, 3 locations, unlimited applies, branding, boost in search; only type allowed for internships |
| SMB bundles | ₹3,500 / ₹4,500 / ₹6,000 | 30 / 45 / 60 days | 2 / 3 / 5 jobs + 60 / 90 / 150 CV views |
| Resdex (full) | Custom (sales) | As agreed | 100M+ resumes, CV views quota, multiple logins |

**Rules worth copying**
- Credit model: each post uses a credit; **refresh = new post = 1 more credit**.
- Credits expire: 1–4 Hot Vacancy credits within 30 days; 5+ get a year.
- Volume discount (~10% for 5+).
- CV quota: 1 view to open a profile, see phone, call, or forward; 2 for Excel download; reopening the same profile within 90 days is free; quota counted per company, not per recruiter; super-user can cap each recruiter weekly/monthly.
- After the plan ends, saved CVs/folders lock.
- Flow: Jobs & Responses → Post (type based on subscription) → form → live in ~10 minutes → reminders before expiry → refresh.

### 4.2 Internshala — employer side

Sources: Internshala Smart Hire (https://internshala.com/employer/smart-hire/), Post a job page (https://internshala.com/post-job/), Payment & refund FAQ (https://internshala.com/employer/help_center_faq/19/), LineupX summary of Internshala plans page and terms, Oct–Dec 2026 (https://www.lineupx.com/blogs/is-internshala-free-for-companies).

| Plan | What you get | Price (+ GST) |
|---|---|---|
| Free | 1 job or internship listing per month (India companies), 30 days live, first 20 applications visible, 2,500-char description, reviewed before live | ₹0 |
| Single premium listing (Starter 1 month) | 1 premium listing: AI-scored resumes, boosted visibility, database access, contact numbers, downloads | ₹2,999 |
| Starter 3 months | 5 premium listings | ₹12,999 |
| Growth 1 month | Unlimited listings (fair use 50 per 30 days) | ₹11,999 |
| Growth 3 months | Same | ₹29,999 |
| Scale 6 months | Same | ₹59,999 |
| Scale 1 year | Same | ₹89,999 |
| Listing packs | 5/10/25/50 listings, valid 1 year | Custom |

**Rules worth copying**
- **First listing free every month**, with a hard cap on visible applicants (20) → natural upgrade prompt.
- Every listing is reviewed by a team before going live.
- First-time employer authentication with company documents (or company social account).
- Agencies may post for clients only with written client confirmation.
- Banned categories: MLM, freelancing-as-job, modelling, gambling/betting, asking applicants to sell products during shortlisting; minimum stipend/CTC rules.
- Refund: 100% refund within 30 days if no hire on a single listing (once per company); no refund on plans.
- Listings can be closed but not deleted.

### 4.3 Others (quick comparison)

| Platform | Employer pricing model | Notes | Source |
|---|---|---|---|
| Apna | Credit packs: 3 credits ₹1,949 (30 days), 6 ₹3,649 (90 days), 13 ₹7,099 (180 days); job live 15 days. Unlimited single-city ₹2,499/mo or ₹15,999/yr with 200–1,000 DB credits, 2–3 logins, auto-renew | Blue/grey-collar; tiers Classic/Premium/Super Premium; "Urgently hiring" tag, WhatsApp boost; GSTIN on invoice; UPI/EMI | https://employer.apna.co/pricing, https://subscriptions.apna.co/ |
| Indeed India | Free posts for many jobs; Sponsored Jobs pay per click/started apply, flexible budget, billed at ₹500 or monthly | Jobs from feeds/ATS often "sponsored only" | https://in.indeed.com/hire/pricing |
| Foundit (Monster) | Job posting packs ₹1,000 (1) to ₹5,000 (10)/month; Comprehensive ₹8,000 for 15 days (3 jobs + 1,000 profile credits + 5,000 outreach credits) | | https://internshala.com/blog/employer-monster-job-posting-price/ |
| Wellfound | Job posts free forever; Job Ads from $200/ad; AI sourcing $135–$199/seat/mo | Startup focus, salary range required for free post | https://wellfound.com/recruit/pricing |
| Cutshort | "Freedom" flat plan by company size, e.g. ₹30,000/mo or ₹2.99L/yr; unlimited posts and resume views (fair use) | Tech hiring | https://cutshort.io/pricing |

**Pattern across the market**
1. A free tier exists everywhere but is capped (1 job/month, few visible applicants, masked contacts, short visibility).
2. Two ways to pay: **per-job credits** (SMBs) and **time-based unlimited plans** (frequent hirers).
3. Upsells: visibility boost/featured, urgent tag, resume database credits, extra logins.
4. Prices shown **excluding GST**; GSTIN captured at checkout.

## 5. What users say (Reddit, HN, Indie Hackers, web)

### 5.1 Job seekers' complaints

| Problem | What people report | Source |
|---|---|---|
| Fee scams after applying on Naukri | Callers ask for money to "set up an interview"; one commenter calls Naukri "a scammer den" and stopped updating the profile | https://www.reddit.com/r/developersIndia/comments/1g3eigd/wtf_is_wrong_with_naukricom_people_are_trying_to/ |
| Fake big-company interviews | 12 Naukri in-mails pretending to be L&T Technology Services, asking ₹1,950 "refundable" to take a test | https://www.reddit.com/r/developersIndia/comments/1lb42n5/this_has_to_be_a_scam_someone_pretending_to_be/ |
| In-person scam interviews | Applicant went to a Whitefield "interview" from a Naukri job; asked ₹500–₹1,500 for tests; 30–40 other candidates there (532 upvotes) | https://www.reddit.com/r/developersIndia/comments/1nk3eix/went_for_a_job_interview_applied_from_naukari/ |
| Internshala scams | Impersonation of Tech Mahindra asking ₹2,500 laptop deposit; free-work assignments with no reply; NGO "internships" asking fundraising and ₹250 certificate fees | https://www.reddit.com/r/mumbai/comments/1o8x03z/tech_mahindra_job_scam_at_internshala/ , https://www.reddit.com/r/InternshipsIndia/comments/1pntkl9/i_am_tired_of_scammers_in_internshala_now/ |
| Apna scams | Airport job listing that pushed applicants to pay for an expensive training course | https://www.reddit.com/r/kanpur/comments/1mp94cr/job_scam_on_apna/ |
| Paid "premium" for seekers | Naukri/Foundit paid seeker plans widely seen as poor value; Naukri Fast Forward policy says no refunds; a Foundit premium buyer says the "premium" links were scraped, expired listings | https://www.reddit.com/r/IndiaCareers/comments/1nf2z24/job_portals_premium_subscription_worth_it/ , https://resume.naukri.com/frequently-asked-questions-faq/what-is-your-refund-policy-if-i-am-not-satisfied-with-these-services/ , https://www.reddit.com/r/jobsearch/comments/1pzt6x4/warning_the_foundit_premium_service_trap_a/ |
| Spam and ghosting | Daily HR calls that never become interviews; companies ghost after taking the resume | https://www.reddit.com/r/developersIndia/comments/1i3z1dr/getting_almost_daily_hr_calls_but_its_not/ , https://www.reddit.com/r/IndiaCareers/comments/1qyzpm4/here_is_the_list_of_the_companies_that_approached/ |
| Freshers | On r/developersIndia, one fresher said most callbacks came from Internshala but pay was low; advice threads say apply to jobs under 3 days old and ignore listings older than a month | https://www.reddit.com/r/developersIndia/comments/1t83cqc/which_job_portalswebsites_are_actually_working/ |

Note: some Reddit pages could not be opened directly from our research box; those details come from search-result excerpts of the same threads.

### 5.2 Employers and recruiters

- **Too many poor-fit applications:** a ₹30 LPA Senior AI Engineer role got 750 applications in a day; after screening about 10 were qualified, and it took weeks (https://www.reddit.com/r/Recruitment/comments/1njb3lz/we_posted_a_role_for_a_senior_ai_engineer_salary/).
- **What they pay for:** reach (Naukri is still the default), resume database access, speed. **What they hate:** cost of database access, irrelevant applicants, low conversion from posting spend.
- **Takeaway for us:** screening help (must-have questions, filters, match score) is a selling point for employers, and "verified, fresh jobs with replies" is the selling point for seekers.

### 5.3 Cold start: how new job boards got going

- **PredictionJobs (Indie Hackers, May 2026):** niche board, programmatic SEO pages for every company, role and location; first paying customer ($100 job post) in 10 days after a large niche account shared it on X. SEO is the slow base; one niche share can beat weeks of SEO. https://www.indiehackers.com/post/show-ih-how-i-got-my-first-paying-customer-in-10-days-19f79a37a4
- **Remote OK (2015):** started as an aggregator using RSS/JSON feeds with strong credit and links back to sources; later sources preferred to keep feeding it. https://levels.io/remote-ok
- **HN answer:** many boards started by aggregating, then got direct submissions once they had traffic. https://news.ycombinator.com/item?id=28549316
- **Aggregation playbook:** launch with 200–1,000 relevant imported jobs that link to the employer's apply page; offer 20–50 target companies free listings; convert them once applications arrive. Best leading metric: alert signups per week. https://easyboard.co/blog/never-launch-an-empty-job-board
- **India proof:** CareerScan lists only jobs from company career pages (Workday, Greenhouse, Lever, Keka, Darwinbox, Zoho Recruit and more) and says nothing is copied from other job boards. https://careerscan.in/about ; Hiring.Camp sells "freshness" by checking company portals daily. https://hiring.camp/about

### 5.4 Aggregator pitfalls

- **Duplicates:** the same job from several sources; dedupe by company + title + city, and use canonical URLs. https://www.joveo.com/blog/handling-duplicate-job-postings-across-aggregators/
- **Expired jobs:** Google does not allow expired job postings in its job results; remove them or set `validThrough` in the past, or risk a manual action. https://developers.google.com/search/docs/appearance/structured-data/job-posting
- **Indexing:** Google recommends its Indexing API to tell it about new or removed job URLs quickly. https://developers.google.com/search/apis/indexing-api/v3/using-api
- **Legal:** avoid copying other job boards; use sources published for reuse, credit them, link to the original apply page, honour takedowns.

### 5.5 Pricing check (Dec 2026)

- Naukri: Standard ₹400, Classified ₹850, Hot Vacancy ₹1,650 per post; SMB bundles ₹3,500–₹6,000 with CV views (section 4.1).
- Internshala: 1 free listing a month; single premium ₹2,999; unlimited ₹11,999/month to ₹89,999/year (section 4.2).
- Apna: posts "from ₹699"; packs ₹1,949 (3 credits), ₹3,649 (6), ₹7,099 (13); unlimited single-city ₹2,499/month (https://employer.apna.co/pricing).
- Our ₹499 per job still sits under Naukri Classified and far under Internshala's ₹2,999.

## 6. Scope

### MVP (Phase 1)
- Seeker: sign-up (email OTP / Google / phone OTP), profile + resume upload, search & filters, job page, native apply (posted jobs), "Apply on company site" (imported jobs), saved jobs, application tracker, daily job alert email.
- Employer: sign-up with work email, company profile, company verification, free first post, buy credit packs or plan (Razorpay), post/edit/close/refresh job, applicant list with status (New → Shortlisted → Interview → Offer/Rejected), contact reveal per plan, GST invoice download, team seats (1–5).
- Import: daily cron for ATS feeds + schema.org careers pages; dedupe; expiry; source attribution; company seed list admin.
- Trust (MVP): "Verified employer" and "From company careers page" badges, report button, "still hiring?" check on apply links, application status updates that seekers can see, "Posted X days ago" on every job, no paid plans for seekers, ever.
- Admin: moderation queue, company verification, reports, plan/price management, refunds, import source manager, basic analytics.
- Payments: Razorpay one-time orders + Subscriptions, webhooks, invoices with GST.

### Later (Phase 2–3)
- Resume database search with unlock credits (Resdex-style).
- Featured/boost auctions, employer branding page.
- Claim-your-company: employers claim imported jobs and convert to native apply (great upsell).
- Matching score, AI job description writer, screening questions (employers complain about poor-fit volume, section 5.2).
- WhatsApp alerts, PWA/mobile app, recruiter chat.
- NCS One integration (needs registry approval).
- Agencies, bulk/enterprise plans, ATS integrations, campus hiring.

## 7. User flows

### 7.1 Job seeker
1. Lands on home/search → searches "React developer Bengaluru".
2. Opens a job. Sees source badge: "Posted by employer · Verified" or "From company careers page".
3. Clicks Apply:
   - Native job → if not logged in, quick sign-up (OTP) → confirm profile/resume → answer screening questions → submit → "Applied" in tracker.
   - Imported job → interstitial "You're going to Acme's careers site" → open original URL (we log the click) → optional "Did you apply?" prompt adds it to tracker as "Applied externally".
4. Gets emails: application viewed, shortlisted, rejected, job closed; daily/weekly alerts.
5. Can report a job (fake, asks for money, expired).
6. Can download or delete their data (DPDP rights).

### 7.2 Employer
1. Sign up with work email → OTP verify. Free email domains (gmail etc.) allowed but flagged "needs extra verification".
2. Create or join company (domain match auto-joins team invite flow).
3. **Company verification** (before first job goes live): any 2 of — work email domain matches website, GSTIN check, CIN/LLPIN or Udyam number, website ownership (DNS TXT or meta tag), LinkedIn company page link, or manual call. Status: Unverified → Pending → Verified / Rejected.
4. Post first job free (limits apply, see pricing). Job goes to **moderation queue** (auto checks + human for new companies) → live.
5. Upgrade prompts appear at limits: "20 applicants visible — upgrade to see all", "Free job expires in 2 days — refresh with a credit", "Contact details hidden on Free".
6. Buy: choose pack/plan → enter GSTIN + billing address (GSTIN autofills legal name) → Razorpay checkout (UPI, card, netbanking; UPI Autopay/card mandate for subscriptions) → webhook confirms → credits/entitlements added → GST invoice emailed.
7. Manage jobs: edit (minor edits free; title/location change = re-review), close, refresh (uses a credit), feature (add-on).
8. Manage applicants: filter, shortlist, reject with template, reveal contact (uses quota on lower plans), export CSV (plan), notes, team seats.
9. Billing page: current plan, credits left with expiry dates, usage history (ledger), invoices, cancel auto-renew.

### 7.3 Admin
1. Moderation queue: new jobs sorted by risk score; approve / reject with reason / request changes.
2. Company verification queue with evidence.
3. Reports queue (seeker reports).
4. Import manager: sources list, last run, jobs added/updated/expired, errors, pause a source.
5. Billing: orders, subscriptions, refunds, manual credit grants (always written to the ledger with reason).
6. Plans & prices editor (versioned; existing subscribers keep their price until renewal).

## 8. Employer plans and pricing proposal

Positioning: cheaper than Naukri Hot Vacancy and Internshala premium, because a new portal has less traffic. Raise prices once traffic proves out. All prices **exclude 18% GST**.

### 8.1 Plans

| Plan | Price | Active jobs | Job live for | Applicants | Contact reveal / DB | Seats | Inspired by |
|---|---|---|---|---|---|---|---|
| Free | ₹0 | 1 free post per calendar month | 15 days | First 25 visible | Contacts masked, no DB | 1 | Naukri free job, Internshala free listing |
| Job Credit (pay per job) | ₹499 per job; 3 for ₹1,299; 10 for ₹3,999 | 1 per credit | 30 days | Unlimited | Contacts visible on that job | 1 | Naukri Standard/Classified, Apna packs |
| Growth (monthly) | ₹2,999/mo or ₹29,990/yr | Up to 5 at a time | 30 days | Unlimited | 100 DB unlocks/mo (Phase 2) | 2 | Apna Unlimited, Naukri SMB |
| Pro (monthly) | ₹7,999/mo or ₹79,990/yr | Up to 20 at a time (fair use 50 new posts/30 days) | 30 days | Unlimited + CSV export | 500 DB unlocks/mo, 2 featured jobs/mo | 5 | Internshala Growth/Scale, Naukri Hot Vacancy |
| Enterprise | Custom | Custom | Custom | All | Custom | Custom | Naukri Resdex, Cutshort Freedom |

Credit validity: packs of 1–3 valid 90 days; 10-pack valid 365 days (same idea as Naukri's 30 days vs 1 year rule).

Annual = 2 months free. Monthly plans stay under ₹15,000 incl. GST so UPI Autopay / card mandates renew without extra authentication (RBI limit).

### 8.2 Add-ons

| Add-on | Price (+GST) | What it does | Inspired by |
|---|---|---|---|
| Featured job | ₹299 / 7 days | Top of search + "Featured" badge + in alert emails | Naukri boost, Wellfound Job Ads |
| Urgent hiring tag | ₹149 / job | "Urgently hiring" badge | Apna |
| Refresh | 1 job credit | Moves job to top, resets 30 days | Naukri refresh |
| DB unlock pack | ₹999 / 50 unlocks (90 days) | View contact/resume from database | Naukri CV views |
| Extra seat | ₹499 / seat / month | More recruiters | Apna logins |
| Extra locations | 1 extra credit per 3 more cities | Same job in 4–6 cities | Naukri Classified rule |

### 8.3 Free tier and trial rules
- **First post free every month** (no card needed), only after email verify; goes through moderation.
- Free job shows first 25 applicants; rest visible after upgrading that job (₹499) — the main upgrade prompt.
- Launch offer (optional): new verified companies get 1 free Job Credit (30 days) in the first 90 days after launch.
- **Seekers never pay.** No seeker premium, resume services or "visibility boosts" sold to seekers. This is a trust promise (complaints in section 5.1).
- **Launch cohort:** 20–50 target companies get a free featured month in exchange for feedback and a testimonial (cold-start playbook, section 5.3).
- Refund policy (draft): full refund on a single Job Credit within 7 days if job was never published; subscriptions cancel at period end, no partial refunds. Keep it simple and written clearly.

### 8.4 Credit consumption rules (exact)
- Publish a job → 1 job credit (or 1 active-job slot on Growth/Pro).
- Refresh → 1 credit.
- 4–6 locations → 2 credits; 7–9 → 3.
- Reveal contact / open resume from DB → 1 unlock; same profile free again for 90 days; counted per company.
- Applicants to your own job: free to view on paid jobs.
- Unused monthly unlocks don't roll over; pack credits expire on their own date (always use the earliest-expiring credit first).

## 9. Subscription architecture

### 9.1 Principles
- **Plans define entitlements; the ledger is the truth.** Never store "credits left" only as a number; every grant and use is a ledger row; balances are sums.
- **Webhooks drive state.** The checkout success page shows "processing"; the Razorpay webhook (verified signature) activates.
- **Idempotent.** Each webhook event stored once by event id; each consumption has a unique reference (e.g., job id + action).
- **Prices versioned.** A plan_price row never changes once used.

### 9.2 Data model (Postgres / Supabase)

```
users (auth.users)                -- Supabase auth
profiles(id, role[seeker|employer|admin], name, phone, city, ...)
seeker_profiles(user_id, headline, experience_years, skills[], resume_path, visibility[public|hidden], ...)
companies(id, name, slug, website, domain, logo, gstin, legal_name, cin, verification_status, risk_score, created_by)
company_members(company_id, user_id, role[owner|admin|recruiter], unlock_quota_month)
company_verifications(id, company_id, method, evidence, status, reviewed_by, reviewed_at)

plans(id, code[free|credit|growth|pro|enterprise], name, kind[one_time|recurring], active)
plan_prices(id, plan_id, interval[none|month|year], amount_paise, currency, gst_rate, razorpay_plan_id, version, active)
plan_entitlements(plan_id, key, value)   -- e.g. active_jobs=5, db_unlocks_month=100, seats=2, featured_month=0, job_validity_days=30, visible_applicants=null

subscriptions(id, company_id, plan_price_id, status[created|authenticated|active|pending|halted|cancelled|completed|expired],
              razorpay_subscription_id, current_period_start, current_period_end, cancel_at_period_end, created_at)
orders(id, company_id, items jsonb, subtotal_paise, gst_paise, total_paise, status, razorpay_order_id)
payments(id, order_id|subscription_id, razorpay_payment_id, method, amount_paise, status, raw jsonb)
invoices(id, number[FY-series], company_id, payment_id, billing_name, gstin, place_of_supply, sac, taxable_paise, cgst, sgst, igst, total, pdf_path, irn?)
credit_notes(id, invoice_id, amount, reason)

credit_ledger(id, company_id, credit_type[job|db_unlock|featured|seat], delta int, reason[purchase|plan_grant|consume|refund|expire|admin_grant],
              source_ref, expires_at, created_by, created_at)
     -- unique(company_id, credit_type, reason, source_ref) for idempotency
entitlement_usage(company_id, key, period_start, used)  -- for "active jobs at a time" and monthly caps

jobs(id, company_id?, source_id?, external_id?, title, description_html, employment_type, work_mode[onsite|remote|hybrid],
     locations jsonb, salary_min, salary_max, salary_period, experience_min, experience_max, skills[], category,
     apply_type[native|external], apply_url, status[draft|pending_review|live|paused|expired|closed|rejected],
     is_featured_until, posted_at, valid_through, last_seen_at, content_hash, fingerprint, search_tsv, embedding vector)
job_sources(id, type[greenhouse|lever|ashby|workable|smartrecruiters|recruitee|keka|zoho|workday|schema_org|ncs|aggregator],
            company_name, board_token/url, country_filter, active, last_run_at, last_status, robots_ok)
source_runs(id, source_id, started_at, finished_at, fetched, inserted, updated, expired, errors jsonb)

applications(id, job_id, seeker_id, status[applied|viewed|shortlisted|interview|offer|hired|rejected|withdrawn], answers jsonb, resume_snapshot_path, created_at)
external_apply_clicks(id, job_id, seeker_id?, clicked_at)
db_unlocks(company_id, seeker_id, unlocked_at, expires_at)   -- free re-view for 90 days
saved_jobs, job_alerts(seeker_id, query jsonb, frequency), notifications
reports(id, job_id|company_id, reporter_id, reason, status)
webhook_events(id, provider, event_id unique, type, payload, processed_at, error)
audit_log(id, actor, action, entity, before, after, at)
consents(user_id, purpose, notice_version, given_at, withdrawn_at)   -- DPDP
```

### 9.3 Plan enforcement
- One Postgres function `consume(company_id, credit_type, qty, source_ref)` in a transaction: lock company row → pick earliest-expiring positive buckets → insert negative ledger rows → fail if not enough. Called from server actions only (service role), never from the browser.
- "Active jobs at a time" (Growth/Pro): check count of live jobs vs entitlement at publish time.
- Visible applicants on Free: API returns first N only; others shown as locked cards with upgrade CTA.
- RLS: employers read only their company's applications; seekers read only their own; imported jobs public read.
- Nightly job: expire credits (write `expire` rows), expire jobs past `valid_through`, downgrade companies whose subscription ended.

### 9.4 Lifecycle
- **New subscription:** create Razorpay Plan per plan_price → create Subscription → customer authorises mandate (UPI Autopay / card / eNACH) → `subscription.activated` + `subscription.charged` → grant monthly entitlements (ledger `plan_grant` with `expires_at = period_end`).
- **Renewal:** Razorpay sends pre-debit notice (24h, required by RBI) → `subscription.charged` → new grant, new invoice.
- **Failed payment:** `subscription.pending` → email + in-app banner, 3-day grace → `subscription.halted` → plan features off (live jobs stay till their end date, no new posts).
- **Upgrade:** take effect now; charge prorated difference as a one-time order (or Razorpay subscription update), grant the higher entitlements now.
- **Downgrade:** at period end (`cancel_at_period_end` style). If active jobs exceed new cap, oldest stay live until expiry; no new posts until under cap.
- **Cancel:** auto-renew off; access till period end; `subscription.cancelled`/`completed`.
- **Annual:** charged once (one-time order) with an end date; renewal reminder emails at 30/7/1 days (avoids mandates over ₹15,000 needing extra authentication each time).
- **Refund:** Razorpay refund API → credit note → ledger `refund` (negative of unused credits).

### 9.5 Payments: provider choice

| | Razorpay | Cashfree | Stripe India |
|---|---|---|---|
| Subscriptions product | Yes (Plans, Subscriptions, Invoices, UPI Autopay, cards, eNACH) | Yes (UPI Autopay, cards, eNACH) | Yes, but India mandate limits; UPI off-session max ₹15,000; mandates can't be updated/cancelled via Stripe |
| Pricing (indicative) | Standard ~2% per txn + 0.9% subscription fee + GST | Standard ~1.9–2%; UPI Autopay ₹7.50 per mandate + ₹5–15 per debit | ~2–3%+ |
| Dev experience | Good docs, Node SDK, webhooks; widely used in India | Good | Best globally, weaker India recurring |
| Recommendation | **Use for MVP** | Backup / cost option later | Only if selling abroad in USD |

Sources: Razorpay pricing (https://razorpay.com/blog/razorpay-payment-gateway-pricing-explained/), Razorpay Subscriptions methods (https://razorpay.com/docs/payments/subscriptions/supported-payment-methods?preferred-country=IN), Cashfree charges (https://www.cashfree.com/payment-gateway-charges/), Cashfree UPI Autopay rules (https://www.cashfree.com/docs/payments/subscription/upi-autopay), Stripe India recurring (https://docs.stripe.com/india-recurring-payments), RBI e-mandate master direction (https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=13374).

**RBI e-mandate rules that affect us**
- Customer must register a mandate with extra authentication (AFA) first.
- Recurring debits up to ₹15,000 go through without AFA each time; above that need AFA per debit.
- Pre-debit notification at least 24 hours before each charge; customer can opt out/cancel anytime.
- So: keep monthly plans under ₹15,000 incl. GST; sell annual as one-time payment.

**GST invoicing**
- Online job portal subscription = taxable service at **18%**. SAC to confirm with CA (commonly 998365 sale of internet advertising space / 9984 online information services).
- Same state (Karnataka) buyer → CGST 9% + SGST 9%; other state → IGST 18%.
- Invoice must show: our GSTIN, buyer GSTIN (for B2B), invoice number (unique per financial year), date, SAC, taxable value, tax split, place of supply.
- E-invoicing (IRN) only once turnover crosses ₹5 crore.
- GST registration becomes mandatory once yearly turnover crosses ₹20 lakh (services). Register early anyway: business buyers want a GST invoice so they can claim input credit. Confirm with a CA.

## 10. Do we need to build a scraping engine?

**Yes, an import engine, but not a scraper of job boards.** It reads job feeds that employers publish on purpose (their hiring-tool job boards and careers pages) and never logs in anywhere.

### 10.1 What the engine includes

| Part | What it does | MVP? |
|---|---|---|
| ATS feed fetchers | One small adapter per hiring tool: Greenhouse, Lever, Ashby, Workable, SmartRecruiters, Recruitee, Keka, Zoho Recruit, Workday, BambooHR, Pinpoint | Yes (start with 6–8) |
| schema.org JobPosting parser | Reads JSON-LD `JobPosting` blocks from company careers pages; follows job sitemaps | Yes |
| Company seed list | List of companies hiring in India with their board type and slug; grows by adding boards found in Common Crawl or by admin paste | Yes |
| Normalizer | Common fields, city/state codes, salary, skills, cleaned HTML, original apply URL | Yes |
| India filter | By country code and Indian city/state list (not the word "India") | Yes |
| Dedupe | Source + external id; fingerprint of company + title + city; prefer employer-posted jobs | Yes |
| Expiry checks | Missing from source 2 runs in a row, past `validThrough`, default 45 days, weekly apply-link check | Yes |
| Daily cron | 02:00 IST, one task per source, retries, run report, alert if a source fails 3 days | Yes |
| Partner feeds | Careerjet / Jooble / NCS One, only if we sign up and terms allow | Later, optional |
| Admin source manager | Add, pause, test a source; see added/updated/expired counts | Yes |

### 10.2 Reusable open-source pieces (from section 13)

- **kalil0321/ats-scrapers (MIT):** Python library with adapters for 100+ sources, including Greenhouse, Lever, Ashby, Workday, Keka, Darwinbox, Zoho Recruit and SuccessFactors; returns one common job model. Best starting point for the fetchers. Its free dataset (CC0) can help build the seed list.
- **rishilahoti/ashby-job-scraper (MIT + Commons Clause: cannot be sold as a product):** India-focused Next.js + Postgres pipeline over 15 sources with daily cron, content-hash change tracking and automatic discovery of new boards through Common Crawl. Great design reference for registry, diff and expiry; don't resell it.
- **craftled/bordful (MIT):** Next.js job board with JobPosting JSON-LD, feeds, thin-page `noindex`, alerts with double opt-in, automatic expiry. Useful reference for SEO pages.
- We don't reuse Naukri/Internshala/LinkedIn scrapers or API clients.

### 10.3 Rough build effort

| Task | Estimate |
|---|---|
| Seed list of 1,000–3,000 India boards (detect ATS + slug, drop demo boards) | 3–5 days |
| Adapters for 6–8 ATS sources (using ats-scrapers or our own) | 4–6 days |
| schema.org careers-page parser + sitemap reader | 2–3 days |
| Normalizer, India filter, cleaning personal contacts | 2–3 days |
| Dedupe + expiry + apply-link checks | 2–3 days |
| Scheduler, queue, retries, run reports, admin source manager | 2–3 days |
| **Total** | **About 3–4 weeks for one developer with coding agents** |

Ongoing: a few hours a week to fix broken sources and add companies.

## 11. Job ingestion pipeline

### 11.1 Why not LinkedIn scraping

| Risk | Detail |
|---|---|
| Terms of service | LinkedIn User Agreement §8.2 bans crawlers, bots, scripts and scraping of its services. https://www.linkedin.com/legal/user-agreement |
| Court history | hiQ v. LinkedIn: scraping public pages was held not to be "hacking" under US CFAA, but hiQ still lost on breach of contract, and in Dec 2022 agreed to a permanent injunction, $500,000 judgment, and deleting all scraped data and code. https://infobytes.orrick.com/2022-12-14/parties-reach-agreement-resolve-data-scraping-allegations/ |
| Active enforcement | LinkedIn sued ProAPIs (Oct 2025) for scraping with fake accounts. |
| Technical | Login walls, rate limits, bot detection, account bans; proxies and fake accounts make it worse legally. |
| India DPDP Act | Recruiter names, emails and profile links inside jobs are personal data. DPDP's "publicly available" exclusion only covers data the person made public themselves — not a general scraping licence. Rules notified 13 Nov 2025; main duties apply from 13 May 2027. https://egazette.gov.in/WriteReadData/2025/267647.pdf |
| Business | A LinkedIn copy has no edge; Google/Indeed may demote duplicate content. |

**Verdict:** don't scrape LinkedIn. Use sources that publish jobs on purpose for others to read.

### 11.2 Legal sources compared

| Source | Access | India coverage | Cost | Use |
|---|---|---|---|---|
| ATS public job boards: Greenhouse, Lever, Ashby, Workable, SmartRecruiters, Recruitee, Keka, Zoho Recruit, Workday, Pinpoint, BambooHR | Public JSON endpoints, no key (Recruitee needs a token from 10 Feb 2027) | Good for startups/tech & MNC India offices; Keka strong for Indian SMBs | Free | **Primary** |
| Company careers pages with schema.org `JobPosting` (JSON-LD) | Crawl respecting robots.txt | Many Indian corporates (built for Google for Jobs) | Free | **Primary #2** |
| NCS One (Govt of India open jobs network) | Join registry as a "job seeker app"; signed API | Large mass-market and govt-linked jobs + PM Internship Scheme | Free (approval needed; contact pmu-ncs-mole@gov.in) | **Phase 2** |
| Careerjet partner API | API key, must pass user IP/UA, traffic goes to Careerjet | Broad India | Free, revenue share | Filler (optional) |
| Jooble API | Key, ~100 req/day free | Broad India | Free tier | Filler (optional) |
| Adzuna API (has India) | Key; free keys evaluation only; commercial needs a licence; attribution logo required | Medium | Paid licence | Optional |
| Indeed Publisher API | Deprecated, no new access | — | — | Not available |
| Google Cloud Talent Solution | Search/matching engine for your own jobs, not a job source | — | Paid | Maybe later for search |
| RSS feeds | Few Indian sources still publish | Low | Free | Minor |
| LinkedIn | ToS forbids | — | — | **No** |

Endpoints (public):
- Greenhouse `GET https://boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true` (https://docs.greenhouse.io/job-board)
- Lever `GET https://api.lever.co/v0/postings/{site}?mode=json` (https://github.com/lever/postings-api)
- Ashby `GET https://api.ashbyhq.com/posting-api/job-board/{name}?includeCompensation=true` (https://developers.ashbyhq.com/docs/public-job-posting-api)
- Workable `GET https://apply.workable.com/api/v1/widget/accounts/{slug}?details=true`
- SmartRecruiters `GET https://api.smartrecruiters.com/v1/companies/{id}/postings?country=in` (https://developers.smartrecruiters.com/docs/endpoints)
- Recruitee `GET https://{slug}.recruitee.com/api/offers/`
- Keka `GET https://{tenant}.keka.com/careers/api/embedjobs/default/active/{org_guid}`
- Workday `POST https://{tenant}.wdN.myworkdayjobs.com/wday/cxs/{tenant}/{site}/jobs` (20 per page)

Real-world proof: careerscan.in (a solo India job board) lists 380,000+ India jobs only from employer career pages; their warning: only ~6% of ATS boards they checked had any India jobs, so building the company list and India filter is the real work. https://dev.to/careerscan/i-checked-37000-career-portals-for-india-jobs-only-2354-had-any-24jo

**Recommendation:** Primary = ATS feeds + schema.org careers pages, curated list of companies hiring in India (start with 1,000–3,000 boards). Add NCS One after approval. Aggregator APIs only as filler, always redirecting to their URL. Always send seekers to the original apply link.

### 11.3 Pipeline design

```
[Scheduler: daily 02:00 IST]  ->  enqueue one task per source (job_sources where active)
        |
[Fetcher workers] (rate limit per host, 1–2 req/s, backoff on 429, honour robots.txt, own User-Agent with contact email)
        |
[Raw store] (raw JSON/HTML per run, keep 7 days for debugging)
        |
[Normalizer] -> common schema: title, company, locations (city/state/country codes), remote flag,
                employment type, experience, salary, skills, description (sanitised HTML), apply_url, posted_at, valid_through
        |
[India filter] by country code / Indian city+state list (not the word "India": avoids Indiana, Punjab-Pakistan)
        |
[Cleaner] strip recruiter emails/phones/names from descriptions (DPDP minimisation), drop test/demo boards
        |
[Dedupe] -> upsert into jobs
        |
[Expiry] jobs not seen in this run -> mark expired (after 2 misses), or valid_through passed
        |
[Index] update search_tsv / embeddings, send alerts for new matches
        |
[Run report] source_runs row + admin dashboard + alert if a source fails 3 days in a row
```

**Scheduler options (Kevin's stack)**
- Supabase `pg_cron` → calls a Supabase Edge Function or a Next.js route per batch (fine for <2,000 sources; Edge Functions have time limits, so batch 50 sources per call).
- Or Vercel Cron + a queue (Vercel Queues/Inngest/Trigger.dev) for retries and fan-out.
- Heavier crawling (Workday, schema.org pages) → a small worker on a VPS/Fly.io/Railway using a queue; can run several times a day for freshness.

**Dedupe**
1. Exact: `(source_type, external_id)` unique.
2. Cross-source: `fingerprint = hash(normalised company + normalised title + primary city)`; if same fingerprint within 30 days, keep one, prefer **employer-posted > ATS > careers page > aggregator**.
3. Near-duplicate: trigram similarity on title + same company (pg_trgm) for admin review.
4. `content_hash` to detect real updates (only re-index when changed).

**Freshness & expiry**
- `last_seen_at` updated every run; missing 2 runs in a row → expired.
- `valid_through` from source if present; otherwise default 45 days after first seen.
- Weekly HEAD/GET check on apply_url for a sample; 404 → expire.
- Show "Posted X days ago" and hide jobs older than 60 days from default search.

**Attribution & apply**
- Each imported job shows: "Source: Company careers page (via Greenhouse)" + link.
- Apply button = external redirect via our `/out/{job_id}` route (logs click, adds `utm_source=ourportal`), opens in new tab. No reposting of their application forms.
- Aggregator jobs: follow each provider's attribution rules (e.g., Adzuna logo).
- Employers can **claim** imported jobs ("Is this your company? Claim it") → verified → convert to native apply (needs a plan) — key upsell.
- Takedown: any company can ask to remove its jobs; honour within 48h; keep a `blocked_domains` list.
- Emit schema.org JobPosting only for **employer-posted** jobs (Google for Jobs discourages reposting others' jobs as your own).

## 12. Options for job data

| Option | What it is | Cost (indicative) | Legality / terms | When to use |
|---|---|---|---|---|
| ATS public feeds | Public JSON job lists from Greenhouse, Lever, Ashby, Workable, SmartRecruiters, Recruitee, Keka, Workday etc. | Free | Published for the public; be polite, credit source | **Primary, from day one** |
| Company careers pages (schema.org) | Pages with `JobPosting` markup made for Google for Jobs | Free | Public; follow robots.txt; credit and link back | **Primary #2** |
| Partner feeds: Adzuna, Jooble, Careerjet | Aggregator APIs | Adzuna free keys are evaluation-only, commercial needs a licence; Jooble about 100 requests/day free; Careerjet free for traffic partners | Allowed only under each partner's terms; attribution needed | Optional filler after launch |
| Indeed | Publisher API | — | Publisher API is deprecated, no new access | Not available |
| Paid data vendors: TheirStack, Coresignal, Bright Data | Licensed job datasets/APIs | TheirStack from $19/month for 1,500 jobs; Coresignal from $49/month for 2,500; Bright Data datasets from $2.50 per 1,000 records, $250 minimum | Licensed data, but check redistribution rights for showing jobs publicly | If we need volume fast or coverage of sources we can't fetch |
| LinkedIn | Partner APIs / scraping | — | Job Posting API is for posting jobs to LinkedIn and not open to new partners; scraping breaks terms | Not for importing jobs |
| National Career Service (NCS One) | Government open jobs network with signed API | Free, approval needed | Official, allowed for registered participants | Phase 2 |
| Partnerships | Direct XML/API feeds from employers, staffing firms, college placement cells | Free or revenue share | By agreement | Phase 2–3 |
| SerpApi Google Jobs | Scrapes Google Jobs results | Free 250 searches/month; $25 for 1,000; $75 for 5,000; $150 for 15,000 | SerpApi handles Google; results mix many boards, more duplicates and stale links | Research/spot checks only, not a main source |
| Scraping Naukri, Internshala, Apna, Foundit, LinkedIn | Copying other job boards | Free but costly to maintain | Breaks their terms; duplicates their content | **Avoid** |

Sources: TheirStack pricing https://theirstack.com/en/pricing ; Coresignal https://coresignal.com/pricing/ ; Bright Data jobs https://brightdata.com/products/data-feeds/jobs-data-api ; LinkedIn Job Posting API https://learn.microsoft.com/en-us/linkedin/talent/job-postings/api/overview?view=li-lts-2026-04 ; SerpApi https://serpapi.com/pricing ; Adzuna terms https://developer.adzuna.com/docs/terms_of_service ; Jooble https://in.jooble.org/api/about ; Careerjet https://www.careerjet.com/partners/api ; NCS One https://one.ncs.gov.in/

## 13. Reverse engineering: GitHub resources

Checked on GitHub on 12 Dec 2026. Stars, last push and licence as shown then. "Last push" is the last code push date. We did not run any scraper or log in anywhere.

Risk key: **Safe to reuse** = permissive licence, public data only. **Learn only** = useful to read, but licence missing, copyleft, or scrapes a job board. **Avoid** = uses logged-in or private APIs, automates accounts, or breaks terms.

### 13.1 Unofficial API wrappers / reverse-engineered API clients

| Repo | Stars | Last push | Licence | What it reveals | Risk |
|---|---|---|---|---|---|
| https://github.com/Traverser25/NopeRi | 105 | 2026-11-19 | None | Naukri private app API: login with bearer token, `/jobapi/v3/search`, recommended jobs, resume upload, easy apply; works around bot checks ("decoded BotGuard vid header") | **Avoid** |
| https://github.com/ankitbaghel01/naukri_update | 104 | 2026-09-08 | None | Playwright automation of a logged-in Naukri account: hourly profile refresh, auto-apply | **Avoid** |
| https://github.com/rameezarshad/naukri-api | 23 | 2018-01-22 | None | Old notes on Naukri's JSON endpoints | Avoid (dead, no licence) |

No solid Internshala API wrapper exists; results were tiny student projects.

### 13.2 Scrapers

| Repo | Stars | Last push | Licence | What it reveals | Risk |
|---|---|---|---|---|---|
| https://github.com/kalil0321/ats-scrapers | 229 | 2026-12-11 | MIT | 100+ ATS and careers adapters, one common job schema, free CC0 dataset | **Safe to reuse** |
| https://github.com/rishilahoti/ashby-job-scraper | 77 | 2026-12-11 | MIT + Commons Clause | 15 ATS sources, daily cron, change detection, board discovery via Common Crawl, Next.js frontend | Learn only (no resale); code ideas OK internally |
| https://github.com/speedyapply/JobSpy | 5,022 | 2026-11-20 | MIT | Naukri module calls Naukri's search API with generated `nkparam` headers; also LinkedIn, Indeed | Avoid for production (job-board APIs, ToS); fine to read the data model |
| https://github.com/spinlud/linkedin-jobs-scraper | 190 | 2026-09-13 | None | Headless-browser LinkedIn jobs scraping; README says personal/educational use | **Avoid** |
| https://github.com/Hyperion101010/naukri-scraper | 17 | 2023-05-23 | GPL-3.0 | Bulk Naukri job download by category | Avoid |
| https://github.com/omkarcloud/internshala-scraper | 1 | 2026-11-17 | MIT | Internshala listing fields (stipend, duration, applicants) | Avoid running (copies Internshala); shows field names only |
| https://github.com/voidd0/india-jobs-feed | 0 | 2026-12-06 | MIT | Scrapes Instahyre, Apna, Hirist, IIMJobs, Internshala | Avoid |

### 13.3 Clones / UI replicas

| Repo | Stars | Last push | Licence | Stack / quality | Risk |
|---|---|---|---|---|---|
| https://github.com/TusharTaral/naukri-clone | 9 | 2021-06-09 | None | JavaScript, bootcamp assignment, UI only | Learn only (low value) |
| https://github.com/SrikanthReddyBV/Internshala | 8 | 2021-08-29 | None | EJS, Masai construct-week project, UI only | Learn only (low value) |
| https://github.com/Abdullah-moiz/Job-Portal | 168 | 2025-05-16 | None | Next.js + MongoDB + Redux tutorial job board | Learn only (no licence) |

Verdict: clones are student assignments, mostly page layouts, with no employer billing or plan logic. Not worth building on.

### 13.4 Open-source job boards to build on or learn from

| Repo | Stars | Last push | Licence | Stack / what it has | Risk |
|---|---|---|---|---|---|
| https://github.com/craftled/bordful | 75 | 2026-12-12 | MIT | Next.js + Payload CMS; JobPosting JSON-LD, feeds, alerts, Stripe payment link for posting, auto expiry | **Safe to reuse** (parts / reference) |
| https://github.com/manjurulhoque/django-job-portal | 622 | 2026-12-03 | MIT | Django; seeker and employer roles, applications, REST API | Safe to reuse, but not Kevin's stack |
| https://github.com/MicroPyramid/opensource-job-portal | 493 | 2026-10-30 | MIT | Django (PeelJobs); recruiter, company admin, seeker, super admin roles; Postgres full-text search; Celery | Safe to reuse, but not Kevin's stack |
| https://github.com/aschmelyun/laravel-job-board | 171 | 2025-04-28 | MIT | Laravel; SEO listing pages, Stripe payment per listing | Safe to reuse, but not Kevin's stack |
| https://github.com/fossjobs/fossjobs | 382 | 2025-05-06 | MIT | PHP, based on jobberbase; live niche board | Learn only |
| https://github.com/jobberbase/jobberbase | 283 | 2019-01-19 | MIT | Old PHP job board | Learn only (outdated) |
| https://github.com/kiwicopple/open-source-job-board | 4 | 2021-08-04 | MIT | Next.js + Supabase starter | Learn only (tiny) |

None of these has India-style credit packs, GST invoices or subscription credits. Our billing and ledger design (section 9) is built new.

### 13.5 Architecture write-ups

| Source | What it reveals |
|---|---|
| Naukri Engineering, 2017: https://medium.com/naukri-engineering/tip-toe-through-naukri-indias-1-job-site-onedaytale-77cd3bd7eccc | PHP/Symfony, MySQL with sharding, Memcache/Redis, Elasticsearch, RabbitMQ |
| Naukri CTO interview, 2017: https://yourstory.com/2017/08/techie-tuesdays-vibhore-sharma-naukri-cto | Search built on Lucene, ML for CV matching |
| Internshala Tech blog: https://medium.com/internshala-tech/reducing-costs-and-improving-efficiency-transitioning-from-aws-rds-to-a-self-hosted-queue-system-0c56b3f1687a | PHP CodeIgniter + MySQL; morning crons precompute daily digests for about 1 million users, sent via SES |
| LinkedIn job search, 2025: https://www.linkedin.com/blog/engineering/ai/building-the-next-generation-of-job-search-at-linkedin | Two-step retrieval then ranking, semantic embeddings; useful later for matching |
| LinkedIn job recommendations: https://www.linkedin.com/blog/engineering/ai/jude-llm-based-representation-learning-for-linkedin-job-recommendations | Multi-stage ranking with personalization |

Takeaway: start with Postgres full-text search; add search engines and embeddings later. Precompute alert emails in a morning job, like Internshala.

## 14. Search and matching

- **MVP:** Postgres full-text (`tsvector`) + `pg_trgm` for typo tolerance; filters: location (city, remote), experience, salary, job type, work mode, posted date, company, source (posted/imported).
- Ranking: relevance × freshness × (featured boost) × (verified employer boost).
- **Phase 2:** Typesense or Meilisearch for fast faceted search; pgvector embeddings for "jobs like this" and seeker–job match score.
- City normalisation: Bengaluru/Bangalore, Gurugram/Gurgaon, Mumbai/Bombay etc. via alias table.

## 15. Notifications

| Event | Seeker | Employer | Channel |
|---|---|---|---|
| Application submitted / status changed | ✓ | ✓ new applicant (daily digest option) | Email, in-app |
| New jobs matching alert | ✓ daily/weekly | | Email (WhatsApp later) |
| Job about to expire (3 days, 1 day) | | ✓ | Email |
| Credits expiring | | ✓ 7 days before | Email |
| Payment success/fail, renewal pre-notice | | ✓ | Email (Razorpay also sends RBI pre-debit notice) |
| Job rejected / changes requested | | ✓ with reason | Email |

Email provider: Resend / Amazon SES with our own domain (SPF, DKIM, DMARC). Unsubscribe links on all alerts.

## 16. Anti-spam and fake-job moderation

Fake jobs ("pay ₹2,000 registration fee", work-from-home scams) are the biggest trust risk in India.

- **Company verification** before first live job (see 7.2).
- **Automatic risk score** on each job: free email domain, new account, money words (fee, deposit, registration charge, security amount), WhatsApp/Telegram only contact, salary far above market for the role, MLM terms, banned categories, duplicate text across many companies, URL shorteners.
- **Human review** for: all jobs from unverified/new companies, score above threshold, reported jobs.
- **Rules (published policy):** never ask seekers for money; no MLM; no commission-only roles shown as salaried; agencies must name client or get written consent (Internshala rule).
- **Seeker side:** "Report job" on every page; banner "We never charge seekers. Report anyone who asks for money."
- **Enforcement:** 3 strikes → company suspended, refunds at admin discretion; block domains/phones.
- Rate limits on posting and applying; CAPTCHA (Cloudflare Turnstile) on sign-up; OTP verification.
- **Extra trust features from user complaints (section 5.1):**
  - Show "Verified employer" with the check used (GSTIN, domain, documents).
  - Flag jobs that ask for any payment, deposit, training fee or certificate fee; auto-hold them.
  - Warn seekers when a recruiter moves them to WhatsApp or Telegram.
  - "Still hiring?" link check; hide jobs with dead apply links.
  - Show company reply rate and typical response time on employer profiles (fights ghosting).
  - Applications always show a status; auto-remind employers who have not viewed applications in 7 days.
  - Seeker phone and email hidden until the seeker applies (cuts spam calls).
  - Public scam-report page and quick takedown.

## 17. Legal and compliance

- **DPDP Act 2023 + Rules 2025** (Rules notified 13 Nov 2025; consent-manager rule from 13 Nov 2026; most duties from 13 May 2027 — build compliant from day one):
  - Clear notice + consent at sign-up for each purpose (applying, alerts, resume database visibility). Store consent records.
  - Resume database is **opt-in**; seekers can hide profile anytime.
  - Seekers can access, correct, delete data; withdraw consent; grievance officer contact on site.
  - Breach: notify Data Protection Board and affected users.
  - Delete inactive seeker data after a set period (e.g., 3 years), after notice.
  - Data minimisation for imports: don't store recruiter personal details from scraped text.
  - Children: block under-18 sign-ups (verifiable parental consent rules are heavy).
- **Source terms:** respect robots.txt and each ATS/aggregator's terms; identify our crawler; honour takedowns.
- **GST:** registration, 18% on plans, proper invoices (see 9.5).
- **IT Act / Intermediary Rules 2021:** publish terms, privacy policy, grievance officer; act on complaints in time.
- **Consumer Protection (E-Commerce) Rules:** clear prices, refund/cancellation policy, no dark patterns (e.g., hidden auto-renew).
- **Payments:** Razorpay handles card data (we never store cards); show auto-renew clearly.
- Get a lawyer/CA to review terms, privacy policy, SAC code before launch.

## 18. Suggested tech stack

| Layer | Choice | Why |
|---|---|---|
| Web app | Next.js (App Router) + TypeScript + Tailwind + shadcn/ui | Kevin's stack, SEO via server rendering |
| Hosting | Vercel | Simple deploys, cron, previews |
| DB/Auth/Storage | Supabase (Postgres, Auth with email/phone OTP + Google, Storage for resumes, RLS) | Kevin's stack |
| Search | Postgres FTS + pg_trgm → Typesense/Meilisearch later; pgvector for matching | Start cheap |
| Jobs/queue | Supabase pg_cron + Edge Functions, or Inngest/Trigger.dev; small worker VPS for heavy crawls | Retries, fan-out |
| Payments | Razorpay (Orders + Subscriptions + webhooks) | Best India recurring support |
| Invoices | Own PDF generator (react-pdf) with GST fields, stored in Storage | Control over format |
| Email | Resend or Amazon SES | Cheap, reliable |
| Analytics | PostHog | Funnels, feature flags |
| Monitoring | Sentry + uptime checks | |
| Anti-bot | Cloudflare Turnstile | Free |

Folder/handoff note for coding agents: migrations in `supabase/migrations`, rollbacks in `supabase/rollbacks`; never apply SQL to production without Kevin's OK.

## 19. Success metrics

| Area | Metric | 6-month target |
|---|---|---|
| Supply | Live India jobs (imported) | 20,000+ |
| Freshness | % live jobs seen in last 48h | > 95% |
| Seekers | Monthly active seekers | 25,000 |
| Seekers | Apply clicks per active seeker / month | 3+ |
| Employers | Verified employers / paying | 100 / 25 |
| Revenue | Monthly recurring revenue | ₹75,000 |
| Conversion | Free → paid employers | 15–25% |
| Trust | Fake jobs reaching seekers (reported & confirmed) | < 0.1% of jobs |
| Quality | Employer reply rate on native applications | > 40% |
| Growth | Alert signups per week (leading indicator) | 1,000+ |
| SEO | Job pages indexed / Google for Jobs impressions | Growing month on month |
| Freshness | Apply links that work on live imported jobs | > 98% |
| Trust | Reports resolved within 48 hours | > 95% |

## 20. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Chicken-and-egg: employers won't pay without seekers | High | Imports give seekers jobs from day 1; free first post; SEO pages for "jobs in {city}" |
| Import sources change endpoints or block | Medium | Many sources, per-source health alerts, polite crawling |
| Legal complaint from a company about listing its jobs | Low–Med | Attribution, redirect apply, fast takedown |
| Fake jobs damage trust | High | Verification + risk score + human review |
| Payment failures / mandate issues | Medium | Grace period, clear emails, annual as one-time |
| DPDP non-compliance by May 2027 | High | Consent records, deletion flows, DPO/grievance contact built in MVP |
| Competing with Naukri/Internshala/Apna | High | Pick a niche first (see open questions) |
| Google ranking for job pages | Medium | Only mark up own jobs, good city/role pages, fast site |

## 21. Phased roadmap (estimate)

| Phase | When (from start) | Deliverables |
|---|---|---|
| 0. Setup | Weeks 1–2 | Name/domain, GST & Razorpay KYC, legal docs draft, repo, Supabase project, design system, company list for imports; pick niche and 20–50 launch companies |
| 1. MVP | Weeks 3–10 | Seeker search/apply/tracker; employer sign-up, verification, posting, applicants; Free + Job Credits + Growth/Pro via Razorpay; invoices; daily ATS + schema.org import; admin moderation |
| 2. Growth | Months 3–5 | Resume database with unlocks; featured/urgent add-ons; claim-your-company; job alerts v2; Typesense; NCS One application; WhatsApp alerts |
| 3. Scale | Months 6–9 | Matching scores, AI JD writer, screening questions, enterprise plans, ATS integrations, mobile app/PWA, campus/internship module |

## 22. Open questions for Kevin

1. **Niche first?** Tech/startup jobs, freshers & internships (Internshala space), or blue-collar (Apna space)? It changes sources, pricing and design.
2. **Prices:** OK with ₹499 per job, ₹2,999 Growth, ₹7,999 Pro (+GST)? Or start even cheaper/free for the first 3 months to win employers?
3. **Internships:** include from day one, with Internshala-like minimum stipend rules?
4. **Resume database** (Resdex-style) in MVP or Phase 2? It needs seeker opt-in and more DPDP care.
5. **Business entity & GST:** which company/GSTIN will bill? Needed for Razorpay KYC and invoices.
6. **Brand name and domain?**
7. **Agencies/consultants:** allowed to post? With client consent rule?
8. **Seeker sign-up:** phone OTP (cost per SMS) or email OTP + Google only at start?
9. **Moderation team:** who reviews jobs and verifies companies at launch?
10. **Aggregator filler:** OK to show Careerjet/Jooble jobs (traffic leaves to them) or keep only direct employer sources?
11. **Geography:** India only, or also remote jobs from abroad open to Indians?

## 23. Sources

- Naukri recruiter job posting guide — https://www.naukri.com/blog/recruiter-job-posting/
- Naukri paid plans release (Jan 2026) — https://www.tribuneindia.com/news/business/from-free-to-premium-how-naukri-supports-business-hiring-needs/
- Naukri posting plans summary 2026 — https://www.weekday.works/post/naukri-job-posting
- Naukri Resdex — https://www.naukri.com/recruit/buy-resume-database-access-packages
- Naukri Resdex quota — https://www.naukri.com/blog/recruiter-resdex/
- Resdex price review — https://www.hirin.ai/blog/naukri-resdex/
- Internshala Smart Hire — https://internshala.com/employer/smart-hire/
- Internshala post a job — https://internshala.com/post-job/
- Internshala payment & refund FAQ — https://internshala.com/employer/help_center_faq/19/
- Internshala plans summary (Oct–Dec 2026) — https://www.lineupx.com/blogs/is-internshala-free-for-companies
- Apna pricing — https://employer.apna.co/pricing , https://subscriptions.apna.co/
- Indeed India pricing — https://in.indeed.com/hire/pricing
- Foundit pricing summary — https://internshala.com/blog/employer-monster-job-posting-price/
- Wellfound pricing — https://wellfound.com/recruit/pricing
- Cutshort pricing — https://cutshort.io/pricing
- LinkedIn User Agreement — https://www.linkedin.com/legal/user-agreement
- hiQ v. LinkedIn consent judgment — https://infobytes.orrick.com/2022-12-14/parties-reach-agreement-resolve-data-scraping-allegations/
- DPDP Rules 2025 gazette — https://egazette.gov.in/WriteReadData/2025/267647.pdf
- DPDP publicly available data note — https://shifter.io/blog/india-dpdp-act-publicly-available-data
- Greenhouse Job Board API — https://docs.greenhouse.io/job-board
- Lever Postings API — https://github.com/lever/postings-api
- Ashby Job Postings API — https://developers.ashbyhq.com/docs/public-job-posting-api
- SmartRecruiters API — https://developers.smartrecruiters.com/docs/endpoints
- India ATS feeds field notes — https://dev.to/careerscan/i-checked-37000-career-portals-for-india-jobs-only-2354-had-any-24jo
- Google JobPosting structured data — https://developers.google.com/search/docs/appearance/structured-data/job-posting
- Adzuna API terms — https://developer.adzuna.com/docs/terms_of_service
- Jooble API — https://in.jooble.org/api/about
- Careerjet API — https://www.careerjet.com/partners/api
- Indeed Publisher API status — https://jobspipe.dev/blog/indeed-publisher-api
- NCS One — https://one.ncs.gov.in/
- Razorpay pricing — https://razorpay.com/blog/razorpay-payment-gateway-pricing-explained/
- Razorpay Subscriptions methods — https://razorpay.com/docs/payments/subscriptions/supported-payment-methods?preferred-country=IN
- Cashfree charges — https://www.cashfree.com/payment-gateway-charges/
- Cashfree UPI Autopay — https://www.cashfree.com/docs/payments/subscription/upi-autopay
- Stripe India recurring — https://docs.stripe.com/india-recurring-payments
- RBI e-mandate directions — https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=13374
- GST e-invoice portal — https://einvoice.gst.gov.in/
- Reddit r/developersIndia scam calls — https://www.reddit.com/r/developersIndia/comments/1g3eigd/wtf_is_wrong_with_naukricom_people_are_trying_to/
- Reddit LTTS impersonation — https://www.reddit.com/r/developersIndia/comments/1lb42n5/this_has_to_be_a_scam_someone_pretending_to_be/
- Reddit in-person scam interview — https://www.reddit.com/r/developersIndia/comments/1nk3eix/went_for_a_job_interview_applied_from_naukari/
- Reddit Tech Mahindra scam on Internshala — https://www.reddit.com/r/mumbai/comments/1o8x03z/tech_mahindra_job_scam_at_internshala/
- Reddit Internshala scammers — https://www.reddit.com/r/InternshipsIndia/comments/1pntkl9/i_am_tired_of_scammers_in_internshala_now/
- Reddit Apna scam — https://www.reddit.com/r/kanpur/comments/1mp94cr/job_scam_on_apna/
- Reddit premium subscriptions — https://www.reddit.com/r/IndiaCareers/comments/1nf2z24/job_portals_premium_subscription_worth_it/
- Naukri Fast Forward refund policy — https://resume.naukri.com/frequently-asked-questions-faq/what-is-your-refund-policy-if-i-am-not-satisfied-with-these-services/
- Reddit Foundit premium complaint — https://www.reddit.com/r/jobsearch/comments/1pzt6x4/warning_the_foundit_premium_service_trap_a/
- Reddit freshers portals — https://www.reddit.com/r/developersIndia/comments/1t83cqc/which_job_portalswebsites_are_actually_working/
- Reddit employer screening pain — https://www.reddit.com/r/Recruitment/comments/1njb3lz/we_posted_a_role_for_a_senior_ai_engineer_salary/
- Indie Hackers first paying customer — https://www.indiehackers.com/post/show-ih-how-i-got-my-first-paying-customer-in-10-days-19f79a37a4
- Remote OK story — https://levels.io/remote-ok
- Ask HN job board — https://news.ycombinator.com/item?id=28549316
- Aggregation playbook — https://easyboard.co/blog/never-launch-an-empty-job-board
- CareerScan about — https://careerscan.in/about
- Hiring.Camp about — https://hiring.camp/about
- Duplicate jobs across aggregators — https://www.joveo.com/blog/handling-duplicate-job-postings-across-aggregators/
- Google Indexing API — https://developers.google.com/search/apis/indexing-api/v3/using-api
- TheirStack pricing — https://theirstack.com/en/pricing
- Coresignal pricing — https://coresignal.com/pricing/
- Bright Data jobs data — https://brightdata.com/products/data-feeds/jobs-data-api
- LinkedIn Job Posting API — https://learn.microsoft.com/en-us/linkedin/talent/job-postings/api/overview?view=li-lts-2026-04
- SerpApi pricing — https://serpapi.com/pricing
- Naukri engineering blog — https://medium.com/naukri-engineering/tip-toe-through-naukri-indias-1-job-site-onedaytale-77cd3bd7eccc
- Internshala tech blog — https://medium.com/internshala-tech/reducing-costs-and-improving-efficiency-transitioning-from-aws-rds-to-a-self-hosted-queue-system-0c56b3f1687a
- LinkedIn engineering job search — https://www.linkedin.com/blog/engineering/ai/building-the-next-generation-of-job-search-at-linkedin
- GitHub repos: see section 13 for links
