import { Button, Stack, Text, TextInput } from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { useQuery } from '@powersync/react';
import { useEffect, useState } from 'react';
import type { Big } from '../lib/decimale';
import { db } from '../lib/powersync/db';
import { quantita } from '../lib/formato';

export interface ArticoloScelto {
  id: string;
  codice: string;
  descrizione: string;
  um_acquisto: string;
  um_uscita: string;
  fattore_conversione: string;
  materiale_consumo: number;
}

/**
 * Ricerca articolo veloce per codice o descrizione, offline.
 * filtroConsumo: 'solo' = solo materiale di consumo, 'escludi' = senza, null = tutti.
 */
export function CercaArticolo({
  onScelto,
  filtroConsumo = null,
  giacenze,
  autoFocus = false,
}: {
  onScelto: (a: ArticoloScelto) => void;
  filtroConsumo?: 'solo' | 'escludi' | null;
  /** giacenza per articolo (unità di uscita), mostrata accanto a ogni risultato */
  giacenze?: Map<string, Big>;
  autoFocus?: boolean;
}) {
  const [testo, setTesto] = useState('');
  const [cerca] = useDebouncedValue(testo, 120);
  const t = cerca.trim();
  const condConsumo = filtroConsumo === 'solo' ? 'AND materiale_consumo = 1' : filtroConsumo === 'escludi' ? 'AND materiale_consumo = 0' : '';
  const sql = `SELECT id, codice, descrizione, um_acquisto, um_uscita, fattore_conversione, materiale_consumo
     FROM articoli WHERE attivo = 1 AND (codice LIKE ? OR descrizione LIKE ?) ${condConsumo}
     ORDER BY CASE WHEN codice = ? THEN 0 WHEN codice LIKE ? THEN 1 ELSE 2 END, descrizione LIMIT 12`;
  const parametri = (x: string) => [`%${x}%`, `%${x}%`, x.toUpperCase(), `${x.toUpperCase()}%`];
  const { data } = useQuery<ArticoloScelto>(sql, parametri(t));
  // risultato evidenziato: si sceglie con le frecce e si aggiunge con Invio
  const [attivo, setAttivo] = useState(0);
  useEffect(() => setAttivo(0), [t]);
  const scegli = (a: ArticoloScelto) => {
    onScelto(a);
    setTesto('');
  };

  return (
    <Stack gap="xs">
      <TextInput
        placeholder="Cerca articolo per codice o descrizione (anche con il lettore di codici)"
        value={testo}
        onChange={(e) => setTesto(e.currentTarget.value)}
        onKeyDown={async (e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setAttivo((i) => Math.max(0, Math.min(data.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1))));
            return;
          }
          if (e.key === 'Escape') return setTesto('');
          if (e.key !== 'Enter' || !testo.trim()) return;
          e.preventDefault();
          // scritto o letto (lettore di codici) e Invio subito: la ricerca non è ancora aggiornata, si fa adesso
          if (testo.trim() !== t) {
            const subito = await db.getAll<ArticoloScelto>(sql, parametri(testo.trim()));
            if (subito[0]) scegli(subito[0]);
            return;
          }
          if (data[attivo]) scegli(data[attivo]);
        }}
        data-invio="cerca"
        autoFocus={autoFocus}
        aria-label="Cerca articolo"
        size="lg"
        data-testid="cerca-articolo-documento"
      />
      {t.length > 0 && (
        <Stack gap={4}>
          {data.map((a, i) => (
            <Button
              key={a.id}
              variant={i === attivo ? 'filled' : 'light'}
              tabIndex={-1}
              size="lg"
              justify="space-between"
              fullWidth
              onClick={() => scegli(a)}
              styles={{ inner: { width: '100%' }, label: { whiteSpace: 'normal', textAlign: 'left', width: '100%', display: 'flex', justifyContent: 'space-between', gap: 16 } }}
            >
              <span>
                <b>{a.codice}</b> · {a.descrizione}
              </span>
              {giacenze && (
                <span style={{ whiteSpace: 'nowrap', color: giacenze.get(a.id)?.lt(0) ? 'var(--mantine-color-red-text)' : undefined }}>
                  giacenza {quantita(giacenze.get(a.id) ?? '0')} {a.um_uscita}
                </span>
              )}
            </Button>
          ))}
          {data.length === 0 && <Text c="dimmed">Nessun articolo trovato.</Text>}
        </Stack>
      )}
    </Stack>
  );
}
