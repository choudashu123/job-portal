-- 0004_seed_plans.sql
-- Versioned Phase 1a (active) and Phase 1b (inactive until subscriptions launch) plans
-- plus canonical Indian city aliases.

-- City aliases for normalized search & India filtering
insert into public.city_aliases (alias, canonical_city, state_name, state_code, tier) values
  ('bengaluru', 'Bengaluru', 'Karnataka', '29', 1),
  ('bangalore', 'Bengaluru', 'Karnataka', '29', 1),
  ('blr', 'Bengaluru', 'Karnataka', '29', 1),
  ('mumbai', 'Mumbai', 'Maharashtra', '27', 1),
  ('bombay', 'Mumbai', 'Maharashtra', '27', 1),
  ('navi mumbai', 'Mumbai', 'Maharashtra', '27', 1),
  ('pune', 'Pune', 'Maharashtra', '27', 1),
  ('hyderabad', 'Hyderabad', 'Telangana', '36', 1),
  ('hyd', 'Hyderabad', 'Telangana', '36', 1),
  ('delhi', 'New Delhi', 'Delhi', '07', 1),
  ('new delhi', 'New Delhi', 'Delhi', '07', 1),
  ('ncr', 'Delhi NCR', 'Delhi', '07', 1),
  ('delhi ncr', 'Delhi NCR', 'Delhi', '07', 1),
  ('gurugram', 'Gurugram', 'Haryana', '06', 1),
  ('gurgaon', 'Gurugram', 'Haryana', '06', 1),
  ('noida', 'Noida', 'Uttar Pradesh', '09', 1),
  ('chennai', 'Chennai', 'Tamil Nadu', '33', 1),
  ('madras', 'Chennai', 'Tamil Nadu', '33', 1),
  ('kolkata', 'Kolkata', 'West Bengal', '19', 1),
  ('calcutta', 'Kolkata', 'West Bengal', '19', 1),
  ('ahmedabad', 'Ahmedabad', 'Gujarat', '24', 2),
  ('jaipur', 'Jaipur', 'Rajasthan', '08', 2),
  ('kochi', 'Kochi', 'Kerala', '32', 2),
  ('cochin', 'Kochi', 'Kerala', '32', 2),
  ('indore', 'Indore', 'Madhya Pradesh', '23', 2),
  ('chandigarh', 'Chandigarh', 'Chandigarh', '04', 2),
  ('coimbatore', 'Coimbatore', 'Tamil Nadu', '33', 2),
  ('patna', 'Patna', 'Bihar', '10', 2),
  ('bhagalpur', 'Bhagalpur', 'Bihar', '10', 3),
  ('bhubaneswar', 'Bhubaneswar', 'Odisha', '21', 2),
  ('lucknow', 'Lucknow', 'Uttar Pradesh', '09', 2),
  ('nagpur', 'Nagpur', 'Maharashtra', '27', 2),
  ('surat', 'Surat', 'Gujarat', '24', 2),
  ('vadodara', 'Vadodara', 'Gujarat', '24', 2),
  ('thiruvananthapuram', 'Thiruvananthapuram', 'Kerala', '32', 2),
  ('trivandrum', 'Thiruvananthapuram', 'Kerala', '32', 2),
  ('visakhapatnam', 'Visakhapatnam', 'Andhra Pradesh', '37', 2),
  ('vizag', 'Visakhapatnam', 'Andhra Pradesh', '37', 2),
  ('remote', 'Remote', 'All India', '00', 1)
on conflict (alias) do nothing;

-- Plans
insert into public.plans (code, name, kind, phase, active) values
  ('free', 'Free Job Post', 'free', '1a', true),
  ('job_credit', 'Job Credit Pack', 'one_time', '1a', true),
  ('growth', 'Growth', 'recurring', '1b', false),
  ('pro', 'Pro', 'recurring', '1b', false),
  ('featured_addon', 'Featured Job (7 days)', 'addon', '1b', false),
  ('urgent_addon', 'Urgent Hiring Tag', 'addon', '1b', false)
on conflict (code) do nothing;

-- Version 1 rows
with p as (select id, code from public.plans)
insert into public.plan_versions (plan_id, version, description, active)
select id, 1,
  case code
    when 'free' then '1 active free job per rolling 30 days, 15d live, 1 city, first 20 applicants visible, contacts stripped server-side.'
    when 'job_credit' then 'Pay-per-job credit packs (30d live, up to 3 cities per credit, unlimited visible applicants, contacts visible).'
    when 'growth' then 'Phase 1b subscription: up to 5 active jobs, 2 seats, 100 DB unlocks/mo (when DB launches).'
    when 'pro' then 'Phase 1b subscription: up to 20 active jobs (fair use 50/30d), 5 seats, CSV export, 2 featured/mo, 500 DB unlocks/mo.'
    when 'featured_addon' then 'Pin job at top of search & include in alerts for 7 days.'
    when 'urgent_addon' then 'Urgently hiring badge for 1 job.'
  end,
  true
from p
on conflict (plan_id, version) do nothing;

