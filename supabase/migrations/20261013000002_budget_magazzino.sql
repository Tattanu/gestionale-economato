-- =====================================================================
-- Gestionale economato — Fase 2: stagioni e budget, presenze,
-- documenti di magazzino, valorizzazione FIFO/FEFO, giacenze.
-- =====================================================================

-- Il registro accetta anche id di testo (presenze: "struttura:data").
alter table registro_modifiche alter column record_id type text using record_id::text;

-- ---------------------------------------------------------------------
-- Tipi di budget (gruppo). Il codice è anche la "destinazione" delle
-- righe di spostamento. Base: su cosa si moltiplica l'importo unitario.
-- ---------------------------------------------------------------------
create table tipi_budget (
  id uuid primary key default gen_random_uuid(),
  codice text not null unique check (codice ~ '^[a-z_]{2,30}$'),
  nome text not null,
  base text not null check (base in ('colazione','pranzo','cena','ai','totali','forfait')),
  nel_costo_pasto boolean not null default false,
  ordine int not null default 100,
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now(),
  check (codice <> 'vendita_diretta_bar')
);

insert into tipi_budget (codice, nome, base, nel_costo_pasto, ordine) values
  ('colazione', 'Colazione', 'colazione', true, 10),
  ('pranzo', 'Pranzo', 'pranzo', true, 20),
  ('cena', 'Cena', 'cena', true, 30),
  ('ai_bar', 'AI bar', 'ai', false, 40),
  ('frigobar', 'Frigobar', 'totali', false, 50),
  ('animazione', 'Animazione', 'totali', false, 60),
  ('materiale_consumo', 'Materiale di consumo', 'totali', false, 70),
  ('pre_apertura', 'Pre-apertura (forfait)', 'forfait', false, 80);

