-- 0006_job_lifecycle_and_reports.sql
-- v0.2.0 boss-demo slice:
--   1. rpc_update_employer_job_status  — employer pause / close / reopen (mirrors src/lib/job-lifecycle.ts)
--   2. rpc_resolve_report              — admin report triage: reviewing / dismiss / remove job + strike
--   3. rpc_moderate_job (replaced)     — only pending_review/flagged jobs can be moderated
--                                        (stops double-incrementing approved_jobs_count)
-- Rollback: supabase/rollbacks/0006_job_lifecycle_and_reports.down.sql
-- NOTE: The broader Phase 2 hardening (fulfil idempotency, unique-reporter auto-pause, erasure cascade, …)
--       ships separately as 0007_hardening_and_ops.sql.

-- ---------------------------------------------------------------------------
-- 1. Employer job lifecycle
-- ---------------------------------------------------------------------------
create or replace function public.rpc_update_employer_job_status(
  p_job_id uuid,
  p_company_id uuid,
  p_actor_id uuid,
  p_action text
)
returns public.jobs
language plpgsql
set search_path = ''
as $$
declare
  v_job public.jobs%rowtype;
  v_next public.job_status;
  v_open_reports integer;
  v_other_free integer;
  v_prev public.job_status;
begin
  if p_action not in ('pause', 'close', 'reopen') then
    raise exception 'Unknown job action';
  end if;

  if not exists (
    select 1 from public.company_members
    where company_id = p_company_id and user_id = p_actor_id
  ) then
    raise exception 'Job not found';
  end if;

  select * into v_job
  from public.jobs
  where id = p_job_id and company_id = p_company_id
  for update;

  if not found then
    raise exception 'Job not found';
  end if;

  v_prev := v_job.status;

  if v_job.status in ('flagged', 'rejected') then
    raise exception 'This job is under moderation control and cannot be changed by the employer.';
  end if;
  if v_job.status = 'expired' then
    raise exception 'This job has expired. Post a new job or refresh it with a credit.';
  end if;

  if p_action = 'pause' then
    if v_job.status <> 'live' then
      raise exception 'Only live jobs can be paused.';
    end if;
    v_next := 'paused';

  elsif p_action = 'close' then
    if v_job.status not in ('live', 'paused', 'pending_review', 'draft') then
      raise exception 'A % job cannot be closed.', v_job.status;
    end if;
    v_next := 'closed';

  else -- reopen
    if v_job.status not in ('paused', 'closed') then
      raise exception 'Only paused or closed jobs can be reopened.';
    end if;
    if v_job.valid_through <= now() then
      raise exception 'This job''s validity window has ended. Post a new job instead.';
    end if;

    select count(*) into v_open_reports
    from public.reports
    where job_id = p_job_id and status in ('open', 'reviewing');
    if v_open_reports > 0 then
      raise exception 'This job has open reports under admin review. It can be reopened once moderation resolves them.';
    end if;

    if v_job.is_free_post then
      select count(*) into v_other_free
      from public.jobs
      where company_id = p_company_id
        and id <> p_job_id
        and is_free_post
        and status in ('live', 'pending_review');
      if v_other_free > 0 then
        raise exception 'You already have another active Free post. Close it first or upgrade this post with a Job Credit.';
      end if;
    end if;

    v_next := case when v_job.status = 'paused' then 'live'::public.job_status else 'pending_review'::public.job_status end;
  end if;

  update public.jobs
  set status = v_next
  where id = p_job_id
  returning * into v_job;

  insert into public.audit_log (actor_id, actor_role, action, entity_type, entity_id, after_state)
  values (
    p_actor_id, 'employer', 'job.' || p_action, 'job', v_job.id::text,
    jsonb_build_object('from', v_prev, 'to', v_job.status)
  );

  return v_job;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Admin report resolution
