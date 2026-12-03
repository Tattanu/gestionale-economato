-- Fase 5b-1 — ricettari, ricette, categorie dei piatti, lingue, marche in casa
-- (decisioni del 03/12/2026, docs/piano-fase-5.md punto 4-bis).
--
-- 1. Ricettario: uno per struttura e anno di stagione («Struttura A 2027»). Chiuso = sola lettura (lo riapre l'economo).
-- 2. Ricetta: nome in italiano (obbligatorio) e nelle altre lingue (testo JSON {"en": "..."}), categoria, porzioni
--    e procedimento facoltativi, allergeni aggiunti a mano con una nota (solo aggiungere, mai togliere quelli calcolati).
-- 3. Righe della ricetta: un ingrediente oppure un semilavorato (un'altra ricetta dello stesso ricettario), con
--    quantità e unità facoltative. Niente giri chiusi (A dentro B dentro A).
-- 4. Marche in casa: per ogni struttura e prodotto, se c'è in magazzino e quando è stato caricato l'ultima volta.
--    Senza importi: arriva anche a chef e ricevimento, che non vedono le giacenze. La tiene aggiornata il server.
-- 5. Permesso «Può scrivere le ricette» per il ricevimento (lo danno economo e amministratore).

-- ---------------------------------------------------------------------------------------------------------------
-- 5. Chi scrive le ricette
-- ---------------------------------------------------------------------------------------------------------------
alter table utenti add column scrive_ricette boolean not null default false;

create or replace function scrivo_ricette() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select u.ruolo::text in ('amministratore', 'economo', 'chef')
                          or (u.ruolo::text = 'ricevimento' and u.scrive_ricette)
                     from utenti u where u.id = auth.uid() and u.attivo), false)
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- Elenchi di gruppo: categorie dei piatti e lingue
-- ---------------------------------------------------------------------------------------------------------------
create table categorie_piatti (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (btrim(nome) <> ''),
  ordine int not null default 100,
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now()
);
create unique index categorie_piatti_nome on categorie_piatti (lower(btrim(nome)));

-- l'italiano è la lingua di base (nome della ricetta); qui le lingue in più, con il codice ISO (es. «en»)
create table lingue (
  id uuid primary key default gen_random_uuid(),
  codice text not null unique check (codice ~ '^[a-z]{2,3}$' and codice <> 'it'),
  nome text not null check (btrim(nome) <> ''),
  ordine int not null default 100,
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now()
);

-- ---------------------------------------------------------------------------------------------------------------
-- Ricettari, ricette, righe
-- ---------------------------------------------------------------------------------------------------------------
create table ricettari (
  id uuid primary key default gen_random_uuid(),
  struttura_id uuid not null references strutture(id),
  anno int not null check (anno between 2020 and 2100),
  stato text not null default 'aperto' check (stato in ('aperto', 'chiuso')),
  chiuso_il timestamptz,
  chiuso_da uuid,
  note text,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now(),
  unique (struttura_id, anno)
);

create table ricette (
  id uuid primary key default gen_random_uuid(),
  ricettario_id uuid not null references ricettari(id),
  struttura_id uuid not null references strutture(id),   -- dal ricettario (per i permessi e la sincronizzazione)
  nome text not null check (btrim(nome) <> ''),           -- italiano
  nomi text,                                              -- altre lingue: {"en": "..."}
  categoria_id uuid references categorie_piatti(id),
  porzioni numeric(10,3) check (porzioni is null or porzioni > 0),
  procedimento text,
  allergeni_aggiunti text check (allergeni_validi(allergeni_aggiunti)),
  nota_aggiunti text,
  origine_id uuid references ricette(id),                 -- ricetta da cui è stata importata (5b-2)
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now()
);
create index ricette_ricettario on ricette (ricettario_id);
create unique index ricette_nome on ricette (ricettario_id, lower(btrim(nome))) where attivo;

create table righe_ricetta (
  id uuid primary key default gen_random_uuid(),
  ricetta_id uuid not null references ricette(id),
  struttura_id uuid not null references strutture(id),   -- dalla ricetta
  ingrediente_id uuid references ingredienti(id),
  semilavorato_id uuid references ricette(id),
  quantita numeric(12,3) check (quantita is null or quantita > 0),
  unita text,
  note text,
  ordine int not null default 0,
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now(),
  check ((ingrediente_id is null) <> (semilavorato_id is null)),
  check (semilavorato_id is null or semilavorato_id <> ricetta_id)
);
create index righe_ricetta_ricetta on righe_ricetta (ricetta_id);

