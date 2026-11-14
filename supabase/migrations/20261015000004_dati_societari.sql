-- =====================================================================
-- Gestionale economato — dati societari per struttura (intestazione della
-- stampa dei documenti, decisione del 15/10/2026). Ogni struttura ha i
-- suoi: le strutture possono appartenere a società diverse del gruppo.
-- Li scrivono amministratore ed economo della struttura (RLS esistente).
-- =====================================================================

alter table strutture
  add column societa_ragione_sociale text,
  add column societa_sede text,                 -- indirizzo della sede legale, su una riga
  add column societa_partita_iva text check (societa_partita_iva ~ '^[0-9]{11}$'),
  add column societa_codice_fiscale text check (societa_codice_fiscale ~ '^[A-Z0-9]{11,16}$'),
  add column telefono text,
  add column email text,
  add column pec text,
  add column codice_sdi text check (codice_sdi ~ '^[A-Z0-9]{7}$'),
  add column indirizzo text;                    -- indirizzo della struttura (luogo di consegna e partenza della merce)
