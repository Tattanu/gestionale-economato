import { useQuery } from '@powersync/react';
import { useCallback, useState } from 'react';
import { salvaConId } from './scrittura';
import { useSessione } from './sessione';
import { leggiLayout, type Layout } from './tabella';

// Preferenze dell'utente salvate sul suo account (16/10/2026): una riga per utente e chiave
// (disposizione delle colonne di una tabella, «visto» dell'elenco da rivedere…); scendono su ogni
// suo dispositivo, nessun altro le vede.

// scritture in fila per ogni preferenza: ritocchi veloci non si sovrascrivono e la riga non si crea due volte
const code = new Map<string, Promise<void>>();
function inCoda(id: string, scrivi: () => Promise<void>) {
  const dopo = (code.get(id) ?? Promise.resolve()).then(scrivi, scrivi).catch((e) => console.error('Preferenze non salvate', e));
  code.set(id, dopo);
}

/** Valore (testo) di una preferenza e funzione per salvarlo. */
export function usePreferenza(chiave: string): [string | undefined, (valore: string) => void] {
  const { utenteId } = useSessione();
  const id = utenteId ? `${utenteId}:${chiave}` : '';
  const { data } = useQuery<{ valore: string }>('SELECT valore FROM preferenze_utente WHERE id = ?', [id]);
  const salvato = data[0]?.valore;
  // l'ultima scelta si vede subito e resta finché il database locale non l'ha registrata;
  // da lì vale il database (anche per le modifiche fatte da un altro dispositivo)
  const [locale, setLocale] = useState<string | null>(null);
  if (locale !== null && salvato === locale) setLocale(null);
  const valore = locale !== null && salvato !== locale ? locale : salvato;
  const salva = useCallback(
    (nuovo: string) => {
      setLocale(nuovo);
      if (!utenteId) return;
      inCoda(id, () => salvaConId('preferenze_utente', id, utenteId, { utente_id: utenteId, tabella: chiave, valore: nuovo }));
    },
    [id, utenteId, chiave],
  );
  return [valore, salva];
}

export function useLayoutTabella(tabella: string): [Layout | null, (layout: Layout) => void] {
  const [valore, salva] = usePreferenza(tabella);
  return [leggiLayout(valore), useCallback((l: Layout) => salva(JSON.stringify(l)), [salva])];
}
