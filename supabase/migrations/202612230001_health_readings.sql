begin;
create table public.health_readings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  metric text not null check (metric in ('glucose','weight','bmi','pressure')),
  measured_at timestamp without time zone not null check (isfinite(measured_at)),
  value numeric not null check (value between 0.01 and 9999.99 and value = round(value,2)),
  diastolic numeric,
  context text not null default '',
  check (case when metric = 'pressure' then diastolic is not null and diastolic between 1 and value
    and diastolic = trunc(diastolic) and value = trunc(value) else diastolic is null end),
  check (context = '' or (metric = 'glucose' and context in ('Fasting','Before meal','After meal','Other'))),
  unique (user_id, measured_at, metric)
);
alter table public.health_readings enable row level security;
revoke all on public.health_readings from public, anon, authenticated;
grant select, delete on public.health_readings to authenticated;
grant insert (metric, measured_at, value, diastolic, context),
      update (measured_at, value, diastolic, context) on public.health_readings to authenticated;
create policy own_readings on public.health_readings for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
commit;
