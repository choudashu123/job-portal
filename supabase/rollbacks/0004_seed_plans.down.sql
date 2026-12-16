-- Rollback for 0004_seed_plans.sql
delete from public.plan_entitlements where plan_version_id in (
  select v.id from public.plan_versions v join public.plans p on p.id = v.plan_id
  where v.version = 1 and p.code in ('free', 'job_credit', 'growth', 'pro', 'featured_addon', 'urgent_addon')
);
delete from public.plan_prices where code in (
  'free_v1', 'credit_1_v1', 'credit_3_v1', 'credit_10_v1',
  'growth_monthly_v1', 'growth_annual_v1', 'pro_monthly_v1', 'pro_annual_v1',
  'featured_7d_v1', 'urgent_job_v1'
);
delete from public.plan_versions where version = 1 and plan_id in (
  select id from public.plans where code in ('free', 'job_credit', 'growth', 'pro', 'featured_addon', 'urgent_addon')
);
delete from public.plans where code in ('free', 'job_credit', 'growth', 'pro', 'featured_addon', 'urgent_addon');
delete from public.city_aliases;
