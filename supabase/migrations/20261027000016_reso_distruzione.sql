-- =====================================================================
-- Gestionale economato — Fase 3f: DDT di reso al fornitore e distruzione
-- motivata (decisioni del 15/10 e del 27/10/2026).
-- - due documenti nuovi che scaricano il magazzino centrale e non sono
--   consumo dei reparti; li fanno economo e magazziniere;
-- - reso: fornitore obbligatorio, fattura d'acquisto facoltativa. Escono
--   prima i lotti di quella fattura (al loro costo), poi gli altri in
--   FIFO/FEFO. Valore del reso (righe_documento.importo) facoltativo e
--   modificabile; la nota di credito per merce resa si abbina al reso
--   (documenti.nota_id) e il suo valore (righe_documento.valore_nota)
--   prende il posto di quello scritto. Differenza tra costo della merce
--   uscita e valore riconosciuto = perdita (valorizzazioni.perdita, anche
--   negativa se il fornitore riconosce di più);
-- - dati di trasporto del DDT di reso tutti facoltativi;
-- - distruzione: destinazione proposta «perdite» (modificabile), motivo da
--   un elenco con voci create al volo (motivi_distruzione), nota libera;
-- - nuovo tipo di budget «Perdite e distruzioni» e regola della stagione
--   (stagioni.regola_perdite): 'budget' = come frigobar (importo × presenze
--   totali, fuori dal costo pasto) oppure 'costo_pasto' = senza budget,
--   dentro lo speso del costo pasto in parti uguali (lo divide il report).
-- ricalcola_articolo, prepara_riga, controlla_fattura_documento,
-- scrivo_documento, dopo_documento e dopo_nota sono quelle delle migrazioni
-- 2, 14 e 15 (confrontate con il database il 27/10/2026) con le sole
-- modifiche per reso e distruzione.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Motivi della distruzione (voci create al volo, come le unità di misura)
-- ---------------------------------------------------------------------
create table motivi_distruzione (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (btrim(nome) <> ''),
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now()
);
create unique index motivi_distruzione_nome_unico on motivi_distruzione (lower(btrim(nome)));

create trigger a_prima before insert or update on motivi_distruzione for each row execute function prima_di_scrivere();
create trigger z_registro after insert or update on motivi_distruzione for each row execute function registra_modifica();
create trigger no_delete before delete on motivi_distruzione for each row execute function vieta_cancellazione();

insert into motivi_distruzione (nome) values
  ('Scaduto'), ('Avariato o deteriorato'), ('Rotto o danneggiato'), ('Richiamo del produttore'), ('Contaminato');

alter table motivi_distruzione enable row level security;
create policy md_leggi on motivi_distruzione for select using (mio_ruolo() is not null);
create policy md_crea on motivi_distruzione for insert
  with check (mio_ruolo() in ('amministratore','economo','magazziniere'));
create policy md_modifica on motivi_distruzione for update
  using (mio_ruolo() = 'amministratore') with check (mio_ruolo() = 'amministratore');
grant select, insert, update on motivi_distruzione to authenticated;

-- ---------------------------------------------------------------------
-- Documenti: reso al fornitore e distruzione
-- ---------------------------------------------------------------------
alter table documenti drop constraint documenti_tipo_check;
alter table documenti add constraint documenti_tipo_check
  check (tipo in ('giacenza_iniziale','carico_manuale','carico_fattura','carico_ddt','spostamento','scarico_consumo',
                  'reso_fornitore','distruzione'));

alter table documenti add column nota_id uuid references fatture(id);          -- reso: nota di credito abbinata
alter table documenti add column motivo_id uuid references motivi_distruzione(id); -- distruzione
-- dati di trasporto del DDT di reso (tutti facoltativi)
alter table documenti add column indirizzo_destinatario text;
alter table documenti add column causale_trasporto text;
alter table documenti add column trasportatore text;
alter table documenti add column ritiro_il timestamptz;
alter table documenti add column colli int check (colli is null or colli >= 0);
alter table documenti add column peso text;
alter table documenti add column aspetto_beni text;
alter table documenti add column porto text;

alter table documenti drop constraint documenti_fattura_check;
alter table documenti add constraint documenti_fattura_check check (
  (tipo <> 'carico_fattura' or fattura_id is not null)
  and (fattura_id is null or tipo in ('carico_fattura','carico_ddt','reso_fornitore')));
alter table documenti add constraint documenti_reso_check check (
  (tipo <> 'reso_fornitore' or fornitore_id is not null)
  and (nota_id is null or tipo = 'reso_fornitore'));
alter table documenti add constraint documenti_motivo_check check (motivo_id is null or tipo = 'distruzione');
-- una nota di credito chiude un solo reso
create unique index documenti_nota_unica on documenti (nota_id) where nota_id is not null and not annullato;
create index on documenti (fornitore_id) where tipo = 'reso_fornitore';