-- Prices (all ex-GST 18%, amounts in paise)
with pv as (
  select v.id as version_id, p.code as plan_code
  from public.plan_versions v
  join public.plans p on p.id = v.plan_id
  where v.version = 1
)
insert into public.plan_prices (
  plan_version_id, code, interval, amount_paise, gst_rate, credits_granted, credit_type, credit_validity_days, active
) values
  ((select version_id from pv where plan_code = 'free'), 'free_v1', 'none', 0, 0.00, 0, null, null, true),
  ((select version_id from pv where plan_code = 'job_credit'), 'credit_1_v1', 'none', 49900, 18.00, 1, 'job', 90, true),
  ((select version_id from pv where plan_code = 'job_credit'), 'credit_3_v1', 'none', 129900, 18.00, 3, 'job', 90, true),
  ((select version_id from pv where plan_code = 'job_credit'), 'credit_10_v1', 'none', 399900, 18.00, 10, 'job', 365, true),
  ((select version_id from pv where plan_code = 'growth'), 'growth_monthly_v1', 'month', 299900, 18.00, 5, 'job', 30, false),
  ((select version_id from pv where plan_code = 'growth'), 'growth_annual_v1', 'year', 2999000, 18.00, 60, 'job', 365, false),
  ((select version_id from pv where plan_code = 'pro'), 'pro_monthly_v1', 'month', 799900, 18.00, 20, 'job', 30, false),
  ((select version_id from pv where plan_code = 'pro'), 'pro_annual_v1', 'year', 7999000, 18.00, 240, 'job', 365, false),
  ((select version_id from pv where plan_code = 'featured_addon'), 'featured_7d_v1', 'none', 29900, 18.00, 1, 'featured', 90, false),
  ((select version_id from pv where plan_code = 'urgent_addon'), 'urgent_job_v1', 'none', 14900, 18.00, 1, 'urgent', 90, false)
on conflict (code) do nothing;

-- Versioned entitlements (single source of truth for Free=20 visible applicants!)
with pv as (
  select v.id as version_id, p.code as plan_code
  from public.plan_versions v
  join public.plans p on p.id = v.plan_id
  where v.version = 1
)
insert into public.plan_entitlements (plan_version_id, key, value) values
  ((select version_id from pv where plan_code = 'free'), 'max_active_jobs', '1'::jsonb),
  ((select version_id from pv where plan_code = 'free'), 'cooldown_days', '30'::jsonb),
  ((select version_id from pv where plan_code = 'free'), 'job_validity_days', '15'::jsonb),
  ((select version_id from pv where plan_code = 'free'), 'max_cities_included', '1'::jsonb),
  ((select version_id from pv where plan_code = 'free'), 'visible_applicants', '20'::jsonb),
  ((select version_id from pv where plan_code = 'free'), 'contacts_masked', 'true'::jsonb),
  ((select version_id from pv where plan_code = 'free'), 'seats', '1'::jsonb),
  ((select version_id from pv where plan_code = 'job_credit'), 'job_validity_days', '30'::jsonb),
  ((select version_id from pv where plan_code = 'job_credit'), 'max_cities_included', '3'::jsonb),
  ((select version_id from pv where plan_code = 'job_credit'), 'visible_applicants', 'null'::jsonb),
  ((select version_id from pv where plan_code = 'job_credit'), 'contacts_masked', 'false'::jsonb),
  ((select version_id from pv where plan_code = 'job_credit'), 'seats', '1'::jsonb),
  ((select version_id from pv where plan_code = 'growth'), 'max_active_jobs', '5'::jsonb),
  ((select version_id from pv where plan_code = 'growth'), 'job_validity_days', '30'::jsonb),
  ((select version_id from pv where plan_code = 'growth'), 'max_cities_included', '3'::jsonb),
  ((select version_id from pv where plan_code = 'growth'), 'visible_applicants', 'null'::jsonb),
  ((select version_id from pv where plan_code = 'growth'), 'contacts_masked', 'false'::jsonb),
  ((select version_id from pv where plan_code = 'growth'), 'seats', '2'::jsonb),
  ((select version_id from pv where plan_code = 'growth'), 'db_unlocks_month', '100'::jsonb),
  ((select version_id from pv where plan_code = 'pro'), 'max_active_jobs', '20'::jsonb),
  ((select version_id from pv where plan_code = 'pro'), 'fair_use_posts_30d', '50'::jsonb),
  ((select version_id from pv where plan_code = 'pro'), 'job_validity_days', '30'::jsonb),
  ((select version_id from pv where plan_code = 'pro'), 'max_cities_included', '3'::jsonb),
  ((select version_id from pv where plan_code = 'pro'), 'visible_applicants', 'null'::jsonb),
  ((select version_id from pv where plan_code = 'pro'), 'contacts_masked', 'false'::jsonb),
  ((select version_id from pv where plan_code = 'pro'), 'csv_export', 'true'::jsonb),
  ((select version_id from pv where plan_code = 'pro'), 'seats', '5'::jsonb),
  ((select version_id from pv where plan_code = 'pro'), 'featured_month', '2'::jsonb),
  ((select version_id from pv where plan_code = 'pro'), 'db_unlocks_month', '500'::jsonb)
on conflict (plan_version_id, key) do nothing;
