create extension if not exists pgcrypto;

create table if not exists public.profile_settings (
  id text primary key,
  target_calories integer not null default 3200,
  target_protein integer not null default 180,
  target_carbs integer not null default 380,
  target_fat integer not null default 85,
  created_at timestamptz not null default now()
);

create table if not exists public.foods (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  calories numeric not null default 0,
  protein numeric not null default 0,
  carbs numeric not null default 0,
  fat numeric not null default 0,
  category text not null default 'Custom',
  cuisine text not null default 'Custom',
  created_at timestamptz not null default now()
);

create table if not exists public.weight_logs (
  date date primary key,
  weight numeric not null,
  created_at timestamptz not null default now()
);

create table if not exists public.meals (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  meal_name text not null,
  created_at timestamptz not null default now(),
  unique (date, meal_name)
);

create table if not exists public.meal_items (
  id uuid primary key default gen_random_uuid(),
  meal_id uuid not null references public.meals(id) on delete cascade,
  food_id uuid not null references public.foods(id),
  grams numeric not null,
  created_at timestamptz not null default now()
);

create table if not exists public.workouts (
  id uuid primary key default gen_random_uuid(),
  date date not null unique,
  session_notes text default '',
  created_at timestamptz not null default now()
);

create table if not exists public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  workout_id uuid not null references public.workouts(id) on delete cascade,
  exercise text not null,
  sets text default '',
  reps text default '',
  weight_used text default '',
  pain text default '',
  form_note text default '',
  created_at timestamptz not null default now()
);

alter table public.profile_settings enable row level security;
alter table public.foods enable row level security;
alter table public.weight_logs enable row level security;
alter table public.meals enable row level security;
alter table public.meal_items enable row level security;
alter table public.workouts enable row level security;
alter table public.workout_exercises enable row level security;

drop policy if exists "anon full access profile_settings" on public.profile_settings;
create policy "anon full access profile_settings"
on public.profile_settings
for all
to anon
using (true)
with check (true);

drop policy if exists "anon full access foods" on public.foods;
create policy "anon full access foods"
on public.foods
for all
to anon
using (true)
with check (true);

drop policy if exists "anon full access weight_logs" on public.weight_logs;
create policy "anon full access weight_logs"
on public.weight_logs
for all
to anon
using (true)
with check (true);

drop policy if exists "anon full access meals" on public.meals;
create policy "anon full access meals"
on public.meals
for all
to anon
using (true)
with check (true);

drop policy if exists "anon full access meal_items" on public.meal_items;
create policy "anon full access meal_items"
on public.meal_items
for all
to anon
using (true)
with check (true);

drop policy if exists "anon full access workouts" on public.workouts;
create policy "anon full access workouts"
on public.workouts
for all
to anon
using (true)
with check (true);

drop policy if exists "anon full access workout_exercises" on public.workout_exercises;
create policy "anon full access workout_exercises"
on public.workout_exercises
for all
to anon
using (true)
with check (true);
