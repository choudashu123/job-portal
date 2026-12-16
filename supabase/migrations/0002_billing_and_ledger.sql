-- 0002_billing_and_ledger.sql
-- Versioned plans, entitlements snapshot, strict ledger with multi-bucket allocations,
-- GST-compliant invoices (<=16 char FY series) & credit notes, idempotent webhooks.

do $$ begin create type public.plan_kind as enum ('free', 'one_time', 'recurring', 'addon'); exception when duplicate_object then null; end $$;
do $$ begin create type public.billing_interval as enum ('none', 'month', 'year'); exception when duplicate_object then null; end $$;
do $$ begin create type public.subscription_status as enum ('created', 'authenticated', 'active', 'pending', 'halted', 'cancelled', 'completed', 'expired'); exception when duplicate_object then null; end $$;
do $$ begin create type public.order_status as enum ('created', 'paid', 'failed', 'refunded', 'cancelled'); exception when duplicate_object then null; end $$;
do $$ begin create type public.credit_type as enum ('job', 'db_unlock', 'featured', 'urgent', 'seat'); exception when duplicate_object then null; end $$;
do $$ begin create type public.credit_reason as enum ('purchase', 'plan_grant', 'consume', 'refund', 'expire', 'admin_grant'); exception when duplicate_object then null; end $$;

