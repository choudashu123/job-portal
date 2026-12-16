-- 0001_initial_schema.sql
-- India Job Portal (PRD v2.1) - Core domain schema
-- Reviewed against Supabase Postgres best practices:
--   - All FK columns indexed
--   - All tables in public have RLS enabled (policies in 0003)
--   - Private schema reserved for SECURITY DEFINER helpers
--   - Lowercase snake_case identifiers, strict CHECK/UNIQUE constraints

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Enums
do $$ begin create type public.app_role as enum ('seeker', 'employer', 'admin'); exception when duplicate_object then null; end $$;
do $$ begin create type public.company_source as enum ('employer', 'import'); exception when duplicate_object then null; end $$;
do $$ begin create type public.verification_status as enum ('unverified', 'pending', 'verified', 'rejected'); exception when duplicate_object then null; end $$;
do $$ begin create type public.verification_method as enum ('work_email_domain', 'dns_txt', 'meta_tag', 'gst_otp', 'penny_drop', 'gstin_record', 'cin_record', 'udyam_record', 'linkedin_url', 'agency_consent_pdf', 'manual_call'); exception when duplicate_object then null; end $$;
do $$ begin create type public.member_role as enum ('owner', 'admin', 'recruiter'); exception when duplicate_object then null; end $$;
do $$ begin create type public.join_request_status as enum ('pending', 'approved', 'rejected'); exception when duplicate_object then null; end $$;
do $$ begin create type public.work_mode as enum ('onsite', 'remote', 'hybrid'); exception when duplicate_object then null; end $$;
do $$ begin create type public.employment_type as enum ('full_time', 'part_time', 'internship', 'contract', 'apprenticeship'); exception when duplicate_object then null; end $$;
do $$ begin create type public.salary_period as enum ('year', 'month', 'hour', 'stipend_month'); exception when duplicate_object then null; end $$;
do $$ begin create type public.apply_type as enum ('native', 'external'); exception when duplicate_object then null; end $$;
do $$ begin create type public.job_status as enum ('draft', 'pending_review', 'flagged', 'live', 'paused', 'expired', 'closed', 'rejected'); exception when duplicate_object then null; end $$;
do $$ begin create type public.source_type as enum ('greenhouse', 'lever', 'ashby', 'workable', 'smartrecruiters', 'keka', 'schema_org', 'workday', 'recruitee', 'zoho', 'ncs', 'aggregator'); exception when duplicate_object then null; end $$;
do $$ begin create type public.application_status as enum ('applied', 'viewed', 'shortlisted', 'interview', 'offer', 'hired', 'rejected', 'withdrawn'); exception when duplicate_object then null; end $$;
do $$ begin create type public.report_status as enum ('open', 'reviewing', 'resolved_removed', 'resolved_dismissed'); exception when duplicate_object then null; end $$;
do $$ begin create type public.alert_frequency as enum ('daily', 'weekly'); exception when duplicate_object then null; end $$;

-- Shared updated_at trigger
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- City alias normalization reference table
create table if not exists public.city_aliases (
  alias text primary key,
  canonical_city text not null,
  state_name text not null,
  state_code text not null check (char_length(state_code) = 2),
  tier smallint not null default 1 check (tier in (1, 2, 3))
);

-- User profiles (authorization role comes from DB/app_metadata, never user_metadata)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.app_role not null default 'seeker',
  full_name text not null default '',
  email text not null default '',
  phone text,
  city text,
  date_of_birth date,
  is_anonymized boolean not null default false,
  anonymized_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists profiles_role_idx on public.profiles (role);
create index if not exists profiles_email_lower_idx on public.profiles (lower(email));

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- Seeker profile (Resume DB visibility is strictly opt-in under DPDP)
create table if not exists public.seeker_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  headline text not null default '',
  experience_years numeric(4,1) not null default 0 check (experience_years >= 0 and experience_years <= 60),
  skills text[] not null default '{}',
  current_city text,
  preferred_cities text[] not null default '{}',
  notice_period_days integer check (notice_period_days is null or notice_period_days between 0 and 180),
  current_ctc_inr bigint check (current_ctc_inr is null or current_ctc_inr >= 0),
  expected_ctc_inr bigint check (expected_ctc_inr is null or expected_ctc_inr >= 0),
  highest_degree text,
  resume_path text, -- Private storage object key (UUID path), never public URL
  db_visibility_opt_in boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists seeker_profiles_skills_gin_idx on public.seeker_profiles using gin (skills);
create index if not exists seeker_profiles_opt_in_idx on public.seeker_profiles (user_id) where db_visibility_opt_in = true;

create trigger seeker_profiles_set_updated_at
  before update on public.seeker_profiles
  for each row execute function private.set_updated_at();