-- ---------------------------------------------------------------------------
create or replace function public.rpc_resolve_report(
  p_report_id uuid,
  p_action text,
  p_note text,
  p_actor_id uuid
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_report public.reports%rowtype;
  v_job public.jobs%rowtype;
  v_company_id uuid;
  v_reason text;
  v_has_job boolean := false;
begin
  if p_action not in ('reviewing', 'dismiss', 'remove') then
    raise exception 'Invalid report action';
  end if;

  select * into v_report from public.reports where id = p_report_id for update;
  if not found then
    raise exception 'Report not found';
  end if;
  if v_report.status not in ('open', 'reviewing') then
    raise exception 'Report already %', replace(v_report.status::text, '_', ' ');
  end if;

  if p_action = 'reviewing' then
    update public.reports set status = 'reviewing' where id = p_report_id returning * into v_report;

  elsif p_action = 'dismiss' then
    update public.reports
    set status = 'resolved_dismissed', resolved_by = p_actor_id, resolved_at = now()
    where id = p_report_id
    returning * into v_report;

  else -- remove job + strike company
    v_reason := 'Removed after report (' || replace(v_report.reason, '_', ' ') || ')'
      || coalesce(': ' || nullif(trim(p_note), ''), '');

    if v_report.job_id is not null then
      select * into v_job from public.jobs where id = v_report.job_id for update;
      v_has_job := found;
    end if;

    if v_has_job then
      v_company_id := v_job.company_id;
      if v_job.status <> 'rejected' then
        update public.jobs
        set status = 'rejected', rejection_reason = left(v_reason, 300)
        where id = v_job.id
        returning * into v_job;
      end if;

      update public.reports
      set status = 'resolved_removed', resolved_by = p_actor_id, resolved_at = now()
      where job_id = v_job.id and status in ('open', 'reviewing');
    else
      v_company_id := v_report.company_id;
      update public.reports
      set status = 'resolved_removed', resolved_by = p_actor_id, resolved_at = now()
      where id = p_report_id;
    end if;

    if v_company_id is not null then
      update public.companies
      set strikes = strikes + 1,
          is_suspended = is_suspended or (strikes + 1 >= 3)
      where id = v_company_id;
    end if;

    select * into v_report from public.reports where id = p_report_id;
  end if;

  insert into public.audit_log (actor_id, actor_role, action, entity_type, entity_id, after_state)
  values (
    p_actor_id, 'admin', 'admin.report_' || p_action, 'report', v_report.id::text,
    jsonb_build_object('status', v_report.status, 'job_id', v_report.job_id, 'note', nullif(trim(p_note), ''))
  );

  return jsonb_build_object(
    'report', to_jsonb(v_report),
    'job', case when v_has_job then to_jsonb(v_job) else null end
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Moderation transition guard (replaces 0005 definition, same signature)
-- ---------------------------------------------------------------------------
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

  if v_job.status not in ('pending_review', 'flagged') then
    raise exception 'Job is already %; refresh the queue.', v_job.status;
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
    if coalesce(length(trim(p_reason)), 0) < 3 then
      raise exception 'A rejection reason is required.';
    end if;
    update public.jobs
    set status = 'rejected',
        rejection_reason = left(trim(p_reason), 300)
    where id = p_job_id
    returning * into v_job;
  end if;

  insert into public.audit_log (actor_id, actor_role, action, entity_type, entity_id, after_state)
  values (
    p_actor_id, 'admin', 'admin.moderate_job', 'job', v_job.id::text,
    jsonb_build_object('action', p_action, 'status', v_job.status, 'reason', v_job.rejection_reason)
  );

  return v_job;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants: service_role only (server APIs call these after their own auth checks)
-- ---------------------------------------------------------------------------
revoke execute on function public.rpc_update_employer_job_status(uuid, uuid, uuid, text) from public, anon, authenticated;
revoke execute on function public.rpc_resolve_report(uuid, text, text, uuid) from public, anon, authenticated;
revoke execute on function public.rpc_moderate_job(uuid, text, text, uuid) from public, anon, authenticated;

grant execute on function public.rpc_update_employer_job_status(uuid, uuid, uuid, text) to service_role;
grant execute on function public.rpc_resolve_report(uuid, text, text, uuid) to service_role;
grant execute on function public.rpc_moderate_job(uuid, text, text, uuid) to service_role;
