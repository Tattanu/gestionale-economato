-- =====================================================================
-- Gestionale economato — Fase 4a: reso dal reparto al magazzino centrale
-- (decisioni del 03/12/2026).
-- - nuovo documento 'reso_reparto' (reparto obbligatorio), lo fanno
--   economo e magazziniere; in ricevuto_da si scrive chi riporta la merce;
-- - ogni riga può indicare la riga dello spostamento d'origine
--   (righe_documento.riga_origine_id): la merce rientra come lotto al costo
--   unitario con cui era uscita; senza origine all'ultimo costo;
-- - lo speso del reparto cala nel giorno del reso: valorizzazione con
--   effetto 'reso_reparto', importo e quantità negativi, sulla destinazione
--   della riga (proposta quella d'origine, modificabile o vuota);
-- - il reso dal reparto non è un acquisto: non cambia l'ultimo costo.
-- ricalcola_articolo, prepara_riga e scrivo_documento sono quelle della
-- migrazione 16 (confrontate con il database il 03/12/2026) con le sole
-- modifiche per il reso dal reparto.
-- =====================================================================

alter table documenti drop constraint documenti_tipo_check;
alter table documenti add constraint documenti_tipo_check
  check (tipo in ('giacenza_iniziale','carico_manuale','carico_fattura','carico_ddt','spostamento','scarico_consumo',
                  'reso_fornitore','distruzione','reso_reparto'));
alter table documenti drop constraint documenti_check;
alter table documenti add constraint documenti_check
  check (tipo not in ('spostamento','reso_reparto') or reparto_id is not null);

alter table righe_documento add column riga_origine_id uuid references righe_documento(id);
create index righe_documento_origine_idx on righe_documento (riga_origine_id) where riga_origine_id is not null;

alter table valorizzazioni drop constraint valorizzazioni_effetto_check;
alter table valorizzazioni add constraint valorizzazioni_effetto_check
  check (effetto in ('scarico','consumo_al_carico','reso','reso_reparto'));

-- economo: tutti i tipi; magazziniere: anche reso al fornitore, distruzione e reso dal reparto
create or replace function scrivo_documento(s uuid, t text) returns boolean
language sql stable security definer set search_path = public as $$
  select scrivo_struttura(s, array['economo']::ruolo_utente[])
      or (t in ('spostamento','scarico_consumo','carico_fattura','giacenza_iniziale','carico_ddt','reso_fornitore','distruzione','reso_reparto')
          and scrivo_struttura(s, array['magazziniere']::ruolo_utente[]))
$$;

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

  if d.tipo <> 'reso_fornitore' then
    new.valore_nota := null;
  end if;
  -- Fase 4a: la riga d'origine del reso dal reparto è uno spostamento dello stesso articolo verso lo stesso reparto
  if d.tipo <> 'reso_reparto' then
    new.riga_origine_id := null;
  elsif new.riga_origine_id is not null and not exists (
      select 1 from righe_documento o join documenti od on od.id = o.documento_id
       where o.id = new.riga_origine_id and od.tipo = 'spostamento' and od.struttura_id = d.struttura_id
         and od.reparto_id = d.reparto_id and o.articolo_id = new.articolo_id) then
    raise exception 'Lo spostamento d''origine del reso non è di questo articolo e di questo reparto' using errcode = '23514';
  end if;
  if d.tipo in ('giacenza_iniziale','carico_manuale','carico_fattura','carico_ddt') then
    if new.importo is null and d.tipo <> 'carico_ddt' then
      raise exception 'Nei carichi ogni riga deve avere il valore' using errcode = '23502';
    end if;
    new.destinazione := null;
  elsif d.tipo = 'reso_fornitore' then
    -- il valore del reso è facoltativo; il reso non va su nessun budget (la differenza sì, sulle perdite)
    new.destinazione := null;
  else
    new.importo := null;
    if d.tipo = 'scarico_consumo' then
      new.destinazione := 'materiale_consumo';
    elsif d.tipo = 'distruzione' then
      new.destinazione := coalesce(nullif(new.destinazione, ''), 'perdite');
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

-- ricalcolo FIFO/FEFO con il reso dal reparto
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
  l_f uuid[] := '{}';      -- lotti: fattura da cui vengono (reso)
  d_r text[] := '{}';      -- debiti: riga di scarico
  d_q numeric[] := '{}';   -- debiti: quantità scoperta
  -- per riga: s = valore saldato, p = quantità scoperta, e = effetto, x = provvisorio, r = valore riconosciuto (reso)
  acc jsonb := '{}';
  q numeric; take numeric; val numeric; sv numeric; costo numeric;
  prov boolean;
  ultimo_costo numeric := null;
  costo_noto numeric;
  i int; best int; n int; fase int;
  k text;
  v0 numeric;              -- reso dal reparto: valore che rientra (lo speso cala di tanto)
  o jsonb;                 -- reso dal reparto: valorizzazione della riga d'origine
  qo numeric;
  v_chiavi text[];
  v_imp numeric;
begin
  perform pg_advisory_xact_lock(hashtext(p_s::text || p_a::text));

  select a.fefo, a.materiale_consumo into v_fefo, v_consumo from articoli a where a.id = p_a;
  select s.scarico_materiale_consumo into v_modo from strutture s where s.id = p_s;
  -- costo di riserva per un DDT senza prezzo prima di ogni altro carico: l'ultimo costo vero della struttura
  select (rd.importo - coalesce((select sum(ab.importo) from abbuoni ab where ab.riga_documento_id = rd.id and not ab.annullato), 0))
         / rd.quantita_uscita into costo_noto
    from righe_documento rd join documenti d on d.id = rd.documento_id
   where rd.struttura_id = p_s and rd.articolo_id = p_a and rd.importo is not null and rd.quantita_uscita > 0
     and not rd.annullata and not d.annullato
     and d.tipo in ('giacenza_iniziale','carico_manuale','carico_fattura','carico_ddt')
   order by d.data desc, d.creato_il desc, rd.creato_il desc limit 1;

  for r in
    select rd.id, rd.quantita_uscita as q,
           rd.importo - coalesce((select sum(ab.importo) from abbuoni ab where ab.riga_documento_id = rd.id and not ab.annullato), 0) as importo,
           rd.scadenza, d.tipo, d.fattura_id as fattura, rd.valore_nota, rd.riga_origine_id as origine
    from righe_documento rd join documenti d on d.id = rd.documento_id
    where rd.struttura_id = p_s and rd.articolo_id = p_a
      and not rd.annullata and not d.annullato and rd.quantita_uscita > 0
    order by d.data, (d.tipo in ('giacenza_iniziale','carico_manuale','carico_fattura','carico_ddt')) desc,
             d.creato_il, rd.creato_il, rd.id
  loop
    if r.tipo in ('giacenza_iniziale','carico_manuale','carico_fattura','carico_ddt','reso_reparto') then
      prov := r.importo is null;
      if r.tipo = 'reso_reparto' then
        -- Fase 4a: rientra al costo unitario con cui era uscita la riga d'origine (valorizzata prima: lo
        -- spostamento viene prima del reso); la parte uscita scoperta vale l'ultimo costo. Senza origine:
        -- l'ultimo costo. Non è un acquisto: l'ultimo costo non cambia
        o := case when r.origine is not null then acc->(r.origine::text) end;
        select rd.quantita_uscita into qo from righe_documento rd where rd.id = r.origine;
        if o is not null and (o->>'e') = 'scarico' and qo > 0 then
          costo := ((o->>'s')::numeric + (o->>'p')::numeric * coalesce(ultimo_costo, costo_noto, 0)) / qo;
          prov := coalesce((o->>'x')::boolean, false);
        else
          costo := coalesce(ultimo_costo, costo_noto, 0);
          prov := false;
        end if;
        val := round(r.q * costo, 2);
      elsif prov then
        costo := coalesce(ultimo_costo, costo_noto, 0);
        val := round(r.q * costo, 2);
      else
        costo := r.importo / r.q;
        ultimo_costo := costo;
        val := r.importo;
      end if;
      v0 := val;
      if v_consumo and v_modo = 'al_carico' and r.tipo <> 'reso_reparto' then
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
        l_f := l_f || (case when r.tipo in ('carico_fattura','carico_ddt') then r.fattura end);
      end if;
      if r.tipo = 'reso_reparto' then
        -- speso negativo del reparto, nel giorno del reso
        acc := acc || jsonb_build_object(r.id::text,
                 jsonb_build_object('s', -v0, 'p', 0, 'e', 'reso_reparto', 'x', prov));
      end if;
    else
      q := r.q;
      sv := 0;
      prov := false;
      -- fase 1 (solo reso con fattura): i lotti di quella fattura, dal più vecchio; fase 2: FIFO/FEFO su tutti
      for fase in 1..2 loop
        continue when fase = 1 and (r.tipo <> 'reso_fornitore' or r.fattura is null);
        loop
          exit when q <= 0;
          best := null;
          n := coalesce(array_length(l_q, 1), 0);
          for i in 1..n loop
            if l_q[i] > 0 and (fase = 2 or l_f[i] = r.fattura) then
              if best is null then
                best := i;
                exit when fase = 1 or not v_fefo;   -- FIFO: il primo lotto con merce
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
      end loop;
      acc := acc || jsonb_build_object(r.id::text, jsonb_build_object(
               's', sv, 'p', q, 'e', case when r.tipo = 'reso_fornitore' then 'reso' else 'scarico' end, 'x', prov,
               'r', case when r.tipo = 'reso_fornitore' then coalesce(r.valore_nota, r.importo) end));
      if q > 0 then
        d_r := d_r || r.id::text;
        d_q := d_q || q;
      end if;
    end if;
  end loop;

  -- scrive le valorizzazioni (solo se cambiate) e toglie quelle non più valide
  select coalesce(array_agg(x), '{}') into v_chiavi from jsonb_object_keys(acc) x;
  foreach k in array v_chiavi loop
    v_imp := (acc->k->>'s')::numeric
             + case when (acc->k->>'p')::numeric > 0
                    then round((acc->k->>'p')::numeric * coalesce(ultimo_costo, costo_noto, 0), 2) else 0 end;
    insert into valorizzazioni as v (id, struttura_id, articolo_id, documento_id, reparto_id, data,
                                     destinazione, effetto, quantita_uscita, importo, provvisorio, perdita, aggiornato_il)
    select rd.id, p_s, p_a, d.id, d.reparto_id, d.data,
           case when acc->k->>'e' = 'consumo_al_carico' then 'materiale_consumo' else rd.destinazione end,
           acc->k->>'e',
           case when acc->k->>'e' = 'reso_reparto' then -rd.quantita_uscita else rd.quantita_uscita end,
           v_imp,
           (acc->k->>'p')::numeric > 0 or coalesce((acc->k->>'x')::boolean, false),
           -- reso senza valore scritto né nota: vale il costo, nessuna perdita
           case when acc->k->>'e' = 'reso' then v_imp - coalesce((acc->k->>'r')::numeric, v_imp) end,
           now()
    from righe_documento rd join documenti d on d.id = rd.documento_id
    where rd.id = k::uuid
    on conflict (id) do update set
      reparto_id = excluded.reparto_id, data = excluded.data, destinazione = excluded.destinazione,
      effetto = excluded.effetto, quantita_uscita = excluded.quantita_uscita,
      importo = excluded.importo, provvisorio = excluded.provvisorio, perdita = excluded.perdita, aggiornato_il = now()
    where (v.reparto_id, v.data, v.destinazione, v.effetto, v.quantita_uscita, v.importo, v.provvisorio, v.perdita)
          is distinct from
          (excluded.reparto_id, excluded.data, excluded.destinazione, excluded.effetto,
           excluded.quantita_uscita, excluded.importo, excluded.provvisorio, excluded.perdita);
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

revoke all on all tables in schema public from anon;
revoke delete, truncate on all tables in schema public from authenticated;