-- Companies (ALWAYS created for imported companies too: claimed = false, source = 'import')
create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  source public.company_source not null default 'employer',
  claimed boolean not null default true,
  website text,
  domain text,
  logo_url text,
  description text,
  gstin text check (gstin is null or gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  legal_name text,
  cin text,
  billing_state_code text check (billing_state_code is null or char_length(billing_state_code) = 2),
  billing_address text,
  is_agency boolean not null default false,
  verification_status public.verification_status not null default 'unverified',
  verified_methods public.verification_method[] not null default '{}',
  verified_at timestamptz,
  risk_score smallint not null default 0 check (risk_score between 0 and 100),
  strikes smallint not null default 0 check (strikes >= 0),
  is_suspended boolean not null default false,
  approved_jobs_count integer not null default 0 check (approved_jobs_count >= 0),
  reply_rate_pct numeric(5,2) check (reply_rate_pct is null or (reply_rate_pct >= 0 and reply_rate_pct <= 100)),
  median_response_hours numeric(8,2),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists companies_domain_lower_idx on public.companies (lower(domain)) where domain is not null;
create index if not exists companies_verification_status_idx on public.companies (verification_status);
create index if not exists companies_created_by_idx on public.companies (created_by);

create trigger companies_set_updated_at
  before update on public.companies
  for each row execute function private.set_updated_at();

-- Company members (RBAC)
create table if not exists public.company_members (
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.member_role not null default 'recruiter',
  unlock_quota_month integer check (unlock_quota_month is null or unlock_quota_month >= 0),
  created_at timestamptz not null default now(),
  primary key (company_id, user_id)
);

create index if not exists company_members_user_id_idx on public.company_members (user_id);

-- Team join requests (fixes auto-join security flaw: domain match requires owner/admin approval)
create table if not exists public.team_join_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  email text not null,
  status public.join_request_status not null default 'pending',
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (company_id, user_id)
);

create index if not exists team_join_requests_company_pending_idx on public.team_join_requests (company_id, status);
create index if not exists team_join_requests_user_id_idx on public.team_join_requests (user_id);
create index if not exists team_join_requests_reviewed_by_idx on public.team_join_requests (reviewed_by);

