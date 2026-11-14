-- =====================================================================
-- Gestionale economato — scheda articolo modificabile anche dall'economo
-- (richiesta del 19/10/2026: correggere i dati di un articolo da
-- qualsiasi postazione senza perdere tempo). L'anagrafica è di gruppo:
-- ogni modifica resta nel registro con prima, dopo, autore e ora.
-- =====================================================================

drop policy articoli_modifica on articoli;
create policy articoli_modifica on articoli for update
  using (mio_ruolo() in ('amministratore','economo'))
  with check (mio_ruolo() in ('amministratore','economo'));
