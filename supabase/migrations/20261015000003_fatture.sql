-- =====================================================================
-- Gestionale economato — Fase 3a: fornitori, fatture elettroniche
-- importate (FatturaPA), righe e archivio del file originale.
-- Il carico in magazzino (3b), i listini (3c), i DDT (3d) e le note di
-- credito (3e) arrivano nelle migrazioni successive.
-- Regole: nessuna cancellazione; dati letti dal file immutabili.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Fornitori (gruppo). L'id è ricavato dall'identificativo fiscale
-- (UUID v5 di "IT01234567890"): lo stesso fornitore importato da due
-- dispositivi senza rete ha lo stesso id e non si duplica.
-- La sigla (3 lettere nel codice articolo) è unica e, una volta data,
-- la cambia solo l'amministratore.
-- ---------------------------------------------------------------------
create table fornitori (
  id uuid primary key,
  id_fiscale text not null unique check (id_fiscale ~ '^[A-Z]{2}[0-9A-Z]{2,28}$'),
  codice_fiscale text,
  ragione_sociale text not null,
  sigla text not null unique check (sigla ~ '^[A-Z0-9]{2,6}$'),
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Fatture importate (struttura). Una per ogni corpo del file FatturaPA
-- (un file può contenere più fatture: «lotto»).
-- ---------------------------------------------------------------------
create table fatture (
  id uuid primary key default gen_random_uuid(),
  struttura_id uuid not null references strutture(id),
  fornitore_id uuid not null references fornitori(id),
  tipo_documento text not null check (tipo_documento ~ '^TD[0-9]{2}[A-Z]?$'), -- TD01 fattura, TD04 nota di credito, TD24 differita…
  numero text not null,
  data date not null,
  divisa text not null default 'EUR',
  imponibile numeric(14,2) not null,
  imposta numeric(14,2) not null,
  totale numeric(14,2) not null,          -- ImportoTotaleDocumento (o imponibile + imposta se manca)
  riepilogo_iva text not null default '[]',      -- JSON: aliquota, natura, imponibile, imposta
  ddt text not null default '[]',                -- JSON: numero, data, righe
  fatture_collegate text not null default '[]',  -- JSON: numero, data (note di credito)
  causale text,
  impronta text not null check (impronta ~ '^[0-9a-f]{64}(#[0-9]+)?$'), -- SHA-256 del file (#n = n-esima fattura del lotto)
  nome_file text not null,
  file_id uuid not null,                  -- fatture_file.id (archivio del file originale)
  avvisi text not null default '[]',      -- JSON: controlli di lettura non superati (es. totali che non tornano)
  stato text not null default 'da_caricare' check (stato in ('da_caricare','caricata','annullata')),
  motivo_annullo text,
  documento_id uuid references documenti(id), -- carico in magazzino (Fase 3b)
  note text,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now(),
  check (stato <> 'annullata' or coalesce(trim(motivo_annullo), '') <> '')
);
create index on fatture (struttura_id, data);
-- Doppioni bloccati in tutto il gruppo (anche tra strutture diverse):
-- stesso file, oppure stesso fornitore, numero, data e totale. Una fattura
-- annullata (es. importata nella struttura sbagliata) si può reimportare.
create unique index fatture_stesso_file on fatture (impronta) where stato <> 'annullata';
create unique index fatture_stessi_dati on fatture (fornitore_id, numero, data, totale) where stato <> 'annullata';

create table righe_fattura (
  id uuid primary key default gen_random_uuid(),
  fattura_id uuid not null references fatture(id),
  struttura_id uuid not null references strutture(id),
  numero_linea int not null,
  tipo_cessione text,                     -- SC sconto, PR premio, AB abbuono, AC spesa accessoria
  codice text,                            -- codice prodotto del fornitore (scelto tra i CodiceArticolo)
  codici text not null default '[]',      -- JSON: tutti i CodiceArticolo (tipo, valore)
  descrizione text not null,
  quantita numeric(20,8),
  unita_misura text,
  prezzo_unitario numeric(20,8) not null,
  sconti text not null default '[]',      -- JSON: tipo (SC/MG), percentuale, importo
  prezzo_totale numeric(20,8) not null,
  aliquota_iva numeric(6,2) not null,
  natura text,
  ddt_numero text,
  ddt_data date,
  tipo_riga text check (tipo_riga in ('merce','non_magazzino')), -- deciso all'abbinamento (Fase 3b)
  articolo_id uuid references articoli(id),                       -- Fase 3b
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now()
);
create index on righe_fattura (fattura_id);
create index on righe_fattura (struttura_id);

-- Archivio del file originale (.xml o .p7m, come ricevuto), in base64.
-- Sale dal dispositivo ma non si riscarica sugli altri (non è nella
-- sincronizzazione): si legge dal cloud quando serve. Non si modifica.
create table fatture_file (
  id uuid primary key,
  struttura_id uuid not null references strutture(id),
  nome_file text not null,
  formato text not null check (formato in ('xml','p7m')),
  impronta text not null check (impronta ~ '^[0-9a-f]{64}$'),
  contenuto_base64 text not null,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now()
);
create index on fatture_file (struttura_id);

-- ---------------------------------------------------------------------
-- Trigger: dati letti dal file immutabili, struttura presa dalla fattura
-- ---------------------------------------------------------------------
create or replace function regole_fornitore() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.sigla := upper(new.sigla);
  if tg_op = 'UPDATE' then
    new.id_fiscale := old.id_fiscale;
    -- la sigla entra nei codici articolo: resta fissa (la cambia solo l'amministratore)
    if mio_ruolo() is distinct from 'amministratore' then
      new.sigla := old.sigla;
    end if;
  end if;
  return new;
end $$;

create or replace function regole_fattura() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' then
    -- ciò che viene dal file non cambia; cambiano solo stato, carico, note e avvisi
    new.struttura_id := old.struttura_id;  new.fornitore_id := old.fornitore_id;
    new.tipo_documento := old.tipo_documento;  new.numero := old.numero;  new.data := old.data;
    new.divisa := old.divisa;  new.imponibile := old.imponibile;  new.imposta := old.imposta;
    new.totale := old.totale;  new.riepilogo_iva := old.riepilogo_iva;  new.ddt := old.ddt;
    new.fatture_collegate := old.fatture_collegate;  new.causale := old.causale;
    new.impronta := old.impronta;  new.nome_file := old.nome_file;  new.file_id := old.file_id;
    if old.stato = 'annullata' then
      new.stato := 'annullata';           -- l'annullo è definitivo
      new.motivo_annullo := old.motivo_annullo;
    end if;
  end if;
  return new;
end $$;

create or replace function regole_riga_fattura() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_struttura uuid;
begin
  if tg_op = 'UPDATE' then
    -- si cambiano solo l'abbinamento (Fase 3b): il resto viene dal file
    new.fattura_id := old.fattura_id;  new.struttura_id := old.struttura_id;
    new.numero_linea := old.numero_linea;  new.tipo_cessione := old.tipo_cessione;
    new.codice := old.codice;  new.codici := old.codici;  new.descrizione := old.descrizione;
    new.quantita := old.quantita;  new.unita_misura := old.unita_misura;
    new.prezzo_unitario := old.prezzo_unitario;  new.sconti := old.sconti;
    new.prezzo_totale := old.prezzo_totale;  new.aliquota_iva := old.aliquota_iva;
    new.natura := old.natura;  new.ddt_numero := old.ddt_numero;  new.ddt_data := old.ddt_data;
    return new;
  end if;
  select struttura_id into v_struttura from fatture where id = new.fattura_id;
  if not found then
    raise exception 'Fattura inesistente' using errcode = '23503';
  end if;
  new.struttura_id := v_struttura;
  return new;
end $$;

-- Un invio ripetuto dell'archivio (upsert) non cambia nulla.
create or replace function archivio_immutabile() returns trigger
language plpgsql as $$
begin
  return old;
end $$;

do $$
declare t text;
begin
  foreach t in array array['fornitori','fatture','righe_fattura'] loop
    execute format('create trigger a_prima before insert or update on %I
                    for each row execute function prima_di_scrivere()', t);
    execute format('create trigger z_registro after insert or update on %I
                    for each row execute function registra_modifica()', t);
    execute format('create trigger no_delete before delete on %I
                    for each row execute function vieta_cancellazione()', t);
  end loop;
end $$;
-- L'archivio non va nel registro modifiche (conterrebbe il file intero).
create trigger a_prima before insert on fatture_file
  for each row execute function prima_di_scrivere();
create trigger b_immutabile before update on fatture_file
  for each row execute function archivio_immutabile();
create trigger no_delete before delete on fatture_file
  for each row execute function vieta_cancellazione();

create trigger b_regole before insert or update on fornitori
  for each row execute function regole_fornitore();
create trigger b_regole before insert or update on fatture
  for each row execute function regole_fattura();
create trigger b_regole before insert or update on righe_fattura
  for each row execute function regole_riga_fattura();

-- ---------------------------------------------------------------------
-- RLS: le fatture le lavorano economo e magazziniere della struttura
-- (e l'amministratore); i fornitori sono di gruppo.
-- ---------------------------------------------------------------------
create or replace function scrivo_fatture(s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select scrivo_struttura(s, array['economo','magazziniere']::ruolo_utente[])
$$;
create or replace function scrivo_fornitori() returns boolean
language sql stable security definer set search_path = public as $$
  select mio_ruolo() in ('amministratore','economo','magazziniere')
$$;

alter table fornitori enable row level security;
alter table fatture enable row level security;
alter table righe_fattura enable row level security;
alter table fatture_file enable row level security;

create policy fo_leggi on fornitori for select using (mio_ruolo() is not null);
create policy fo_crea on fornitori for insert with check (scrivo_fornitori());
create policy fo_modifica on fornitori for update using (scrivo_fornitori()) with check (scrivo_fornitori());

create policy fa_leggi on fatture for select using (vedo_struttura(struttura_id));
create policy fa_crea on fatture for insert with check (scrivo_fatture(struttura_id));
create policy fa_modifica on fatture for update
  using (scrivo_fatture(struttura_id)) with check (scrivo_fatture(struttura_id));

create policy rf_leggi on righe_fattura for select using (vedo_struttura(struttura_id));
create policy rf_crea on righe_fattura for insert with check (
  exists (select 1 from fatture f where f.id = fattura_id and scrivo_fatture(f.struttura_id)));
create policy rf_modifica on righe_fattura for update
  using (exists (select 1 from fatture f where f.id = fattura_id and scrivo_fatture(f.struttura_id)))
  with check (exists (select 1 from fatture f where f.id = fattura_id and scrivo_fatture(f.struttura_id)));

create policy ff_leggi on fatture_file for select using (vedo_struttura(struttura_id));
create policy ff_crea on fatture_file for insert with check (scrivo_fatture(struttura_id));
-- l'update serve solo all'invio ripetuto (upsert): il trigger lo rende innocuo
create policy ff_modifica on fatture_file for update
  using (scrivo_fatture(struttura_id)) with check (scrivo_fatture(struttura_id));

revoke all on all tables in schema public from anon;
revoke delete, truncate on all tables in schema public from authenticated;

-- ---------------------------------------------------------------------
-- Sincronizzazione: fornitori, fatture e righe (non l'archivio dei file)
-- ---------------------------------------------------------------------
do $$
declare
  ruolo text;
  tabelle text := 'fornitori, fatture, righe_fattura';
begin
  for ruolo in select rolname from pg_roles
               where rolreplication and rolname not in ('postgres','supabase_admin','supabase_replication_admin')
                 and rolname not like 'pg\_%'
  loop
    execute format('grant select on %s to %I', tabelle, ruolo);
  end loop;
  if exists (select 1 from pg_publication where pubname = 'powersync') then
    execute 'alter publication powersync add table ' || tabelle;
  else
    execute 'create publication powersync for table ' || tabelle;
  end if;
end $$;
