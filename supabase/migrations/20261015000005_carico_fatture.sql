-- =====================================================================
-- Gestionale economato — Fase 3b: carico in magazzino delle fatture.
-- - nuovo documento «carico da fattura» (uno per data di arrivo), collegato
--   alla fattura; FIFO/FEFO lo tratta come gli altri carichi;
-- - corrispondenze codice del fornitore → articolo interno (si ricordano);
-- - economo e magazziniere creano articoli (dalle fatture) e caricano.
-- Le due funzioni sotto sono quelle della migrazione 2 con il solo tipo
-- 'carico_fattura' aggiunto all'elenco dei carichi.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Documento «carico da fattura»
-- ---------------------------------------------------------------------
alter table documenti drop constraint documenti_tipo_check;
alter table documenti add constraint documenti_tipo_check
  check (tipo in ('giacenza_iniziale','carico_manuale','carico_fattura','spostamento','scarico_consumo'));
alter table documenti add column fattura_id uuid references fatture(id);
alter table documenti add constraint documenti_fattura_check
  check ((tipo = 'carico_fattura') = (fattura_id is not null));
create index on documenti (fattura_id);

-- la fattura collegata è della stessa struttura del documento
create or replace function controlla_fattura_documento() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.fattura_id is not null and not exists (
       select 1 from fatture f where f.id = new.fattura_id and f.struttura_id = new.struttura_id) then
    raise exception 'La fattura collegata non è di questa struttura' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' then
    new.fattura_id := old.fattura_id;
  end if;
  return new;
end $$;
create trigger b_fattura before insert or update on documenti
  for each row execute function controlla_fattura_documento();

-- economo: tutti i tipi; magazziniere: spostamenti, scarichi e carichi da fattura
create or replace function scrivo_documento(s uuid, t text) returns boolean
language sql stable security definer set search_path = public as $$
  select scrivo_struttura(s, array['economo']::ruolo_utente[])
      or (t in ('spostamento','scarico_consumo','carico_fattura')
          and scrivo_struttura(s, array['magazziniere']::ruolo_utente[]))
$$;

-- ---------------------------------------------------------------------
-- Articoli: dalla Fase 3 li creano anche economo e magazziniere (dalle
-- fatture; a mano solo amministratore ed economo, regola dell'interfaccia).
-- La modifica dell'anagrafica resta all'amministratore.
-- ---------------------------------------------------------------------
drop policy articoli_crea on articoli;
create policy articoli_crea on articoli for insert
  with check (mio_ruolo() in ('amministratore','economo','magazziniere'));

-- ---------------------------------------------------------------------
-- Corrispondenze codice del fornitore → articolo interno (gruppo).
-- id = UUID v5 di fornitore + chiave: lo stesso abbinamento fatto da due
-- dispositivi senza rete non si duplica (vince l'ultimo arrivato, con registro).
-- ---------------------------------------------------------------------
create table codici_fornitore (
  id uuid primary key,
  fornitore_id uuid not null references fornitori(id),
  chiave text not null,                 -- 'C:' + codice prodotto, oppure 'D:' + descrizione (righe senza codice)
  codice text,
  descrizione text,
  articolo_id uuid not null references articoli(id),
  unita_fornitore text,                 -- unità scritta in fattura (es. CT)
  fattore numeric(14,4) not null default 1 check (fattore > 0), -- 1 unità della fattura = fattore unità di uscita
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now(),
  unique (fornitore_id, chiave)
);

create trigger a_prima before insert or update on codici_fornitore
  for each row execute function prima_di_scrivere();
create trigger z_registro after insert or update on codici_fornitore
  for each row execute function registra_modifica();
create trigger no_delete before delete on codici_fornitore
  for each row execute function vieta_cancellazione();

alter table codici_fornitore enable row level security;
create policy cf_leggi on codici_fornitore for select using (mio_ruolo() is not null);
create policy cf_crea on codici_fornitore for insert with check (scrivo_fornitori());
create policy cf_modifica on codici_fornitore for update using (scrivo_fornitori()) with check (scrivo_fornitori());

revoke all on all tables in schema public from anon;
revoke delete, truncate on all tables in schema public from authenticated;

-- ---------------------------------------------------------------------
-- Funzioni della migrazione 2 con il nuovo tipo di carico
-- ---------------------------------------------------------------------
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

  if d.tipo in ('giacenza_iniziale','carico_manuale','carico_fattura') then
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
    order by d.data, (d.tipo in ('giacenza_iniziale','carico_manuale','carico_fattura')) desc,
             d.creato_il, rd.creato_il, rd.id
  loop
    if r.tipo in ('giacenza_iniziale','carico_manuale','carico_fattura') then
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

-- ---------------------------------------------------------------------
-- Sincronizzazione
-- ---------------------------------------------------------------------
do $$
declare ruolo text;
begin
  for ruolo in select rolname from pg_roles
               where rolreplication and rolname not in ('postgres','supabase_admin','supabase_replication_admin')
                 and rolname not like 'pg\_%'
  loop
    execute format('grant select on codici_fornitore to %I', ruolo);
  end loop;
  execute 'alter publication powersync add table codici_fornitore';
end $$;
