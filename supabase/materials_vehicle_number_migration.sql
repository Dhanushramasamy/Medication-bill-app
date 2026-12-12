alter table public.material_loads
  add column if not exists vehicle_number text;

update public.material_loads
set vehicle_number = 'Not entered'
where vehicle_number is null;

alter table public.material_loads
  alter column vehicle_number set not null;
