-- supabase/seed_demo.sql
-- STAGING / LOCAL DEMO ONLY — NEVER RUN ON PRODUCTION.
-- Idempotent seed populating:
--   - Passwordless confirmed admin user dev@viralinbound.in (profiles.role = 'admin', owner of Kestrel Pay)
--   - Verified employer admin employer@kestrelpay.example.in (profiles.role = 'employer', admin of Kestrel Pay)
--   - Pending/flagged agency owner agency@quickhire.example.in (profiles.role = 'employer', owner of QuickHire Consultants)
--   - Active job seeker ananya.verma@example.in (profiles.role = 'seeker', applicant #1 on Free intern, saved job + alert)
--   - Remaining synthetic seeker accounts (@example.in, unconfirmed placeholders; never login-capable)
--   - Passwords are NEVER committed here; set per-environment in SQL Editor via extensions.crypt(..., extensions.gen_salt('bf'))
--   - 4 companies (verified Kestrel Pay, 2 imported ATS, 1 pending agency QuickHire Consultants)
--   - 1 non-PoC pending verification submission (linkedin_url) for QuickHire Consultants
--   - 6 jobs (1 live paid native, 1 live Free native, 3 live imported ATS, 1 flagged scam job)
--   - 25 applications (23 on Free job -> #1-#20 visible masked, #21-#23 locked; 2 on paid job -> pass + fail knockout)
--   - Saved jobs + daily job alerts for dev@viralinbound.in and ananya.verma@example.in
--   - 1 open fee_scam report on the flagged job
--   - 1 pending team join request on Kestrel Pay
--   - 3 ATS job sources + 3 source runs
--   - 1 paid order + order_item + payment + GST invoice (JP/26-27/00001, 14 chars, IGST 18%) + 2 credit ledger rows (+3 -1 = 2 remaining)
--
-- Note: Lookups use natural keys (plan_prices.code), never hardcoded generated IDs.
--       Safe to re-run (ON CONFLICT DO NOTHING).

begin;

-- ---------------------------------------------------------------------------
-- 1. Admin user (passwordless, confirmed, GoTrue-compatible empty token fields)
--    Set a password or send OTP/invite via Supabase Dashboard -> Auth -> Users.
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  confirmation_token,
  recovery_token,
  email_change_token_new,
  email_change,
  raw_app_meta_data,
  raw_user_meta_data,
  is_super_admin,
  created_at,
  updated_at,
  is_sso_user,
  is_anonymous
)
values (
  '00000000-0000-0000-0000-000000000000',
  '10000000-0000-4000-8000-000000000001',
  'authenticated',
  'authenticated',
  'dev@viralinbound.in',
  '',
  now(),
  '',
  '',
  '',
  '',
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{"full_name":"Ashutosh Choudhary (Admin)"}'::jsonb,
  false,
  now() - interval '10 days',
  now(),
  false,
  false
)
on conflict (id) do nothing;

insert into auth.identities (
  id,
  user_id,
  provider_id,
  identity_data,
  provider,
  last_sign_in_at,
  created_at,
  updated_at
)
values (
  '11000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  jsonb_build_object(
    'sub', '10000000-0000-4000-8000-000000000001',
    'email', 'dev@viralinbound.in',
    'email_verified', true,
    'phone_verified', false
  ),
  'email',
  now() - interval '1 day',
  now() - interval '10 days',
  now()
)
on conflict (provider_id, provider) do nothing;

-- Promote admin & ensure profile exists even if trigger was disabled in a scratch env
insert into public.profiles (id, role, full_name, email, city)
values (
  '10000000-0000-4000-8000-000000000001',
  'admin',
  'Ashutosh Choudhary (Admin)',
  'dev@viralinbound.in',
  'Bhagalpur'
)
on conflict (id) do update
  set role = 'admin',
      full_name = case when public.profiles.full_name = '' then excluded.full_name else public.profiles.full_name end,
      email = excluded.email,
      city = coalesce(public.profiles.city, excluded.city);

