-- Fase 5c-2 — servizi e piatti del giorno (decisioni del 03/12/2026, docs/piano-fase-5.md punto 4-ter).
-- 1. Servizi: elenco di gruppo modificabile (di base Colazione, Pranzo, Cena). Lo arricchiscono economo, chef e
--    ricevimento; rinomina e disattiva solo l'amministratore (come le categorie dei piatti).
-- 2. Piatti del giorno: per struttura, giorno e servizio, i piatti scelti dal ricettario. Togliere la spunta =
--    attivo false (mai cancellare). Li compilano economo, chef e ricevimento (anche senza il permesso delle ricette).
begin;

create or replace function compilo_menu() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select u.ruolo::text in ('amministratore', 'economo', 'chef', 'ricevimento')
                     from utenti u where u.id = auth.uid() and u.attivo), false)
$$;

create table servizi (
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

create table piatti_del_giorno (
  id uuid primary key default gen_random_uuid(),
  struttura_id uuid not null references strutture(id),
  data date not null,
  servizio_id uuid not null references servizi(id),
  ricetta_id uuid not null references ricette(id),
  ordine int not null default 0,
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now()
);
create index piatti_del_giorno_giorno on piatti_del_giorno (struttura_id, data, servizio_id);

-- la struttura è quella della ricetta
create or replace function piatto_dalla_ricetta() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select r.struttura_id into new.struttura_id from ricette r where r.id = new.ricetta_id;
  if new.struttura_id is null then
    raise exception 'Ricetta inesistente.' using errcode = '23503';
  end if;
  return new;
end $$;
create trigger b_ricetta before insert or update on piatti_del_giorno for each row execute function piatto_dalla_ricetta();
create trigger c_visibile before insert or update on piatti_del_giorno for each row execute function ricetta_visibile();

do $$
declare t text;
begin
  foreach t in array array['servizi', 'piatti_del_giorno'] loop
    execute format('create trigger a_prima before insert or update on %I for each row execute function prima_di_scrivere()', t);
    execute format('create trigger z_registro after insert or update on %I for each row execute function registra_modifica()', t);
    execute format('create trigger no_delete before delete on %I for each row execute function vieta_cancellazione()', t);
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

create policy sv_leggi on servizi for select using (mio_ruolo() is not null);
create policy sv_crea on servizi for insert with check (compilo_menu());
create policy sv_modifica on servizi for update using (mio_ruolo() = 'amministratore') with check (mio_ruolo() = 'amministratore');
create policy pg_leggi on piatti_del_giorno for select using (vedo_cucina(struttura_id));
create policy pg_crea on piatti_del_giorno for insert with check (compilo_menu());
create policy pg_modifica on piatti_del_giorno for update using (compilo_menu() and vedo_cucina(struttura_id)) with check (compilo_menu());

grant select, insert, update on servizi, piatti_del_giorno to authenticated;

do $$
declare ruolo text;
begin
  for ruolo in select rolname from pg_roles
               where rolreplication and rolname not in ('postgres','supabase_admin','supabase_replication_admin')
                 and rolname not like 'pg\_%'
  loop
    execute format('grant select on servizi, piatti_del_giorno to %I', ruolo);
  end loop;
  execute 'alter publication powersync add table servizi, piatti_del_giorno';
end $$;

insert into servizi (nome, ordine) values ('Colazione', 10), ('Pranzo', 20), ('Cena', 30);

commit;
