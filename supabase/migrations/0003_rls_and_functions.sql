-- 0003_rls_and_functions.sql
-- Hardened RLS policies + transactional ledger/billing/job functions.
-- Follows Supabase security checklist:
--   - No auth.role() (uses TO anon / TO authenticated)
--   - All auth.uid() wrapped in (select auth.uid())
--   - UPDATE policies include both USING and WITH CHECK
--   - SECURITY DEFINER helpers live in private schema with set search_path = '' and revoked EXECUTE
--   - Never trusts raw_user_meta_data / user_metadata

-- ---------------------------------------------------------------------------
-- 1. Private helper functions (non-exposed schema)
-- ---------------------------------------------------------------------------

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'admin'
  );
$$;

create or replace function private.is_company_member(target_company_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.company_members cm
    where cm.company_id = target_company_id
      and cm.user_id = (select auth.uid())
  );
$$;

create or replace function private.is_company_admin(target_company_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.company_members cm
    where cm.company_id = target_company_id
      and cm.user_id = (select auth.uid())
      and cm.role in ('owner', 'admin')
  );
$$;

create or replace function private.owns_job(target_job_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.jobs j
    join public.company_members cm on cm.company_id = j.company_id
    where j.id = target_job_id
      and cm.user_id = (select auth.uid())
  );
$$;

revoke execute on function private.is_admin() from public, anon, authenticated;
revoke execute on function private.is_company_member(uuid) from public, anon, authenticated;
revoke execute on function private.is_company_admin(uuid) from public, anon, authenticated;
revoke execute on function private.owns_job(uuid) from public, anon, authenticated;

grant usage on schema private to authenticated, service_role;
grant execute on function private.is_admin() to authenticated;
grant execute on function private.is_company_member(uuid) to authenticated;
grant execute on function private.is_company_admin(uuid) to authenticated;
grant execute on function private.owns_job(uuid) to authenticated;

-- Guard privileged columns on profiles so authenticated users cannot self-promote to admin
create or replace function private.guard_profile_privileged_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user <> 'service_role' and (select auth.uid()) is not null then
    if new.role is distinct from old.role then
      raise exception 'role cannot be changed directly';
    end if;
    if new.is_anonymized is distinct from old.is_anonymized
       or new.anonymized_at is distinct from old.anonymized_at then
      raise exception 'anonymization flags are managed by server erasure flow';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_privileged on public.profiles;
create trigger profiles_guard_privileged
  before update on public.profiles
  for each row execute function private.guard_profile_privileged_columns();

-- Guard privileged columns on jobs (status/risk/verification flags managed server-side)
create or replace function private.guard_company_privileged_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user <> 'service_role' and not private.is_admin() then
    if new.verification_status is distinct from old.verification_status
       or new.verified_methods is distinct from old.verified_methods
       or new.verified_at is distinct from old.verified_at
       or new.risk_score is distinct from old.risk_score
       or new.strikes is distinct from old.strikes
       or new.is_suspended is distinct from old.is_suspended
       or new.approved_jobs_count is distinct from old.approved_jobs_count then
      raise exception 'company trust and verification fields are server-managed';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists companies_guard_privileged on public.companies;
create trigger companies_guard_privileged
  before update on public.companies
  for each row execute function private.guard_company_privileged_columns();

