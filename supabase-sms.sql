-- Ristorante Roma: Bestellungen nur mit per SMS bestätigter Handynummer
-- Voraussetzung: Supabase > Authentication > Sign In / Providers > Phone ist aktiv (SMS über Twilio).
-- Im Supabase-Dashboard unter "SQL Editor" einfügen und ausführen.

-- Bestellungen: Lesen und Status ändern wie bisher (Team-Bereich mit PIN, Demo)
drop policy if exists "demo orders" on public.roma_orders;
drop policy if exists "orders lesen" on public.roma_orders;
drop policy if exists "orders aendern" on public.roma_orders;
drop policy if exists "orders loeschen" on public.roma_orders;
drop policy if exists "bestellung mit bestaetigter nummer" on public.roma_orders;
drop policy if exists "demo bestellungen" on public.roma_orders;

create policy "orders lesen" on public.roma_orders for select to anon, authenticated using (true);
create policy "orders aendern" on public.roma_orders for update to anon, authenticated using (true) with check (true);
create policy "orders loeschen" on public.roma_orders for delete to anon, authenticated using (true);

-- Neue Bestellung nur, wenn die Telefonnummer der Bestellung zur per SMS bestätigten Nummer der Sitzung passt
create policy "bestellung mit bestaetigter nummer" on public.roma_orders for insert to authenticated
  with check (
    coalesce(auth.jwt()->>'phone', '') <> ''
    and regexp_replace(coalesce(data->>'phone', ''), '\D', '', 'g') = regexp_replace(auth.jwt()->>'phone', '\D', '', 'g')
  );

-- Demo-Bestellungen aus dem Team-Bereich ("+40 Bestellungen") bleiben möglich
create policy "demo bestellungen" on public.roma_orders for insert to anon, authenticated
  with check ((data->>'demo') = 'true');

-- Einstellungen: auch für Geräte mit bestätigter Nummer
drop policy if exists "demo config" on public.roma_config;
create policy "demo config" on public.roma_config for all to anon, authenticated using (true) with check (true);

-- Bestellungen, die das Team erfasst (Theke, Telefon, Tisch, Lieferando)
drop policy if exists "team bestellungen" on public.roma_orders;
create policy "team bestellungen" on public.roma_orders for insert to anon, authenticated
  with check ((data->>'ch') in ('theke', 'telefon', 'tisch', 'lieferando'));

-- Demo: Online-Bestellungen mit Demo-SMS-Code (keine echte SMS). Für den echten Betrieb wieder löschen.
drop policy if exists "demo sms bestellungen" on public.roma_orders;
create policy "demo sms bestellungen" on public.roma_orders for insert to anon, authenticated
  with check ((data->>'ch') = 'online' and (data->>'smsDemo') = 'true');
