-- =====================================================================
-- Gestionale economato — preferenze dell'interfaccia per utente
-- (decisione del 16/10/2026): ogni utente dispone a piacere le colonne
-- delle tabelle (ordine, colonne nascoste, larghezze, ordinamento); la
-- scelta resta sul suo account e lo segue su ogni dispositivo.
-- Ognuno legge e scrive solo le proprie preferenze. Non sono dati di
-- gestione: niente registro delle modifiche (si scrivono a ogni ritocco
-- di una colonna), ma come sempre niente cancellazioni: «Ripristina»
-- riscrive le impostazioni standard.
-- =====================================================================

create table preferenze_utente (
  id text primary key,                  -- utente_id + ':' + tabella
  utente_id uuid not null references utenti(id),
  tabella text not null,                -- quale tabella dell'interfaccia (es. «Documenti»)
  valore text not null default '{}',    -- impostazioni in JSON
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now(),
  unique (utente_id, tabella),
  check (id = utente_id::text || ':' || tabella)
);

create trigger a_prima before insert or update on preferenze_utente
  for each row execute function prima_di_scrivere();
create trigger no_delete before delete on preferenze_utente
  for each row execute function vieta_cancellazione();

-- l'utente e la tabella di una preferenza non cambiano
create or replace function preferenza_immutabile() returns trigger
language plpgsql as $$
begin
  new.id := old.id;
  new.utente_id := old.utente_id;
  new.tabella := old.tabella;
  return new;
end $$;
create trigger b_immutabile before update on preferenze_utente
  for each row execute function preferenza_immutabile();

alter table preferenze_utente enable row level security;
create policy pu_leggi on preferenze_utente for select using (utente_id = auth.uid());
create policy pu_crea on preferenze_utente for insert with check (utente_id = auth.uid());
create policy pu_modifica on preferenze_utente for update
  using (utente_id = auth.uid()) with check (utente_id = auth.uid());

grant select, insert, update on preferenze_utente to authenticated;
revoke all on all tables in schema public from anon;
revoke delete, truncate on all tables in schema public from authenticated;

do $$
declare ruolo text;
begin
  for ruolo in select rolname from pg_roles
               where rolreplication and rolname not in ('postgres','supabase_admin','supabase_replication_admin')
                 and rolname not like 'pg\_%'
  loop
    execute format('grant select on preferenze_utente to %I', ruolo);
  end loop;
  execute 'alter publication powersync add table preferenze_utente';
end $$;
