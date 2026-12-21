-- Rollback for 0008_refresh_job.sql
-- App impact: "Refresh (1 credit)" returns "apply migration 0008" in Supabase mode.
drop function if exists public.rpc_refresh_job(uuid, uuid, uuid);
