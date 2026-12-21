-- 0009_move_pg_trgm_to_extensions.sql
-- Resolves Supabase Security Advisor warning 0014_extension_in_public by moving pg_trgm
-- out of the exposed public schema into extensions (already in Supabase default search_path).
-- Rollback: supabase/rollbacks/0009_move_pg_trgm_to_extensions.down.sql

create schema if not exists extensions;

do $$
begin
  if exists (
    select 1
    from pg_extension e
    join pg_namespace n on n.oid = e.extnamespace
    where e.extname = 'pg_trgm'
      and n.nspname = 'public'
  ) then
    alter extension pg_trgm set schema extensions;
  end if;
end;
$$;
