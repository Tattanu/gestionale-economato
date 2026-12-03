-- Fase 5c-1 — libro allergeni (decisioni del 03/12/2026, docs/piano-fase-5.md punto 4-ter).
-- Spunta «Solo semilavorato (non si serve da solo)»: la ricetta non entra nel libro allergeni né tra i piatti del
-- giorno. Di base ogni ricetta entra. Non conta per «ricetta cambiata» nel ricettario comune.
begin;

alter table ricette add column solo_semilavorato boolean not null default false;

commit;