insert into public.seeker_profiles (
  user_id, headline, experience_years, skills, current_city, preferred_cities,
  notice_period_days, expected_ctc_inr, highest_degree, db_visibility_opt_in
)
values (
  '10000000-0000-4000-8000-000000000001',
  'Full-Stack Engineer · Next.js, TypeScript & Supabase',
  4.0,
  array['Next.js', 'TypeScript', 'PostgreSQL', 'Supabase'],
  'Bhagalpur',
  array['Bengaluru', 'Remote'],
  15,
  1800000,
  'B.Tech (Computer Science)',
  false
)
on conflict (user_id) do nothing;

insert into public.consents (id, user_id, purpose, notice_version, given_at)
values
  ('12000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'account_core', '2026-12-v2.1', now() - interval '10 days'),
  ('12000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'job_alerts', '2026-12-v2.1', now() - interval '4 days')
on conflict (id) do nothing;

-- Synthetic placeholder users for seeded applicants + pending join request (cannot sign in)
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  raw_app_meta_data, raw_user_meta_data, is_super_admin, created_at, updated_at, is_sso_user, is_anonymous
)
select
  '00000000-0000-0000-0000-000000000000',
  ('10000000-0000-4000-8000-' || lpad((100 + g)::text, 12, '0'))::uuid,
  'authenticated',
  'authenticated',
  case
    when g = 1 then 'ananya.verma@example.in'
    when g = 24 then 'rohan.mehta@example.in'
    when g = 25 then 'priya.nair@example.in'
    when g = 26 then 'rohan.talent@kestrelpay.example.in'
    else 'candidate' || g::text || '@example.in'
  end,
  '',
  '', '', '', '',
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object(
    'full_name',
    case
      when g = 1 then 'Ananya Verma'
      when g = 24 then 'Rohan Mehta'
      when g = 25 then 'Priya Nair'
      when g = 26 then 'Rohan Talent'
      else 'Candidate ' || g::text
    end
  ),
  false,
  now() - interval '10 days',
  now(),
  false,
  false
from generate_series(1, 26) as g
on conflict (id) do nothing;

update public.profiles p
set
  phone = case
    when p.email = 'ananya.verma@example.in' then '+91 98765 10001'
    when p.email = 'rohan.mehta@example.in' then '+91 98765 10024'
    when p.email = 'priya.nair@example.in' then '+91 98765 10025'
    else '+91 98765 ' || lpad((10000 + right(p.id::text, 2)::int)::text, 5, '0')
  end,
  city = case
    when p.email = 'rohan.mehta@example.in' then 'Bengaluru'
    when p.email = 'priya.nair@example.in' then 'Kochi'
    else (array['Bengaluru', 'Patna', 'Pune', 'Hyderabad', 'Bhagalpur'])[1 + (right(p.id::text, 2)::int % 5)]
  end
where p.id <> '10000000-0000-4000-8000-000000000001'
  and p.email like '%@example.in';

insert into public.seeker_profiles (user_id, headline, experience_years, current_city, notice_period_days)
select
  ('10000000-0000-4000-8000-' || lpad((100 + g)::text, 12, '0'))::uuid,
  case
    when g = 24 then 'Senior Frontend Engineer · 4.5 yrs Next.js/TS'
    when g = 25 then 'Frontend Developer · 1 yr React'
    when g % 2 = 0 then 'MCA · TypeScript & Postgres'
    else 'B.Tech CS · Node.js & SQL'
  end,
  case when g = 24 then 4.5 when g = 25 then 1.0 else 0.5 end,
  case when g = 24 then 'Bengaluru' when g = 25 then 'Kochi' else (array['Bengaluru', 'Patna', 'Pune', 'Hyderabad', 'Bhagalpur'])[1 + (g % 5)] end,
  case when g = 24 then 15 when g = 25 then 60 else (array[0, 15, 30])[1 + (g % 3)] end
from generate_series(1, 25) as g
on conflict (user_id) do nothing;

-- ---------------------------------------------------------------------------
-- 2. Companies (4) + membership + non-PoC verification submission
-- ---------------------------------------------------------------------------
insert into public.companies (
  id, name, slug, source, claimed, website, domain, description, gstin, legal_name,
  billing_state_code, billing_address, is_agency, verification_status, verified_methods,
  verified_at, risk_score, strikes, is_suspended, approved_jobs_count, reply_rate_pct,
  median_response_hours, created_by
)
values
  (
    '20000000-0000-4000-8000-000000000001',
    'Kestrel Pay',
    'kestrel-pay',
    'employer',
    true,
    'https://kestrelpay.example.in',
    'kestrelpay.example.in',
    'B2B payments infrastructure startup based in Bengaluru & Patna building UPI reconciliation APIs.',
    '29AABCK1234F1Z5',
    'Kestrel Pay Technologies Pvt Ltd',
    '29',
    'Indiranagar, Bengaluru, Karnataka',
    false,
    'verified',
    array['work_email_domain', 'dns_txt']::public.verification_method[],
    now() - interval '9 days',
    5,
    0,
    false,
    3,
    84.00,
    18.00,
    '10000000-0000-4000-8000-000000000001'
  ),
  (
    '20000000-0000-4000-8000-000000000002',
    'Razorflow Cloud',
    'razorflow-cloud',
    'import',
    false,
    'https://razorflow.example.com',
    'razorflow.example.com',
    'Developer observability platform imported directly from their public Greenhouse board.',
    null, null, null, null,
    false, 'unverified', '{}'::public.verification_method[], null,
    0, 0, false, 0, null, null, null
  ),
  (
    '20000000-0000-4000-8000-000000000003',
    'Indigo Freight Systems',
    'indigo-freight-systems',
    'import',
    false,
    'https://indigofreight.example.in',
    'indigofreight.example.in',
    'Supply-chain SaaS imported directly from their public Ashby job board.',
    null, null, null, null,
    false, 'unverified', '{}'::public.verification_method[], null,
    0, 0, false, 0, null, null, null
  ),
  (
    '20000000-0000-4000-8000-000000000004',
    'QuickHire Consultants',
    'quickhire-consultants',
    'employer',
    true,
    null, null,
    'Unverified agency posting held automatically for manual moderation.',
    null, null, '10', null,
    true, 'pending', '{}'::public.verification_method[], null,
    85, 1, false, 0, 12.00, 192.00, '10000000-0000-4000-8000-000000000001'
  )
on conflict (id) do nothing;

-- Role-based staging test accounts (employer + agency owner; passwords set out-of-band, never in git)
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  raw_app_meta_data, raw_user_meta_data, is_super_admin, created_at, updated_at,
  is_sso_user, is_anonymous
)
values
  (
    '00000000-0000-0000-0000-000000000000',
    '10000000-0000-4000-8000-000000000002',
    'authenticated', 'authenticated', 'employer@kestrelpay.example.in', '', now(),
    '', '', '', '',
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Meera Rao (Employer)"}'::jsonb,
    false, now() - interval '9 days', now(), false, false
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '10000000-0000-4000-8000-000000000003',
    'authenticated', 'authenticated', 'agency@quickhire.example.in', '', now(),
    '', '', '', '',
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Vikram Shah (Agency)"}'::jsonb,
    false, now() - interval '8 days', now(), false, false
  )
