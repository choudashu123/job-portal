-- Rollback for 0007_service_role_grants.sql
-- Reverts default privileges and explicit DML grants added for service_role on public schema.

alter default privileges for role postgres in schema public
  revoke usage, select, update on sequences from service_role;

alter default privileges for role postgres in schema public
  revoke select, insert, update, delete on tables from service_role;

revoke usage, select, update on all sequences in schema public from service_role;
revoke select, insert, update, delete on all tables in schema public from service_role;
