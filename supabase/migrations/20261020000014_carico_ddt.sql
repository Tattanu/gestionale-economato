-- =====================================================================
-- Gestionale economato — Fase 3d: carico da DDT e abbinamento alla
-- fattura (decisioni del 20/10/2026).
-- - nuovo documento «carico da DDT» (fornitore, numero e data del DDT),
--   lo registrano magazziniere ed economo; prezzo facoltativo: senza
--   prezzo il lotto vale l'ultimo costo noto ed è PROVVISORIO, e sono
--   provvisori anche gli scarichi che lo consumano (D2);
-- - all'arrivo della fattura il DDT si collega (documenti.fattura_id, una
--   volta sola) e le sue righe prendono quantità e valore della fattura
--   (vale la fattura): il server ricalcola lo speso dei giorni passati;
-- - sulla riga della fattura restano la quantità del DDT e l'anomalia
--   «quantità diversa» per l'economo;
-- - articolo nuovo creato dal DDT: segnato «da completare con la
--   fattura»; il magazziniere può aggiornarne codice e descrizione finché
--   il segno resta (poi la scheda torna ad amministratore ed economo).
-- Le funzioni prepara_riga, ricalcola_articolo, controlla_fattura_documento
-- e scrivo_documento sono quelle delle migrazioni 5 e 9 (confrontate con il
-- database il 20/10/2026) con le sole modifiche per il carico da DDT.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Documento «carico da DDT»
-- ---------------------------------------------------------------------
alter table documenti drop constraint documenti_tipo_check;
alter table documenti add constraint documenti_tipo_check
  check (tipo in ('giacenza_iniziale','carico_manuale','carico_fattura','carico_ddt','spostamento','scarico_consumo'));
alter table documenti add column fornitore_id uuid references fornitori(id);
alter table documenti add column numero_ddt text;
alter table documenti drop constraint documenti_fattura_check;
alter table documenti add constraint documenti_fattura_check check (
  (tipo <> 'carico_fattura' or fattura_id is not null)
  and (fattura_id is null or tipo in ('carico_fattura','carico_ddt')));
alter table documenti add constraint documenti_ddt_check check (
  tipo <> 'carico_ddt' or (fornitore_id is not null and coalesce(trim(numero_ddt), '') <> ''));
create index on documenti (fornitore_id) where tipo = 'carico_ddt';

-- la fattura collegata è della stessa struttura (e, per il DDT, dello stesso fornitore);
-- il collegamento non cambia più, tranne la prima volta per il DDT (abbinamento alla fattura)
create or replace function controlla_fattura_documento() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if not (old.tipo = 'carico_ddt' and old.fattura_id is null) then
      new.fattura_id := old.fattura_id;
    end if;
    if old.tipo = 'carico_ddt' and old.fattura_id is not null then
      new.fornitore_id := old.fornitore_id;  -- DDT già abbinato: il fornitore resta
    end if;
  end if;
  if new.fattura_id is not null and not exists (
       select 1 from fatture f where f.id = new.fattura_id and f.struttura_id = new.struttura_id) then
    raise exception 'La fattura collegata non è di questa struttura' using errcode = '23514';
  end if;
  if new.tipo = 'carico_ddt' and new.fattura_id is not null and not exists (
       select 1 from fatture f where f.id = new.fattura_id and f.fornitore_id = new.fornitore_id) then
    raise exception 'La fattura collegata è di un altro fornitore' using errcode = '23514';
  end if;
  return new;
end $$;

-- economo: tutti i tipi; magazziniere: anche il carico da DDT
create or replace function scrivo_documento(s uuid, t text) returns boolean
language sql stable security definer set search_path = public as $$
  select scrivo_struttura(s, array['economo']::ruolo_utente[])
      or (t in ('spostamento','scarico_consumo','carico_fattura','giacenza_iniziale','carico_ddt')
          and scrivo_struttura(s, array['magazziniere']::ruolo_utente[]))
$$;

-- ---------------------------------------------------------------------
-- Righe: collegamento alla riga della fattura (DDT abbinato)
-- ---------------------------------------------------------------------
alter table righe_documento add column riga_fattura_id uuid references righe_fattura(id);
create index on righe_documento (riga_fattura_id);