on conflict (id) do nothing;

insert into auth.identities (
  id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
)
values
  (
    '11000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000002',
    jsonb_build_object('sub', '10000000-0000-4000-8000-000000000002', 'email', 'employer@kestrelpay.example.in', 'email_verified', true, 'phone_verified', false),
    'email', now() - interval '1 day', now() - interval '9 days', now()
  ),
  (
    '11000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000003',
    jsonb_build_object('sub', '10000000-0000-4000-8000-000000000003', 'email', 'agency@quickhire.example.in', 'email_verified', true, 'phone_verified', false),
    'email', now() - interval '1 day', now() - interval '8 days', now()
  )
on conflict (provider_id, provider) do nothing;

insert into public.profiles (id, role, full_name, email, city)
values
  ('10000000-0000-4000-8000-000000000002', 'employer', 'Meera Rao (Employer)', 'employer@kestrelpay.example.in', 'Bengaluru'),
  ('10000000-0000-4000-8000-000000000003', 'employer', 'Vikram Shah (Agency)', 'agency@quickhire.example.in', 'Patna')
on conflict (id) do update
  set role = excluded.role,
      full_name = case when public.profiles.full_name = '' then excluded.full_name else public.profiles.full_name end,
      email = excluded.email,
      city = coalesce(public.profiles.city, excluded.city);

