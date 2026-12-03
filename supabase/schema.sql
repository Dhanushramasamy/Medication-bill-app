-- NSR Medicine Mill: one simple table for every saved entry.
create table if not exists public.inventory_entries (
  id uuid primary key default gen_random_uuid(),
  entry_date date not null,
  entry_type text not null,
  created_at timestamptz not null default now(),
  completed_sets jsonb not null default '[]'::jsonb,
  transfer_direction text,
  items jsonb not null default '[]'::jsonb
);

create index if not exists inventory_entries_entry_date_idx
  on public.inventory_entries (entry_date desc);

alter table public.inventory_entries enable row level security;

-- The app uses the publishable key. Restrict access to the app's data table.
create policy "app can read inventory entries"
  on public.inventory_entries for select to anon using (true);
create policy "app can add inventory entries"
  on public.inventory_entries for insert to anon with check (true);
create policy "app can edit inventory entries"
  on public.inventory_entries for update to anon using (true) with check (true);
create policy "app can delete inventory entries"
  on public.inventory_entries for delete to anon using (true);
