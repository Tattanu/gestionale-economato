import { Badge, Group, Stack, Switch, Text, Title } from '@mantine/core';
import { useQuery } from '@powersync/react';
import { useState } from 'react';
import { useParams } from 'react-router';
import { useApriArticolo } from '../components/ApriArticolo';
import { TabellaDati, type Colonna } from '../components/TabellaDati';
import { Big, daDatabase } from '../lib/decimale';
import { numero } from '../lib/formato';
import { useSessione } from '../lib/sessione';

// Una categoria merceologica con tutti i suoi articoli (richiesta del 19/10/2026).
// Giacenza e valore sono quelli del magazzino centrale della struttura scelta in alto.

interface ArticoloCategoria {
  id: string;
  codice: string;
  descrizione: string;
  um_acquisto: string;
  um_uscita: string;
  fattore_conversione: string;
  materiale_consumo: number;
  fefo: number;
  attivo: number;
  giacenza: string | null;
  valore: string | null;
  creato_il: string;
}

const sino = (v: number | null) => (v ? 'sì' : 'no');

export function Categoria() {
  const { id = '' } = useParams();
  const { apri, finestra } = useApriArticolo();
  const { struttura } = useSessione();
  const [disattivi, setDisattivi] = useState(false);
  const { data: categorie } = useQuery<{ nome: string; attivo: number }>('SELECT nome, attivo FROM categorie WHERE id = ?', [id]);
  const { data: articoli } = useQuery<ArticoloCategoria>(
    `SELECT a.id, a.codice, a.descrizione, a.um_acquisto, a.um_uscita, a.fattore_conversione, a.materiale_consumo, a.fefo,
            a.attivo, a.creato_il, g.quantita AS giacenza, g.valore
       FROM articoli a LEFT JOIN giacenze g ON g.articolo_id = a.id AND g.struttura_id = ?
      WHERE a.categoria_id = ? AND (? = 1 OR a.attivo = 1)
      ORDER BY a.descrizione`,
    [struttura?.id ?? '', id, disattivi ? 1 : 0],
  );
  const categoria = categorie[0];
  if (!categoria) return <Text c="dimmed">Categoria non trovata su questo dispositivo.</Text>;

  const colonne: Colonna<ArticoloCategoria>[] = [
    { chiave: 'codice', titolo: 'Codice', valore: (a) => a.codice, nowrap: true, filtro: 'testo' },
    { chiave: 'descrizione', titolo: 'Descrizione', valore: (a) => a.descrizione, filtro: 'testo' },
    { chiave: 'um_acquisto', titolo: 'Unità acquisto', valore: (a) => a.um_acquisto, filtro: 'elenco' },
    { chiave: 'fattore', titolo: 'Fattore', tipo: 'numero', valore: (a) => a.fattore_conversione,
      testo: (a) => numero(a.fattore_conversione, 4).replace(/,?0+$/, ''), aiuto: 'Quante unità di uscita ci sono in una unità di acquisto (es. 1 CT = 12 LT).' },
    { chiave: 'um_uscita', titolo: 'Unità uscita', valore: (a) => a.um_uscita, filtro: 'elenco' },
    { chiave: 'giacenza', titolo: 'Giacenza', tipo: 'quantita', valore: (a) => a.giacenza,
      aiuto: 'Quantità oggi nel magazzino centrale della struttura scelta in alto, in unità di uscita.' },
    { chiave: 'valore', titolo: 'Valore', tipo: 'euro', valore: (a) => a.valore, aiuto: 'Valore della giacenza (FIFO/FEFO), senza IVA.' },
    { chiave: 'consumo', titolo: 'Mat. consumo', valore: (a) => sino(a.materiale_consumo), filtro: 'elenco',
      mostra: (a) => (a.materiale_consumo ? <Badge variant="outline">Mat. consumo</Badge> : null) },
    { chiave: 'fefo', titolo: 'FEFO', valore: (a) => sino(a.fefo), filtro: 'elenco', mostra: (a) => (a.fefo ? <Badge variant="outline">FEFO</Badge> : null) },
    { chiave: 'stato', titolo: 'Stato', valore: (a) => (a.attivo ? 'attivo' : 'disattivato'), filtro: 'elenco',
      mostra: (a) => (a.attivo ? null : <Badge color="gray">Disattivato</Badge>) },
    { chiave: 'creato', titolo: 'Creato il', tipo: 'dataOra', valore: (a) => a.creato_il, nascosta: true },
  ];

  return (
    <Stack>
      <Group justify="space-between" wrap="wrap">
        <Title order={2}>
          {categoria.nome} {!categoria.attivo && <Badge color="gray" ml="xs">Disattivata</Badge>}
        </Title>
        <Switch label="Mostra anche gli articoli disattivati" checked={disattivi} onChange={(e) => setDisattivi(e.currentTarget.checked)} />
      </Group>
      <Text c="dimmed" size="sm">
        Gli articoli di questa categoria (uguali per tutto il gruppo). Giacenza e valore: magazzino di {struttura?.nome ?? 'nessuna struttura'}.
        Tocca un articolo per la sua storia o la sua scheda.
      </Text>
      <TabellaDati
        titolo={`Articoli della categoria ${categoria.nome}`}
        id="Articoli della categoria"
        colonne={colonne}
        righe={articoli}
        chiave={(a) => a.id}
        onRiga={(a) => a.id !== 'totale' && apri(a.id)}
        contesto={[`Categoria: ${categoria.nome}`, `Giacenze: ${struttura?.nome ?? ''}`]}
        piede={(filtrate) => [{
          id: 'totale', codice: '', descrizione: `Totale (${filtrate.length} articoli)`, um_acquisto: '', um_uscita: '', fattore_conversione: '',
          materiale_consumo: 0, fefo: 0, attivo: 1, giacenza: null, creato_il: '',
          valore: filtrate.reduce((s, a) => s.plus(daDatabase(a.valore) ?? 0), new Big(0)).toFixed(2),
        }]}
        minWidth={900}
        vuoto="Nessun articolo in questa categoria."
      />
      {finestra}
    </Stack>
  );
}