-- struttura sempre presa dal genitore; ricettario chiuso = niente modifiche alle sue ricette
create or replace function ricetta_dal_ricettario() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_stato text;
begin
  select r.struttura_id, r.stato into new.struttura_id, v_stato from ricettari r where r.id = new.ricettario_id;
  if v_stato = 'chiuso' then
    raise exception 'Il ricettario è chiuso: chiedi all''economo di riaprirlo.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.ricettario_id <> old.ricettario_id then
    raise exception 'Una ricetta non cambia ricettario: importala.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger b_ricettario before insert or update on ricette for each row execute function ricetta_dal_ricettario();

create or replace function riga_dalla_ricetta() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_ricettario uuid; v_stato text;
begin
  select r.struttura_id, r.ricettario_id into new.struttura_id, v_ricettario from ricette r where r.id = new.ricetta_id;
  select stato into v_stato from ricettari where id = v_ricettario;
  if v_stato = 'chiuso' then
    raise exception 'Il ricettario è chiuso: chiedi all''economo di riaprirlo.' using errcode = '42501';
  end if;
  if new.semilavorato_id is not null then
    if not exists (select 1 from ricette s where s.id = new.semilavorato_id and s.ricettario_id = v_ricettario) then
      raise exception 'Il semilavorato deve essere una ricetta dello stesso ricettario.' using errcode = '23514';
    end if;
    -- niente giri chiusi: la ricetta non deve comparire tra i semilavorati del semilavorato
    if exists (
      with recursive giu(id) as (
        select new.semilavorato_id
        union
        select rr.semilavorato_id from righe_ricetta rr join giu on rr.ricetta_id = giu.id
         where rr.attivo and rr.semilavorato_id is not null and rr.id <> new.id
      ) select 1 from giu where id = new.ricetta_id
    ) then
      raise exception 'Giro chiuso: questa ricetta è già dentro il semilavorato scelto.' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
create trigger b_ricetta before insert or update on righe_ricetta for each row execute function riga_dalla_ricetta();

-- solo economo e amministratore chiudono e riaprono; chi scrive le ricette apre il ricettario della stagione
create or replace function stato_ricettario() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (tg_op = 'INSERT' and new.stato <> 'aperto')
     or (tg_op = 'UPDATE' and new.stato is distinct from old.stato) then
    if coalesce(mio_ruolo()::text, '') not in ('amministratore', 'economo') and auth.uid() is not null then
      raise exception 'Solo l''economo chiude e riapre il ricettario.' using errcode = '42501';
    end if;
    new.chiuso_il := case when new.stato = 'chiuso' then now() end;
    new.chiuso_da := case when new.stato = 'chiuso' then auth.uid() end;
  end if;
  if tg_op = 'UPDATE' and (new.struttura_id <> old.struttura_id or new.anno <> old.anno) then
    raise exception 'Struttura e anno del ricettario non si cambiano.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger b_stato before insert or update on ricettari for each row execute function stato_ricettario();

-- ---------------------------------------------------------------------------------------------------------------
-- 4. Marche in casa (senza importi)
-- ---------------------------------------------------------------------------------------------------------------
create table marche_in_casa (
  id text primary key,                    -- "<struttura>:<articolo>", come giacenze
  struttura_id uuid not null,
  articolo_id uuid not null,
  in_casa boolean not null,
  ultimo_carico_il timestamptz,
  aggiornato_il timestamptz not null default now()
);
create index marche_in_casa_struttura on marche_in_casa (struttura_id);

create or replace function aggiorna_marche_in_casa() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_carico boolean := new.quantita > 0 and (tg_op = 'INSERT' or new.quantita > old.quantita);
begin
  insert into marche_in_casa as m (id, struttura_id, articolo_id, in_casa, ultimo_carico_il, aggiornato_il)
  values (new.id, new.struttura_id, new.articolo_id, new.quantita > 0, case when v_carico then now() end, now())
  on conflict (id) do update set
    in_casa = excluded.in_casa,
    ultimo_carico_il = coalesce(excluded.ultimo_carico_il, m.ultimo_carico_il),
    aggiornato_il = now()
  where m.in_casa is distinct from excluded.in_casa or excluded.ultimo_carico_il is not null;
  return null;
end $$;
create trigger z_marche_in_casa after insert or update of quantita on giacenze
  for each row execute function aggiorna_marche_in_casa();

