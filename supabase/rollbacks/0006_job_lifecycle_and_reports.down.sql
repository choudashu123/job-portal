-- Rollback for 0006_job_lifecycle_and_reports.sql
-- Drops the employer lifecycle + report resolution RPCs and restores the 0005 rpc_moderate_job.
-- App impact after rollback: /api/employer/jobs/[id] and report actions in /admin return errors in Supabase mode.

drop function if exists public.rpc_update_employer_job_status(uuid, uuid, uuid, text);
drop function if exists public.rpc_resolve_report(uuid, text, text, uuid);

-- Restore original 0005 definition of rpc_moderate_job
create or replace function public.rpc_moderate_job(
  p_job_id uuid,
  p_action text,
  p_reason text,
  p_actor_id uuid
)
returns public.jobs
language plpgsql
set search_path = ''
as $$
declare
  v_job public.jobs%rowtype;
begin
  if p_action not in ('approve', 'reject') then
    raise exception 'Invalid moderation action';
  end if;

  select * into v_job from public.jobs where id = p_job_id for update;
  if not found then
    return null;
  end if;

  if p_action = 'approve' then
    update public.jobs
    set status = 'live', rejection_reason = null
    where id = p_job_id
    returning * into v_job;

    update public.companies
    set approved_jobs_count = approved_jobs_count + 1
    where id = v_job.company_id;
  else
    update public.jobs
    set status = 'rejected',
        rejection_reason = coalesce(nullif(trim(p_reason), ''), 'Rejected by moderation for policy violation.')
    where id = p_job_id
    returning * into v_job;
  end if;

  insert into public.audit_log (actor_id, actor_role, action, entity_type, entity_id, after_state)
  values (p_actor_id, 'admin', 'admin.moderate_job', 'job', v_job.id::text, jsonb_build_object('action', p_action, 'status', v_job.status));

  return v_job;
end;
$$;

revoke execute on function public.rpc_moderate_job(uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.rpc_moderate_job(uuid, text, text, uuid) to service_role;
