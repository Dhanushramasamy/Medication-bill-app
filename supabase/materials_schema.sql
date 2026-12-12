-- Materials stock module. Run this in Supabase SQL Editor before using the new module.
create table if not exists public.material_catalog (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  unit text not null default 'kg' check (unit = 'kg'),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.material_loads (
  id uuid primary key default gen_random_uuid(),
  load_date date not null,
  lot_number text not null,
  vehicle_number text not null,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.material_load_items (
  id uuid primary key default gen_random_uuid(),
  load_id uuid not null references public.material_loads(id) on delete cascade,
  material_id uuid not null references public.material_catalog(id),
  weight_kg numeric(14,3) not null check (weight_kg > 0)
);

create table if not exists public.material_grinding_entries (
  id uuid primary key default gen_random_uuid(),
  grinding_date date not null,
  batch_group text not null,
  tons numeric(14,3) not null check (tons > 0),
  created_at timestamptz not null default now()
);

create table if not exists public.material_grinding_items (
  id uuid primary key default gen_random_uuid(),
  grinding_entry_id uuid not null references public.material_grinding_entries(id) on delete cascade,
  material_id uuid not null references public.material_catalog(id),
  kg_per_ton numeric(14,3) not null check (kg_per_ton >= 0),
  total_kg numeric(14,3) not null check (total_kg >= 0)
);

create index if not exists material_loads_date_idx on public.material_loads(load_date desc);
create index if not exists material_grinding_date_idx on public.material_grinding_entries(grinding_date desc);

alter table public.material_catalog enable row level security;
alter table public.material_loads enable row level security;
alter table public.material_load_items enable row level security;
alter table public.material_grinding_entries enable row level security;
alter table public.material_grinding_items enable row level security;

create policy material_catalog_anon_all on public.material_catalog for all to anon using (true) with check (true);
create policy material_loads_anon_all on public.material_loads for all to anon using (true) with check (true);
create policy material_load_items_anon_all on public.material_load_items for all to anon using (true) with check (true);
create policy material_grinding_anon_all on public.material_grinding_entries for all to anon using (true) with check (true);
create policy material_grinding_items_anon_all on public.material_grinding_items for all to anon using (true) with check (true);
