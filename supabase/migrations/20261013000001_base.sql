-- =====================================================================
-- Gestionale economato — Fase 1: strutture, utenti, ruoli, reparti,
-- anagrafica articoli, registro modifiche, separazione tra strutture.
-- Regole: nessuna cancellazione fisica; ogni scrittura registrata.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Ruoli
-- ---------------------------------------------------------------------
create type ruolo_utente as enum (
  'amministratore',  -- anagrafica unica, strutture, utenti
  'direzione',       -- legge tutte le strutture
  'controllore',     -- legge le strutture assegnate (controllori e manager)
  'economo',         -- tutto sulla propria struttura
  'magazziniere'     -- movimenti di magazzino della propria struttura
);

-- ---------------------------------------------------------------------
-- Tabelle
-- ---------------------------------------------------------------------
create table strutture (
  id uuid primary key default gen_random_uuid(),
  codice text not null unique check (codice ~ '^[A-Z0-9]{2,10}$'),
  nome text not null,
  -- (a) 'al_carico': il materiale di consumo va sul budget al carico della fattura
  -- (b) 'all_uscita': resta in giacenza e va sul budget all'uscita dall'economato
  scarico_materiale_consumo text not null default 'all_uscita'
    check (scarico_materiale_consumo in ('al_carico', 'all_uscita')),
  soglia_prezzo_percento numeric(6,2) not null default 2.00,
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now()
);

create table utenti (
  id uuid primary key references auth.users(id),
  nome text not null,
  email text not null,
  ruolo ruolo_utente not null,
  tutte_le_strutture boolean not null default false,
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now()
);

-- Strutture visibili da ciascun utente. Per chi ha tutte_le_strutture
-- le righe sono mantenute in automatico dai trigger.
create table utenti_strutture (
  id uuid primary key default gen_random_uuid(),
  utente_id uuid not null references utenti(id),
  struttura_id uuid not null references strutture(id),
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now(),
  unique (utente_id, struttura_id)
);

create table categorie (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now()
);

create table articoli (
  id uuid primary key default gen_random_uuid(),
  codice text not null unique,
  descrizione text not null,
  categoria_id uuid references categorie(id),
  um_acquisto text not null,          -- es. 'CT' (cartone)
  um_uscita text not null,            -- es. 'PZ'
  fattore_conversione numeric(14,4) not null default 1 check (fattore_conversione > 0),
  materiale_consumo boolean not null default false,
  fefo boolean not null default false, -- false = FIFO
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now()
);

create table reparti (
  id uuid primary key default gen_random_uuid(),
  struttura_id uuid not null references strutture(id),
  nome text not null,
  tipo text not null check (tipo in
    ('cucina','pasticceria','sala','mensa','bar','frigobar','animazione','altro')),
  -- elenco facoltativo di destinazioni ammesse (vuoto = tutte)
  destinazioni_ammesse text not null default '[]',
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now(),
  unique (struttura_id, nome)
);

-- Registro di ogni inserimento e modifica (solo lettura per gli utenti).
create table registro_modifiche (
  id bigint generated always as identity primary key,
  tabella text not null,
  record_id uuid not null,
  operazione text not null,
  autore uuid,
  modificato_il timestamptz,           -- ora della modifica sul dispositivo
  ricevuto_il timestamptz not null default now(), -- ora di arrivo al server
  prima jsonb,
  dopo jsonb,
  -- true se la modifica è stata fatta senza vedere quella precedente
  -- di un'altra persona (due dispositivi offline): vince l'ultima arrivata
  conflitto boolean not null default false
);
create index on registro_modifiche (tabella, record_id);

-- ---------------------------------------------------------------------
-- Funzioni di accesso (security definer: leggono senza passare dalla RLS)
-- ---------------------------------------------------------------------
create or replace function mio_ruolo() returns ruolo_utente
language sql stable security definer set search_path = public as $$
  select ruolo from utenti where id = auth.uid() and attivo
$$;

create or replace function vedo_struttura(s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from utenti u join utenti_strutture us on us.utente_id = u.id
    where u.id = auth.uid() and u.attivo and us.attivo and us.struttura_id = s)
$$;

