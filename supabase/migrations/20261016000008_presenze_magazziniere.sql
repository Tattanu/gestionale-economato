-- =====================================================================
-- Gestionale economato — anche il magazziniere carica le presenze
-- (decisione del 16/10/2026, con la pagina principale guidata): inserimento
-- a mano e import dal gestionale alberghiero, con la relativa associazione
-- delle colonne. Prima lo faceva solo l'economo della struttura.
-- =====================================================================

drop policy pr_crea on presenze;
drop policy pr_modifica on presenze;
create policy pr_crea on presenze for insert
  with check (scrivo_struttura(struttura_id, array['economo','magazziniere']::ruolo_utente[]));
create policy pr_modifica on presenze for update
  using (scrivo_struttura(struttura_id, array['economo','magazziniere']::ruolo_utente[]))
  with check (scrivo_struttura(struttura_id, array['economo','magazziniere']::ruolo_utente[]));

drop policy mi_crea on mappature_import;
drop policy mi_modifica on mappature_import;
create policy mi_crea on mappature_import for insert
  with check (scrivo_struttura(struttura_id, array['economo','magazziniere']::ruolo_utente[]));
create policy mi_modifica on mappature_import for update
  using (scrivo_struttura(struttura_id, array['economo','magazziniere']::ruolo_utente[]))
  with check (scrivo_struttura(struttura_id, array['economo','magazziniere']::ruolo_utente[]));
