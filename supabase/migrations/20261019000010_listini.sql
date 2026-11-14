-- =====================================================================
-- Gestionale economato — Fase 3c: listini dei fornitori, prezzo di
-- riferimento e anomalia «fuori listino» (decisioni del 19/10/2026).
-- - un listino = fornitore + strutture a cui vale (tutte, una o alcune) + anno;
-- - ogni prezzo ha «valido dal»: gli aggiornamenti (anche parziali) aggiungono
--   versioni nuove, quelle vecchie restano (storico prezzi);
-- - listini di tutte le strutture: solo l'amministratore; di una o alcune:
--   l'amministratore e l'economo di quelle strutture;
-- - un singolo prezzo aggiunto dalla fattura («Non a listino»): anche il
--   magazziniere, su ogni listino valido per la sua struttura;
-- - sulle righe della fattura si registra il confronto fatto al carico
--   (riferimento, scostamento, «visto» dell'operatore e nota).
-- Nessuna cancellazione: si disattiva.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tabelle
-- ---------------------------------------------------------------------
create table listini (
  id uuid primary key,
  fornitore_id uuid not null references fornitori(id),
  nome text not null check (trim(nome) <> ''),
  anno int not null check (anno between 2000 and 2100),
  tutte_le_strutture boolean not null default false,
  note text,
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now()
);
create index on listini (fornitore_id, anno);

-- Strutture a cui vale un listino (se non vale per tutte).
-- id = UUID v5 di listino + struttura: nessun doppione anche senza rete.
create table listini_strutture (
  id uuid primary key,
  listino_id uuid not null references listini(id),
  struttura_id uuid not null references strutture(id),
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now(),
  unique (listino_id, struttura_id)
);
create index on listini_strutture (struttura_id);

-- Prezzi: una riga per codice prodotto del fornitore e data «valido dal».
-- id = UUID v5 di listino + codice + data: lo stesso prezzo importato due volte
-- (o da due dispositivi) aggiorna la stessa riga, con registro.
create table prezzi_listino (
  id uuid primary key,
  listino_id uuid not null references listini(id),
  fornitore_id uuid not null references fornitori(id),
  codice text not null check (trim(codice) <> ''),   -- codice prodotto del fornitore (come in fattura)
  descrizione text,
  unita text,                                         -- unità del listino (es. KG, CT, N.)
  prezzo numeric(14,4) not null check (prezzo >= 0),  -- senza IVA
  valido_dal date not null,
  origine text not null default 'import' check (origine in ('import','mano','fattura')),
  riga_fattura_id uuid references righe_fattura(id),  -- se aggiunto dalla fattura
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now(),
  unique (listino_id, codice, valido_dal)
);
create index on prezzi_listino (fornitore_id, codice);

-- Associazione delle colonne del file del fornitore (si ricorda per il prossimo import).
alter table fornitori add column mappatura_listino text;

-- Confronto fatto al carico, riga per riga (Fase 3c).
alter table righe_fattura
  add column prezzo_riferimento numeric(20,8),
  add column riferimento_origine text check (riferimento_origine in ('listino','ultimo_prezzo')),
  add column riferimento_listino_id uuid references listini(id),
  add column scostamento_percento numeric(10,2),
  add column fuori_soglia boolean not null default false,
  add column anomalia_vista boolean not null default false,
  add column nota_anomalia text;

-- ---------------------------------------------------------------------
-- Trigger
-- ---------------------------------------------------------------------
create or replace function regole_listino() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' then
    new.fornitore_id := old.fornitore_id;
  end if;
  return new;
end $$;

create or replace function regole_listino_struttura() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' then
    new.listino_id := old.listino_id;
    new.struttura_id := old.struttura_id;
  end if;
  return new;
end $$;

create or replace function regole_prezzo_listino() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.codice := upper(trim(new.codice));
  new.unita := nullif(upper(trim(new.unita)), '');
  if tg_op = 'UPDATE' then
    new.listino_id := old.listino_id;  new.fornitore_id := old.fornitore_id;
    new.codice := old.codice;  new.valido_dal := old.valido_dal;
    new.origine := old.origine;  new.riga_fattura_id := old.riga_fattura_id;
  else
    -- il fornitore è quello del listino
    select fornitore_id into new.fornitore_id from listini where id = new.listino_id;
    if not found then
      raise exception 'Listino inesistente' using errcode = '23503';
    end if;
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['listini','listini_strutture','prezzi_listino'] loop
    execute format('create trigger a_prima before insert or update on %I
                    for each row execute function prima_di_scrivere()', t);
    execute format('create trigger z_registro after insert or update on %I
                    for each row execute function registra_modifica()', t);
    execute format('create trigger no_delete before delete on %I
                    for each row execute function vieta_cancellazione()', t);
  end loop;
end $$;
create trigger b_regole before insert or update on listini
  for each row execute function regole_listino();
create trigger b_regole before insert or update on listini_strutture
  for each row execute function regole_listino_struttura();
create trigger b_regole before insert or update on prezzi_listino
  for each row execute function regole_prezzo_listino();

-- ---------------------------------------------------------------------
-- Permessi
-- ---------------------------------------------------------------------
-- Scrive (importa, corregge) il listino: l'amministratore sempre; l'economo se il
-- listino non vale per tutte le strutture e tutte le sue strutture sono dell'economo.
create or replace function scrivo_listino(l uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select mio_ruolo() = 'amministratore'
      or (mio_ruolo() = 'economo'
          and exists (select 1 from listini where id = l and not tutte_le_strutture)
          and not exists (select 1 from listini_strutture ls
                           where ls.listino_id = l and ls.attivo
                             and not scrivo_struttura(ls.struttura_id, array['economo']::ruolo_utente[])))
$$;

-- Il listino vale per una struttura su cui scrivo le fatture (economo o magazziniere):
-- serve all'aggiunta di un prezzo dalla fattura.
create or replace function listino_per_mie_fatture(l uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from listini li
      join utenti_strutture us on us.utente_id = auth.uid() and us.attivo
     where li.id = l and li.attivo
       and scrivo_fatture(us.struttura_id)
       and (li.tutte_le_strutture
            or exists (select 1 from listini_strutture ls
                        where ls.listino_id = li.id and ls.attivo and ls.struttura_id = us.struttura_id)))
$$;

alter table listini enable row level security;
alter table listini_strutture enable row level security;
alter table prezzi_listino enable row level security;

-- I listini li vedono tutti (servono al confronto dei prezzi in ogni struttura).
create policy li_leggi on listini for select using (mio_ruolo() is not null);
create policy li_crea on listini for insert with check (
  mio_ruolo() = 'amministratore' or (mio_ruolo() = 'economo' and not tutte_le_strutture));
create policy li_modifica on listini for update using (scrivo_listino(id))
  with check (mio_ruolo() = 'amministratore' or not tutte_le_strutture);

create policy ls_leggi on listini_strutture for select using (mio_ruolo() is not null);
-- l'economo aggiunge solo strutture sue, a un listino che può già scrivere
create policy ls_crea on listini_strutture for insert with check (
  mio_ruolo() = 'amministratore'
  or (scrivo_listino(listino_id) and scrivo_struttura(struttura_id, array['economo']::ruolo_utente[])));
create policy ls_modifica on listini_strutture for update
  using (mio_ruolo() = 'amministratore'
         or (scrivo_listino(listino_id) and scrivo_struttura(struttura_id, array['economo']::ruolo_utente[])))
  with check (mio_ruolo() = 'amministratore'
         or (scrivo_listino(listino_id) and scrivo_struttura(struttura_id, array['economo']::ruolo_utente[])));

create policy pl_leggi on prezzi_listino for select using (mio_ruolo() is not null);
create policy pl_crea on prezzi_listino for insert with check (
  scrivo_listino(listino_id)
  or (origine = 'fattura' and riga_fattura_id is not null and listino_per_mie_fatture(listino_id)));
create policy pl_modifica on prezzi_listino for update
  using (scrivo_listino(listino_id)) with check (scrivo_listino(listino_id));

revoke all on all tables in schema public from anon;
revoke delete, truncate on all tables in schema public from authenticated;

-- ---------------------------------------------------------------------
-- Sincronizzazione
-- ---------------------------------------------------------------------
do $$
declare
  ruolo text;
  tabelle text := 'listini, listini_strutture, prezzi_listino';
begin
  for ruolo in select rolname from pg_roles
               where rolreplication and rolname not in ('postgres','supabase_admin','supabase_replication_admin')
                 and rolname not like 'pg\_%'
  loop
    execute format('grant select on %s to %I', tabelle, ruolo);
  end loop;
  execute 'alter publication powersync add table ' || tabelle;
end $$;
