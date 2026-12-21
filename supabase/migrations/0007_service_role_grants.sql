-- 0007_service_role_grants.sql
-- Supabase 2026 opt-in Data API defaults revoke table/sequence DML from anon, authenticated,
-- and service_role on newly created tables owned by postgres.
-- 0003_rls_and_functions.sql granted explicit least-privilege access to anon/authenticated,
-- leaving service_role without SELECT/INSERT/UPDATE/DELETE on public tables or USAGE on sequences.
-- Rollback: supabase/rollbacks/0007_service_role_grants.down.sql

grant usage on schema public to service_role;

grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select, update on all sequences in schema public to service_role;

alter default privileges for role postgres in schema public
  grant select, insert, update, delete on tables to service_role;

alter default privileges for role postgres in schema public
  grant usage, select, update on sequences to service_role;
