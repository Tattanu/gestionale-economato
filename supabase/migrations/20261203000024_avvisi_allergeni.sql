-- Fase 5b-3 — allergeni dei piatti calcolati sul server e avvisi di cambio (decisioni del 03/12/2026).
-- 1. Il server ricalcola gli allergeni dei piatti dei ricettari aperti ogni volta che cambia qualcosa che li riguarda:
--    marca entrata o finita in magazzino, nuovo carico, scheda allergeni di un prodotto, prodotti di un ingrediente,
--    righe o allergeni aggiunti della ricetta, semilavorati. Stessa regola del dispositivo (calcoli/ricette.ts):
--    marche in magazzino; se nessuna, quella dell'ultimo carico; se mai caricata, tutte; solo schede verificate.
-- 2. Se l'elenco degli allergeni cambia (in più o in meno) nasce un avviso in avvisi_allergeni, con cosa è cambiato e
--    perché. Ognuno lo segna come visto per conto suo (preferenza dell'utente sul dispositivo).
--    I cambi ravvicinati (entro 10 minuti) sulla stessa ricetta aggiornano lo stesso avviso; se alla fine non cambia
--    nulla l'avviso si annulla. Nei primi 10 minuti di vita di una ricetta (si sta scrivendo) nessun avviso: conta l'ora
--    del server del primo calcolo (allergeni_piatti.creato_il), non quella del dispositivo (ricette scritte senza rete).
-- 3. ricettari.rimanda_chiusura_al: «Tienilo aperto» alla domanda di fine stagione (la domanda torna dopo 30 giorni).

alter table ricettari add column rimanda_chiusura_al date;

create index if not exists righe_ricetta_ingrediente on righe_ricetta (ingrediente_id) where attivo;
create index if not exists righe_ricetta_semilavorato on righe_ricetta (semilavorato_id) where attivo;

-- ---------------------------------------------------------------------------------------------------------------
-- Stato calcolato (solo server) e avvisi
-- ---------------------------------------------------------------------------------------------------------------
create table allergeni_piatti (
  id uuid primary key references ricette(id),
  struttura_id uuid not null references strutture(id),
  allergeni text not null default '',
  creato_il timestamptz not null default now(),
  aggiornato_il timestamptz not null default now()
);

create table avvisi_allergeni (
  id uuid primary key default gen_random_uuid(),
  ricetta_id uuid not null references ricette(id),
  struttura_id uuid not null references strutture(id),
  prima text not null,
  dopo text not null,
  aggiunti text not null default '',
  tolti text not null default '',
  motivo text not null,
  annullato boolean not null default false,
  creato_il timestamptz not null default now(),
  modificato_il timestamptz not null default now()
);
create index avvisi_allergeni_ricetta on avvisi_allergeni (ricetta_id, creato_il);

create trigger no_delete before delete on allergeni_piatti for each row execute function vieta_cancellazione();
create trigger no_delete before delete on avvisi_allergeni for each row execute function vieta_cancellazione();
alter table allergeni_piatti enable row level security;
alter table avvisi_allergeni enable row level security;
create policy aa_leggi on avvisi_allergeni for select using (vedo_cucina(struttura_id));
grant select on avvisi_allergeni to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Calcolo
-- ---------------------------------------------------------------------------------------------------------------
create or replace function allergeni_ingrediente_srv(p_ing uuid, p_str uuid) returns text[]
language sql stable security definer set search_path = public as $$
  with m as (
    select a.allergeni, a.allergeni_verificati_il is not null as verificato,
           coalesce(mc.in_casa, false) as in_casa, mc.ultimo_carico_il
      from ingredienti_articoli ia join articoli a on a.id = ia.articolo_id
      left join marche_in_casa mc on mc.articolo_id = a.id and mc.struttura_id = p_str
     where ia.ingrediente_id = p_ing and ia.attivo
  ), scelte as (
    select * from m where in_casa
    union all
    select * from m where not exists (select 1 from m where in_casa)
                      and ultimo_carico_il = (select max(ultimo_carico_il) from m)
    union all
    select * from m where not exists (select 1 from m where in_casa)
                      and not exists (select 1 from m where ultimo_carico_il is not null)
  )
  select coalesce(array_agg(distinct btrim(x)) filter (where btrim(x) <> ''), '{}')
    from scelte cross join lateral unnest(string_to_array(coalesce(scelte.allergeni, ''), ',')) x
   where scelte.verificato
$$;

create or replace function allergeni_ricetta_srv(p_ric uuid, p_giro uuid[] default '{}') returns text[]
language plpgsql stable security definer set search_path = public as $$
declare
  v text[] := '{}';
  v_str uuid;
  v_agg text;
  x record;
begin
  if p_ric = any(p_giro) then return v; end if;
  select struttura_id, allergeni_aggiunti into v_str, v_agg from ricette where id = p_ric;
  for x in select ingrediente_id, semilavorato_id from righe_ricetta where ricetta_id = p_ric and attivo loop
    if x.ingrediente_id is not null then
      v := v || allergeni_ingrediente_srv(x.ingrediente_id, v_str);
    elsif x.semilavorato_id is not null then
      v := v || allergeni_ricetta_srv(x.semilavorato_id, p_giro || p_ric);
    end if;
  end loop;
  v := v || coalesce(string_to_array(nullif(v_agg, ''), ','), '{}');
  return array(select distinct btrim(y) from unnest(v) y where btrim(y) <> '' order by 1);
end $$;

create or replace function differenza(a text, b text) returns text
language sql immutable as $$
  select coalesce(string_agg(x, ',' order by x), '')
    from (select unnest(string_to_array(nullif(a, ''), ',')) except select unnest(string_to_array(nullif(b, ''), ','))) d(x)
$$;

-- Ricalcola le ricette indicate e quelle che le usano come semilavorato (a qualsiasi livello).
create or replace function ricalcola_allergeni(p_ricette uuid[], p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare
  r record;
  v_dopo text;
  v_prima text;
  v_nato timestamptz;
  v_avv record;
begin
  for r in
    with recursive coinvolte(id) as (
      select unnest(p_ricette)
      union
      select rr.ricetta_id from righe_ricetta rr join coinvolte c on rr.semilavorato_id = c.id where rr.attivo
    )
    select ri.id, ri.struttura_id
      from coinvolte c join ricette ri on ri.id = c.id join ricettari rc on rc.id = ri.ricettario_id
     where ri.attivo and rc.stato = 'aperto'
  loop
    v_dopo := array_to_string(allergeni_ricetta_srv(r.id), ',');
    select allergeni, creato_il into v_prima, v_nato from allergeni_piatti where id = r.id;
    if v_prima is null then
      insert into allergeni_piatti (id, struttura_id, allergeni) values (r.id, r.struttura_id, v_dopo);
      continue;
    end if;
    if v_prima = v_dopo then continue; end if;
    update allergeni_piatti set allergeni = v_dopo, aggiornato_il = now() where id = r.id;
    -- ricetta appena nata: la si sta ancora scrivendo
    if v_nato > now() - interval '10 minutes' then continue; end if;
    -- cambi ravvicinati: si aggiorna l'avviso recente invece di crearne un altro
    select * into v_avv from avvisi_allergeni
     where ricetta_id = r.id and creato_il > now() - interval '10 minutes'
     order by creato_il desc limit 1;
    if found then
      update avvisi_allergeni set
        dopo = v_dopo,
        aggiunti = differenza(v_dopo, v_avv.prima),
        tolti = differenza(v_avv.prima, v_dopo),
        motivo = case when position(p_motivo in v_avv.motivo) > 0 then v_avv.motivo else v_avv.motivo || '; ' || p_motivo end,
        annullato = (v_avv.prima = v_dopo),
        modificato_il = now()
       where id = v_avv.id;
    else
      insert into avvisi_allergeni (ricetta_id, struttura_id, prima, dopo, aggiunti, tolti, motivo)
      values (r.id, r.struttura_id, v_prima, v_dopo, differenza(v_dopo, v_prima), differenza(v_prima, v_dopo), p_motivo);
    end if;
  end loop;
end $$;

-- ricette di una struttura (o di tutte, p_str null) che usano un prodotto
create or replace function ricette_col_prodotto(p_art uuid, p_str uuid) returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct rr.ricetta_id), '{}')
    from righe_ricetta rr join ingredienti_articoli ia on ia.ingrediente_id = rr.ingrediente_id and ia.attivo
   where rr.attivo and ia.articolo_id = p_art and (p_str is null or rr.struttura_id = p_str)
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- Quando ricalcolare
-- ---------------------------------------------------------------------------------------------------------------
create or replace function allergeni_da_ricetta() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'righe_ricetta' then
    perform ricalcola_allergeni(array[new.ricetta_id], 'ricetta cambiata');
  else
    perform ricalcola_allergeni(array[new.id], 'ricetta cambiata');
  end if;
  return null;