-- Auto-create profile row on auth.users signup (always defaults role to 'seeker', never reads user_metadata.role)
create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, role, email, full_name)
  values (
    new.id,
    'seeker',
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function private.handle_new_auth_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_auth_user();

-- ---------------------------------------------------------------------------
-- 2. Explicit grants for Data API exposure (minimal least privilege)
-- ---------------------------------------------------------------------------

grant select on public.city_aliases, public.companies, public.jobs,
  public.plans, public.plan_versions, public.plan_prices, public.plan_entitlements
  to anon, authenticated;

grant select, update on public.profiles to authenticated;
grant select, insert, update on public.seeker_profiles to authenticated;
grant select, insert, update on public.companies to authenticated;
grant select on public.company_members to authenticated;
grant select, insert on public.team_join_requests to authenticated;
grant select, insert on public.company_verifications to authenticated;
grant select, insert, update, delete on public.saved_jobs to authenticated;
grant select, insert, update, delete on public.job_alerts to authenticated;
grant select, update on public.notifications to authenticated;
grant select, insert on public.consents to authenticated;
grant insert on public.reports to anon, authenticated;
grant select on public.reports to authenticated;
grant select, insert on public.applications to authenticated;
grant select on public.subscriptions, public.orders, public.order_items,
  public.payments, public.invoices, public.credit_notes, public.credit_ledger,
  public.credit_allocations, public.db_unlocks, public.job_sources,
  public.source_runs, public.audit_log, public.blocked_domains
  to authenticated;

-- ---------------------------------------------------------------------------
-- 3. RLS Policies
-- ---------------------------------------------------------------------------

-- city_aliases (public read)
create policy city_aliases_public_read on public.city_aliases
  for select to anon, authenticated using (true);

-- profiles
create policy profiles_select_own_or_admin on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id or (select private.is_admin()));

create policy profiles_update_own on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- seeker_profiles (no direct employer dump; opt-in DB access only via server API in Phase 1b/2)
create policy seeker_profiles_select_own_or_admin on public.seeker_profiles
  for select to authenticated
  using ((select auth.uid()) = user_id or (select private.is_admin()));

create policy seeker_profiles_insert_own on public.seeker_profiles
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy seeker_profiles_update_own on public.seeker_profiles
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- companies (public read of non-suspended public metadata; edits by owner/admin only)
create policy companies_public_read on public.companies
  for select to anon, authenticated
  using (not is_suspended or (select private.is_company_member(id)) or (select private.is_admin()));

create policy companies_insert_authenticated on public.companies
  for insert to authenticated
  with check (created_by = (select auth.uid()) and source = 'employer' and verification_status = 'unverified');

create policy companies_update_admin_member on public.companies
  for update to authenticated
  using ((select private.is_company_admin(id)) or (select private.is_admin()))
  with check ((select private.is_company_admin(id)) or (select private.is_admin()));

-- company_members
create policy company_members_select on public.company_members
  for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_company_member(company_id)) or (select private.is_admin()));

-- team_join_requests (prevents auto-join; owner/admin approves via RPC)
create policy join_requests_select on public.team_join_requests
  for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_company_admin(company_id)) or (select private.is_admin()));

create policy join_requests_insert_own on public.team_join_requests
  for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending');

-- company_verifications
create policy company_verifications_select on public.company_verifications
  for select to authenticated
  using ((select private.is_company_member(company_id)) or (select private.is_admin()));

create policy company_verifications_insert on public.company_verifications
  for insert to authenticated
  with check ((select private.is_company_admin(company_id)) and submitted_by = (select auth.uid()) and status = 'pending');

-- job_sources & source_runs (admin only)
create policy job_sources_admin_select on public.job_sources
  for select to authenticated using ((select private.is_admin()));

create policy source_runs_admin_select on public.source_runs
  for select to authenticated using ((select private.is_admin()));

-- jobs (public reads live & non-expired; company members read their own; admin reads all)
create policy jobs_public_read on public.jobs
  for select to anon, authenticated
  using (
    (status = 'live' and valid_through > now())
    or (select private.is_company_member(company_id))
    or (select private.is_admin())
  );

-- applications (seekers read/create own; employers should fetch masked applicant lists via server API)
create policy applications_select_seeker_or_admin on public.applications
  for select to authenticated
  using (seeker_id = (select auth.uid()) or (select private.is_admin()));

create policy applications_insert_own on public.applications
  for insert to authenticated
  with check (
    seeker_id = (select auth.uid())
    and status = 'applied'
    and exists (
      select 1 from public.jobs j
      where j.id = job_id
        and j.status = 'live'
        and j.apply_type = 'native'
        and j.valid_through > now()
    )
  );

-- saved_jobs
create policy saved_jobs_select_own on public.saved_jobs
  for select to authenticated using (seeker_id = (select auth.uid()));