-- allineamento iniziale: data dell'ultimo carico dai documenti di entrata
insert into marche_in_casa (id, struttura_id, articolo_id, in_casa, ultimo_carico_il)
select g.id, g.struttura_id, g.articolo_id, g.quantita > 0,
       (select max(d.data)::timestamptz from righe_documento r join documenti d on d.id = r.documento_id
         where r.articolo_id = g.articolo_id and r.struttura_id = g.struttura_id and r.annullata = false and d.annullato = false
           and d.tipo in ('carico_fattura', 'carico_ddt', 'carico_manuale', 'giacenza_iniziale'))
  from giacenze g
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------------------------------------------
-- Trigger comuni, permessi, sincronizzazione
-- ---------------------------------------------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['categorie_piatti', 'lingue', 'ricettari', 'ricette', 'righe_ricetta'] loop
    execute format('create trigger a_prima before insert or update on %I for each row execute function prima_di_scrivere()', t);
    execute format('create trigger z_registro after insert or update on %I for each row execute function registra_modifica()', t);
    execute format('create trigger no_delete before delete on %I for each row execute function vieta_cancellazione()', t);
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;
create trigger no_delete before delete on marche_in_casa for each row execute function vieta_cancellazione();
alter table marche_in_casa enable row level security;

create policy cp_leggi on categorie_piatti for select using (mio_ruolo() is not null);
create policy cp_crea on categorie_piatti for insert with check (scrivo_ricette());
create policy cp_modifica on categorie_piatti for update using (mio_ruolo() = 'amministratore') with check (mio_ruolo() = 'amministratore');
create policy li_lingue_leggi on lingue for select using (mio_ruolo() is not null);
create policy li_lingue_crea on lingue for insert with check (mio_ruolo() = 'amministratore');
create policy li_lingue_modifica on lingue for update using (mio_ruolo() = 'amministratore') with check (mio_ruolo() = 'amministratore');

create policy rc_leggi on ricettari for select using (vedo_cucina(struttura_id));
create policy rc_crea on ricettari for insert with check (scrivo_ricette() and vedo_cucina(struttura_id));
create policy rc_modifica on ricettari for update using (scrivo_ricette() and vedo_cucina(struttura_id))
  with check (scrivo_ricette() and vedo_cucina(struttura_id));
create policy ri_leggi on ricette for select using (vedo_cucina(struttura_id));
create policy ri_crea on ricette for insert with check (scrivo_ricette());
create policy ri_modifica on ricette for update using (scrivo_ricette() and vedo_cucina(struttura_id)) with check (scrivo_ricette());
create policy rr_leggi on righe_ricetta for select using (vedo_cucina(struttura_id));
create policy rr_crea on righe_ricetta for insert with check (scrivo_ricette());
create policy rr_modifica on righe_ricetta for update using (scrivo_ricette() and vedo_cucina(struttura_id)) with check (scrivo_ricette());
create policy mc_leggi on marche_in_casa for select using (vedo_cucina(struttura_id));

-- ricette e righe: la struttura la mette il trigger dal genitore; qui si controlla che il genitore sia visibile
create or replace function ricetta_visibile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not vedo_cucina(new.struttura_id) then
    raise exception 'Struttura non tua.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger c_visibile before insert or update on ricette for each row execute function ricetta_visibile();
create trigger c_visibile before insert or update on righe_ricetta for each row execute function ricetta_visibile();

grant select, insert, update on categorie_piatti, lingue, ricettari, ricette, righe_ricetta to authenticated;
grant select on marche_in_casa to authenticated;

do $$
declare ruolo text;
begin
  for ruolo in select rolname from pg_roles
               where rolreplication and rolname not in ('postgres','supabase_admin','supabase_replication_admin')
                 and rolname not like 'pg\_%'
  loop
    execute format('grant select on categorie_piatti, lingue, ricettari, ricette, righe_ricetta, marche_in_casa to %I', ruolo);
  end loop;
  execute 'alter publication powersync add table categorie_piatti, lingue, ricettari, ricette, righe_ricetta, marche_in_casa';
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- Voci iniziali
-- ---------------------------------------------------------------------------------------------------------------
insert into categorie_piatti (nome, ordine) values
  ('Colazione', 10), ('Antipasti', 20), ('Primi', 30), ('Secondi', 40), ('Contorni', 50),
  ('Dolci', 60), ('Bevande', 70);
insert into lingue (codice, nome, ordine) values ('en', 'Inglese', 10);