-- ---------------------------------------------------------------------
-- Stagioni (una l'anno per struttura) e importi unitari dei budget
-- ---------------------------------------------------------------------
create table stagioni (
  id uuid primary key default gen_random_uuid(),
  struttura_id uuid not null references strutture(id),
  anno int not null check (anno between 2020 and 2100),
  preapertura_inizio date,
  preapertura_fine date,
  forfait_importo numeric(12,2),
  apertura date not null,
  chiusura date not null,
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now(),
  unique (struttura_id, anno),
  check (chiusura >= apertura),
  check (preapertura_fine is null or preapertura_inizio is null or preapertura_fine >= preapertura_inizio)
);

create table importi_budget (
  id uuid primary key default gen_random_uuid(),
  struttura_id uuid not null references strutture(id),
  stagione_id uuid not null references stagioni(id),
  tipo_budget_id uuid not null references tipi_budget(id),
  importo_unitario numeric(12,4) not null check (importo_unitario >= 0),
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now(),
  unique (stagione_id, tipo_budget_id)
);

-- ---------------------------------------------------------------------
-- Presenze del giorno (conteggi per pasto dal gestionale alberghiero).
-- id = "<struttura>:<AAAA-MM-GG>": reimportare lo stesso giorno sostituisce.
-- ---------------------------------------------------------------------
create table presenze (
  id text primary key,
  struttura_id uuid not null references strutture(id),
  data date not null,
  colazione int not null default 0 check (colazione >= 0),
  pranzo int not null default 0 check (pranzo >= 0),
  cena int not null default 0 check (cena >= 0),
  ai int not null default 0 check (ai >= 0),
  bb int check (bb >= 0),
  hb int check (hb >= 0),
  fb int check (fb >= 0),
  origine text not null default 'manuale' check (origine in ('import','manuale')),
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now(),
  unique (struttura_id, data),
  check (id = struttura_id::text || ':' || to_char(data, 'YYYY-MM-DD'))
);

-- Associazione delle colonne del file del gestionale alberghiero.
create table mappature_import (
  id uuid primary key default gen_random_uuid(),
  struttura_id uuid not null references strutture(id),
  nome text not null,
  colonne text not null default '{}',
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now(),
  unique (struttura_id, nome)
);

-- ---------------------------------------------------------------------
-- Documenti di magazzino e righe
-- ---------------------------------------------------------------------
create table documenti (
  id uuid primary key default gen_random_uuid(),
  struttura_id uuid not null references strutture(id),
  tipo text not null check (tipo in ('giacenza_iniziale','carico_manuale','spostamento','scarico_consumo')),
  anno int,
  numero int,                      -- assegnato dal server
  data date not null,
  reparto_id uuid references reparti(id),
  consegnato_da uuid,
  ricevuto_da text,
  note text,
  annullato boolean not null default false,
  motivo_annullo text,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now(),
  unique (struttura_id, tipo, anno, numero),
  check (tipo <> 'spostamento' or reparto_id is not null),
  check (not annullato or coalesce(trim(motivo_annullo), '') <> '')
);
create index on documenti (struttura_id, data);

create table numeratori (
  struttura_id uuid not null references strutture(id),
  tipo text not null,
  anno int not null,
  ultimo int not null,
  primary key (struttura_id, tipo, anno)
);

create table righe_documento (
  id uuid primary key default gen_random_uuid(),
  documento_id uuid not null references documenti(id),
  struttura_id uuid not null references strutture(id),
  articolo_id uuid not null references articoli(id),
  quantita numeric(14,3) not null check (quantita > 0),
  unita text not null,
  quantita_uscita numeric(14,3),            -- calcolata dal server
  importo numeric(14,2) check (importo >= 0), -- solo carichi: valore della riga
  destinazione text,                        -- facoltativa; vuota = non attribuito
  scadenza date,
  lotto text,
  annullata boolean not null default false,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now()
);
create index on righe_documento (documento_id);
create index on righe_documento (struttura_id, articolo_id);

-- Calcolati dal server (sola lettura per gli utenti). Si ricostruiscono
-- da documenti e righe: non sono dati originali.
create table valorizzazioni (
  id uuid primary key,                -- = righe_documento.id
  struttura_id uuid not null,
  articolo_id uuid not null,
  documento_id uuid not null,
  reparto_id uuid,
  data date not null,
  destinazione text,
  effetto text not null check (effetto in ('scarico','consumo_al_carico')),
  quantita_uscita numeric(14,3) not null,
  importo numeric(14,2) not null,
  provvisorio boolean not null default false,
  aggiornato_il timestamptz not null default now()
);
create index on valorizzazioni (struttura_id, data);
create index on valorizzazioni (struttura_id, articolo_id);

create table giacenze (
  id text primary key,                -- "<struttura>:<articolo>"
  struttura_id uuid not null,
  articolo_id uuid not null,
  quantita numeric(14,3) not null,
  valore numeric(14,2) not null,
  ultimo_costo numeric(18,8),
  aggiornato_il timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Trigger: numerazione, quantità in unità di uscita, coerenza
-- ---------------------------------------------------------------------
create or replace function numera_documento() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_numero int;
  v_anno int;
begin
  if tg_op = 'INSERT' then
    -- invio ripetuto dello stesso documento: tiene il numero già dato
    select numero, anno into v_numero, v_anno from documenti where id = new.id;
    if found then
      new.numero := v_numero; new.anno := v_anno;
      return new;
    end if;
    new.anno := extract(year from new.data)::int;
    insert into numeratori (struttura_id, tipo, anno, ultimo)
      values (new.struttura_id, new.tipo, new.anno, 1)
      on conflict (struttura_id, tipo, anno) do update set ultimo = numeratori.ultimo + 1
      returning ultimo into v_numero;
    new.numero := v_numero;
  else
    -- numero, anno, tipo e struttura non cambiano dopo la creazione
    new.numero := old.numero;
    new.anno := old.anno;
    new.tipo := old.tipo;
    new.struttura_id := old.struttura_id;
  end if;
  return new;
end $$;

create or replace function prepara_riga() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  a record;
  d record;
begin
  select * into d from documenti where id = new.documento_id;
  if not found then
    raise exception 'Documento inesistente' using errcode = '23503';
  end if;
  new.struttura_id := d.struttura_id;
  if tg_op = 'UPDATE' then
    new.documento_id := old.documento_id;
  end if;

  select * into a from articoli where id = new.articolo_id;
  if new.unita = a.um_uscita then
    new.quantita_uscita := new.quantita;
  elsif new.unita = a.um_acquisto then
    new.quantita_uscita := round(new.quantita * a.fattore_conversione, 3);
  else
    raise exception 'Unità % non valida per l''articolo % (ammesse % o %)',
      new.unita, a.codice, a.um_acquisto, a.um_uscita using errcode = '22023';
  end if;

  if d.tipo in ('giacenza_iniziale','carico_manuale') then
    if new.importo is null then
      raise exception 'Nei carichi ogni riga deve avere il valore' using errcode = '23502';
    end if;
    new.destinazione := null;
  else
    new.importo := null;
    if d.tipo = 'scarico_consumo' then
      new.destinazione := 'materiale_consumo';
    elsif new.destinazione = '' then
      new.destinazione := null;
    end if;
    if new.destinazione is not null and new.destinazione <> 'vendita_diretta_bar'
       and not exists (select 1 from tipi_budget where codice = new.destinazione) then
      raise exception 'Destinazione % sconosciuta', new.destinazione using errcode = '22023';
    end if;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Valorizzazione FIFO / FEFO di un articolo in una struttura.
-- Ripercorre tutta la storia in ordine (data, prima i carichi, poi ora di
-- registrazione) e riscrive valorizzazioni e giacenza.
-- - Ogni carico crea un lotto con valore residuo in centesimi: l'ultimo
--   prelievo dal lotto prende il residuo esatto (quadratura al centesimo).
-- - Scarico oltre la giacenza (D1): la parte scoperta resta "provvisoria"
--   all'ultimo costo noto e si salda con il primo carico successivo.
-- - Materiale di consumo con impostazione "al_carico": il carico stesso è
--   consumo del giorno sul budget materiale di consumo, senza giacenza.
-- ---------------------------------------------------------------------
create or replace function ricalcola_articolo(p_s uuid, p_a uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_fefo boolean;
  v_consumo boolean;
  v_modo text;
  r record;
  l_q numeric[] := '{}';   -- lotti: quantità residua
  l_v numeric[] := '{}';   -- lotti: valore residuo (€)
  l_c numeric[] := '{}';   -- lotti: costo unitario
  l_s date[] := '{}';      -- lotti: scadenza
  d_r text[] := '{}';      -- debiti: riga di scarico
  d_q numeric[] := '{}';   -- debiti: quantità scoperta
  acc jsonb := '{}';       -- per riga: s = valore saldato, p = quantità scoperta, e = effetto
  q numeric; take numeric; val numeric; sv numeric; costo numeric;
  ultimo_costo numeric := null;
  i int; best int; n int;
  k text;
  v_chiavi text[];
begin
  perform pg_advisory_xact_lock(hashtext(p_s::text || p_a::text));

  select a.fefo, a.materiale_consumo into v_fefo, v_consumo from articoli a where a.id = p_a;
  select s.scarico_materiale_consumo into v_modo from strutture s where s.id = p_s;

  for r in
    select rd.id, rd.quantita_uscita as q, rd.importo, rd.scadenza, d.tipo
    from righe_documento rd join documenti d on d.id = rd.documento_id
    where rd.struttura_id = p_s and rd.articolo_id = p_a
      and not rd.annullata and not d.annullato and rd.quantita_uscita > 0
    order by d.data, (d.tipo in ('giacenza_iniziale','carico_manuale')) desc,
             d.creato_il, rd.creato_il, rd.id
  loop
    if r.tipo in ('giacenza_iniziale','carico_manuale') then
      if v_consumo and v_modo = 'al_carico' then
        acc := acc || jsonb_build_object(r.id::text,
                 jsonb_build_object('s', r.importo, 'p', 0, 'e', 'consumo_al_carico'));
        continue;
      end if;
      costo := r.importo / r.q;
      ultimo_costo := costo;
      q := r.q;
      val := r.importo;
      -- prima si saldano gli scarichi rimasti scoperti
      n := coalesce(array_length(d_r, 1), 0);
      i := 1;
      while i <= n and q > 0 loop
        if d_q[i] > 0 then
          take := least(d_q[i], q);
          if take = q then sv := val; else sv := round(take * costo, 2); end if;
          acc := jsonb_set(acc, array[d_r[i], 's'], to_jsonb((acc->d_r[i]->>'s')::numeric + sv));
          acc := jsonb_set(acc, array[d_r[i], 'p'], to_jsonb((acc->d_r[i]->>'p')::numeric - take));
          d_q[i] := d_q[i] - take;
          q := q - take;
          val := val - sv;
        end if;
        i := i + 1;
      end loop;
      if q > 0 then
        l_q := l_q || q; l_v := l_v || val; l_c := l_c || costo; l_s := l_s || r.scadenza;
      end if;
    else
      q := r.q;
      sv := 0;
      loop
        exit when q <= 0;
        best := null;
        n := coalesce(array_length(l_q, 1), 0);
        for i in 1..n loop
          if l_q[i] > 0 then
            if best is null then
              best := i;
              exit when not v_fefo;   -- FIFO: il primo lotto con merce
            elsif l_s[i] is not null and (l_s[best] is null or l_s[i] < l_s[best]) then
              best := i;               -- FEFO: scade prima
            end if;
          end if;
        end loop;
        exit when best is null;
        take := least(q, l_q[best]);
        if take = l_q[best] then val := l_v[best]; else val := round(take * l_c[best], 2); end if;
        l_q[best] := l_q[best] - take;
        l_v[best] := l_v[best] - val;
        sv := sv + val;
        q := q - take;
      end loop;
      acc := acc || jsonb_build_object(r.id::text, jsonb_build_object('s', sv, 'p', q, 'e', 'scarico'));
      if q > 0 then
        d_r := d_r || r.id::text;
        d_q := d_q || q;
      end if;
    end if;
  end loop;

  -- scrive le valorizzazioni (solo se cambiate) e toglie quelle non più valide
  select coalesce(array_agg(x), '{}') into v_chiavi from jsonb_object_keys(acc) x;
  foreach k in array v_chiavi loop
    insert into valorizzazioni as v (id, struttura_id, articolo_id, documento_id, reparto_id, data,
                                     destinazione, effetto, quantita_uscita, importo, provvisorio, aggiornato_il)
    select rd.id, p_s, p_a, d.id, d.reparto_id, d.data,
           case when acc->k->>'e' = 'consumo_al_carico' then 'materiale_consumo' else rd.destinazione end,
           acc->k->>'e',
           rd.quantita_uscita,
           (acc->k->>'s')::numeric
             + case when (acc->k->>'p')::numeric > 0
                    then round((acc->k->>'p')::numeric * coalesce(ultimo_costo, 0), 2) else 0 end,
           (acc->k->>'p')::numeric > 0,
           now()
    from righe_documento rd join documenti d on d.id = rd.documento_id
    where rd.id = k::uuid
    on conflict (id) do update set
      reparto_id = excluded.reparto_id, data = excluded.data, destinazione = excluded.destinazione,
      effetto = excluded.effetto, quantita_uscita = excluded.quantita_uscita,
      importo = excluded.importo, provvisorio = excluded.provvisorio, aggiornato_il = now()
    where (v.reparto_id, v.data, v.destinazione, v.effetto, v.quantita_uscita, v.importo, v.provvisorio)
          is distinct from
          (excluded.reparto_id, excluded.data, excluded.destinazione, excluded.effetto,
           excluded.quantita_uscita, excluded.importo, excluded.provvisorio);
  end loop;
  delete from valorizzazioni
   where struttura_id = p_s and articolo_id = p_a and not (id::text = any(v_chiavi));

  insert into giacenze as g (id, struttura_id, articolo_id, quantita, valore, ultimo_costo, aggiornato_il)
  values (
    p_s::text || ':' || p_a::text, p_s, p_a,
    coalesce((select sum(x) from unnest(l_q) x), 0) - coalesce((select sum(x) from unnest(d_q) x), 0),
    coalesce((select sum(x) from unnest(l_v) x), 0)
      - coalesce(round((select sum(x) from unnest(d_q) x) * coalesce(ultimo_costo, 0), 2), 0),
    ultimo_costo, now())
  on conflict (id) do update set
    quantita = excluded.quantita, valore = excluded.valore, ultimo_costo = excluded.ultimo_costo,
    aggiornato_il = now()
  where (g.quantita, g.valore, g.ultimo_costo) is distinct from
        (excluded.quantita, excluded.valore, excluded.ultimo_costo);
end $$;

-- Quando cambia una riga o un documento si ricalcolano gli articoli toccati.
create or replace function dopo_riga() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform ricalcola_articolo(new.struttura_id, new.articolo_id);
  if tg_op = 'UPDATE' and old.articolo_id <> new.articolo_id then
    perform ricalcola_articolo(old.struttura_id, old.articolo_id);
  end if;
  return null;
end $$;

create or replace function dopo_documento() returns trigger
language plpgsql security definer set search_path = public as $$
declare a uuid;
begin
  if (old.data, old.annullato, old.reparto_id) is distinct from (new.data, new.annullato, new.reparto_id) then
    for a in select distinct articolo_id from righe_documento where documento_id = new.id loop
      perform ricalcola_articolo(new.struttura_id, a);
    end loop;
  end if;
  return null;
end $$;

create or replace function dopo_articolo() returns trigger
language plpgsql security definer set search_path = public as $$
declare s uuid;
begin
  if (old.fefo, old.materiale_consumo) is distinct from (new.fefo, new.materiale_consumo) then
    for s in select distinct struttura_id from righe_documento where articolo_id = new.id loop
      perform ricalcola_articolo(s, new.id);
    end loop;
  end if;
  return null;
end $$;

create or replace function dopo_struttura() returns trigger
language plpgsql security definer set search_path = public as $$
declare a uuid;
begin
  if old.scarico_materiale_consumo is distinct from new.scarico_materiale_consumo then
    for a in select distinct rd.articolo_id from righe_documento rd join articoli ar on ar.id = rd.articolo_id
             where rd.struttura_id = new.id and ar.materiale_consumo loop
      perform ricalcola_articolo(new.id, a);
    end loop;
  end if;
  return null;
end $$;

-- Trigger comuni (autore/ora, registro, niente cancellazioni)
do $$
declare t text;
begin
  foreach t in array array['tipi_budget','stagioni','importi_budget','presenze','mappature_import',
                           'documenti','righe_documento'] loop
    execute format('create trigger a_prima before insert or update on %I
                    for each row execute function prima_di_scrivere()', t);
    execute format('create trigger z_registro after insert or update on %I
                    for each row execute function registra_modifica()', t);
    execute format('create trigger no_delete before delete on %I
                    for each row execute function vieta_cancellazione()', t);
  end loop;
end $$;

create trigger b_numera before insert or update on documenti
  for each row execute function numera_documento();
create trigger b_prepara before insert or update on righe_documento
  for each row execute function prepara_riga();
create trigger y_ricalcola after insert or update on righe_documento
  for each row execute function dopo_riga();
create trigger y_ricalcola after update on documenti
  for each row execute function dopo_documento();
create trigger y_ricalcola after update on articoli
  for each row execute function dopo_articolo();
create trigger y_ricalcola after update on strutture
  for each row execute function dopo_struttura();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table tipi_budget enable row level security;
alter table stagioni enable row level security;
alter table importi_budget enable row level security;
alter table presenze enable row level security;
alter table mappature_import enable row level security;
alter table documenti enable row level security;
alter table numeratori enable row level security;
alter table righe_documento enable row level security;
alter table valorizzazioni enable row level security;
alter table giacenze enable row level security;

create policy tb_leggi on tipi_budget for select using (mio_ruolo() is not null);
create policy tb_crea on tipi_budget for insert with check (mio_ruolo() = 'amministratore');
create policy tb_modifica on tipi_budget for update
  using (mio_ruolo() = 'amministratore') with check (mio_ruolo() = 'amministratore');

create policy st_leggi on stagioni for select using (vedo_struttura(struttura_id) or mio_ruolo() = 'amministratore');
create policy st_crea on stagioni for insert with check (mio_ruolo() = 'amministratore');
create policy st_modifica on stagioni for update
  using (mio_ruolo() = 'amministratore') with check (mio_ruolo() = 'amministratore');

create policy ib_leggi on importi_budget for select using (vedo_struttura(struttura_id) or mio_ruolo() = 'amministratore');
create policy ib_crea on importi_budget for insert with check (mio_ruolo() = 'amministratore');
create policy ib_modifica on importi_budget for update
  using (mio_ruolo() = 'amministratore') with check (mio_ruolo() = 'amministratore');

create policy pr_leggi on presenze for select using (vedo_struttura(struttura_id));
create policy pr_crea on presenze for insert
  with check (scrivo_struttura(struttura_id, array['economo']::ruolo_utente[]));
create policy pr_modifica on presenze for update
  using (scrivo_struttura(struttura_id, array['economo']::ruolo_utente[]))
  with check (scrivo_struttura(struttura_id, array['economo']::ruolo_utente[]));

create policy mi_leggi on mappature_import for select using (vedo_struttura(struttura_id));
create policy mi_crea on mappature_import for insert
  with check (scrivo_struttura(struttura_id, array['economo']::ruolo_utente[]));
create policy mi_modifica on mappature_import for update
  using (scrivo_struttura(struttura_id, array['economo']::ruolo_utente[]))
  with check (scrivo_struttura(struttura_id, array['economo']::ruolo_utente[]));

-- Documenti: l'economo tutti i tipi; il magazziniere spostamenti e scarichi.
create or replace function scrivo_documento(s uuid, t text) returns boolean
language sql stable security definer set search_path = public as $$
  select scrivo_struttura(s, array['economo']::ruolo_utente[])
      or (t in ('spostamento','scarico_consumo')
          and scrivo_struttura(s, array['magazziniere']::ruolo_utente[]))
$$;

create policy doc_leggi on documenti for select using (vedo_struttura(struttura_id));
create policy doc_crea on documenti for insert with check (scrivo_documento(struttura_id, tipo));
create policy doc_modifica on documenti for update
  using (scrivo_documento(struttura_id, tipo)) with check (scrivo_documento(struttura_id, tipo));

create policy rd_leggi on righe_documento for select using (vedo_struttura(struttura_id));
create policy rd_crea on righe_documento for insert with check (
  exists (select 1 from documenti d where d.id = documento_id and scrivo_documento(d.struttura_id, d.tipo)));
create policy rd_modifica on righe_documento for update
  using (exists (select 1 from documenti d where d.id = documento_id and scrivo_documento(d.struttura_id, d.tipo)))
  with check (exists (select 1 from documenti d where d.id = documento_id and scrivo_documento(d.struttura_id, d.tipo)));

create policy num_leggi on numeratori for select using (vedo_struttura(struttura_id));
create policy val_leggi on valorizzazioni for select using (vedo_struttura(struttura_id));
create policy gia_leggi on giacenze for select using (vedo_struttura(struttura_id));

revoke all on all tables in schema public from anon;
revoke delete, truncate on all tables in schema public from authenticated;
revoke insert, update on numeratori, valorizzazioni, giacenze from authenticated;

-- ---------------------------------------------------------------------
-- Sincronizzazione: nuove tabelle alla pubblicazione e ai ruoli di replica
-- (il ruolo creato da PowerSync ha un nome suo: si cercano tutti i ruoli
-- di replica non di sistema).
-- ---------------------------------------------------------------------
do $$
declare
  ruolo text;
  tabelle text := 'tipi_budget, stagioni, importi_budget, presenze, mappature_import, documenti, righe_documento, valorizzazioni, giacenze';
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
