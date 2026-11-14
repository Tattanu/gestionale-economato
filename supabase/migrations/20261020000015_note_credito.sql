-- =====================================================================
-- Gestionale economato — Fase 3e: note di credito (decisioni del 20/10/2026).
-- - tipo della nota proposto dal programma e confermato dall'operatore:
--   'prezzo' (abbuono sul costo) o 'merce_resa' (in attesa del DDT di reso, 3f);
-- - abbuoni: quote della nota di prezzo sui lotti (righe di carico) delle
--   fatture collegate. Il valore di un lotto per il FIFO/FEFO è importo −
--   abbuoni attivi; l'importo scritto nel carico non cambia (storico chiaro).
--   Ogni abbuono ricalcola l'articolo: lo speso già calcolato scende (D2);
-- - annullare la nota annulla i suoi abbuoni (niente cancellazioni).
-- ricalcola_articolo è quella della migrazione 14 (confrontata con il
-- database il 20/10/2026) con il valore dei lotti al netto degli abbuoni.
-- =====================================================================

alter table fatture add column tipo_nota text check (tipo_nota in ('prezzo','merce_resa'));
alter table fatture add constraint fatture_tipo_nota_check2 check (tipo_nota is null or tipo_documento = 'TD04');

-- d'ora in poi anche le righe del «carico da fattura» ricordano la loro riga di fattura
-- (le precedenti si ritrovano per articolo nei documenti della fattura)

create table abbuoni (
  id uuid primary key,
  struttura_id uuid not null references strutture(id),
  nota_id uuid not null references fatture(id),          -- la nota di credito
  fattura_id uuid not null references fatture(id),       -- la fattura il cui lotto si riduce
  riga_documento_id uuid not null references righe_documento(id),
  riga_nota_id uuid references righe_fattura(id),        -- riga della nota da cui viene la quota
  importo numeric(14,2) not null check (importo > 0),
  annullato boolean not null default false,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now()
);
create index on abbuoni (riga_documento_id);
create index on abbuoni (nota_id);

-- controlli: nota di credito di prezzo della struttura, lotto di una fattura collegata dello stesso fornitore,
-- abbuoni del lotto mai oltre il suo importo; dopo l'inserimento cambia solo «annullato»
create or replace function controlla_abbuono() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  n record; f record; r record; totale numeric;
begin
  if tg_op = 'UPDATE' then
    new.struttura_id := old.struttura_id;  new.nota_id := old.nota_id;  new.fattura_id := old.fattura_id;
    new.riga_documento_id := old.riga_documento_id;  new.riga_nota_id := old.riga_nota_id;  new.importo := old.importo;
    if old.annullato then new.annullato := true; end if;   -- l'annullo è definitivo
    return new;
  end if;
  select * into n from fatture where id = new.nota_id;
  select * into f from fatture where id = new.fattura_id;
  if n.tipo_documento <> 'TD04' or n.struttura_id <> new.struttura_id then
    raise exception 'L''abbuono deve venire da una nota di credito della struttura' using errcode = '23514';
  end if;
  if f.struttura_id <> new.struttura_id or f.fornitore_id <> n.fornitore_id or f.stato <> 'caricata' then
    raise exception 'La fattura dell''abbuono deve essere caricata, della struttura e dello stesso fornitore' using errcode = '23514';
  end if;
  select rd.importo, d.fattura_id, d.tipo into r
    from righe_documento rd join documenti d on d.id = rd.documento_id
   where rd.id = new.riga_documento_id and not rd.annullata and not d.annullato;
  if not found or r.fattura_id is distinct from new.fattura_id or r.tipo not in ('carico_fattura','carico_ddt') then
    raise exception 'Il lotto dell''abbuono non è della fattura indicata' using errcode = '23514';
  end if;
  select coalesce(sum(importo), 0) into totale from abbuoni where riga_documento_id = new.riga_documento_id and not annullato;
  if totale + new.importo > r.importo then
    raise exception 'Abbuono oltre il valore del lotto (%, già abbuonati %, nuovo %)', r.importo, totale, new.importo using errcode = '23514';
  end if;
  return new;
end $$;

create or replace function dopo_abbuono() returns trigger
language plpgsql security definer set search_path = public as $$
declare a uuid;
begin
  select articolo_id into a from righe_documento where id = new.riga_documento_id;
  perform ricalcola_articolo(new.struttura_id, a);
  return null;
end $$;

-- annullare la nota di credito annulla i suoi abbuoni (e i lotti tornano al valore della fattura)
create or replace function dopo_nota() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.stato = 'annullata' and old.stato <> 'annullata' and new.tipo_documento = 'TD04' then
    update abbuoni set annullato = true, modificato_il = now() where nota_id = new.id and not annullato;
  end if;
  return null;
end $$;

create trigger a_prima before insert or update on abbuoni for each row execute function prima_di_scrivere();
create trigger b_controlla before insert or update on abbuoni for each row execute function controlla_abbuono();
create trigger y_ricalcola after insert or update on abbuoni for each row execute function dopo_abbuono();
create trigger z_registro after insert or update on abbuoni for each row execute function registra_modifica();
create trigger no_delete before delete on abbuoni for each row execute function vieta_cancellazione();
create trigger y_nota after update on fatture for each row execute function dopo_nota();

alter table abbuoni enable row level security;
create policy ab_leggi on abbuoni for select using (vedo_struttura(struttura_id));
create policy ab_crea on abbuoni for insert with check (scrivo_fatture(struttura_id));
create policy ab_modifica on abbuoni for update using (scrivo_fatture(struttura_id)) with check (scrivo_fatture(struttura_id));

revoke all on all tables in schema public from anon;
revoke delete, truncate on all tables in schema public from authenticated;

-- ---------------------------------------------------------------------
-- ricalcola_articolo: valore dei lotti al netto degli abbuoni attivi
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
           rd.scadenza, d.tipo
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
    execute format('grant select on abbuoni to %I', ruolo);
  end loop;
  execute 'alter publication powersync add table abbuoni';
end $$;
