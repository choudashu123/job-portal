-- Rollback for 0009_move_pg_trgm_to_extensions.sql
-- Moves pg_trgm back into the public schema.

do $$
begin
  if exists (
    select 1
    from pg_extension e
    join pg_namespace n on n.oid = e.extnamespace
    where e.extname = 'pg_trgm'
      and n.nspname = 'extensions'
  ) then
    alter extension pg_trgm set schema public;
  end if;
end;
$$;
