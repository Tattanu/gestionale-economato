-- Fase 5b-2 — ricettario comune e import (decisioni del 03/12/2026).
-- 1. Il ricettario comune raccoglie le ricette di tutte le strutture e di tutti gli anni. Lo vedono amministratore,
--    direzione, controllori, economi, chef e il ricevimento con il permesso «Può scrivere le ricette». Mai i costi:
--    ricette, righe e marche in casa non hanno importi.
-- 2. Per la sincronizzazione (Sync Streams filtra solo su colonne delle righe, come per i costi):
--    - utenti.ambito_ricette = 'ricette' per chi vede il comune, null per gli altri;
--    - ricettari, ricette, righe, marche in casa e strutture hanno ambito_ricette = 'ricette' (sempre).
-- 3. La scrittura resta limitata alle proprie strutture (policy della 5b-1 e trigger ricetta_visibile).
-- L'import è una copia fatta dal dispositivo (ricetta con origine_id = ricetta di partenza): nessuna funzione nuova.

alter table utenti add column ambito_ricette text;
alter table ricettari add column ambito_ricette text not null default 'ricette';
alter table ricette add column ambito_ricette text not null default 'ricette';
alter table righe_ricetta add column ambito_ricette text not null default 'ricette';
alter table marche_in_casa add column ambito_ricette text not null default 'ricette';
alter table strutture add column ambito_ricette text not null default 'ricette';

create or replace function vedo_comune() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select u.ruolo::text in ('amministratore', 'direzione', 'controllore', 'economo', 'chef')
                          or (u.ruolo::text = 'ricevimento' and u.scrive_ricette)
                     from utenti u where u.id = auth.uid() and u.attivo), false)
$$;
grant execute on function vedo_comune() to authenticated;

-- stessa regola di vedo_comune(), calcolata sulla riga dell'utente (ruolo o permesso cambiati)
create or replace function regole_utente() returns trigger
language plpgsql as $$
begin
  if new.ruolo in ('amministratore', 'direzione') then
    new.tutte_le_strutture := true;
  elsif new.ruolo in ('economo', 'magazziniere') or ruolo_senza_costi(new.ruolo::text) then
    new.tutte_le_strutture := false;
  end if;
  -- Fase 5a: chef e ricevimento non ricevono i dati di costo
  new.ambito_costi := case when ruolo_senza_costi(new.ruolo::text) then null else 'costi' end;
  -- Fase 5b-2: il permesso di scrivere le ricette vale solo per il ricevimento
  if new.ruolo::text <> 'ricevimento' then
    new.scrive_ricette := false;
  end if;
  new.ambito_ricette := case
    when new.ruolo::text in ('amministratore', 'direzione', 'controllore', 'economo', 'chef') then 'ricette'
    when new.ruolo::text = 'ricevimento' and new.scrive_ricette then 'ricette'
  end;
  return new;
end $$;

update utenti set ambito_ricette = case
  when ruolo::text in ('amministratore', 'direzione', 'controllore', 'economo', 'chef') then 'ricette'
  when ruolo::text = 'ricevimento' and scrive_ricette then 'ricette'
end;

-- lettura del comune (si somma alle policy della propria struttura)
create policy rc_comune on ricettari for select using (vedo_comune());
create policy ri_comune on ricette for select using (vedo_comune());
create policy rr_comune on righe_ricetta for select using (vedo_comune());
create policy mc_comune on marche_in_casa for select using (vedo_comune());