end $$;
create trigger z_allergeni after insert or update of ingrediente_id, semilavorato_id, attivo on righe_ricetta
  for each row execute function allergeni_da_ricetta();
create trigger z_allergeni after insert or update of allergeni_aggiunti, attivo on ricette
  for each row execute function allergeni_da_ricetta();

create or replace function allergeni_da_magazzino() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_nome text;
begin
  select descrizione into v_nome from articoli where id = new.articolo_id;
  perform ricalcola_allergeni(ricette_col_prodotto(new.articolo_id, new.struttura_id),
    case when new.in_casa and (tg_op = 'INSERT' or not old.in_casa) then 'in magazzino: ' || v_nome
         when not new.in_casa and tg_op = 'UPDATE' and old.in_casa then 'finito in magazzino: ' || v_nome
         else 'nuovo carico: ' || v_nome end);
  return null;
end $$;
create trigger z_allergeni after insert or update of in_casa, ultimo_carico_il on marche_in_casa
  for each row execute function allergeni_da_magazzino();

create or replace function allergeni_da_prodotto() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform ricalcola_allergeni(ricette_col_prodotto(new.id, null), 'scheda allergeni cambiata: ' || new.descrizione);
  return null;
end $$;
create trigger z_allergeni after update of allergeni, allergeni_verificati_il on articoli
  for each row when (old.allergeni is distinct from new.allergeni
                     or (old.allergeni_verificati_il is null) <> (new.allergeni_verificati_il is null))
  execute function allergeni_da_prodotto();

