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
