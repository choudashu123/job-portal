-- Rollback for 0002_billing_and_ledger.sql
drop table if exists public.webhook_events cascade;
drop table if exists public.db_unlocks cascade;
drop table if exists public.credit_allocations cascade;
drop table if exists public.credit_ledger cascade;
drop table if exists public.credit_notes cascade;
drop table if exists public.invoices cascade;
drop table if exists public.billing_sequences cascade;
drop table if exists public.payments cascade;
drop table if exists public.order_items cascade;
drop table if exists public.orders cascade;
drop table if exists public.subscriptions cascade;
drop table if exists public.plan_entitlements cascade;
drop table if exists public.plan_prices cascade;
drop table if exists public.plan_versions cascade;
drop table if exists public.plans cascade;

drop type if exists public.credit_reason;
drop type if exists public.credit_type;
drop type if exists public.order_status;
drop type if exists public.subscription_status;
drop type if exists public.billing_interval;
drop type if exists public.plan_kind;
