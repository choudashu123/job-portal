-- 0005_production_rpcs.down.sql
drop function if exists public.rpc_expire_stale_records();
drop function if exists public.rpc_review_join_request(uuid, public.join_request_status, uuid);
drop function if exists public.rpc_anonymize_seeker_account(uuid);
drop function if exists public.rpc_verify_company(uuid, public.verification_status, public.verification_method[], uuid);
drop function if exists public.rpc_moderate_job(uuid, text, text, uuid);
drop function if exists public.rpc_submit_job_report(uuid, uuid, uuid, text, text, text);
drop function if exists public.rpc_fulfill_razorpay_order(text, text, text, integer, jsonb, text, text, text, text);
drop function if exists public.rpc_upgrade_free_job(uuid, uuid, uuid);
drop function if exists public.rpc_publish_employer_job(uuid, uuid, text, text, text, text, public.employment_type, public.work_mode, jsonb, text, text, boolean, text, bigint, bigint, public.salary_period, bigint, bigint, bigint, numeric, numeric, integer, text, text, text[], text, jsonb, boolean, integer, integer, boolean, public.job_status, smallint, jsonb, integer);
drop function if exists public.rpc_onboard_employer_company(uuid, text, text, text, text, text, text, text, text, text, boolean, boolean);
