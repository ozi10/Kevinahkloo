-- Run once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.
create table if not exists public.orders (
  id text primary key,
  status text not null default 'awaiting_payment'
    check (status in ('awaiting_payment','payment_submitted','confirmed','shipped','cancelled')),
  items jsonb not null,
  subtotal integer not null,
  shipping integer not null,
  total integer not null,
  customer jsonb not null,
  utr text,
  created_at timestamptz not null default now(),
  payment_submitted_at timestamptz,
  notified_at timestamptz
);
create index if not exists orders_created_at_idx on public.orders (created_at desc);

-- Customer data: lock the table down. With RLS on and no policies, the public anon key
-- can read/write nothing. Only the server (service_role key) can access it.
alter table public.orders enable row level security;

-- Newer Supabase projects don't auto-grant API roles access to new tables.
-- Only the server's service_role key may touch orders; anon/authenticated get nothing.
grant select, insert, update, delete on public.orders to service_role;
-- Admin features: order management and product availability.
-- Run ONCE in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run. Safe to run again.

-- 1. Order management fields
alter table public.orders add column if not exists confirmed_at timestamptz;
alter table public.orders add column if not exists shipped_at timestamptz;
alter table public.orders add column if not exists cancelled_at timestamptz;
alter table public.orders add column if not exists tracking text;

-- 2. Product availability (a product with no row is treated as available)
create table if not exists public.product_status (
  id text primary key,
  available boolean not null default true,
  updated_at timestamptz not null default now()
);

-- Locked down like orders: only the server (service_role) may read or write.
alter table public.product_status enable row level security;
grant select, insert, update, delete on public.product_status to service_role;