-- ---------------------------------------------------------------------
-- Righe della fattura: confronto con i DDT (anomalia quantità per l'economo)
-- ---------------------------------------------------------------------
alter table righe_fattura add column quantita_ddt numeric(14,3);       -- quantità dei DDT, in unità di uscita
alter table righe_fattura add column anomalia_quantita boolean not null default false;

-- ---------------------------------------------------------------------
-- Articoli creati dal DDT: da completare con i dati della fattura
-- ---------------------------------------------------------------------
alter table articoli add column da_ddt boolean not null default false;
create policy articoli_da_ddt on articoli for update
  using (da_ddt and mio_ruolo() = 'magazziniere')
  with check (mio_ruolo() = 'magazziniere');

-- ---------------------------------------------------------------------
-- prepara_riga: nel carico da DDT il valore è facoltativo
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

  if d.tipo in ('giacenza_iniziale','carico_manuale','carico_fattura','carico_ddt') then
    if new.importo is null and d.tipo <> 'carico_ddt' then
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
-- ricalcola_articolo: carico da DDT come gli altri carichi; senza valore
-- il lotto vale l'ultimo costo noto ed è provvisorio, e lo sono anche le
-- uscite che lo consumano (chiave 'x' per riga).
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
  l_p boolean[] := '{}';   -- lotti: valore provvisorio (DDT senza prezzo)
  d_r text[] := '{}';      -- debiti: riga di scarico
  d_q numeric[] := '{}';   -- debiti: quantità scoperta
  acc jsonb := '{}';       -- per riga: s = valore saldato, p = quantità scoperta, e = effetto, x = provvisorio
  q numeric; take numeric; val numeric; sv numeric; costo numeric;
  prov boolean;
  ultimo_costo numeric := null;
  costo_noto numeric;
  i int; best int; n int;
  k text;
  v_chiavi text[];
begin
  perform pg_advisory_xact_lock(hashtext(p_s::text || p_a::text));

  select a.fefo, a.materiale_consumo into v_fefo, v_consumo from articoli a where a.id = p_a;
  select s.scarico_materiale_consumo into v_modo from strutture s where s.id = p_s;
  -- costo di riserva per un DDT senza prezzo prima di ogni altro carico: l'ultimo costo vero della struttura
  select rd.importo / rd.quantita_uscita into costo_noto
    from righe_documento rd join documenti d on d.id = rd.documento_id
   where rd.struttura_id = p_s and rd.articolo_id = p_a and rd.importo is not null and rd.quantita_uscita > 0
     and not rd.annullata and not d.annullato
     and d.tipo in ('giacenza_iniziale','carico_manuale','carico_fattura','carico_ddt')
   order by d.data desc, d.creato_il desc, rd.creato_il desc limit 1;

  for r in
    select rd.id, rd.quantita_uscita as q, rd.importo, rd.scadenza, d.tipo
    from righe_documento rd join documenti d on d.id = rd.documento_id
    where rd.struttura_id = p_s and rd.articolo_id = p_a
      and not rd.annullata and not d.annullato and rd.quantita_uscita > 0
    order by d.data, (d.tipo in ('giacenza_iniziale','carico_manuale','carico_fattura','carico_ddt')) desc,
             d.creato_il, rd.creato_il, rd.id
  loop
    if r.tipo in ('giacenza_iniziale','carico_manuale','carico_fattura','carico_ddt') then
      prov := r.importo is null;
      if prov then
        costo := coalesce(ultimo_costo, costo_noto, 0);
        val := round(r.q * costo, 2);
      else
        costo := r.importo / r.q;
        ultimo_costo := costo;
        val := r.importo;
      end if;
      if v_consumo and v_modo = 'al_carico' then
        acc := acc || jsonb_build_object(r.id::text,
                 jsonb_build_object('s', val, 'p', 0, 'e', 'consumo_al_carico', 'x', prov));
        continue;
      end if;
      q := r.q;
      -- prima si saldano gli scarichi rimasti scoperti
      n := coalesce(array_length(d_r, 1), 0);
      i := 1;
      while i <= n and q > 0 loop
        if d_q[i] > 0 then
          take := least(d_q[i], q);
          if take = q then sv := val; else sv := round(take * costo, 2); end if;
          acc := jsonb_set(acc, array[d_r[i], 's'], to_jsonb((acc->d_r[i]->>'s')::numeric + sv));
          acc := jsonb_set(acc, array[d_r[i], 'p'], to_jsonb((acc->d_r[i]->>'p')::numeric - take));
          if prov then
            acc := jsonb_set(acc, array[d_r[i], 'x'], 'true'::jsonb);
          end if;
          d_q[i] := d_q[i] - take;
          q := q - take;
          val := val - sv;
        end if;
        i := i + 1;
      end loop;
      if q > 0 then
        l_q := l_q || q; l_v := l_v || val; l_c := l_c || costo; l_s := l_s || r.scadenza; l_p := l_p || prov;
      end if;
    else
      q := r.q;
      sv := 0;
      prov := false;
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
        prov := prov or l_p[best];
        sv := sv + val;
        q := q - take;
      end loop;
      acc := acc || jsonb_build_object(r.id::text, jsonb_build_object('s', sv, 'p', q, 'e', 'scarico', 'x', prov));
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
                    then round((acc->k->>'p')::numeric * coalesce(ultimo_costo, costo_noto, 0), 2) else 0 end,
           (acc->k->>'p')::numeric > 0 or coalesce((acc->k->>'x')::boolean, false),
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
      - coalesce(round((select sum(x) from unnest(d_q) x) * coalesce(ultimo_costo, costo_noto, 0), 2), 0),
    coalesce(ultimo_costo, costo_noto), now())
  on conflict (id) do update set
    quantita = excluded.quantita, valore = excluded.valore, ultimo_costo = excluded.ultimo_costo,
    aggiornato_il = now()
  where (g.quantita, g.valore, g.ultimo_costo) is distinct from
        (excluded.quantita, excluded.valore, excluded.ultimo_costo);
end $$;
