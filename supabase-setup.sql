-- Ristorante Roma Demo: Tabellen für Bestellungen und Einstellungen
-- Im Supabase-Dashboard unter "SQL Editor" einfügen und ausführen.

create table if not exists public.roma_orders (
  id text primary key,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.roma_config (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create index if not exists roma_orders_date_idx on public.roma_orders ((data->>'date'));

-- Zugriff für die Demo: Die Seite nutzt den öffentlichen anon-Key.
-- Für den echten Betrieb müssen diese Regeln durch einen Login fürs Team ersetzt werden.
alter table public.roma_orders enable row level security;
alter table public.roma_config enable row level security;

drop policy if exists "demo orders" on public.roma_orders;
create policy "demo orders" on public.roma_orders for all to anon using (true) with check (true);

drop policy if exists "demo config" on public.roma_config;
create policy "demo config" on public.roma_config for all to anon using (true) with check (true);

-- Live-Updates auf allen Geräten
do $$ begin
  alter publication supabase_realtime add table public.roma_orders;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.roma_config;
exception when duplicate_object then null; end $$;
