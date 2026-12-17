-- 0005_production_rpcs.sql
-- Service-role transactional RPCs exposed for PostgREST server calls + atomic business workflows.
-- Every function lives in public with set search_path = '' and EXECUTE revoked from public, anon, authenticated
-- so only the server (service_role) can invoke them.

-- ---------------------------------------------------------------------------
-- 1. Company onboarding (creates company + owner OR creates pending join request if verified domain exists)
-- ---------------------------------------------------------------------------
create or replace function public.rpc_onboard_employer_company(
  p_user_id uuid,
  p_user_email text,
  p_name text,
  p_slug text,
  p_website text,
  p_domain text,
  p_description text default null,
  p_legal_name text default null,
  p_gstin text default null,
  p_billing_state_code text default '10',
  p_is_agency boolean default false,
  p_require_join_approval boolean default false
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_existing_company public.companies%rowtype;
  v_company public.companies%rowtype;
  v_req public.team_join_requests%rowtype;
begin
  if p_require_join_approval and p_domain is not null and p_domain <> '' then
    select * into v_existing_company
    from public.companies
    where lower(domain) = lower(p_domain)
      and verification_status = 'verified'
      and not is_suspended
    order by created_at asc
    limit 1;

    if found then
      insert into public.team_join_requests (company_id, user_id, email, status)
      values (v_existing_company.id, p_user_id, lower(p_user_email), 'pending')
      on conflict (company_id, user_id) do update
        set email = excluded.email
      returning * into v_req;

      update public.profiles
      set role = case when role = 'seeker' then 'employer'::public.app_role else role end
      where id = p_user_id;

      return jsonb_build_object(
        'mode', 'join_request',
        'company_id', v_existing_company.id,
        'company_name', v_existing_company.name,
        'request_id', v_req.id,
        'status', v_req.status
      );
    end if;
  end if;

  insert into public.companies (
    name, slug, source, claimed, website, domain, description,
    legal_name, gstin, billing_state_code, is_agency, verification_status, created_by
  )
  values (
    trim(p_name),
    p_slug || '-' || substr(gen_random_uuid()::text, 1, 6),
    'employer',
    true,
    nullif(trim(p_website), ''),
    nullif(lower(trim(p_domain)), ''),
    nullif(trim(p_description), ''),
    nullif(trim(p_legal_name), ''),
    nullif(upper(trim(p_gstin)), ''),
    nullif(trim(p_billing_state_code), ''),
    coalesce(p_is_agency, false),
    'unverified',
    p_user_id
  )
  returning * into v_company;

  insert into public.company_members (company_id, user_id, role)
  values (v_company.id, p_user_id, 'owner')
  on conflict (company_id, user_id) do nothing;

  update public.profiles
  set role = case when role = 'seeker' then 'employer'::public.app_role else role end
  where id = p_user_id;

  return jsonb_build_object(
    'mode', 'created',
    'company_id', v_company.id,
    'company_name', v_company.name
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Atomic job publish (Free cooldown/active check OR FIFO multi-bucket credit consumption)
-- ---------------------------------------------------------------------------
create or replace function public.rpc_publish_employer_job(
  p_company_id uuid,
  p_actor_id uuid,
  p_slug text,
  p_title text,
  p_description_html text,
  p_description_text text,
  p_employment_type public.employment_type,
  p_work_mode public.work_mode,
  p_locations jsonb,
  p_primary_city text,
  p_country_code text,
  p_remote_india_eligible boolean,
  p_currency text,
  p_salary_min bigint,
  p_salary_max bigint,
  p_salary_period public.salary_period,
  p_salary_annual_inr_min bigint,
  p_salary_annual_inr_max bigint,
  p_stipend_monthly_inr bigint,
  p_experience_min numeric,
  p_experience_max numeric,
  p_notice_period_max_days integer,
  p_bond_disclosure text,
  p_bond_details text,
  p_skills text[],
  p_category text,
  p_screening_questions jsonb,
  p_is_free_post boolean,
  p_required_credits integer,
  p_visible_applicants_cap integer,
  p_contacts_masked boolean,
  p_status public.job_status,
  p_risk_score smallint,
  p_risk_reasons jsonb,
  p_validity_days integer
)
returns public.jobs
language plpgsql
set search_path = ''
as $$
declare
  v_company public.companies%rowtype;
  v_active_free integer;
  v_last_free timestamptz;
  v_job_id uuid := gen_random_uuid();
  v_job public.jobs%rowtype;
begin
  select * into v_company
  from public.companies
  where id = p_company_id
  for update;

  if not found then
    raise exception 'company not found';
  end if;

  if v_company.is_suspended then
    raise exception 'company account is suspended';
  end if;

  if p_is_free_post then
    select count(*)::integer into v_active_free
    from public.jobs
    where company_id = p_company_id
      and is_free_post = true
      and status in ('live', 'pending_review');

    if v_active_free >= 1 then
      raise exception 'You already have 1 active Free job post. Close it or use a Job Credit.';
    end if;

    select max(posted_at) into v_last_free
    from public.jobs
    where company_id = p_company_id
      and is_free_post = true;

    if v_last_free is not null and v_last_free > (now() - interval '30 days') then
      raise exception 'Free job cooldown active within rolling 30-day window.';
    end if;
  else
    if p_required_credits > 0 then
      perform private.consume_credits_tx(
        p_company_id,
        'job'::public.credit_type,
        p_required_credits,
        'publish:' || v_job_id::text,
        p_actor_id
      );
    end if;
  end if;

  insert into public.jobs (
    id, company_id, source_type, slug, title, description_html, description_text,
    employment_type, work_mode, locations, primary_city, country_code, remote_india_eligible,
    currency, salary_min, salary_max, salary_period, salary_annual_inr_min, salary_annual_inr_max,
    stipend_monthly_inr, experience_min, experience_max, notice_period_max_days,
    bond_disclosure, bond_details, skills, category, screening_questions,
    apply_type, apply_url, is_free_post, visible_applicants_cap, contacts_masked,
    status, risk_score, risk_reasons, posted_at, valid_through, last_seen_at, created_by
  )
  values (
    v_job_id, p_company_id, 'employer', p_slug || '-' || substr(v_job_id::text, 1, 6), trim(p_title), p_description_html, p_description_text,
    p_employment_type, p_work_mode, p_locations, p_primary_city, coalesce(p_country_code, 'IN'), p_remote_india_eligible,
    upper(coalesce(p_currency, 'INR')), p_salary_min, p_salary_max, p_salary_period, p_salary_annual_inr_min, p_salary_annual_inr_max,
    p_stipend_monthly_inr, coalesce(p_experience_min, 0), p_experience_max, p_notice_period_max_days,
    p_bond_disclosure, p_bond_details, coalesce(p_skills, '{}'), p_category, coalesce(p_screening_questions, '[]'::jsonb),
    'native', null, p_is_free_post, p_visible_applicants_cap, p_contacts_masked,
    p_status, p_risk_score, coalesce(p_risk_reasons, '[]'::jsonb),
    now(), now() + make_interval(days => greatest(1, p_validity_days)), now(), p_actor_id
  )
  returning * into v_job;

  insert into public.audit_log (actor_id, actor_role, action, entity_type, entity_id, after_state)
  values (
    p_actor_id,
    'employer',
    'job.publish',
    'job',
    v_job.id::text,
    jsonb_build_object('status', v_job.status, 'is_free_post', v_job.is_free_post, 'risk_score', v_job.risk_score)
  );

  return v_job;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Upgrade live Free job -> Paid (consumes 1 credit, uncaps, unmasks, extends 30d)
-- ---------------------------------------------------------------------------
create or replace function public.rpc_upgrade_free_job(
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
begin
  select * into v_job
  from public.jobs
  where id = p_job_id and company_id = p_company_id
  for update;

  if not found then
    raise exception 'Job not found';
  end if;

  if not v_job.is_free_post then
    raise exception 'Job is already on a paid tier';
  end if;

  perform private.consume_credits_tx(
    p_company_id,
    'job'::public.credit_type,
    1,
    'upgrade:' || p_job_id::text,
    p_actor_id
  );

  update public.jobs
  set is_free_post = false,
      visible_applicants_cap = null,
      contacts_masked = false,
      valid_through = greatest(valid_through, now() + interval '30 days')
  where id = p_job_id
  returning * into v_job;

  insert into public.audit_log (actor_id, actor_role, action, entity_type, entity_id, after_state)
  values (p_actor_id, 'employer', 'job.upgrade', 'job', v_job.id::text, jsonb_build_object('valid_through', v_job.valid_through));

  return v_job;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Transactional Razorpay order fulfillment (idempotent payment + GST invoice + credit grant)
-- ---------------------------------------------------------------------------
create or replace function public.rpc_fulfill_razorpay_order(
  p_razorpay_order_id text,
  p_razorpay_payment_id text,
  p_payment_method text,
  p_amount_paise integer,
  p_raw_payload jsonb,
  p_seller_gstin text,
  p_seller_state_code text,
  p_invoice_prefix text,
  p_sac_code text
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_item public.order_items%rowtype;
  v_price public.plan_prices%rowtype;
  v_payment public.payments%rowtype;
  v_existing_invoice public.invoices%rowtype;
  v_invoice public.invoices%rowtype;
  v_inv_num text;
  v_fy text;
  v_ist timestamp;
  v_fy_start integer;
  v_is_intra boolean;
  v_cgst integer := 0;
  v_sgst integer := 0;
  v_igst integer := 0;
  v_pos text;
  v_expires_at timestamptz;
begin
  select * into v_order
  from public.orders
  where razorpay_order_id = p_razorpay_order_id
  for update;

  if not found then
    raise exception 'Order not found for razorpay_order_id %', p_razorpay_order_id;
  end if;

  if p_amount_paise <> v_order.total_paise then
    raise exception 'Amount mismatch: expected %, got %', v_order.total_paise, p_amount_paise;
  end if;

  -- Check if payment already recorded (idempotent replay)
  select * into v_payment
  from public.payments
  where razorpay_payment_id = p_razorpay_payment_id;

  if found then
    select * into v_existing_invoice
    from public.invoices
    where payment_id = v_payment.id;

    return jsonb_build_object(
      'already_fulfilled', true,
      'order_id', v_order.id,
      'invoice_id', v_existing_invoice.id,
      'invoice_number', v_existing_invoice.invoice_number,
      'company_id', v_order.company_id
    );
  end if;

  update public.orders
  set status = 'paid'
  where id = v_order.id;

  insert into public.payments (
    order_id, razorpay_payment_id, method, amount_paise, status, raw_payload
  )
  values (
    v_order.id, p_razorpay_payment_id, p_payment_method, p_amount_paise, 'captured', coalesce(p_raw_payload, '{}'::jsonb)
  )
  returning * into v_payment;

  select * into v_item
  from public.order_items
  where order_id = v_order.id
  limit 1;

  if not found then
    raise exception 'Order item missing for order %', v_order.id;
  end if;

  select * into v_price
  from public.plan_prices
  where id = v_item.plan_price_id;

  v_inv_num := private.next_gst_doc_number('invoice', coalesce(nullif(p_invoice_prefix, ''), 'JP'), now());
  v_ist := now() at time zone 'Asia/Kolkata';
  v_fy_start := case when extract(month from v_ist)::integer >= 4 then extract(year from v_ist)::integer % 100 else (extract(year from v_ist)::integer - 1) % 100 end;
  v_fy := lpad(v_fy_start::text, 2, '0') || '-' || lpad(((v_fy_start + 1) % 100)::text, 2, '0');

  v_is_intra := lpad(v_order.billing_state_code, 2, '0') = lpad(p_seller_state_code, 2, '0');
  if v_is_intra then
    v_cgst := v_order.gst_paise / 2;
    v_sgst := v_order.gst_paise - v_cgst;
  else
    v_igst := v_order.gst_paise;
  end if;
  v_pos := 'State ' || lpad(v_order.billing_state_code, 2, '0');

  insert into public.invoices (
    invoice_number, financial_year, company_id, payment_id,
    seller_gstin, seller_state_code, buyer_name, buyer_gstin, buyer_state_code, buyer_address,
    place_of_supply, is_b2b, reverse_charge, sac_code,
    taxable_paise, cgst_paise, sgst_paise, igst_paise, total_paise
  )
  values (
    v_inv_num, v_fy, v_order.company_id, v_payment.id,
    nullif(p_seller_gstin, ''), lpad(p_seller_state_code, 2, '0'),
    v_order.billing_name, v_order.billing_gstin, lpad(v_order.billing_state_code, 2, '0'), v_order.billing_address,
    v_pos, (v_order.billing_gstin is not null), false, coalesce(nullif(p_sac_code, ''), '998599'),
    v_order.subtotal_paise, v_cgst, v_sgst, v_igst, v_order.total_paise
  )
  returning * into v_invoice;

  if coalesce(v_price.credits_granted, 0) > 0 and v_price.credit_type is not null then
    v_expires_at := case
      when v_price.credit_validity_days is not null then now() + make_interval(days => v_price.credit_validity_days)
      else null
    end;

    insert into public.credit_ledger (
      company_id, credit_type, delta, reason, source_ref, expires_at, notes, created_by
    )
    values (
      v_order.company_id,
      v_price.credit_type,
      v_price.credits_granted * v_item.qty,
      'purchase',
      'invoice:' || v_invoice.invoice_number,
      v_expires_at,
      v_item.description,
      v_order.created_by
    )
    on conflict do nothing;
  end if;

  insert into public.audit_log (actor_id, actor_role, action, entity_type, entity_id, after_state)
  values (
    v_order.created_by,
    'employer',
    'billing.order_paid',
    'invoice',
    v_invoice.id::text,
    jsonb_build_object('invoice_number', v_invoice.invoice_number, 'total_paise', v_invoice.total_paise)
  );

  return jsonb_build_object(
    'already_fulfilled', false,
    'order_id', v_order.id,
    'invoice_id', v_invoice.id,
    'invoice_number', v_invoice.invoice_number,
    'company_id', v_order.company_id,
    'credits_added', coalesce(v_price.credits_granted, 0) * v_item.qty
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Atomic report submission + weighted >=3 auto-pause
-- ---------------------------------------------------------------------------
create or replace function public.rpc_submit_job_report(
  p_job_id uuid,
  p_company_id uuid,
  p_reporter_id uuid,
  p_reporter_email text,
  p_reason text,
  p_details text
)
returns public.reports
language plpgsql
set search_path = ''
as $$
declare
  v_company_id uuid := p_company_id;
  v_report public.reports%rowtype;
  v_new_count integer;
begin
  if p_job_id is not null then
    update public.jobs
    set report_count = report_count + 1,
        status = case when report_count + 1 >= 3 and status = 'live' then 'paused'::public.job_status else status end
    where id = p_job_id
    returning company_id, report_count into v_company_id, v_new_count;
  end if;

  insert into public.reports (job_id, company_id, reporter_id, reporter_email, reason, details, status)
  values (p_job_id, v_company_id, p_reporter_id, nullif(trim(p_reporter_email), ''), p_reason, trim(p_details), 'open')
  returning * into v_report;

  return v_report;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Admin moderation RPCs (job approve/reject + company proof-of-control verify)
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

create or replace function public.rpc_verify_company(
  p_company_id uuid,
  p_decision public.verification_status,
  p_approved_methods public.verification_method[],
  p_actor_id uuid
)
returns public.companies
language plpgsql
set search_path = ''
as $$
declare
  v_company public.companies%rowtype;
  v_has_poc boolean;
begin
  if p_decision not in ('verified', 'rejected') then
    raise exception 'Invalid verification decision';
  end if;

  if p_decision = 'verified' then
    v_has_poc := exists (
      select 1
      from unnest(coalesce(p_approved_methods, '{}')) as m
      where m in ('work_email_domain', 'dns_txt', 'meta_tag', 'gst_otp', 'penny_drop')
    );
    if not v_has_poc then
      raise exception 'At least 1 proof-of-control verification method is required.';
    end if;
  end if;

  update public.companies
  set verification_status = p_decision,
      verified_methods = case when p_decision = 'verified' then coalesce(p_approved_methods, '{}') else '{}' end,
      verified_at = case when p_decision = 'verified' then now() else null end
  where id = p_company_id
  returning * into v_company;

  if not found then
    raise exception 'Company not found';
  end if;

  update public.company_verifications
  set status = p_decision, reviewed_by = p_actor_id, reviewed_at = now()
  where company_id = p_company_id and status = 'pending';

  insert into public.audit_log (actor_id, actor_role, action, entity_type, entity_id, after_state)
  values (p_actor_id, 'admin', 'admin.verify_company', 'company', v_company.id::text, jsonb_build_object('status', p_decision));

  return v_company;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. DPDP Act 2023 real erasure cascade + private wrappers
-- ---------------------------------------------------------------------------
create or replace function public.rpc_anonymize_seeker_account(
  p_user_id uuid
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_resume_path text;
begin
  select resume_path into v_resume_path
  from public.seeker_profiles
  where user_id = p_user_id;

  delete from public.saved_jobs where seeker_id = p_user_id;
  delete from public.job_alerts where seeker_id = p_user_id;
  delete from public.seeker_profiles where user_id = p_user_id;

  update public.consents
  set withdrawn_at = coalesce(withdrawn_at, now())
  where user_id = p_user_id;

  update public.profiles
  set full_name = 'Deleted User',
      email = 'erased-' || p_user_id::text || '@anonymized.invalid',
      phone = null,
      city = null,
      date_of_birth = null,
      is_anonymized = true,
      anonymized_at = now()
  where id = p_user_id;

  insert into public.audit_log (actor_id, actor_role, action, entity_type, entity_id, after_state)
  values (p_user_id, 'seeker', 'dpdp.erasure', 'profile', p_user_id::text, jsonb_build_object('anonymized', true));

  return jsonb_build_object('ok', true, 'resume_path', v_resume_path);
end;
$$;

create or replace function public.rpc_review_join_request(
  p_request_id uuid,
  p_decision public.join_request_status,
  p_reviewer_id uuid
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform private.review_join_request_tx(p_request_id, p_decision, p_reviewer_id);
end;
$$;

create or replace function public.rpc_expire_stale_records()
returns table(expired_jobs integer, expired_credit_buckets integer)
language plpgsql
set search_path = ''
as $$
begin
  return query select * from private.expire_stale_records();
end;
$$;

-- Restrict ALL public RPCs strictly to service_role
revoke execute on function public.rpc_onboard_employer_company(uuid, text, text, text, text, text, text, text, text, text, boolean, boolean) from public, anon, authenticated;
revoke execute on function public.rpc_publish_employer_job(uuid, uuid, text, text, text, text, public.employment_type, public.work_mode, jsonb, text, text, boolean, text, bigint, bigint, public.salary_period, bigint, bigint, bigint, numeric, numeric, integer, text, text, text[], text, jsonb, boolean, integer, integer, boolean, public.job_status, smallint, jsonb, integer) from public, anon, authenticated;
revoke execute on function public.rpc_upgrade_free_job(uuid, uuid, uuid) from public, anon, authenticated;
revoke execute on function public.rpc_fulfill_razorpay_order(text, text, text, integer, jsonb, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.rpc_submit_job_report(uuid, uuid, uuid, text, text, text) from public, anon, authenticated;
revoke execute on function public.rpc_moderate_job(uuid, text, text, uuid) from public, anon, authenticated;
revoke execute on function public.rpc_verify_company(uuid, public.verification_status, public.verification_method[], uuid) from public, anon, authenticated;
revoke execute on function public.rpc_anonymize_seeker_account(uuid) from public, anon, authenticated;
revoke execute on function public.rpc_review_join_request(uuid, public.join_request_status, uuid) from public, anon, authenticated;
revoke execute on function public.rpc_expire_stale_records() from public, anon, authenticated;

grant execute on function public.rpc_onboard_employer_company(uuid, text, text, text, text, text, text, text, text, text, boolean, boolean) to service_role;
grant execute on function public.rpc_publish_employer_job(uuid, uuid, text, text, text, text, public.employment_type, public.work_mode, jsonb, text, text, boolean, text, bigint, bigint, public.salary_period, bigint, bigint, bigint, numeric, numeric, integer, text, text, text[], text, jsonb, boolean, integer, integer, boolean, public.job_status, smallint, jsonb, integer) to service_role;
grant execute on function public.rpc_upgrade_free_job(uuid, uuid, uuid) to service_role;
grant execute on function public.rpc_fulfill_razorpay_order(text, text, text, integer, jsonb, text, text, text, text) to service_role;
grant execute on function public.rpc_submit_job_report(uuid, uuid, uuid, text, text, text) to service_role;
grant execute on function public.rpc_moderate_job(uuid, text, text, uuid) to service_role;
grant execute on function public.rpc_verify_company(uuid, public.verification_status, public.verification_method[], uuid) to service_role;
grant execute on function public.rpc_anonymize_seeker_account(uuid) to service_role;
grant execute on function public.rpc_review_join_request(uuid, public.join_request_status, uuid) to service_role;
grant execute on function public.rpc_expire_stale_records() to service_role;
