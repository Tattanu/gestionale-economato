-- =====================================================================
-- Gestionale economato — tipi di presenza dinamici (decisioni del
-- 19/10/2026). Le presenze sono il divisore dei budget: oltre a colazione,
-- pranzo, cena e AI (colonne di «presenze», invariate) l'amministratore
-- crea tipi nuovi di gruppo (es. Infant) e un budget con base su un tipo
-- (es. Biberoneria). I tipi nuovi non entrano nelle presenze totali
-- (= colazione) e i loro budget mai nel costo pasto. Giorno senza numero
-- = zero; l'avviso «presenze mancanti» lo sceglie l'amministratore sul
-- budget: ogni giorno, solo se c'è speso sul budget, nessuno.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tipi di presenza nuovi (gruppo). Solo l'amministratore crea, rinomina
-- e disattiva.
-- ---------------------------------------------------------------------
create table tipi_presenza (
  id uuid primary key default gen_random_uuid(),
  codice text not null unique check (codice ~ '^[a-z_]{2,30}$'
    and codice not in ('colazione','pranzo','cena','ai','totali','forfait','presenza','bb','hb','fb','data')),
  nome text not null check (trim(nome) <> ''),
  ordine int not null default 100,
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Numeri del giorno per i tipi nuovi. id = "<struttura>:<AAAA-MM-GG>:<tipo>":
-- reinserire o reimportare lo stesso giorno sostituisce (registro modifiche).
-- ---------------------------------------------------------------------
create table presenze_altre (
  id text primary key,
  struttura_id uuid not null references strutture(id),
  data date not null,
  tipo_presenza_id uuid not null references tipi_presenza(id),
  numero int not null default 0 check (numero >= 0),
  origine text not null default 'manuale' check (origine in ('import','manuale')),
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now(),
  unique (struttura_id, data, tipo_presenza_id),
  check (id = struttura_id::text || ':' || to_char(data, 'YYYY-MM-DD') || ':' || tipo_presenza_id::text)
);
create index on presenze_altre (struttura_id, data);

-- ---------------------------------------------------------------------
-- Budget con base su un tipo di presenza
-- ---------------------------------------------------------------------
alter table tipi_budget drop constraint tipi_budget_base_check;
alter table tipi_budget add constraint tipi_budget_base_check
  check (base in ('colazione','pranzo','cena','ai','totali','forfait','presenza'));
alter table tipi_budget add column tipo_presenza_id uuid references tipi_presenza(id);
alter table tipi_budget add column avviso_presenze text
  check (avviso_presenze in ('ogni_giorno','se_speso','nessuno'));
alter table tipi_budget add constraint tipi_budget_presenza_check check (
  (base = 'presenza') = (tipo_presenza_id is not null)
  and (base <> 'presenza' or (avviso_presenze is not null and not nel_costo_pasto)));

-- ---------------------------------------------------------------------
-- Trigger comuni, RLS
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['tipi_presenza','presenze_altre'] loop
    execute format('create trigger a_prima before insert or update on %I
                    for each row execute function prima_di_scrivere()', t);
    execute format('create trigger z_registro after insert or update on %I
                    for each row execute function registra_modifica()', t);
    execute format('create trigger no_delete before delete on %I
                    for each row execute function vieta_cancellazione()', t);
  end loop;
end $$;

alter table tipi_presenza enable row level security;
alter table presenze_altre enable row level security;

create policy tp_leggi on tipi_presenza for select using (mio_ruolo() is not null);
create policy tp_crea on tipi_presenza for insert with check (mio_ruolo() = 'amministratore');
create policy tp_modifica on tipi_presenza for update
  using (mio_ruolo() = 'amministratore') with check (mio_ruolo() = 'amministratore');

-- come le presenze: economo e magazziniere della struttura (e l'amministratore)
create policy pa_leggi on presenze_altre for select using (vedo_struttura(struttura_id));
create policy pa_crea on presenze_altre for insert
  with check (scrivo_struttura(struttura_id, array['economo','magazziniere']::ruolo_utente[]));
create policy pa_modifica on presenze_altre for update
  using (scrivo_struttura(struttura_id, array['economo','magazziniere']::ruolo_utente[]))
  with check (scrivo_struttura(struttura_id, array['economo','magazziniere']::ruolo_utente[]));

revoke all on all tables in schema public from anon;
revoke delete, truncate on all tables in schema public from authenticated;

-- ---------------------------------------------------------------------
-- Sincronizzazione
-- ---------------------------------------------------------------------
do $$
declare
  ruolo text;
  tabelle text := 'tipi_presenza, presenze_altre';
begin
  for ruolo in select rolname from pg_roles
               where rolreplication and rolname not in ('postgres','supabase_admin','supabase_replication_admin')
                 and rolname not like 'pg\_%'
  loop
    execute format('grant select on %s to %I', tabelle, ruolo);
  end loop;
  execute 'alter publication powersync add table ' || tabelle;
end $$;
