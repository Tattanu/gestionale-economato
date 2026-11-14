-- =====================================================================
-- Gestionale economato — voci nuove dei menu a tendina create al volo
-- (decisione del 16/10/2026):
-- - categorie merceologiche e unità di misura: le creano amministratore,
--   economo e magazziniere, dalla maschera in cui stanno lavorando;
-- - tipi di reparto: amministratore ed economo (i reparti li creava già
--   l'economo della struttura);
-- - le voci valgono subito per tutte le strutture; le modifica (nome,
--   disattivazione) solo l'amministratore;
-- - doppioni bloccati senza contare maiuscole e spazi; unità in maiuscolo.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Categorie: create anche da economo e magazziniere, niente doppioni
-- ---------------------------------------------------------------------
drop policy categorie_crea on categorie;
create policy categorie_crea on categorie for insert
  with check (mio_ruolo() in ('amministratore','economo','magazziniere'));
create unique index categorie_nome_unico on categorie (lower(btrim(nome)));

-- ---------------------------------------------------------------------
-- Unità di misura (prima erano un elenco fisso nel programma).
-- Gli articoli conservano la sigla come testo: una voce disattivata non
-- tocca gli articoli che la usano.
-- ---------------------------------------------------------------------
create table unita_misura (
  id uuid primary key default gen_random_uuid(),
  sigla text not null check (sigla = upper(btrim(sigla)) and length(sigla) between 1 and 12),
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now()
);
create unique index unita_misura_sigla_unica on unita_misura (sigla);

-- ---------------------------------------------------------------------
-- Tipi di reparto (prima elenco fisso). Il reparto conserva il valore
-- come testo; il tipo non entra in nessun calcolo, è un'etichetta.
-- ---------------------------------------------------------------------
create table tipi_reparto (
  id uuid primary key default gen_random_uuid(),
  valore text not null unique,
  etichetta text not null,
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now()
);
create unique index tipi_reparto_etichetta_unica on tipi_reparto (lower(btrim(etichetta)));

alter table reparti drop constraint reparti_tipo_check;

do $$
declare t text;
begin
  foreach t in array array['unita_misura','tipi_reparto'] loop
    execute format('create trigger a_prima before insert or update on %I
                    for each row execute function prima_di_scrivere()', t);
    execute format('create trigger z_registro after insert or update on %I
                    for each row execute function registra_modifica()', t);
    execute format('create trigger no_delete before delete on %I
                    for each row execute function vieta_cancellazione()', t);
  end loop;
end $$;

-- voci di partenza: l'elenco che era nel programma più le unità già usate dagli articoli
insert into unita_misura (sigla)
select distinct sigla from (
  select unnest(array['PZ','KG','G','LT','ML','CF','CT','BT','LAT','FUS','VASC','SACCO','ROT','PAC']) as sigla
  union select upper(btrim(um_acquisto)) from articoli
  union select upper(btrim(um_uscita)) from articoli
) x
where sigla is not null and sigla <> '' and length(sigla) <= 12;

insert into tipi_reparto (valore, etichetta) values
  ('cucina', 'Cucina'), ('pasticceria', 'Pasticceria'), ('sala', 'Sala'), ('mensa', 'Mensa del personale'),
  ('bar', 'Bar'), ('frigobar', 'Frigobar'), ('animazione', 'Animazione'), ('altro', 'Altro');

-- ---------------------------------------------------------------------
-- Sicurezza riga per riga. Nessuna policy di DELETE = vietato.
-- ---------------------------------------------------------------------
alter table unita_misura enable row level security;
create policy um_leggi on unita_misura for select using (mio_ruolo() is not null);
create policy um_crea on unita_misura for insert
  with check (mio_ruolo() in ('amministratore','economo','magazziniere'));
create policy um_modifica on unita_misura for update
  using (mio_ruolo() = 'amministratore') with check (mio_ruolo() = 'amministratore');

alter table tipi_reparto enable row level security;
create policy tr_leggi on tipi_reparto for select using (mio_ruolo() is not null);
create policy tr_crea on tipi_reparto for insert
  with check (mio_ruolo() in ('amministratore','economo'));
create policy tr_modifica on tipi_reparto for update
  using (mio_ruolo() = 'amministratore') with check (mio_ruolo() = 'amministratore');

grant select, insert, update on unita_misura, tipi_reparto to authenticated;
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
    execute format('grant select on unita_misura, tipi_reparto to %I', ruolo);
  end loop;
  execute 'alter publication powersync add table unita_misura, tipi_reparto';
end $$;
