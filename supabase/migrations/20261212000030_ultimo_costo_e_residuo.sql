-- =====================================================================
-- Gestionale economato — ultimo costo senza omaggi, residuo mai negativo
-- (correzioni del 12/12/2026).
-- 1. Un omaggio (carico a valore zero) non diventa più l'«ultimo costo
--    noto»: uscite oltre la giacenza, DDT senza prezzo ed eccedenze
--    d'inventario restano valorizzati all'ultimo costo d'acquisto vero.
-- 2. Un'uscita non vale mai più del valore rimasto nel lotto: con costi
--    unitari sotto il centesimo l'ultimo scarico poteva diventare negativo.
-- ricalcola_articolo è quella della migrazione 29 (confrontata con il
-- database), con le sole modifiche per questo. Alla fine si ricalcolano
-- tutti gli articoli con movimenti.
-- =====================================================================

begin;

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
  -- Fase 4b, inventario: quantità contata, teorica, differenza da rettificare, inventari già applicati
  inv boolean; qc numeric; teo numeric; rq numeric;
  inv_fatti text[] := '{}';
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
   where rd.struttura_id = p_s and rd.articolo_id = p_a and rd.quantita_uscita > 0
     -- gli omaggi (valore zero) non sono un costo d'acquisto
     and rd.importo - coalesce((select sum(ab.importo) from abbuoni ab where ab.riga_documento_id = rd.id and not ab.annullato), 0) > 0
     and not rd.annullata and not d.annullato
     and d.tipo in ('giacenza_iniziale','carico_manuale','carico_fattura','carico_ddt')
   order by d.data desc, d.creato_il desc, rd.creato_il desc limit 1;

  for r in
    select rd.id, rd.quantita_uscita as q,
           rd.importo - coalesce((select sum(ab.importo) from abbuoni ab where ab.riga_documento_id = rd.id and not ab.annullato), 0) as importo,
           rd.scadenza, d.tipo, d.fattura_id as fattura, rd.valore_nota, rd.riga_origine_id as origine, d.id as doc
    from righe_documento rd join documenti d on d.id = rd.documento_id
    where rd.struttura_id = p_s and rd.articolo_id = p_a
      and not rd.annullata and not d.annullato
      and (rd.quantita_uscita > 0 or d.tipo = 'inventario')
      and (d.tipo <> 'inventario' or d.stato = 'chiuso')
      and d.tipo <> 'inventario_reparto'   -- Fase 4c: l'inventario di reparto non tocca il centrale
    -- nel giorno di uno o più inventari chiusi: i movimenti registrati prima del primo, il primo inventario, i movimenti
    -- registrati fino al secondo, il secondo, e così via (fascia = 2 × inventari chiusi prima, +1 per l'inventario)
    order by d.data,
             2 * (select count(distinct di.id) from documenti di join righe_documento ri on ri.documento_id = di.id
                   where di.struttura_id = p_s and di.tipo = 'inventario' and di.stato = 'chiuso'
                     and not di.annullato and not ri.annullata and ri.articolo_id = p_a and di.data = d.data
                     and di.id <> d.id
                     and di.ora_riferimento < coalesce(d.ora_riferimento, d.creato_il))
               + case when d.tipo = 'inventario' then 1 else 0 end,
             (d.tipo in ('giacenza_iniziale','carico_manuale','carico_fattura','carico_ddt')) desc,
             coalesce(d.ora_riferimento, d.creato_il), rd.creato_il, rd.id
  loop
    inv := r.tipo = 'inventario';
    rq := r.q;
    if inv then
      -- Fase 4b: la giacenza teorica a quest'ora diventa la contata (somma delle righe dell'articolo nel documento).
      -- Ammanco: esce in FIFO/FEFO sulle perdite; eccedenza: entra all'ultimo costo e riduce le perdite
      continue when r.doc::text = any(inv_fatti) or (v_consumo and v_modo = 'al_carico');
      inv_fatti := inv_fatti || r.doc::text;
      select coalesce(sum(x.quantita_uscita), 0) into qc from righe_documento x
       where x.documento_id = r.doc and x.articolo_id = p_a and not x.annullata;
      teo := coalesce((select sum(x) from unnest(l_q) x), 0) - coalesce((select sum(x) from unnest(d_q) x), 0);
      rq := abs(qc - teo);
      if rq = 0 then
        acc := acc || jsonb_build_object(r.id::text, jsonb_build_object('s', 0, 'p', 0, 'e', 'rettifica', 'x', false, 'q', 0));
        continue;
      end if;
    end if;
    if r.tipo in ('giacenza_iniziale','carico_manuale','carico_fattura','carico_ddt','reso_reparto') or (inv and qc > teo) then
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
      elsif inv then
        -- eccedenza: non è un acquisto, entra all'ultimo costo senza cambiarlo
        costo := coalesce(ultimo_costo, costo_noto, 0);
        prov := false;
        val := round(rq * costo, 2);
      elsif prov then
        costo := coalesce(ultimo_costo, costo_noto, 0);
        val := round(r.q * costo, 2);
      else
        costo := r.importo / r.q;
        if costo > 0 then ultimo_costo := costo; end if;   -- un omaggio non cambia l'ultimo costo
        val := r.importo;
      end if;
      v0 := val;
      if v_consumo and v_modo = 'al_carico' and r.tipo <> 'reso_reparto' then
        acc := acc || jsonb_build_object(r.id::text,
                 jsonb_build_object('s', val, 'p', 0, 'e', 'consumo_al_carico', 'x', prov));
        continue;
      end if;
      q := rq;
      -- prima si saldano gli scarichi rimasti scoperti
      n := coalesce(array_length(d_r, 1), 0);
      i := 1;
      while i <= n and q > 0 loop
        if d_q[i] > 0 then
          take := least(d_q[i], q);
          if take = q then sv := val; else sv := least(round(take * costo, 2), val); end if;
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
      elsif inv then
        -- eccedenza: perdita negativa, quantità di rettifica negativa (entra)
        acc := acc || jsonb_build_object(r.id::text,
                 jsonb_build_object('s', -v0, 'p', 0, 'e', 'rettifica', 'x', prov, 'q', -rq));
      end if;
    else
      q := rq;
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
          if take = l_q[best] then val := l_v[best]; else val := least(round(take * l_c[best], 2), l_v[best]); end if;
          l_q[best] := l_q[best] - take;
          l_v[best] := l_v[best] - val;
          prov := prov or l_p[best];
          sv := sv + val;
          q := q - take;
        end loop;
      end loop;
      acc := acc || jsonb_build_object(r.id::text, jsonb_build_object(
               's', sv, 'p', q, 'e', case when r.tipo = 'reso_fornitore' then 'reso' when inv then 'rettifica' else 'scarico' end, 'x', prov,
               'r', case when r.tipo = 'reso_fornitore' then coalesce(r.valore_nota, r.importo) end,
               'q', case when inv then rq end));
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
           case acc->k->>'e' when 'consumo_al_carico' then 'materiale_consumo' when 'rettifica' then 'perdite' else rd.destinazione end,
           acc->k->>'e',
           case acc->k->>'e' when 'reso_reparto' then -rd.quantita_uscita when 'rettifica' then (acc->k->>'q')::numeric
                else rd.quantita_uscita end,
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

select count(ricalcola_articolo(x.struttura_id, x.articolo_id)::text) as articoli_ricalcolati
  from (select distinct struttura_id, articolo_id from righe_documento order by 1, 2) x;

commit;
