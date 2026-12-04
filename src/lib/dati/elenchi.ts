import { useMemo } from 'react';
import { useQuery } from '@powersync/react';
import { db } from '../powersync/db';
import { inserisci } from '../scrittura';
import { confrontaVoce, pulisciVoce, valoreDaEtichetta } from '../vociElenco';

// Voci dei menu a tendina che si possono creare al volo (decisione del 16/10/2026):
// categorie e unità di misura (amministratore, economo, magazziniere),
// reparti e tipi di reparto (amministratore, economo). Valgono subito per tutti.
// Motivi della distruzione (Fase 3f): amministratore, economo e magazziniere.

export type Voce = { value: string; label: string };

export function useCategorie(): Voce[] {
  const { data } = useQuery<{ id: string; nome: string }>('SELECT id, nome FROM categorie WHERE attivo = 1 ORDER BY nome');
  return data.map((c) => ({ value: c.id, label: c.nome ?? '' }));
}

/** Sigle attive, più quelle passate (es. l'unità già scelta o quella scritta in fattura) anche se non sono nell'elenco. */
export function useUnita(inPiu: (string | null | undefined)[] = []): string[] {
  const { data } = useQuery<{ sigla: string }>('SELECT sigla FROM unita_misura WHERE attivo = 1 ORDER BY sigla');
  return [...new Set([...inPiu.filter((x): x is string => Boolean(x)), ...data.map((u) => u.sigla)])];
}

/** Motivi della distruzione (Fase 3f): voci create al volo da amministratore, economo e magazziniere. */
export function useMotiviDistruzione(): Voce[] {
  const { data } = useQuery<{ id: string; nome: string }>('SELECT id, nome FROM motivi_distruzione WHERE attivo = 1 ORDER BY nome');
  return data.map((m) => ({ value: m.id, label: m.nome ?? '' }));
}

export function useTipiReparto(): Voce[] {
  const { data } = useQuery<{ valore: string; etichetta: string }>(
    'SELECT valore, etichetta FROM tipi_reparto WHERE attivo = 1 ORDER BY etichetta',
  );
  return data.map((t) => ({ value: t.valore, label: t.etichetta }));
}

/** Blocca il doppione anche contro le voci disattivate (il database le conta). */
function controllaDoppione(testo: string, voci: { nome: string; attivo: number | null }[], cosa: string) {
  const { uguale } = confrontaVoce(testo, voci.map((v) => v.nome));
  if (!uguale) return;
  const disattivata = voci.find((v) => v.nome === uguale && !v.attivo);
  throw new Error(
    disattivata
      ? `Esiste già ${cosa} «${uguale}», ma è disattivata: chiedi all'amministratore di riattivarla.`
      : `Esiste già ${cosa} «${uguale}»: sceglila dall'elenco.`,
  );
}

export async function creaCategoria(testo: string, utenteId: string): Promise<string> {
  const nome = pulisciVoce(testo);
  controllaDoppione(nome, await db.getAll('SELECT nome, attivo FROM categorie'), 'la categoria');
  return inserisci('categorie', utenteId, { nome, attivo: 1 });
}

/** Restituisce la sigla (è il valore salvato sugli articoli). */
export async function creaUnita(testo: string, utenteId: string): Promise<string> {
  const sigla = pulisciVoce(testo, true);
  if (sigla.length > 12) throw new Error('La sigla può avere al massimo 12 caratteri.');
  controllaDoppione(sigla, await db.getAll('SELECT sigla AS nome, attivo FROM unita_misura'), "l'unità");
  await inserisci('unita_misura', utenteId, { sigla, attivo: 1 });
  return sigla;
}

/** Restituisce il valore interno del tipo (è quello salvato sul reparto). */
export async function creaTipoReparto(testo: string, utenteId: string): Promise<string> {
  const etichetta = pulisciVoce(testo);
  const tutti = await db.getAll<{ valore: string; nome: string; attivo: number | null }>(
    'SELECT valore, etichetta AS nome, attivo FROM tipi_reparto',
  );
  controllaDoppione(etichetta, tutti, 'il tipo di reparto');
  const valore = valoreDaEtichetta(etichetta, tutti.map((t) => t.valore));
  await inserisci('tipi_reparto', utenteId, { valore, etichetta, attivo: 1 });
  return valore;
}

export async function creaMotivoDistruzione(testo: string, utenteId: string): Promise<string> {
  const nome = pulisciVoce(testo);
  controllaDoppione(nome, await db.getAll('SELECT nome, attivo FROM motivi_distruzione'), 'il motivo');
  return inserisci('motivi_distruzione', utenteId, { nome, attivo: 1 });
}

export async function creaReparto(testo: string, tipo: string, strutturaId: string, utenteId: string): Promise<string> {
  const nome = pulisciVoce(testo);
  controllaDoppione(
    nome,
    await db.getAll('SELECT nome, attivo FROM reparti WHERE struttura_id = ?', [strutturaId]),
    'il reparto',
  );
  return inserisci('reparti', utenteId, { nome, tipo, destinazioni_ammesse: '[]', attivo: 1, struttura_id: strutturaId });
}

/** Fase 5b: categorie dei piatti (antipasti, primi…), nell'ordine scelto; chi scrive le ricette ne crea di nuove. */
export function useCategoriePiatti(): Voce[] {
  const { data } = useQuery<{ id: string; nome: string }>('SELECT id, nome FROM categorie_piatti WHERE attivo = 1 ORDER BY ordine, nome');
  return data.map((c) => ({ value: c.id, label: c.nome ?? '' }));
}

// Fase 5c-2: servizi dei piatti del giorno (colazione, pranzo, cena…)
export function useServizi(): Voce[] {
  const { data } = useQuery<{ id: string; nome: string }>('SELECT id, nome FROM servizi WHERE attivo = 1 ORDER BY ordine, nome');
  return useMemo(() => data.map((c) => ({ value: c.id, label: c.nome ?? '' })), [data]);
}

export async function creaServizio(testo: string, utenteId: string): Promise<string> {
  const nome = pulisciVoce(testo);
  controllaDoppione(nome, await db.getAll('SELECT nome, attivo FROM servizi'), 'il servizio');
  return inserisci('servizi', utenteId, { nome, ordine: 100, attivo: 1 });
}

export async function creaCategoriaPiatto(testo: string, utenteId: string): Promise<string> {
  const nome = pulisciVoce(testo);
  controllaDoppione(nome, await db.getAll('SELECT nome, attivo FROM categorie_piatti'), 'la categoria');
  return inserisci('categorie_piatti', utenteId, { nome, ordine: 100, attivo: 1 });
}