create policy saved_jobs_insert_own on public.saved_jobs
  for insert to authenticated with check (seeker_id = (select auth.uid()));
create policy saved_jobs_delete_own on public.saved_jobs
  for delete to authenticated using (seeker_id = (select auth.uid()));

-- job_alerts
create policy job_alerts_select_own on public.job_alerts
  for select to authenticated using (seeker_id = (select auth.uid()));
create policy job_alerts_insert_own on public.job_alerts
  for insert to authenticated with check (seeker_id = (select auth.uid()));
create policy job_alerts_update_own on public.job_alerts
  for update to authenticated
  using (seeker_id = (select auth.uid()))
  with check (seeker_id = (select auth.uid()));
create policy job_alerts_delete_own on public.job_alerts
  for delete to authenticated using (seeker_id = (select auth.uid()));

-- notifications
create policy notifications_select_own on public.notifications
  for select to authenticated using (user_id = (select auth.uid()));
create policy notifications_update_own on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- reports (anyone can submit; only reporter or admin can view)
create policy reports_insert_any on public.reports
  for insert to anon, authenticated
  with check (status = 'open' and (reporter_id is null or reporter_id = (select auth.uid())));

create policy reports_select_own_or_admin on public.reports
  for select to authenticated
  using (reporter_id = (select auth.uid()) or (select private.is_admin()));

-- blocked_domains & audit_log (admin only)
create policy blocked_domains_admin_select on public.blocked_domains
  for select to authenticated using ((select private.is_admin()));

create policy audit_log_admin_select on public.audit_log
  for select to authenticated using ((select private.is_admin()));

-- consents (user reads/inserts own DPDP records)
create policy consents_select_own_or_admin on public.consents
  for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy consents_insert_own on public.consents
  for insert to authenticated
  with check (user_id = (select auth.uid()));

-- public catalog tables (plans, versions, prices, entitlements)
create policy plans_public_read on public.plans for select to anon, authenticated using (true);
create policy plan_versions_public_read on public.plan_versions for select to anon, authenticated using (true);
create policy plan_prices_public_read on public.plan_prices for select to anon, authenticated using (true);
create policy plan_entitlements_public_read on public.plan_entitlements for select to anon, authenticated using (true);

-- company-scoped billing tables (read by members/admin; ALL mutations strictly via service_role RPCs/webhooks)
create policy subscriptions_select on public.subscriptions
  for select to authenticated using ((select private.is_company_member(company_id)) or (select private.is_admin()));

create policy orders_select on public.orders
  for select to authenticated using ((select private.is_company_member(company_id)) or (select private.is_admin()));

create policy order_items_select on public.order_items
  for select to authenticated using (
    exists (
      select 1 from public.orders o
      where o.id = order_id
        and ((select private.is_company_member(o.company_id)) or (select private.is_admin()))
    )
  );

create policy payments_select on public.payments
  for select to authenticated using (
    (order_id is not null and exists (
      select 1 from public.orders o
      where o.id = order_id and ((select private.is_company_member(o.company_id)) or (select private.is_admin()))
    ))
    or
    (subscription_id is not null and exists (
      select 1 from public.subscriptions s
      where s.id = subscription_id and ((select private.is_company_member(s.company_id)) or (select private.is_admin()))
    ))
    or (select private.is_admin())
  );

create policy invoices_select on public.invoices
  for select to authenticated using ((select private.is_company_member(company_id)) or (select private.is_admin()));

create policy credit_notes_select on public.credit_notes
  for select to authenticated using (
    exists (
      select 1 from public.invoices i
      where i.id = invoice_id and ((select private.is_company_member(i.company_id)) or (select private.is_admin()))
    )
  );

create policy credit_ledger_select on public.credit_ledger
  for select to authenticated using ((select private.is_company_member(company_id)) or (select private.is_admin()));

create policy credit_allocations_select on public.credit_allocations
  for select to authenticated using (
    exists (
      select 1 from public.credit_ledger l
      where l.id = grant_entry_id and ((select private.is_company_member(l.company_id)) or (select private.is_admin()))
    )
  );

