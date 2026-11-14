import { Alert, Badge, Code, Stack, Text, Title } from '@mantine/core';
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { TabellaDati, type Colonna } from '../components/TabellaDati';

interface Voce {
  id: number;
  tabella: string;
  record_id: string;
  operazione: string;
  autore: string | null;
  modificato_il: string;
  ricevuto_il: string;
  prima: Record<string, unknown> | null;
  dopo: Record<string, unknown>;
  conflitto: boolean;
}

const IGNORA = new Set(['modificato_il', 'ricevuto_il', 'modificato_da']);

function differenze(v: Voce): string {
  if (!v.prima) return 'creazione';
  return Object.keys(v.dopo)
    .filter((k) => !IGNORA.has(k) && JSON.stringify(v.prima![k]) !== JSON.stringify(v.dopo[k]))
    .map((k) => `${k}: ${JSON.stringify(v.prima![k])} → ${JSON.stringify(v.dopo[k])}`)
    .join('; ');
}

export function Registro() {
  const [voci, setVoci] = useState<Voce[]>([]);
  const [autori, setAutori] = useState<Record<string, string>>({});
  const [errore, setErrore] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.from('registro_modifiche').select('*').order('id', { ascending: false }).limit(200);
      if (error) return setErrore(navigator.onLine ? error.message : 'Il registro si consulta con la connessione internet.');
      setVoci(data as Voce[]);
      const { data: u } = await supabase.from('utenti').select('id, nome');
      setAutori(Object.fromEntries((u ?? []).map((x) => [x.id, x.nome])));
    })();
  }, []);

  return (
    <Stack>
      <Title order={2}>Registro modifiche</Title>
      <Text c="dimmed">Ultime 200 operazioni. «Conflitto» = due persone hanno modificato lo stesso dato senza vedersi: vale l'ultima arrivata.</Text>
      {errore && <Alert color="orange">{errore}</Alert>}
      <TabellaDati
        titolo="Registro modifiche"
        colonne={[
          { chiave: 'fatta', titolo: 'Fatta il', tipo: 'dataOra', valore: (v) => v.modificato_il },
          { chiave: 'arrivata', titolo: 'Arrivata il', tipo: 'dataOra', valore: (v) => v.ricevuto_il },
          { chiave: 'autore', titolo: 'Autore', valore: (v) => (v.autore && autori[v.autore]) ?? v.autore, filtro: 'elenco' },
          { chiave: 'tabella', titolo: 'Tabella', valore: (v) => v.tabella, filtro: 'elenco' },
          {
            chiave: 'conflitto', titolo: 'Conflitto', valore: (v) => (v.conflitto ? 'sì' : 'no'),
            mostra: (v) => (v.conflitto ? <Badge color="red">Conflitto</Badge> : null),
          },
          { chiave: 'modifica', titolo: 'Modifica', valore: (v) => differenze(v), filtro: 'testo', mostra: (v) => <Code>{differenze(v)}</Code> },
        ] satisfies Colonna<Voce>[]}
        righe={voci}
        chiave={(v) => String(v.id)}
        gruppo
        contesto={['Ultime 200 operazioni']}
        minWidth={860}
        vuoto="Nessuna operazione."
      />
    </Stack>
  );
}
