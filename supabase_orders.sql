-- Orders book for the panel (run once in Supabase → SQL editor)
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  customer text not null,
  phone text,
  city text,
  product_id uuid,
  product_name text,
  price text,
  deposit text,
  status text default 'kapora',
  note text
);
alter table public.orders enable row level security;
-- only signed-in panel users can read or write orders (customers' details stay private)
create policy "Panel users manage orders" on public.orders
  for all to authenticated using (true) with check (true);
