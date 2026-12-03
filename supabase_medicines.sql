create table if not exists public.medicines (
  name text primary key,
  uom text not null check (uom in ('kg', 'lit')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.medicines enable row level security;

drop policy if exists "medicine catalog access" on public.medicines;
create policy "medicine catalog access" on public.medicines
  for all to anon, authenticated using (true) with check (true);

-- Stable IDs keep history linked even when a medicine is renamed.
alter table public.medicines add column if not exists id uuid default gen_random_uuid();
update public.medicines set id = gen_random_uuid() where id is null;
alter table public.medicines alter column id set not null;
create unique index if not exists medicines_id_key on public.medicines(id);

create table if not exists public.inventory_entry_items (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.inventory_entries(id) on delete cascade,
  medicine_id uuid not null references public.medicines(id),
  uom text not null check (uom in ('kg', 'lit')),
  opening_override numeric,
  effective_opening numeric not null default 0,
  from_godown numeric not null default 0,
  b1b3 numeric not null default 0,
  b2b5 numeric not null default 0,
  b4b6 numeric not null default 0,
  b8b9 numeric not null default 0,
  b7b10 numeric not null default 0,
  c1c2 numeric not null default 0,
  g1g2 numeric not null default 0,
  closing_stock numeric not null default 0,
  created_at timestamptz not null default now(),
  unique (entry_id, medicine_id)
);

alter table public.inventory_entry_items enable row level security;
drop policy if exists "inventory item access" on public.inventory_entry_items;
create policy "inventory item access" on public.inventory_entry_items
  for all to anon, authenticated using (true) with check (true);

-- Backfill older JSON entries into the normalized table. Safe to run more than once.
insert into public.inventory_entry_items (
  entry_id, medicine_id, uom, opening_override, effective_opening,
  from_godown, b1b3, b2b5, b4b6, b8b9, b7b10, c1c2, g1g2, closing_stock
)
select
  e.id,
  m.id,
  coalesce(item->>'uom', m.uom),
  nullif(item->>'openingOverride', '')::numeric,
  coalesce((item->>'effectiveOpening')::numeric, 0),
  coalesce((item->>'fromGodown')::numeric, 0),
  coalesce((item->'batches'->>'b1b3')::numeric, 0),
  coalesce((item->'batches'->>'b2b5')::numeric, 0),
  coalesce((item->'batches'->>'b4b6')::numeric, 0),
  coalesce((item->'batches'->>'b8b9')::numeric, 0),
  coalesce((item->'batches'->>'b7b10')::numeric, 0),
  coalesce((item->'batches'->>'c1c2')::numeric, 0),
  coalesce((item->'batches'->>'g1g2')::numeric, 0),
  coalesce((item->>'closingStock')::numeric, 0)
from public.inventory_entries e
cross join lateral jsonb_array_elements(e.items) item
join public.medicines m on lower(m.name) = lower(item->>'medicineName')
where m.is_active = true
on conflict (entry_id, medicine_id) do nothing;
