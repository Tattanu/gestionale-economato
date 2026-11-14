-- =====================================================================
-- Gestionale economato — Fase 3c, correzione del 19/10/2026:
-- il magazziniere aggiunge articoli dalla fattura («Non a listino») solo ai
-- listini delle sue strutture, non a quelli validi per tutte le strutture.
-- L'economo continua ad aggiungerli a ogni listino valido per la sua struttura.
-- Funzione della migrazione 10 con la sola condizione sui listini di tutte le strutture.
-- =====================================================================

create or replace function listino_per_mie_fatture(l uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from listini li
      join utenti_strutture us on us.utente_id = auth.uid() and us.attivo
     where li.id = l and li.attivo
       and scrivo_fatture(us.struttura_id)
       and ((li.tutte_le_strutture and mio_ruolo() in ('amministratore','economo'))
            or exists (select 1 from listini_strutture ls
                        where ls.listino_id = li.id and ls.attivo and ls.struttura_id = us.struttura_id)))
$$;