insert into public.consents (id, user_id, purpose, notice_version, given_at)
values
  ('12000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002', 'account_core', '2026-12-v2.1', now() - interval '9 days'),
  ('12000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000003', 'account_core', '2026-12-v2.1', now() - interval '8 days'),
  ('12000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000101', 'account_core', '2026-12-v2.1', now() - interval '10 days'),
  ('12000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000101', 'job_alerts', '2026-12-v2.1', now() - interval '4 days')
on conflict (id) do nothing;

-- Promote Ananya Verma (applicant #1 on Free intern) to confirmed login-capable seeker account
update auth.users
set email_confirmed_at = coalesce(email_confirmed_at, now())
where id = '10000000-0000-4000-8000-000000000101';

insert into auth.identities (
  id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
)
values (
  '11000000-0000-4000-8000-000000000101',
  '10000000-0000-4000-8000-000000000101',
  '10000000-0000-4000-8000-000000000101',
  jsonb_build_object('sub', '10000000-0000-4000-8000-000000000101', 'email', 'ananya.verma@example.in', 'email_verified', true, 'phone_verified', false),
  'email', now() - interval '1 day', now() - interval '10 days', now()
)
on conflict (provider_id, provider) do nothing;

insert into public.company_members (company_id, user_id, role)
values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'owner'),
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 'admin'),
  ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000003', 'owner')
on conflict (company_id, user_id) do nothing;

insert into public.company_verifications (
  id, company_id, method, is_proof_of_control, evidence, status, submitted_by, created_at
)
values (
  '21000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000004',
  'linkedin_url',
  false,
  '{"url":"https://www.linkedin.com/company/quickhire-consultants"}'::jsonb,
  'pending',
  '10000000-0000-4000-8000-000000000001',
  now() - interval '1 day'
)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 3. ATS job sources + run logs
-- ---------------------------------------------------------------------------
insert into public.job_sources (
  id, source_type, company_id, company_name, board_token, feed_url, active,
  robots_ok, consecutive_failures, last_run_at, last_status
)
values
  (
    '30000000-0000-4000-8000-000000000001',
    'greenhouse',
    '20000000-0000-4000-8000-000000000002',
    'Razorflow Cloud',
    'razorflow',
    null,
    true, true, 0, now() - interval '5 hours', 'success'
  ),
  (
    '30000000-0000-4000-8000-000000000002',
    'ashby',
    '20000000-0000-4000-8000-000000000003',
    'Indigo Freight Systems',
    'indigofreight',
    null,
    true, true, 0, now() - interval '5 hours', 'success'
  ),
  (
    '30000000-0000-4000-8000-000000000003',
    'keka',
    null,
    'Sample Indian SMB (Keka)',
    null,
    'https://sample.keka.com/careers/api/embedjobs/default/active/example-guid',
    false, true, 3, now() - interval '28 hours', 'failed'
  )
on conflict (id) do nothing;

insert into public.source_runs (
  source_id, started_at, finished_at, status, fetched_count, inserted_count, updated_count, expired_count, errors
)
select
  s.source_id, s.started_at, s.finished_at, s.status, s.fetched_count, s.inserted_count, s.updated_count, s.expired_count, s.errors
from (
  values
    ('30000000-0000-4000-8000-000000000001'::uuid, now() - interval '5 hours 2 minutes', now() - interval '5 hours', 'success', 42, 6, 4, 2, '[]'::jsonb),
    ('30000000-0000-4000-8000-000000000002'::uuid, now() - interval '5 hours 1 minute', now() - interval '5 hours', 'success', 18, 3, 2, 1, '[]'::jsonb),
    ('30000000-0000-4000-8000-000000000003'::uuid, now() - interval '28 hours 1 minute', now() - interval '28 hours', 'failed', 0, 0, 0, 0, '["HTTP 404 from sample endpoint"]'::jsonb)
) as s(source_id, started_at, finished_at, status, fetched_count, inserted_count, updated_count, expired_count, errors)
where not exists (
  select 1 from public.source_runs existing where existing.source_id = s.source_id
);