-- Plans & immutable versions (fixes entitlement drift!)
create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  kind public.plan_kind not null,
  phase text not null default '1a' check (phase in ('1a', '1b', '2')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.plan_versions (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans(id) on delete restrict,
  version integer not null check (version > 0),
  description text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (plan_id, version)
);

create index if not exists plan_versions_plan_id_idx on public.plan_versions (plan_id);

create table if not exists public.plan_prices (
  id uuid primary key default gen_random_uuid(),
  plan_version_id uuid not null references public.plan_versions(id) on delete restrict,
  code text not null unique,
  interval public.billing_interval not null default 'none',
  amount_paise integer not null check (amount_paise >= 0),
  currency text not null default 'INR' check (char_length(currency) = 3),
  gst_rate numeric(5,2) not null default 18.00 check (gst_rate >= 0 and gst_rate <= 28),
  credits_granted integer not null default 0 check (credits_granted >= 0),
  credit_type public.credit_type,
  credit_validity_days integer check (credit_validity_days is null or credit_validity_days > 0),
  razorpay_plan_id text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists plan_prices_version_id_idx on public.plan_prices (plan_version_id);

create table if not exists public.plan_entitlements (
  plan_version_id uuid not null references public.plan_versions(id) on delete cascade,
  key text not null,
  value jsonb not null,
  primary key (plan_version_id, key)
);

-- Subscriptions (snapshots entitlements at purchase/renewal so future price/plan edits don't mutate active subscribers)
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  plan_price_id uuid not null references public.plan_prices(id) on delete restrict,
  entitlements_snapshot jsonb not null,
  status public.subscription_status not null default 'created',
  razorpay_subscription_id text unique,
  current_period_start timestamptz,
  current_period_end timestamptz,
  grace_until timestamptz,
  cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists subscriptions_company_status_idx on public.subscriptions (company_id, status);
create index if not exists subscriptions_plan_price_idx on public.subscriptions (plan_price_id);

create trigger subscriptions_set_updated_at
  before update on public.subscriptions
  for each row execute function private.set_updated_at();

-- Orders & normalized order_items (replaces unchecked JSONB items for strict FK auditability)
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  created_by uuid references public.profiles(id) on delete set null,
  subtotal_paise integer not null check (subtotal_paise >= 0),
  gst_paise integer not null check (gst_paise >= 0),
  total_paise integer not null check (total_paise = subtotal_paise + gst_paise),
  currency text not null default 'INR',
  billing_name text not null,
  billing_gstin text check (billing_gstin is null or billing_gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  billing_state_code text not null check (char_length(billing_state_code) = 2),
  billing_address text not null default '',
  status public.order_status not null default 'created',
  razorpay_order_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists orders_company_idx on public.orders (company_id, created_at desc);
create index if not exists orders_created_by_idx on public.orders (created_by);

create trigger orders_set_updated_at
  before update on public.orders
  for each row execute function private.set_updated_at();

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  plan_price_id uuid not null references public.plan_prices(id) on delete restrict,
  description text not null,
  qty integer not null check (qty > 0),
  unit_price_paise integer not null check (unit_price_paise >= 0),
  gst_rate numeric(5,2) not null default 18.00,
  line_subtotal_paise integer not null check (line_subtotal_paise = unit_price_paise * qty)
);

create index if not exists order_items_order_id_idx on public.order_items (order_id);
create index if not exists order_items_plan_price_id_idx on public.order_items (plan_price_id);

-- Payments (strictly one parent: order_id OR subscription_id)
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete restrict,
  subscription_id uuid references public.subscriptions(id) on delete restrict,
  razorpay_payment_id text not null unique,
  method text,
  amount_paise integer not null check (amount_paise > 0),
  status text not null,
  raw_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint payments_exactly_one_parent check (num_nonnulls(order_id, subscription_id) = 1)
);

create index if not exists payments_order_id_idx on public.payments (order_id) where order_id is not null;
create index if not exists payments_subscription_id_idx on public.payments (subscription_id) where subscription_id is not null;

-- Atomic per-FY GST document sequence table
create table if not exists public.billing_sequences (
  doc_type text not null check (doc_type in ('invoice', 'credit_note')),
  financial_year text not null check (financial_year ~ '^[0-9]{2}-[0-9]{2}$'),
  last_number integer not null default 0 check (last_number >= 0),
  primary key (doc_type, financial_year)
);

-- GST Tax Invoices (<= 16 chars unique consecutive FY serial series per Indian GST rules)
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique check (char_length(invoice_number) <= 16),
  financial_year text not null check (financial_year ~ '^[0-9]{2}-[0-9]{2}$'),
  company_id uuid not null references public.companies(id) on delete restrict,
  payment_id uuid not null unique references public.payments(id) on delete restrict,
  seller_gstin text,
  seller_state_code text not null check (char_length(seller_state_code) = 2),
  buyer_name text not null,
  buyer_gstin text check (buyer_gstin is null or buyer_gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  buyer_state_code text not null check (char_length(buyer_state_code) = 2),
  buyer_address text not null default '',
  place_of_supply text not null,
  is_b2b boolean not null default false,
  reverse_charge boolean not null default false,
  sac_code text not null default '998599',
  taxable_paise integer not null check (taxable_paise >= 0),
  cgst_paise integer not null default 0 check (cgst_paise >= 0),
  sgst_paise integer not null default 0 check (sgst_paise >= 0),
  igst_paise integer not null default 0 check (igst_paise >= 0),
  total_paise integer not null check (total_paise = taxable_paise + cgst_paise + sgst_paise + igst_paise),
  pdf_path text, -- Private Storage object key only
  irn text,      -- Required only once PAN aggregate turnover exceeds INR 5 crore
  issued_at timestamptz not null default now()
);

create index if not exists invoices_company_issued_idx on public.invoices (company_id, issued_at desc);

-- GST Credit Notes (full GST split + <= 16 char series + refund reference)
create table if not exists public.credit_notes (
  id uuid primary key default gen_random_uuid(),
  credit_note_number text not null unique check (char_length(credit_note_number) <= 16),
  financial_year text not null check (financial_year ~ '^[0-9]{2}-[0-9]{2}$'),
  invoice_id uuid not null references public.invoices(id) on delete restrict,
  razorpay_refund_id text unique,
  reason text not null,
  taxable_paise integer not null check (taxable_paise >= 0),
  cgst_paise integer not null default 0 check (cgst_paise >= 0),
  sgst_paise integer not null default 0 check (sgst_paise >= 0),
  igst_paise integer not null default 0 check (igst_paise >= 0),
  total_paise integer not null check (total_paise = taxable_paise + cgst_paise + sgst_paise + igst_paise),
  pdf_path text,
  issued_at timestamptz not null default now()
);

create index if not exists credit_notes_invoice_id_idx on public.credit_notes (invoice_id);

-- Credit ledger (append-only truth; grant_id FK prevents multi-bucket UNIQUE collision!)
create table if not exists public.credit_ledger (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  credit_type public.credit_type not null,
  delta integer not null check (delta <> 0),
  reason public.credit_reason not null,
  source_ref text not null,
  grant_id uuid references public.credit_ledger(id) on delete restrict, -- Set on consume/expire/refund rows pointing to bucket
  expires_at timestamptz,
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint credit_ledger_grant_sign check (
    (reason in ('purchase', 'plan_grant', 'admin_grant') and delta > 0 and grant_id is null) or
    (reason in ('consume', 'refund', 'expire') and delta < 0)
  )
);

-- Uniqueness includes grant_id (via zero-UUID sentinel) so splitting 1 consume across 2+ expiring buckets succeeds idempotently
create unique index if not exists credit_ledger_idempotent_idx
  on public.credit_ledger (
    company_id,
    credit_type,
    reason,
    source_ref,
    coalesce(grant_id, '00000000-0000-0000-0000-000000000000'::uuid)
  );
create index if not exists credit_ledger_company_bucket_idx
  on public.credit_ledger (company_id, credit_type, expires_at asc nulls last);
create index if not exists credit_ledger_grant_id_idx on public.credit_ledger (grant_id) where grant_id is not null;
create index if not exists credit_ledger_created_by_idx on public.credit_ledger (created_by);

-- Optional explicit allocation table for auditing grant -> consume mappings
create table if not exists public.credit_allocations (
  id uuid primary key default gen_random_uuid(),
  grant_entry_id uuid not null references public.credit_ledger(id) on delete restrict,
  consume_entry_id uuid not null references public.credit_ledger(id) on delete restrict,
  qty integer not null check (qty > 0),
  created_at timestamptz not null default now(),
  unique (grant_entry_id, consume_entry_id)
);

create index if not exists credit_allocations_consume_idx on public.credit_allocations (consume_entry_id);

-- Resume DB unlocks (Phase 1b/2, 90-day free re-view per company)
create table if not exists public.db_unlocks (
  company_id uuid not null references public.companies(id) on delete restrict,
  seeker_id uuid not null references public.profiles(id) on delete cascade,
  unlocked_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '90 days'),
  primary key (company_id, seeker_id)
);

create index if not exists db_unlocks_seeker_idx on public.db_unlocks (seeker_id);

-- Idempotent webhook event log
create table if not exists public.webhook_events (
  id bigint generated always as identity primary key,
  provider text not null,
  event_id text not null,
  event_type text not null,
  payload jsonb not null,
  processed_at timestamptz,
  error text,
  received_at timestamptz not null default now(),
  unique (provider, event_id)
);

create index if not exists webhook_events_unprocessed_idx on public.webhook_events (received_at) where processed_at is null;

-- Enable RLS on all billing tables
alter table public.plans enable row level security;
alter table public.plan_versions enable row level security;
alter table public.plan_prices enable row level security;
alter table public.plan_entitlements enable row level security;
alter table public.subscriptions enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payments enable row level security;
alter table public.billing_sequences enable row level security;
alter table public.invoices enable row level security;
alter table public.credit_notes enable row level security;
alter table public.credit_ledger enable row level security;
alter table public.credit_allocations enable row level security;
alter table public.db_unlocks enable row level security;
alter table public.webhook_events enable row level security;
