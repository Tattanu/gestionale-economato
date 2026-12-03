-- Fase 5a — allergeni dei prodotti, ingredienti (gruppi di prodotti equivalenti), ruoli Chef e Ricevimento
-- (decisioni del 03/12/2026, docs/piano-fase-5.md).
--
-- 1. Ruoli nuovi: «chef» (ricette, libro allergeni, cartellini) e «ricevimento» (libro allergeni e cartellini).
--    Non vedono costi, fatture, listini, budget, magazzino: quei dati non arrivano sul loro dispositivo (Sync Streams) e
--    il server non li restituisce (RLS). In questa migrazione i valori nuovi del tipo si usano solo come testo
--    (ruolo::text): un valore aggiunto a un tipo enum non si può usare nella stessa transazione.
-- 2. Allergeni dei prodotti: i 14 dell'Allegato II del Reg. (UE) 1169/2011; «può contenere tracce» = «contiene».
--    Senza verifica il prodotto è «da verificare» (non vuol dire «senza allergeni»).
-- 3. Ingredienti: gruppi di prodotti equivalenti (es. «Panna da cucina» con le sue marche), anagrafica di gruppo.

alter type ruolo_utente add value if not exists 'chef';
alter type ruolo_utente add value if not exists 'ricevimento';

-- ---------------------------------------------------------------------------------------------------------------
-- 1. Chi vede i costi
-- ---------------------------------------------------------------------------------------------------------------
create or replace function ruolo_senza_costi(r text) returns boolean
language sql immutable as $$ select r in ('chef', 'ricevimento') $$;

create or replace function vede_costi() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(not ruolo_senza_costi(mio_ruolo()::text), false)
$$;

-- vedo_struttura: dati di gestione della struttura (documenti, giacenze, fatture, budget…): non per chef e ricevimento
create or replace function vedo_struttura(s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from utenti u join utenti_strutture us on us.utente_id = u.id
    where u.id = auth.uid() and u.attivo and us.attivo and us.struttura_id = s
      and not ruolo_senza_costi(u.ruolo::text))
$$;

-- vedo_cucina: la struttura per ricette, allergeni e cartellini (tutti i ruoli assegnati)
create or replace function vedo_cucina(s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from utenti u join utenti_strutture us on us.utente_id = u.id
    where u.id = auth.uid() and u.attivo and us.attivo and us.struttura_id = s)
$$;

drop policy strutture_leggi on strutture;
create policy strutture_leggi on strutture for select using (vedo_cucina(id) or mio_ruolo() = 'amministratore');
drop policy reparti_leggi on reparti;
create policy reparti_leggi on reparti for select using (vedo_cucina(struttura_id));

-- anagrafica con i prezzi: solo chi vede i costi
drop policy fo_leggi on fornitori;
create policy fo_leggi on fornitori for select using (vede_costi());
drop policy cf_leggi on codici_fornitore;
create policy cf_leggi on codici_fornitore for select using (vede_costi());
drop policy li_leggi on listini;
create policy li_leggi on listini for select using (vede_costi());
drop policy ls_leggi on listini_strutture;
create policy ls_leggi on listini_strutture for select using (vede_costi());
drop policy pl_leggi on prezzi_listino;
create policy pl_leggi on prezzi_listino for select using (vede_costi());

-- Per la sincronizzazione (Sync Streams filtra solo su colonne delle righe):
--  - utenti.ambito_costi = 'costi' per chi vede i costi, null per chef e ricevimento;
--  - le tabelle globali con i prezzi hanno ambito = 'costi' e si sincronizzano a chi ha quell'ambito;
--  - utenti_strutture.vede_costi separa i dati di gestione della struttura.
alter table utenti add column ambito_costi text;
alter table utenti_strutture add column vede_costi boolean not null default true;
alter table fornitori add column ambito text not null default 'costi';
alter table codici_fornitore add column ambito text not null default 'costi';
alter table listini add column ambito text not null default 'costi';
alter table listini_strutture add column ambito text not null default 'costi';
alter table prezzi_listino add column ambito text not null default 'costi';

create or replace function regole_utente() returns trigger
language plpgsql as $$
begin
  if new.ruolo in ('amministratore', 'direzione') then
    new.tutte_le_strutture := true;
  elsif new.ruolo in ('economo', 'magazziniere') or ruolo_senza_costi(new.ruolo::text) then
    new.tutte_le_strutture := false;
  end if;
  -- Fase 5a: chef e ricevimento non ricevono i dati di costo
  new.ambito_costi := case when ruolo_senza_costi(new.ruolo::text) then null else 'costi' end;
  return new;
end $$;