-- Company verification records (proof-of-control enforced in app + trigger/RPC)
create table if not exists public.company_verifications (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  method public.verification_method not null,
  is_proof_of_control boolean not null default false,
  evidence jsonb not null default '{}'::jsonb,
  challenge_token text,
  status public.verification_status not null default 'pending',
  notes text,
  submitted_by uuid references public.profiles(id) on delete set null,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists company_verifications_company_id_idx on public.company_verifications (company_id);
create index if not exists company_verifications_status_idx on public.company_verifications (status);
create index if not exists company_verifications_submitted_by_idx on public.company_verifications (submitted_by);
create index if not exists company_verifications_reviewed_by_idx on public.company_verifications (reviewed_by);

-- Import sources & run reports
create table if not exists public.job_sources (
  id uuid primary key default gen_random_uuid(),
  source_type public.source_type not null,
  company_id uuid references public.companies(id) on delete set null,
  company_name text not null,
  board_token text,
  feed_url text,
  country_filter text not null default 'IN',
  active boolean not null default true,
  robots_ok boolean not null default true,
  consecutive_failures integer not null default 0 check (consecutive_failures >= 0),
  last_run_at timestamptz,
  last_status text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint job_sources_token_or_url check (board_token is not null or feed_url is not null),
  constraint job_sources_feed_url_https check (feed_url is null or feed_url ~ '^https://')
);

create unique index if not exists job_sources_unique_board_idx
  on public.job_sources (source_type, coalesce(board_token, feed_url));
create index if not exists job_sources_company_id_idx on public.job_sources (company_id);
create index if not exists job_sources_active_idx on public.job_sources (active) where active = true;

create trigger job_sources_set_updated_at
  before update on public.job_sources
  for each row execute function private.set_updated_at();

create table if not exists public.source_runs (
  id bigint generated always as identity primary key,
  source_id uuid not null references public.job_sources(id) on delete cascade,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running', 'success', 'partial', 'failed')),
  fetched_count integer not null default 0,
  inserted_count integer not null default 0,
  updated_count integer not null default 0,
  expired_count integer not null default 0,
  errors jsonb not null default '[]'::jsonb
);

create index if not exists source_runs_source_started_idx on public.source_runs (source_id, started_at desc);

-- Jobs (company_id NOT NULL for both employer-posted and imported listings)
create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  source_id uuid references public.job_sources(id) on delete set null,
  source_type text not null default 'employer',
  external_id text,
  slug text not null unique,
  title text not null,
  department text,
  description_html text not null, -- Always sanitized with strict allowlist on ingest AND render
  description_text text not null default '',
  employment_type public.employment_type not null default 'full_time',
  work_mode public.work_mode not null default 'onsite',
  locations jsonb not null default '[]'::jsonb, -- [{city, state, state_code, country}]
  primary_city text not null default 'Remote',
  country_code text not null default 'IN',
  remote_india_eligible boolean not null default false,
  currency text not null default 'INR' check (char_length(currency) = 3),
  salary_min bigint check (salary_min is null or salary_min >= 0),
  salary_max bigint check (salary_max is null or salary_max >= 0),
  salary_period public.salary_period not null default 'year',
  salary_annual_inr_min bigint check (salary_annual_inr_min is null or salary_annual_inr_min >= 0),
  salary_annual_inr_max bigint check (salary_annual_inr_max is null or salary_annual_inr_max >= 0),
  stipend_monthly_inr bigint check (stipend_monthly_inr is null or stipend_monthly_inr >= 0),
  experience_min numeric(4,1) not null default 0 check (experience_min >= 0),
  experience_max numeric(4,1) check (experience_max is null or experience_max >= experience_min),
  notice_period_max_days integer check (notice_period_max_days is null or notice_period_max_days between 0 and 180),
  shift_type text not null default 'day' check (shift_type in ('day', 'rotational', 'night', 'flexible')),
  degree_requirement text,
  bond_disclosure text not null default 'none' check (bond_disclosure in ('none', 'disclosed', 'unknown')),
  bond_details text,
  skills text[] not null default '{}',
  category text not null default 'engineering',
  screening_questions jsonb not null default '[]'::jsonb, -- [{id, prompt, type, required, knockout_value, options}]
  apply_type public.apply_type not null default 'native',
  apply_url text check (apply_url is null or apply_url ~ '^https://'),
  is_free_post boolean not null default false,
  visible_applicants_cap integer check (visible_applicants_cap is null or visible_applicants_cap > 0),
  contacts_masked boolean not null default false,
  is_urgent boolean not null default false,
  featured_until timestamptz,
  status public.job_status not null default 'pending_review',
  risk_score smallint not null default 0 check (risk_score between 0 and 100),
  risk_reasons jsonb not null default '[]'::jsonb,
  rejection_reason text,
  report_count integer not null default 0 check (report_count >= 0),
  posted_at timestamptz not null default now(),
  valid_through timestamptz not null default (now() + interval '30 days'),
  last_seen_at timestamptz not null default now(),
  miss_count smallint not null default 0 check (miss_count >= 0),
  content_hash text,
  fingerprint text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search_tsv tsvector generated always as (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(primary_city, '') || ' ' || coalesce(category, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(description_text, '')), 'C')
  ) stored,
  constraint jobs_external_apply_requires_url check (apply_type = 'native' or apply_url is not null),
  constraint jobs_salary_range check (salary_max is null or salary_min is null or salary_max >= salary_min)
);

create unique index if not exists jobs_source_external_unique_idx
  on public.jobs (source_id, external_id) where source_id is not null and external_id is not null;
create index if not exists jobs_company_id_idx on public.jobs (company_id);
create index if not exists jobs_source_id_idx on public.jobs (source_id);
create index if not exists jobs_created_by_idx on public.jobs (created_by);
create index if not exists jobs_live_fresh_idx on public.jobs (posted_at desc) where status = 'live';
create index if not exists jobs_live_city_idx on public.jobs (lower(primary_city), posted_at desc) where status = 'live';
create index if not exists jobs_live_company_status_idx on public.jobs (company_id, status);
create index if not exists jobs_fingerprint_idx on public.jobs (fingerprint) where fingerprint is not null;
create index if not exists jobs_valid_through_idx on public.jobs (valid_through) where status = 'live';
create index if not exists jobs_search_tsv_gin_idx on public.jobs using gin (search_tsv);
create index if not exists jobs_skills_gin_idx on public.jobs using gin (skills);
create index if not exists jobs_title_trgm_idx on public.jobs using gin (lower(title) gin_trgm_ops);

create trigger jobs_set_updated_at
  before update on public.jobs
  for each row execute function private.set_updated_at();

-- Applications (UNIQUE prevents duplicate apps; jd_snapshot prevents bait-and-switch edits)
create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  seeker_id uuid not null references public.profiles(id) on delete cascade,
  status public.application_status not null default 'applied',
  answers jsonb not null default '{}'::jsonb,
  resume_snapshot_path text, -- Private immutable Storage object copy
  jd_snapshot jsonb not null, -- {title, salary_min, salary_max, currency, salary_period, bond_disclosure, work_mode, description_text}
  employer_notes text,
  first_viewed_at timestamptz,
  status_updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (job_id, seeker_id)
);