-- Scrive sui dati di una struttura: i ruoli indicati, se assegnati alla
-- struttura, e sempre l'amministratore di gruppo.
create or replace function scrivo_struttura(s uuid, ruoli ruolo_utente[]) returns boolean
language sql stable security definer set search_path = public as $$
  select vedo_struttura(s) and (mio_ruolo() = any(ruoli) or mio_ruolo() = 'amministratore')
$$;

-- ---------------------------------------------------------------------
-- Trigger comuni: autore e ora dal server, registro, conflitti
-- ---------------------------------------------------------------------
create or replace function prima_di_scrivere() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.creato_da := coalesce(auth.uid(), new.creato_da);
    new.creato_il := coalesce(new.creato_il, now());
  else
    -- creazione immutabile
    new.creato_da := old.creato_da;
    new.creato_il := old.creato_il;
  end if;
  new.modificato_da := coalesce(auth.uid(), new.modificato_da);
  -- ora del dispositivo, ma mai nel futuro rispetto al server
  new.modificato_il := least(coalesce(new.modificato_il, now()), now());
  new.ricevuto_il := now();
  return new;
end $$;

create or replace function registra_modifica() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_conflitto boolean := false;
begin
  if tg_op = 'UPDATE' then
    if to_jsonb(new) - 'ricevuto_il' - 'modificato_il' - 'modificato_da'
       = to_jsonb(old) - 'ricevuto_il' - 'modificato_il' - 'modificato_da' then
      return new; -- invio ripetuto senza cambiamenti: niente da registrare
    end if;
    v_conflitto := old.modificato_da is distinct from new.modificato_da
                   and new.modificato_il < old.ricevuto_il;
  end if;
  insert into registro_modifiche
    (tabella, record_id, operazione, autore, modificato_il, prima, dopo, conflitto)
  values (tg_table_name, new.id, tg_op, new.modificato_da, new.modificato_il,
          case when tg_op = 'UPDATE' then to_jsonb(old) end, to_jsonb(new), v_conflitto);
  return new;
end $$;

create or replace function vieta_cancellazione() returns trigger
language plpgsql as $$
begin
  raise exception 'Cancellazione non consentita su %: usare annullo o disattivazione', tg_table_name
    using errcode = '42501';
end $$;