-- vede_costi delle assegnazioni: dal ruolo dell'utente, all'inserimento e quando il ruolo cambia
create or replace function assegnazione_vede_costi() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.vede_costi := not exists (select 1 from utenti u where u.id = new.utente_id and ruolo_senza_costi(u.ruolo::text));
  return new;
end $$;
create trigger b_vede_costi before insert or update on utenti_strutture
  for each row execute function assegnazione_vede_costi();

create or replace function ruolo_cambiato() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update utenti_strutture set vede_costi = not ruolo_senza_costi(new.ruolo::text)
   where utente_id = new.id and vede_costi is distinct from (not ruolo_senza_costi(new.ruolo::text));
  return null;
end $$;
create trigger y_ruolo_cambiato after insert or update of ruolo on utenti
  for each row execute function ruolo_cambiato();

-- allineamento dei dati esistenti (nessun chef o ricevimento ancora: tutti vedono i costi)
update utenti set ambito_costi = case when ruolo_senza_costi(ruolo::text) then null else 'costi' end;

-- L'economo gestisce anche chef e ricevimento della sua struttura (oltre ai magazzinieri)
drop policy utenti_modifica on utenti;
create policy utenti_modifica on utenti for update
  using (mio_ruolo() = 'amministratore' or (mio_ruolo() = 'economo' and (ruolo = 'magazziniere' or ruolo_senza_costi(ruolo::text))
         and exists (select 1 from utenti_strutture us where us.utente_id = utenti.id and vedo_struttura(us.struttura_id))))
  with check (mio_ruolo() = 'amministratore' or (mio_ruolo() = 'economo' and (ruolo = 'magazziniere' or ruolo_senza_costi(ruolo::text))));

-- ---------------------------------------------------------------------------------------------------------------
-- 2. Allergeni dei prodotti
-- ---------------------------------------------------------------------------------------------------------------
create or replace function allergeni_validi(a text) returns boolean
language sql immutable as $$
  select a is null or a = '' or string_to_array(a, ',') <@ array[
    'glutine', 'crostacei', 'uova', 'pesce', 'arachidi', 'soia', 'latte', 'frutta_guscio',
    'sedano', 'senape', 'sesamo', 'solfiti', 'lupini', 'molluschi']
$$;

alter table articoli
  add column allergeni text,                 -- codici separati da virgola; '' = nessun allergene
  add column allergeni_verificati_il timestamptz,  -- null = da verificare
  add column allergeni_verificati_da uuid,
  add constraint articoli_allergeni_check check (allergeni_validi(allergeni)),
  add constraint articoli_allergeni_verifica_check check (allergeni_verificati_il is null or allergeni is not null);

-- ---------------------------------------------------------------------------------------------------------------
-- 3. Ingredienti (gruppi di prodotti equivalenti)
-- ---------------------------------------------------------------------------------------------------------------
create or replace function scrivo_ricette() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(mio_ruolo()::text in ('amministratore', 'economo', 'chef'), false)
$$;

create table ingredienti (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (btrim(nome) <> ''),
  note text,
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now()
);
create unique index ingredienti_nome on ingredienti (lower(btrim(nome)));

create table ingredienti_articoli (
  id uuid primary key default gen_random_uuid(),
  ingrediente_id uuid not null references ingredienti(id),
  articolo_id uuid not null references articoli(id),
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now(),
  unique (ingrediente_id, articolo_id)
);

do $$
declare t text;
begin
  foreach t in array array['ingredienti', 'ingredienti_articoli'] loop
    execute format('create trigger a_prima before insert or update on %I for each row execute function prima_di_scrivere()', t);
    execute format('create trigger z_registro after insert or update on %I for each row execute function registra_modifica()', t);
    execute format('create trigger no_delete before delete on %I for each row execute function vieta_cancellazione()', t);
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

create policy ing_leggi on ingredienti for select using (mio_ruolo() is not null);
create policy ing_crea on ingredienti for insert with check (scrivo_ricette());
create policy ing_modifica on ingredienti for update using (scrivo_ricette()) with check (scrivo_ricette());
create policy ia_leggi on ingredienti_articoli for select using (mio_ruolo() is not null);
create policy ia_crea on ingredienti_articoli for insert with check (scrivo_ricette());
create policy ia_modifica on ingredienti_articoli for update using (scrivo_ricette()) with check (scrivo_ricette());

grant select, insert, update on ingredienti, ingredienti_articoli to authenticated;

do $$
declare ruolo text;
begin
  for ruolo in select rolname from pg_roles
               where rolreplication and rolname not in ('postgres','supabase_admin','supabase_replication_admin')
                 and rolname not like 'pg\_%'
  loop
    execute format('grant select on ingredienti, ingredienti_articoli to %I', ruolo);
  end loop;
  execute 'alter publication powersync add table ingredienti, ingredienti_articoli';
end $$;
