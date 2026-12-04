-- Fase 5c-3 — esportazione per i cartellini elettronici (decisioni del 03/12/2026, docs/piano-fase-5.md punto 4-ter).
-- Codice fisso del piatto: lo mette il server alla creazione della ricetta e non cambia più. Una ricetta importata
-- (origine_id) prende il codice della ricetta di partenza: così il sistema dei cartellini riconosce lo stesso piatto
-- negli anni e nelle strutture e lo aggiorna invece di crearne uno nuovo. Codice nuovo = «P» + 8 caratteri dell'id.
begin;

alter table ricette add column codice text;

create or replace function codice_piatto() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.codice := coalesce((select r.codice from ricette r where r.id = new.origine_id),
                           'P' || upper(substr(replace(new.id::text, '-', ''), 1, 8)));
  else
    new.codice := old.codice;
  end if;
  return new;
end $$;

-- allineamento delle ricette che ci sono già, dalle ricette di partenza alle copie. Si spengono per un momento i
-- trigger della tabella: è un dato tecnico, non una modifica di qualcuno (niente registro, «modificato il» invariato,
-- vale anche per i ricettari chiusi).
alter table ricette disable trigger user;
with recursive albero as (
  select r.id, 'P' || upper(substr(replace(r.id::text, '-', ''), 1, 8)) as codice
    from ricette r
   where r.origine_id is null or not exists (select 1 from ricette o where o.id = r.origine_id)
  union all
  select f.id, a.codice from ricette f join albero a on f.origine_id = a.id
)
update ricette r set codice = a.codice from albero a where a.id = r.id;
alter table ricette enable trigger user;

create trigger b_codice before insert or update on ricette for each row execute function codice_piatto();

commit;
