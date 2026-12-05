-- Fase 5d — cartellini stampati del buffet (decisioni del 05/12/2026, docs/piano-fase-5.md punto 4-quater).
-- 1. Modelli di cartellino: uguali per tutto il gruppo, li crea e li modifica solo l'amministratore. Le impostazioni
--    (misura, lati, logo, colori, carattere, lingue, allergeni, segni di taglio) stanno in un testo JSON letto dall'app.
-- 2. Impostazioni di gruppo: una riga per voce con un id fisso deciso dall'app (es. il logo dei cartellini), così due
--    invii della stessa voce non creano doppioni. Le scrive solo l'amministratore.
-- Lettura per tutti gli utenti attivi (chi stampa i cartellini deve avere modelli e logo anche senza rete).
begin;

create table modelli_cartellino (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (btrim(nome) <> ''),
  impostazioni text not null default '{}',
  ordine int not null default 100,
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now()
);

create table impostazioni_gruppo (
  id uuid primary key default gen_random_uuid(),
  chiave text not null unique check (btrim(chiave) <> ''),
  -- il logo è un'immagine ridotta sul dispositivo (data URL): limite di sicurezza
  valore text check (valore is null or length(valore) <= 1500000),
  attivo boolean not null default true,
  creato_il timestamptz not null default now(),
  creato_da uuid,
  modificato_il timestamptz not null default now(),
  modificato_da uuid,
  ricevuto_il timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['modelli_cartellino', 'impostazioni_gruppo'] loop
    execute format('create trigger a_prima before insert or update on %I for each row execute function prima_di_scrivere()', t);
    execute format('create trigger z_registro after insert or update on %I for each row execute function registra_modifica()', t);
    execute format('create trigger no_delete before delete on %I for each row execute function vieta_cancellazione()', t);
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

create policy mc_leggi on modelli_cartellino for select using (mio_ruolo() is not null);
create policy mc_crea on modelli_cartellino for insert with check (mio_ruolo() = 'amministratore');
create policy mc_modifica on modelli_cartellino for update using (mio_ruolo() = 'amministratore') with check (mio_ruolo() = 'amministratore');
create policy ig_leggi on impostazioni_gruppo for select using (mio_ruolo() is not null);
create policy ig_crea on impostazioni_gruppo for insert with check (mio_ruolo() = 'amministratore');
create policy ig_modifica on impostazioni_gruppo for update using (mio_ruolo() = 'amministratore') with check (mio_ruolo() = 'amministratore');

grant select, insert, update on modelli_cartellino, impostazioni_gruppo to authenticated;

do $$
declare ruolo text;
begin
  for ruolo in select rolname from pg_roles
               where rolreplication and rolname not in ('postgres','supabase_admin','supabase_replication_admin')
                 and rolname not like 'pg\_%'
  loop
    execute format('grant select on modelli_cartellino, impostazioni_gruppo to %I', ruolo);
  end loop;
  execute 'alter publication powersync add table modelli_cartellino, impostazioni_gruppo';
end $$;

commit;