create or replace function allergeni_da_ingrediente() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform ricalcola_allergeni(
    (select coalesce(array_agg(distinct ricetta_id), '{}') from righe_ricetta where ingrediente_id = new.ingrediente_id and attivo),
    'prodotti cambiati: ' || (select nome from ingredienti where id = new.ingrediente_id));
  return null;
end $$;
create trigger z_allergeni after insert or update of articolo_id, attivo on ingredienti_articoli
  for each row execute function allergeni_da_ingrediente();

-- ricettario riaperto: si confronta con com'era alla chiusura
create or replace function allergeni_da_ricettario() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform ricalcola_allergeni((select coalesce(array_agg(id), '{}') from ricette where ricettario_id = new.id), 'ricettario riaperto');
  return null;
end $$;
create trigger z_allergeni after update of stato on ricettari
  for each row when (new.stato = 'aperto' and old.stato = 'chiuso') execute function allergeni_da_ricettario();

-- ---------------------------------------------------------------------------------------------------------------
-- Sincronizzazione e stato iniziale
-- ---------------------------------------------------------------------------------------------------------------
do $$
declare ruolo text;
begin
  for ruolo in select rolname from pg_roles
               where rolreplication and rolname not in ('postgres','supabase_admin','supabase_replication_admin')
                 and rolname not like 'pg\_%'
  loop
    execute format('grant select on avvisi_allergeni to %I', ruolo);
  end loop;
  execute 'alter publication powersync add table avvisi_allergeni';
end $$;

insert into allergeni_piatti (id, struttura_id, allergeni, creato_il)
select ri.id, ri.struttura_id, array_to_string(allergeni_ricetta_srv(ri.id), ','), now() - interval '1 hour'
  from ricette ri join ricettari rc on rc.id = ri.ricettario_id
 where ri.attivo and rc.stato = 'aperto';
