import { Badge, Button, Group, Stack, Switch, Text, Title } from '@mantine/core';
import { useQuery } from '@powersync/react';
import { useState } from 'react';
import { useApriArticolo } from '../components/ApriArticolo';
import { SchedaArticolo } from '../components/SchedaArticolo';
import { TabellaDati, type Colonna } from '../components/TabellaDati';
import { numero } from '../lib/formato';
import type { Articolo } from '../lib/powersync/schema';
import { useSessione } from '../lib/sessione';

type ArticoloRiga = Articolo & { id: string; categoria: string | null };

const sino = (v: number | null) => (v ? 'sì' : 'no');

const COLONNE: Colonna<ArticoloRiga>[] = [
  { chiave: 'codice', titolo: 'Codice', valore: (a) => a.codice, nowrap: true },
  { chiave: 'descrizione', titolo: 'Descrizione', valore: (a) => a.descrizione },
  { chiave: 'categoria', titolo: 'Categoria', valore: (a) => a.categoria, filtro: 'elenco' },
  { chiave: 'um_acquisto', titolo: 'Unità acquisto', valore: (a) => a.um_acquisto, filtro: 'elenco' },
  { chiave: 'fattore', titolo: 'Fattore', aiuto: 'Quante unità di uscita ci sono in una unità di acquisto (es. 1 CT = 12 LT).', tipo: 'numero', decimali: 0, valore: (a) => a.fattore_conversione,
    testo: (a) => numero(a.fattore_conversione, 4).replace(/,?0+$/, '') },
  { chiave: 'um_uscita', titolo: 'Unità uscita', valore: (a) => a.um_uscita, filtro: 'elenco' },
  { chiave: 'consumo', titolo: 'Mat. consumo', aiuto: 'Materiale di consumo: non passa dai reparti, va direttamente sul budget materiale di consumo, mai nel costo pasto.', valore: (a) => sino(a.materiale_consumo),
    mostra: (a) => (a.materiale_consumo ? <Badge variant="outline">Mat. consumo</Badge> : null) },
  { chiave: 'fefo', titolo: 'FEFO', aiuto: 'Sì = esce prima la merce che scade prima; no = prima quella entrata prima (FIFO).', valore: (a) => sino(a.fefo), mostra: (a) => (a.fefo ? <Badge variant="outline">FEFO</Badge> : null) },
  { chiave: 'stato', titolo: 'Stato', valore: (a) => (a.attivo ? 'attivo' : 'disattivato'),
    mostra: (a) => (a.attivo ? null : <Badge color="gray">Disattivato</Badge>) },
];

export function Articoli() {
  // articoli a mano: amministratore ed economo (decisione del 14/10/2026)
  const { gestisceStruttura } = useSessione();
  const [mostraDisattivi, setMostraDisattivi] = useState(false);
  const [nuovo, setNuovo] = useState(false);
  // un tocco su un articolo: storia dei movimenti o scheda (19/10/2026)
  const { apri, finestra } = useApriArticolo();

  const { data: articoli } = useQuery<ArticoloRiga>(
    `SELECT a.*, c.nome AS categoria FROM articoli a
       LEFT JOIN categorie c ON c.id = a.categoria_id
     WHERE ? = 1 OR a.attivo = 1
     ORDER BY a.descrizione`,
    [mostraDisattivi ? 1 : 0],
  );
  const { data: totale } = useQuery<{ n: number }>('SELECT count(*) AS n FROM articoli WHERE attivo = 1');

  return (
    <Stack>
      <Group justify="space-between" wrap="wrap">
        <Title order={2}>Articoli</Title>
        {gestisceStruttura && (
          <Button size="md" onClick={() => setNuovo(true)} data-aiuto="articoli.nuovo">
            ＋ Nuovo articolo
          </Button>
        )}
      </Group>
      <Text c="dimmed">Anagrafica unica per tutto il gruppo · {totale[0]?.n ?? 0} articoli attivi</Text>
      <Switch
        data-aiuto="articoli.disattivati"
        label="Mostra disattivati"
        checked={mostraDisattivi}
        onChange={(e) => setMostraDisattivi(e.currentTarget.checked)}
      />

      <TabellaDati
        titolo="Articoli"
        colonne={COLONNE}
        righe={articoli}
        chiave={(a) => a.id}
        contesto={[mostraDisattivi ? 'Compresi gli articoli disattivati' : 'Solo articoli attivi']}
        onRiga={(a) => apri(a.id)}
        aiuto="Tocca un articolo per scegliere tra la storia dei movimenti e la scheda con i suoi dati (la correggono economo e amministratore)."
        minWidth={760}
        vuoto="Nessun articolo trovato."
      />

      {nuovo && <SchedaArticolo articolo={null} onChiudi={() => setNuovo(false)} />}
      {finestra}
    </Stack>
  );
}
