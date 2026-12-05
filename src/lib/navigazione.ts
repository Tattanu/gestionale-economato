import { useCallback, useEffect, useState } from 'react';
import { titoloIndirizzo } from './aree';
import { usePreferenza } from './preferenze';

// Menu in aree (scelta dell'utente del 06/12/2026, dopo la prova dei prototipi A e B: tenuto il modo A).
// I preferiti seguono l'utente su ogni dispositivo (preferenze_utente); gli «usati di recente» restano sul dispositivo
// (cambiano a ogni pagina: non serve inviarli).

/** Indirizzi preferiti dell'utente, nell'ordine in cui li ha aggiunti. */
export function usePreferiti(): { preferiti: string[]; preferito: (link: string) => boolean; cambia: (link: string) => void } {
  const [valore, salva] = usePreferenza('Preferiti');
  const preferiti = leggiElenco(valore);
  const cambia = useCallback(
    (link: string) => {
      const attuali = leggiElenco(valore);
      salva(JSON.stringify(attuali.includes(link) ? attuali.filter((x) => x !== link) : [...attuali, link]));
    },
    [valore, salva],
  );
  return { preferiti, preferito: (link) => preferiti.includes(link), cambia };
}

function leggiElenco(valore: string | undefined): string[] {
  try {
    const v = JSON.parse(valore ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

const CHIAVE_RECENTI = 'economato.recenti';
const QUANTI_RECENTI = 5;

/** Aggiunge l'indirizzo in cima agli usati di recente (solo pagine con un nome; niente pagina principale né aree). */
export function aggiungiRecente(elenco: string[], percorso: string): string[] {
  if (percorso === '/' || percorso.startsWith('/area/') || !titoloIndirizzo(percorso)) return elenco;
  return [percorso, ...elenco.filter((x) => x !== percorso)].slice(0, QUANTI_RECENTI);
}

/** Usati di recente su questo dispositivo; registra la pagina aperta. */
export function useRecenti(percorso: string): string[] {
  const [recenti, setRecenti] = useState<string[]>(() => leggiElenco(localStorage.getItem(CHIAVE_RECENTI) ?? undefined));
  useEffect(() => {
    setRecenti((prima) => {
      const dopo = aggiungiRecente(prima, percorso);
      if (dopo !== prima) localStorage.setItem(CHIAVE_RECENTI, JSON.stringify(dopo));
      return dopo;
    });
  }, [percorso]);
  return recenti;
}