-- fattura e nota del reso: della struttura e dello stesso fornitore; la fattura del reso è d'acquisto,
-- la nota è una nota di credito. Il reso si corregge sempre (anche fattura e nota)
create or replace function controlla_fattura_documento() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if not (old.tipo = 'carico_ddt' and old.fattura_id is null) and old.tipo <> 'reso_fornitore' then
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
  if new.tipo in ('carico_ddt','reso_fornitore') and new.fattura_id is not null and not exists (
       select 1 from fatture f where f.id = new.fattura_id and f.fornitore_id = new.fornitore_id) then
    raise exception 'La fattura collegata è di un altro fornitore' using errcode = '23514';
  end if;
  if new.tipo = 'reso_fornitore' and new.fattura_id is not null and exists (
       select 1 from fatture f where f.id = new.fattura_id and f.tipo_documento = 'TD04') then
    raise exception 'Il reso si collega alla fattura d''acquisto, non a una nota di credito' using errcode = '23514';
  end if;
  if new.nota_id is not null and not exists (
       select 1 from fatture f where f.id = new.nota_id and f.tipo_documento = 'TD04'
          and f.struttura_id = new.struttura_id and f.fornitore_id = new.fornitore_id) then
    raise exception 'La nota di credito del reso deve essere dello stesso fornitore e della struttura' using errcode = '23514';
  end if;
  return new;
end $$;

-- economo: tutti i tipi; magazziniere: anche reso e distruzione (27/10/2026)
create or replace function scrivo_documento(s uuid, t text) returns boolean
language sql stable security definer set search_path = public as $$
  select scrivo_struttura(s, array['economo']::ruolo_utente[])
      or (t in ('spostamento','scarico_consumo','carico_fattura','giacenza_iniziale','carico_ddt','reso_fornitore','distruzione')
          and scrivo_struttura(s, array['magazziniere']::ruolo_utente[]))
$$;

-- la fattura del reso cambia i lotti che escono: si ricalcola anche quando cambia
create or replace function dopo_documento() returns trigger
language plpgsql security definer set search_path = public as $$
declare a uuid;
begin
  if (old.data, old.annullato, old.reparto_id, old.fattura_id) is distinct from (new.data, new.annullato, new.reparto_id, new.fattura_id) then
    for a in select distinct articolo_id from righe_documento where documento_id = new.id loop
      perform ricalcola_articolo(new.struttura_id, a);
    end loop;
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------------
-- Righe: valore riconosciuto dalla nota di credito (reso)
-- ---------------------------------------------------------------------
alter table righe_documento add column valore_nota numeric(14,2) check (valore_nota is null or valore_nota >= 0);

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

-- ---------------------------------------------------------------------
-- Annullare una nota di credito per merce resa libera il reso
-- ---------------------------------------------------------------------
create or replace function dopo_nota() returns trigger
language plpgsql security definer set search_path = public as $$
declare d uuid;
begin
  if new.stato = 'annullata' and old.stato <> 'annullata' and new.tipo_documento = 'TD04' then
    update abbuoni set annullato = true, modificato_il = now() where nota_id = new.id and not annullato;
    for d in select id from documenti where nota_id = new.id loop
      update righe_documento set valore_nota = null, modificato_il = now() where documento_id = d and valore_nota is not null;
      update documenti set nota_id = null, modificato_il = now() where id = d;
    end loop;
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------------
-- Budget «Perdite e distruzioni» e regola della stagione
-- ---------------------------------------------------------------------
insert into tipi_budget (codice, nome, base, nel_costo_pasto, ordine)
values ('perdite', 'Perdite e distruzioni', 'totali', false, 75)
on conflict (codice) do nothing;

alter table stagioni add column regola_perdite text not null default 'budget'
  check (regola_perdite in ('budget','costo_pasto'));

-- ---------------------------------------------------------------------
-- Valorizzazioni: il reso esce al costo dei lotti; la perdita è a parte
-- ---------------------------------------------------------------------
alter table valorizzazioni drop constraint valorizzazioni_effetto_check;
alter table valorizzazioni add constraint valorizzazioni_effetto_check
  check (effetto in ('scarico','consumo_al_carico','reso'));
alter table valorizzazioni add column perdita numeric(14,2);

-- ---------------------------------------------------------------------
-- ricalcola_articolo: il reso prende prima i lotti della sua fattura;
-- perdita = costo uscito − valore riconosciuto (nota, o valore scritto)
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
           rd.scadenza, d.tipo, d.fattura_id as fattura, rd.valore_nota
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
        l_f := l_f || (case when r.tipo in ('carico_fattura','carico_ddt') then r.fattura end);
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
           rd.quantita_uscita,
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
    execute format('grant select on motivi_distruzione to %I', ruolo);
  end loop;
  execute 'alter publication powersync add table motivi_distruzione';
end $$;