create policy db_unlocks_select on public.db_unlocks
  for select to authenticated using ((select private.is_company_member(company_id)) or (select private.is_admin()));

-- external_apply_clicks, billing_sequences, webhook_events: deny all client roles (service_role only)

-- ---------------------------------------------------------------------------
-- 4. Transactional RPCs (service_role only, stored in private schema)
-- ---------------------------------------------------------------------------

-- Atomic <=16 char GST FY document serial number (e.g. JP/26-27/00001 = 14 chars)
create or replace function private.next_gst_doc_number(
  p_doc_type text,
  p_prefix text,
  p_at timestamptz default now()
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ist timestamp := p_at at time zone 'Asia/Kolkata';
  v_year integer := extract(year from v_ist)::integer;
  v_month integer := extract(month from v_ist)::integer;
  v_fy_start integer;
  v_fy text;
  v_next integer;
  v_num text;
begin
  if v_month >= 4 then
    v_fy_start := v_year % 100;
  else
    v_fy_start := (v_year - 1) % 100;
  end if;
  v_fy := lpad(v_fy_start::text, 2, '0') || '-' || lpad(((v_fy_start + 1) % 100)::text, 2, '0');

  insert into public.billing_sequences (doc_type, financial_year, last_number)
  values (p_doc_type, v_fy, 1)
  on conflict (doc_type, financial_year)
  do update set last_number = public.billing_sequences.last_number + 1
  returning last_number into v_next;

  v_num := p_prefix || '/' || v_fy || '/' || lpad(v_next::text, 5, '0');
  if char_length(v_num) > 16 then
    raise exception 'GST document number exceeds 16 characters: %', v_num;
  end if;
  return v_num;
end;
$$;

-- Multi-bucket FIFO expiry credit consumption (NO UNIQUE violation across split buckets!)
create or replace function private.consume_credits_tx(
  p_company_id uuid,
  p_credit_type public.credit_type,
  p_qty integer,
  p_source_ref text,
  p_actor_id uuid default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing_consumed integer;
  v_remaining integer;
  v_bucket record;
  v_take integer;
  v_consume_id uuid;
begin
  if p_qty <= 0 then
    raise exception 'quantity must be positive';
  end if;

  -- Lock company row to prevent concurrent over-spend / race conditions
  perform 1 from public.companies where id = p_company_id for update;
  if not found then
    raise exception 'company not found: %', p_company_id;
  end if;

  -- Idempotency check: if already consumed for this source_ref, return existing qty
  select coalesce(-sum(delta), 0)::integer
    into v_existing_consumed
  from public.credit_ledger
  where company_id = p_company_id
    and credit_type = p_credit_type
    and reason = 'consume'
    and source_ref = p_source_ref;

  if v_existing_consumed = p_qty then
    return v_existing_consumed;
  elsif v_existing_consumed > 0 then
    raise exception 'conflicting partial consumption for source_ref %', p_source_ref;
  end if;

  v_remaining := p_qty;

  -- Iterate positive grant buckets ordered by earliest expiry first (FIFO)
  for v_bucket in
    select
      g.id as grant_id,
      g.delta + coalesce(sum(c.delta), 0) as available
    from public.credit_ledger g
    left join public.credit_ledger c on c.grant_id = g.id
    where g.company_id = p_company_id
      and g.credit_type = p_credit_type
      and g.delta > 0
      and (g.expires_at is null or g.expires_at > now())
    group by g.id, g.delta, g.expires_at, g.created_at
    having g.delta + coalesce(sum(c.delta), 0) > 0
    order by g.expires_at asc nulls last, g.created_at asc
  loop
    exit when v_remaining <= 0;

    v_take := least(v_remaining, v_bucket.available::integer);

    insert into public.credit_ledger (
      company_id, credit_type, delta, reason, source_ref, grant_id, created_by
    )
    values (
      p_company_id, p_credit_type, -v_take, 'consume', p_source_ref, v_bucket.grant_id, p_actor_id
    )
    returning id into v_consume_id;

    insert into public.credit_allocations (grant_entry_id, consume_entry_id, qty)
    values (v_bucket.grant_id, v_consume_id, v_take);

    v_remaining := v_remaining - v_take;
  end loop;

  if v_remaining > 0 then
    raise exception 'insufficient % credits (short by %)', p_credit_type, v_remaining;
  end if;

  return p_qty;
end;
$$;

-- Approve/reject team join request safely (only company owner/admin)
create or replace function private.review_join_request_tx(
  p_request_id uuid,
  p_decision public.join_request_status,
  p_reviewer_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req public.team_join_requests%rowtype;
begin
  if p_decision not in ('approved', 'rejected') then
    raise exception 'invalid decision: %', p_decision;
  end if;

  select * into v_req
  from public.team_join_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'join request not found';
  end if;

  if not exists (
    select 1 from public.company_members cm
    where cm.company_id = v_req.company_id
      and cm.user_id = p_reviewer_id
      and cm.role in ('owner', 'admin')
  ) then
    raise exception 'only company owner or admin can review join requests';
  end if;

  update public.team_join_requests
  set status = p_decision, reviewed_by = p_reviewer_id, reviewed_at = now()
  where id = p_request_id;

  if p_decision = 'approved' then
    insert into public.company_members (company_id, user_id, role)
    values (v_req.company_id, v_req.user_id, 'recruiter')
    on conflict (company_id, user_id) do nothing;
  end if;
end;
$$;

-- Expire stale credits and jobs (called by nightly cron)
create or replace function private.expire_stale_records()
returns table(expired_jobs integer, expired_credit_buckets integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_jobs integer := 0;
  v_buckets integer := 0;
  v_b record;
begin
  update public.jobs
  set status = 'expired'
  where status = 'live'
    and (valid_through <= now() or miss_count >= 2);
  get diagnostics v_jobs = row_count;

  for v_b in
    select
      g.id as grant_id,
      g.company_id,
      g.credit_type,
      g.delta + coalesce(sum(c.delta), 0) as leftover
    from public.credit_ledger g
    left join public.credit_ledger c on c.grant_id = g.id
    where g.delta > 0
      and g.expires_at is not null
      and g.expires_at <= now()
    group by g.id, g.company_id, g.credit_type, g.delta
    having g.delta + coalesce(sum(c.delta), 0) > 0
  loop
    insert into public.credit_ledger (
      company_id, credit_type, delta, reason, source_ref, grant_id, notes
    )
    values (
      v_b.company_id,
      v_b.credit_type,
      -v_b.leftover::integer,
      'expire',
      'expire:' || v_b.grant_id::text,
      v_b.grant_id,
      'Automatic expiry past validity window'
    )
    on conflict do nothing;
    v_buckets := v_buckets + 1;
  end loop;

  return query select v_jobs, v_buckets;
end;
$$;

revoke execute on function private.next_gst_doc_number(text, text, timestamptz) from public, anon, authenticated;
revoke execute on function private.consume_credits_tx(uuid, public.credit_type, integer, text, uuid) from public, anon, authenticated;
revoke execute on function private.review_join_request_tx(uuid, public.join_request_status, uuid) from public, anon, authenticated;
revoke execute on function private.expire_stale_records() from public, anon, authenticated;

grant execute on function private.next_gst_doc_number(text, text, timestamptz) to service_role;
grant execute on function private.consume_credits_tx(uuid, public.credit_type, integer, text, uuid) to service_role;
grant execute on function private.review_join_request_tx(uuid, public.join_request_status, uuid) to service_role;
grant execute on function private.expire_stale_records() to service_role;

-- ---------------------------------------------------------------------------
-- 5. Storage Buckets (private; access strictly via short-lived signed URLs)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('resumes', 'resumes', false, 5242880, array['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']),
  ('invoices', 'invoices', false, 2097152, array['application/pdf'])
on conflict (id) do nothing;

-- Seekers can manage only their own folder: <user_id>/<uuid>.pdf (upsert needs SELECT+INSERT+UPDATE)
create policy resumes_own_select on storage.objects
  for select to authenticated
  using (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy resumes_own_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy resumes_own_update on storage.objects
  for update to authenticated
  using (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy resumes_own_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text);
