-- Rollback for 0001_initial_schema.sql
drop table if exists public.audit_log cascade;
drop table if exists public.consents cascade;
drop table if exists public.blocked_domains cascade;
drop table if exists public.reports cascade;
drop table if exists public.notifications cascade;
drop table if exists public.job_alerts cascade;
drop table if exists public.saved_jobs cascade;
drop table if exists public.external_apply_clicks cascade;
drop table if exists public.applications cascade;
drop table if exists public.jobs cascade;
drop table if exists public.source_runs cascade;
drop table if exists public.job_sources cascade;
drop table if exists public.company_verifications cascade;
drop table if exists public.team_join_requests cascade;
drop table if exists public.company_members cascade;
drop table if exists public.companies cascade;
drop table if exists public.seeker_profiles cascade;
drop table if exists public.profiles cascade;
drop table if exists public.city_aliases cascade;

drop function if exists private.set_updated_at();
drop schema if exists private cascade;

drop type if exists public.alert_frequency;
drop type if exists public.report_status;
drop type if exists public.application_status;
drop type if exists public.source_type;
drop type if exists public.job_status;
drop type if exists public.apply_type;
drop type if exists public.salary_period;
drop type if exists public.employment_type;
drop type if exists public.work_mode;
drop type if exists public.join_request_status;
drop type if exists public.member_role;
drop type if exists public.verification_method;
drop type if exists public.verification_status;
drop type if exists public.company_source;
drop type if exists public.app_role;