create index if not exists applications_job_created_idx on public.applications (job_id, created_at asc);
create index if not exists applications_seeker_created_idx on public.applications (seeker_id, created_at desc);

-- External apply clicks (imported jobs redirect telemetry)
create table if not exists public.external_apply_clicks (
  id bigint generated always as identity primary key,
  job_id uuid not null references public.jobs(id) on delete cascade,
  seeker_id uuid references public.profiles(id) on delete set null,
  confirmed_applied boolean not null default false,
  clicked_at timestamptz not null default now()
);

create index if not exists external_apply_clicks_job_idx on public.external_apply_clicks (job_id, clicked_at desc);
create index if not exists external_apply_clicks_seeker_idx on public.external_apply_clicks (seeker_id) where seeker_id is not null;

-- Saved jobs
create table if not exists public.saved_jobs (
  seeker_id uuid not null references public.profiles(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (seeker_id, job_id)
);

create index if not exists saved_jobs_job_id_idx on public.saved_jobs (job_id);

-- Job alerts (daily/weekly digest, RFC 8058 unsubscribe token)
create table if not exists public.job_alerts (
  id uuid primary key default gen_random_uuid(),
  seeker_id uuid not null references public.profiles(id) on delete cascade,
  query jsonb not null default '{}'::jsonb,
  frequency public.alert_frequency not null default 'daily',
  unsubscribe_token text not null unique default encode(gen_random_bytes(24), 'hex'),
  active boolean not null default true,
  last_sent_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists job_alerts_seeker_idx on public.job_alerts (seeker_id);
create index if not exists job_alerts_active_freq_idx on public.job_alerts (frequency) where active = true;

-- In-app notifications
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  href text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_unread_idx on public.notifications (user_id, created_at desc) where read_at is null;

-- Scam & quality reports (weighted; single report never auto-removes a job)
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  job_id uuid references public.jobs(id) on delete cascade,
  company_id uuid references public.companies(id) on delete cascade,
  reporter_id uuid references public.profiles(id) on delete set null,
  reporter_email text,
  reason text not null check (reason in ('fee_scam', 'impersonation', 'expired_dead_link', 'mlm_or_banned', 'misleading_salary', 'other')),
  details text not null default '',
  status public.report_status not null default 'open',
  resolved_by uuid references public.profiles(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  constraint reports_target_required check (job_id is not null or company_id is not null)
);

create index if not exists reports_job_id_idx on public.reports (job_id);
create index if not exists reports_company_id_idx on public.reports (company_id);
create index if not exists reports_reporter_id_idx on public.reports (reporter_id);
create index if not exists reports_resolved_by_idx on public.reports (resolved_by);
create index if not exists reports_open_idx on public.reports (status, created_at desc) where status in ('open', 'reviewing');

-- Takedown / scam blocked domains
create table if not exists public.blocked_domains (
  domain text primary key,
  reason text not null,
  blocked_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists blocked_domains_blocked_by_idx on public.blocked_domains (blocked_by);

-- DPDP Act 2023 + Rules 2025 consent log
create table if not exists public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  purpose text not null check (purpose in ('account_core', 'job_application', 'job_alerts', 'resume_db_visibility')),
  notice_version text not null,
  given_at timestamptz not null default now(),
  withdrawn_at timestamptz
);

create index if not exists consents_user_purpose_idx on public.consents (user_id, purpose);

-- Audit log (retain minimum 1 year per DPDP Rules 2025 Rule 6)
create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  actor_role text,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  before_state jsonb,
  after_state jsonb,
  ip_address inet,
  created_at timestamptz not null default now()
);

create index if not exists audit_log_entity_idx on public.audit_log (entity_type, entity_id, created_at desc);
create index if not exists audit_log_actor_idx on public.audit_log (actor_id, created_at desc);
create index if not exists audit_log_created_idx on public.audit_log (created_at desc);

-- Enable RLS on all tables (policies defined in 0003_rls_and_functions.sql)
alter table public.city_aliases enable row level security;
alter table public.profiles enable row level security;
alter table public.seeker_profiles enable row level security;
alter table public.companies enable row level security;
alter table public.company_members enable row level security;
alter table public.team_join_requests enable row level security;
alter table public.company_verifications enable row level security;
alter table public.job_sources enable row level security;
alter table public.source_runs enable row level security;
alter table public.jobs enable row level security;
alter table public.applications enable row level security;
alter table public.external_apply_clicks enable row level security;
alter table public.saved_jobs enable row level security;
alter table public.job_alerts enable row level security;
alter table public.notifications enable row level security;
alter table public.reports enable row level security;
alter table public.blocked_domains enable row level security;
alter table public.consents enable row level security;
alter table public.audit_log enable row level security;
