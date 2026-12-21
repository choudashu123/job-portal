-- 0008_refresh_job.sql
-- v0.3.0: employer "Refresh" (PRD v2.0 §8.2 / v2.1 §6): 1 job credit → posted_at = now(),
-- valid_through = now() + 30 days, expired → live. Rules mirror src/lib/job-edit.ts (decideJobRefresh).
-- Credits are consumed through private.consume_credits_tx (earliest-expiring bucket first, ledger rows).
-- Rollback: supabase/rollbacks/0008_refresh_job.down.sql

create or replace function public.rpc_refresh_job(
  p_job_id uuid,
  p_company_id uuid,
  p_actor_id uuid
)
returns public.jobs
language plpgsql
set search_path = ''
as $$
declare
  v_job public.jobs%rowtype;
  v_company public.companies%rowtype;
  v_prev public.job_status;
begin
  if not exists (
    select 1 from public.company_members
    where company_id = p_company_id and user_id = p_actor_id
  ) then
    raise exception 'Job not found';
  end if;

  -- Lock the company first (same order as publish/upgrade) to serialise credit consumption.
  select * into v_company from public.companies where id = p_company_id for update;
  if v_company.is_suspended then
    raise exception 'Company is suspended from posting jobs.';
  end if;

  select * into v_job from public.jobs where id = p_job_id and company_id = p_company_id for update;
  if not found then
    raise exception 'Job not found';
  end if;

  if v_job.is_free_post then
    raise exception 'Free posts can''t be refreshed. Upgrade this post with 1 Job Credit instead.';
  end if;
  if v_job.status not in ('live', 'expired') then
    raise exception 'Only live or expired paid jobs can be refreshed.';
  end if;

  v_prev := v_job.status;

  perform private.consume_credits_tx(
    p_company_id,
    'job'::public.credit_type,
    1,
    'refresh:' || p_job_id::text || ':' || floor(extract(epoch from clock_timestamp()) * 1000)::bigint::text,
    p_actor_id
  );

  update public.jobs
  set status = 'live',
      posted_at = now(),
      last_seen_at = now(),
      valid_through = now() + interval '30 days'
  where id = p_job_id
  returning * into v_job;

  insert into public.audit_log (actor_id, actor_role, action, entity_type, entity_id, after_state)
  values (
    p_actor_id, 'employer', 'job.refresh', 'job', v_job.id::text,
    jsonb_build_object('from', v_prev, 'valid_through', v_job.valid_through)
  );

  return v_job;
end;
$$;

revoke execute on function public.rpc_refresh_job(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.rpc_refresh_job(uuid, uuid, uuid) to service_role;