do $$
declare t text;
begin
  foreach t in array array['strutture','utenti','utenti_strutture','categorie','articoli','reparti'] loop
    execute format('create trigger a_prima before insert or update on %I
                    for each row execute function prima_di_scrivere()', t);
    execute format('create trigger z_registro after insert or update on %I
                    for each row execute function registra_modifica()', t);
    execute format('create trigger no_delete before delete on %I
                    for each row execute function vieta_cancellazione()', t);
  end loop;
end $$;

create trigger no_delete before delete on registro_modifiche
  for each row execute function vieta_cancellazione();
create or replace function vieta_modifica_registro() returns trigger
language plpgsql as $$
begin
  raise exception 'Il registro modifiche non si modifica' using errcode = '42501';
end $$;
create trigger no_update before update on registro_modifiche
  for each row execute function vieta_modifica_registro();

-- Chi ha "tutte le strutture" le riceve tutte, anche quelle create dopo.
create or replace function allinea_tutte_le_strutture() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into utenti_strutture (utente_id, struttura_id)
  select u.id, s.id from utenti u cross join strutture s
  where u.tutte_le_strutture
  on conflict (utente_id, struttura_id) do update set attivo = true
    where utenti_strutture.attivo = false;
  return null;
end $$;

create trigger tutte_strutture_nuova after insert on strutture
  for each statement execute function allinea_tutte_le_strutture();
create trigger tutte_strutture_utente after insert or update of tutte_le_strutture on utenti
  for each statement execute function allinea_tutte_le_strutture();

-- Coerenza ruoli: direzione e amministratore vedono sempre tutto.
create or replace function regole_utente() returns trigger
language plpgsql as $$
begin
  if new.ruolo in ('amministratore', 'direzione') then
    new.tutte_le_strutture := true;
  elsif new.ruolo in ('economo', 'magazziniere') then
    new.tutte_le_strutture := false;
  end if;
  return new;
end $$;
create trigger b_regole_utente before insert or update on utenti
  for each row execute function regole_utente();

-- ---------------------------------------------------------------------
-- Sicurezza riga per riga (RLS). Nessuna policy di DELETE = vietato.
-- ---------------------------------------------------------------------
alter table strutture enable row level security;
alter table utenti enable row level security;
alter table utenti_strutture enable row level security;
alter table categorie enable row level security;
alter table articoli enable row level security;
alter table reparti enable row level security;
alter table registro_modifiche enable row level security;

-- Strutture: le vede chi vi è assegnato; le gestisce l'amministratore.
-- (l'amministratore deve vedere anche la riga appena inserita: l'upsert
-- dal dispositivo controlla la lettura della riga nuova)
create policy strutture_leggi on strutture for select
  using (vedo_struttura(id) or mio_ruolo() = 'amministratore');
create policy strutture_crea on strutture for insert with check (mio_ruolo() = 'amministratore');
create policy strutture_modifica on strutture for update
  using (scrivo_struttura(id, array['economo']::ruolo_utente[]))
  with check (scrivo_struttura(id, array['economo']::ruolo_utente[]));

-- Utenti: ognuno vede sé stesso; amministratore tutti; economo il personale
-- delle proprie strutture. Le utenze si creano con la funzione server
-- "crea-utente" (serve la chiave di servizio), non da qui.
create policy utenti_leggi on utenti for select using (
  id = auth.uid()
  or mio_ruolo() = 'amministratore'
  or (mio_ruolo() = 'economo' and exists (
        select 1 from utenti_strutture us
        where us.utente_id = utenti.id and us.attivo and vedo_struttura(us.struttura_id))));
create policy utenti_modifica on utenti for update
  using (mio_ruolo() = 'amministratore'
         or (mio_ruolo() = 'economo' and ruolo = 'magazziniere' and exists (
               select 1 from utenti_strutture us
               where us.utente_id = utenti.id and vedo_struttura(us.struttura_id))))
  with check (mio_ruolo() = 'amministratore'
         or (mio_ruolo() = 'economo' and ruolo = 'magazziniere'));

create policy us_leggi on utenti_strutture for select using (
  utente_id = auth.uid() or mio_ruolo() = 'amministratore'
  or (mio_ruolo() = 'economo' and vedo_struttura(struttura_id)));
create policy us_crea on utenti_strutture for insert with check (mio_ruolo() = 'amministratore');
create policy us_modifica on utenti_strutture for update
  using (mio_ruolo() = 'amministratore') with check (mio_ruolo() = 'amministratore');

-- Anagrafica di gruppo: la leggono tutti gli utenti attivi, la scrive l'amministratore.
create policy categorie_leggi on categorie for select using (mio_ruolo() is not null);
create policy categorie_crea on categorie for insert with check (mio_ruolo() = 'amministratore');
create policy categorie_modifica on categorie for update
  using (mio_ruolo() = 'amministratore') with check (mio_ruolo() = 'amministratore');

create policy articoli_leggi on articoli for select using (mio_ruolo() is not null);
create policy articoli_crea on articoli for insert with check (mio_ruolo() = 'amministratore');
create policy articoli_modifica on articoli for update
  using (mio_ruolo() = 'amministratore') with check (mio_ruolo() = 'amministratore');

-- Reparti: dati della struttura, li gestisce l'economo.
create policy reparti_leggi on reparti for select using (vedo_struttura(struttura_id));
create policy reparti_crea on reparti for insert
  with check (scrivo_struttura(struttura_id, array['economo']::ruolo_utente[]));
create policy reparti_modifica on reparti for update
  using (scrivo_struttura(struttura_id, array['economo']::ruolo_utente[]))
  with check (scrivo_struttura(struttura_id, array['economo']::ruolo_utente[]));

-- Registro: lo legge l'amministratore (per ora). Scrive solo il trigger.
create policy registro_leggi on registro_modifiche for select
  using (mio_ruolo() = 'amministratore');

-- Nessun accesso anonimo.
revoke all on all tables in schema public from anon;
revoke delete, truncate on all tables in schema public from authenticated;

-- ---------------------------------------------------------------------
-- Sincronizzazione PowerSync (replica logica, solo lettura)
-- La password del ruolo NON sta qui: si imposta a mano (vedi README).
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'powersync_role') then
    create role powersync_role with replication bypassrls login;
  end if;
end $$;
grant select on strutture, utenti, utenti_strutture, categorie, articoli, reparti to powersync_role;

create publication powersync for table strutture, utenti, utenti_strutture, categorie, articoli, reparti;
