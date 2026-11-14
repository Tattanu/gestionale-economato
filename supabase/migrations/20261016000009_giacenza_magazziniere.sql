-- =====================================================================
-- Gestionale economato — il magazziniere fa anche la giacenza iniziale
-- (decisione del 16/10/2026: magazziniere il più autonomo possibile, perché
-- l'economo può seguire più strutture; nulla si cancella e tutto resta nel
-- registro, e l'economo lo ritrova nell'elenco «da rivedere»).
-- Il carico manuale resta all'economo.
-- Funzione della migrazione 5 con 'giacenza_iniziale' aggiunto ai tipi del magazziniere.
-- =====================================================================

create or replace function scrivo_documento(s uuid, t text) returns boolean
language sql stable security definer set search_path = public as $$
  select scrivo_struttura(s, array['economo']::ruolo_utente[])
      or (t in ('spostamento','scarico_consumo','carico_fattura','giacenza_iniziale')
          and scrivo_struttura(s, array['magazziniere']::ruolo_utente[]))
$$;