-- ---------------------------------------------------------------------------
-- 4. Jobs (6)
-- ---------------------------------------------------------------------------
insert into public.jobs (
  id, company_id, source_id, source_type, external_id, slug, title, department,
  description_html, description_text, employment_type, work_mode, locations,
  primary_city, country_code, remote_india_eligible, currency, salary_min, salary_max,
  salary_period, salary_annual_inr_min, salary_annual_inr_max, stipend_monthly_inr,
  experience_min, experience_max, notice_period_max_days, shift_type, degree_requirement,
  bond_disclosure, skills, category, screening_questions, apply_type, apply_url,
  is_free_post, visible_applicants_cap, contacts_masked, is_urgent, featured_until,
  status, risk_score, risk_reasons, report_count, posted_at, valid_through, last_seen_at, created_by
)
values
  (
    '40000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    null, 'employer', null,
    'senior-nextjs-engineer-kestrel-pay-bengaluru',
    'Senior Next.js & TypeScript Engineer',
    'Platform Engineering',
    '<p>Build merchant dashboards, checkout flows, and GST invoicing tools on Next.js App Router, TypeScript, and Postgres/Supabase.</p><h3>What you will own</h3><ul><li>Ship low-latency search and webhook observability UIs</li><li>Partner directly with product and payments engineering</li><li>Maintain strict security boundaries (RLS, CSP, sanitization)</li></ul>',
    'Build merchant dashboards, checkout flows, and GST invoicing tools on Next.js App Router, TypeScript, and Postgres/Supabase. Ship low-latency search and webhook observability UIs.',
    'full_time', 'hybrid',
    '[{"city":"Bengaluru","state":"Karnataka","state_code":"29","country":"IN"},{"city":"Remote","state":"All India","state_code":"00","country":"IN"}]'::jsonb,
    'Bengaluru', 'IN', true, 'INR', 2400000, 3600000, 'year', 2400000, 3600000, null,
    3, 7, 30, 'day', 'Any graduate / equivalent experience', 'none',
    array['Next.js', 'TypeScript', 'PostgreSQL', 'Supabase', 'Tailwind CSS'],
    'engineering',
    '[{"id":"sq-1","prompt":"Do you have 2+ years shipping production Next.js App Router apps?","type":"yes_no","required":true,"knockout_value":"yes"},{"id":"sq-2","prompt":"Current notice period (in days)?","type":"number","required":true}]'::jsonb,
    'native', null, false, null, false, true, now() + interval '6 days',
    'live', 0, '[]'::jsonb, 0, now() - interval '2 days', now() + interval '28 days', now(),
    '10000000-0000-4000-8000-000000000001'
  ),
  (
    '40000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000001',
    null, 'employer', null,
    'backend-intern-nodejs-postgres-kestrel-pay',
    'Backend Engineering Intern (Node.js / Postgres)',
    'Core API',
    '<p>6-month paid internship with full-time PPO opportunity. Work on idempotent Razorpay webhooks, ledger integrity, and cron jobs.</p><ul><li>Paid monthly stipend disclosed upfront</li><li>No bond, no unpaid trial tasks</li></ul>',
    '6-month paid internship with full-time PPO opportunity. Work on idempotent Razorpay webhooks, ledger integrity, and cron jobs. Paid monthly stipend disclosed upfront.',
    'internship', 'remote',
    '[{"city":"Remote","state":"All India","state_code":"00","country":"IN"}]'::jsonb,
    'Remote', 'IN', true, 'INR', 35000, 45000, 'stipend_month', 420000, 540000, 35000,
    0, 1, 15, 'flexible', 'B.Tech / BCA / MCA (2026-2027 batch)', 'none',
    array['Node.js', 'TypeScript', 'SQL', 'REST APIs'],
    'engineering',
    '[{"id":"sq-i1","prompt":"Share a GitHub repo or live link you built solo.","type":"text","required":true}]'::jsonb,
    'native', null, true, 20, true, false, null,
    'live', 0, '[]'::jsonb, 0, now() - interval '4 days', now() + interval '11 days', now(),
    '10000000-0000-4000-8000-000000000001'
  ),
  (
    '40000000-0000-4000-8000-000000000003',
    '20000000-0000-4000-8000-000000000002',
    '30000000-0000-4000-8000-000000000001', 'greenhouse', '4829104',
    'staff-go-engineer-razorflow-cloud-hyderabad',
    'Staff Backend Engineer (Go / ClickHouse)',
    'Telemetry Ingestion',
    '<p>Imported from official Greenhouse careers board. Scale high-cardinality log ingestion pipelines processing billions of spans daily from our Hyderabad engineering hub.</p>',
    'Imported from official Greenhouse careers board. Scale high-cardinality log ingestion pipelines processing billions of spans daily from our Hyderabad engineering hub.',
    'full_time', 'hybrid',
    '[{"city":"Hyderabad","state":"Telangana","state_code":"36","country":"IN"}]'::jsonb,
    'Hyderabad', 'IN', false, 'INR', 4500000, 6200000, 'year', 4500000, 6200000, null,
    6, 12, 60, 'day', 'B.Tech CS or equivalent', 'none',
    array['Go', 'ClickHouse', 'Kafka', 'Kubernetes'],
    'engineering', '[]'::jsonb,
    'external', 'https://boards.greenhouse.io/razorflow/jobs/4829104',
    false, null, false, false, null,
    'live', 0, '[]'::jsonb, 0, now() - interval '1 day', now() + interval '29 days', now(), null
  ),
  (
    '40000000-0000-4000-8000-000000000004',
    '20000000-0000-4000-8000-000000000003',
    '30000000-0000-4000-8000-000000000002', 'ashby', 'product-designer-pune',
    'product-designer-indigo-freight-pune',
    'Product Designer — Workflows & Mobile Ops',
    'Design',
    '<p>Imported from official Ashby careers board. Design fast, mobile-first logistics tools used by fleet operators across Tier 1-3 Indian cities.</p>',
    'Imported from official Ashby careers board. Design fast, mobile-first logistics tools used by fleet operators across Tier 1-3 Indian cities.',
    'full_time', 'onsite',
    '[{"city":"Pune","state":"Maharashtra","state_code":"27","country":"IN"}]'::jsonb,
    'Pune', 'IN', false, 'INR', 1500000, 2400000, 'year', 1500000, 2400000, null,
    2, 5, 30, 'day', 'Design / Engineering / Self-taught portfolio', 'none',
    array['Figma', 'Design Systems', 'UX Research', 'Mobile UX'],
    'design', '[]'::jsonb,
    'external', 'https://jobs.ashbyhq.com/indigofreight/product-designer-pune',
    false, null, false, false, null,
    'live', 0, '[]'::jsonb, 0, now() - interval '5 days', now() + interval '25 days', now(), null
  ),
  (
    '40000000-0000-4000-8000-000000000005',
    '20000000-0000-4000-8000-000000000002',
    '30000000-0000-4000-8000-000000000001', 'greenhouse', '4829299',
    'frontend-react-engineer-gurugram-razorflow',
    'Frontend Engineer (React / Performance)',
    'Web Platform',
    '<p>Imported from official Greenhouse careers board. Build real-time trace explorers with tight LCP/INP budgets for engineering teams across India.</p>',
    'Imported from official Greenhouse careers board. Build real-time trace explorers with tight LCP/INP budgets.',
    'full_time', 'hybrid',
    '[{"city":"Gurugram","state":"Haryana","state_code":"06","country":"IN"}]'::jsonb,
    'Gurugram', 'IN', false, 'INR', 1800000, 2800000, 'year', 1800000, 2800000, null,
    2, 5, 45, 'day', 'Any graduate', 'none',
    array['React', 'TypeScript', 'Web Performance', 'CSS'],
    'engineering', '[]'::jsonb,
    'external', 'https://boards.greenhouse.io/razorflow/jobs/4829299',
    false, null, false, false, null,
    'live', 0, '[]'::jsonb, 0, now() - interval '7 days', now() + interval '23 days', now(), null
  ),
  (
    '40000000-0000-4000-8000-000000000006',
    '20000000-0000-4000-8000-000000000004',
    null, 'employer', null,
    'urgent-work-from-home-typing-quickhire',
    'Urgent Work From Home Typing Job - Earn ₹5000 Daily',
    null,
    '<p>Pay ₹1,500 refundable registration fee to start. WhatsApp only on Telegram/WhatsApp.</p>',
    'Pay ₹1,500 refundable registration fee to start. WhatsApp only on Telegram/WhatsApp.',
    'part_time', 'remote',
    '[{"city":"Remote","state":"All India","state_code":"00","country":"IN"}]'::jsonb,
    'Remote', 'IN', true, 'INR', 600000, 1800000, 'year', 600000, 1800000, null,
    0, 2, null, 'flexible', null, 'unknown',
    array[]::text[],
    'operations', '[]'::jsonb,
    'native', null, true, 20, true, false, null,
    'flagged', 100,
    '["Mentions upfront fee or deposit","Requests payment from applicant","WhatsApp/Telegram-only hiring contact","Classic work-from-home scam phrasing"]'::jsonb,
    2, now() - interval '1 day', now() + interval '14 days', now(),
    '10000000-0000-4000-8000-000000000001'
  )
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 5. Applications (23 on Free job -> proves 20 visible / 3 locked; 2 on paid job -> pass/fail knockout)
-- ---------------------------------------------------------------------------
insert into public.applications (
  id, job_id, seeker_id, status, answers, jd_snapshot, created_at, status_updated_at
)
select
  ('50000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
  '40000000-0000-4000-8000-000000000002',
  ('10000000-0000-4000-8000-' || lpad((100 + g)::text, 12, '0'))::uuid,
  case when g = 1 then 'shortlisted'::public.application_status when g <= 4 then 'viewed'::public.application_status else 'applied'::public.application_status end,
  jsonb_build_object('sq-i1', 'https://github.com/example/project-' || g::text),
  '{"title":"Backend Engineering Intern (Node.js / Postgres)","salary_min":35000,"salary_max":45000,"currency":"INR","salary_period":"stipend_month","bond_disclosure":"none","work_mode":"remote","description_text":"6-month paid internship with full-time PPO opportunity."}'::jsonb,
  now() - make_interval(hours => (92 - g * 2)),
  now() - interval '1 day'
from generate_series(1, 23) as g
on conflict (job_id, seeker_id) do nothing;

insert into public.applications (
  id, job_id, seeker_id, status, answers, jd_snapshot, created_at, status_updated_at
)
values
  (
    '50000000-0000-4000-8000-000000000024',
    '40000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000124',
    'interview',
    '{"sq-1":"yes","sq-2":"15"}'::jsonb,
    '{"title":"Senior Next.js & TypeScript Engineer","salary_min":2400000,"salary_max":3600000,"currency":"INR","salary_period":"year","bond_disclosure":"none","work_mode":"hybrid","description_text":"Build merchant dashboards, checkout flows, and GST invoicing tools."}'::jsonb,
    now() - interval '36 hours',
    now() - interval '12 hours'
  ),
  (
    '50000000-0000-4000-8000-000000000025',
    '40000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000125',
    'applied',
    '{"sq-1":"no","sq-2":"60"}'::jsonb,
    '{"title":"Senior Next.js & TypeScript Engineer","salary_min":2400000,"salary_max":3600000,"currency":"INR","salary_period":"year","bond_disclosure":"none","work_mode":"hybrid","description_text":"Build merchant dashboards, checkout flows, and GST invoicing tools."}'::jsonb,
    now() - interval '24 hours',
    now() - interval '24 hours'
  )
on conflict (job_id, seeker_id) do nothing;

-- ---------------------------------------------------------------------------
-- 6. Saved job, job alert, report, and pending team join request
-- ---------------------------------------------------------------------------
insert into public.saved_jobs (seeker_id, job_id)
values
  ('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000003'),
  ('10000000-0000-4000-8000-000000000101', '40000000-0000-4000-8000-000000000003')
on conflict (seeker_id, job_id) do nothing;

insert into public.job_alerts (id, seeker_id, query, frequency, unsubscribe_token, active)
values
  (
    '60000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    '{"q":"TypeScript","city":"Bengaluru"}'::jsonb,
    'daily',
    'staging-seed-unsub-token-0001',
    true
  ),
  (
    '60000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000101',
    '{"q":"Next.js","city":"Remote"}'::jsonb,
    'daily',
    'staging-seed-unsub-token-0002',
    true
  )
on conflict (id) do nothing;

insert into public.reports (
  id, job_id, company_id, reporter_id, reporter_email, reason, details, status, created_at
)
values (
  '70000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000006',
  '20000000-0000-4000-8000-000000000004',
  null,
  'seeker@example.in',
  'fee_scam',
  'Asked for ₹1,500 deposit on Telegram before interview.',
  'open',
  now() - interval '12 hours'
)
on conflict (id) do nothing;

insert into public.team_join_requests (id, company_id, user_id, email, status, created_at)
values (
  '80000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000126',
  'rohan.talent@kestrelpay.example.in',
  'pending',
  now() - interval '18 hours'
)
on conflict (company_id, user_id) do nothing;

-- ---------------------------------------------------------------------------
-- 7. Sample paid order, GST invoice (<=16 chars), and credit ledger (+3 - 1 = 2 credits)
--    Seller state = 10 (Bihar), Buyer state = 29 (Karnataka) -> inter-state IGST 18%
-- ---------------------------------------------------------------------------
insert into public.orders (
  id, company_id, created_by, subtotal_paise, gst_paise, total_paise, currency,
  billing_name, billing_gstin, billing_state_code, billing_address, status, razorpay_order_id, created_at
)
values (
  '90000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  129900, 23382, 153282, 'INR',
  'Kestrel Pay Technologies Pvt Ltd',
  '29AABCK1234F1Z5',
  '29',
  'Indiranagar, Bengaluru, Karnataka',
  'paid',
  'order_seed_demo_0001',
  now() - interval '5 days'
)
on conflict (id) do nothing;

insert into public.order_items (
  id, order_id, plan_price_id, description, qty, unit_price_paise, gst_rate, line_subtotal_paise
)
select
  '91000000-0000-4000-8000-000000000001',
  '90000000-0000-4000-8000-000000000001',
  pp.id,
  '3 Job Credits Pack (90d validity)',
  1, 129900, 18.00, 129900
from public.plan_prices pp
where pp.code = 'credit_3_v1'
on conflict (id) do nothing;

insert into public.payments (
  id, order_id, razorpay_payment_id, method, amount_paise, status, raw_payload, created_at
)
values (
  '92000000-0000-4000-8000-000000000001',
  '90000000-0000-4000-8000-000000000001',
  'pay_seed_demo_0001',
  'upi',
  153282,
  'captured',
  '{"seed":true}'::jsonb,
  now() - interval '5 days'
)
on conflict (id) do nothing;

insert into public.billing_sequences (doc_type, financial_year, last_number)
values ('invoice', '26-27', 1)
on conflict (doc_type, financial_year) do update
  set last_number = greatest(public.billing_sequences.last_number, 1);

insert into public.invoices (
  id, invoice_number, financial_year, company_id, payment_id, seller_gstin,
  seller_state_code, buyer_name, buyer_gstin, buyer_state_code, buyer_address,
  place_of_supply, is_b2b, reverse_charge, sac_code, taxable_paise,
  cgst_paise, sgst_paise, igst_paise, total_paise, issued_at
)
values (
  '93000000-0000-4000-8000-000000000001',
  'JP/26-27/00001',
  '26-27',
  '20000000-0000-4000-8000-000000000001',
  '92000000-0000-4000-8000-000000000001',
  null,
  '10',
  'Kestrel Pay Technologies Pvt Ltd',
  '29AABCK1234F1Z5',
  '29',
  'Indiranagar, Bengaluru, Karnataka',
  'Karnataka (29)',
  true, false, '998599',
  129900, 0, 0, 23382, 153282,
  now() - interval '5 days'
)
on conflict (id) do nothing;

insert into public.credit_ledger (
  id, company_id, credit_type, delta, reason, source_ref, grant_id, expires_at, notes, created_by, created_at
)
values
  (
    '94000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    'job', 3, 'purchase', 'invoice:JP/26-27/00001', null,
    now() + interval '85 days',
    '3 Job Credits Pack (90d validity)',
    '10000000-0000-4000-8000-000000000001',
    now() - interval '5 days'
  ),
  (
    '94000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000001',
    'job', -1, 'consume', 'publish:40000000-0000-4000-8000-000000000001',
    '94000000-0000-4000-8000-000000000001',
    null,
    'Published Senior Next.js & TypeScript Engineer',
    '10000000-0000-4000-8000-000000000001',
    now() - interval '2 days'
  )
on conflict (id) do nothing;

insert into public.credit_allocations (grant_entry_id, consume_entry_id, qty)
values (
  '94000000-0000-4000-8000-000000000001',
  '94000000-0000-4000-8000-000000000002',
  1
)
on conflict (grant_entry_id, consume_entry_id) do nothing;

commit;
