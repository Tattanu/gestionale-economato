import { Badge, Group, Stack, Switch, Text, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useApriArticolo } from '../../components/ApriArticolo';
import { ModuloInventario } from '../../components/ModuloInventario';
import { TabellaDati, type Colonna } from '../../components/TabellaDati';
import { apriInventarioCompilato } from '../../lib/dati/conteggi';
import { Big, daDatabase } from '../../lib/decimale';
import { quantita } from '../../lib/formato';
import { useSessione } from '../../lib/sessione';

interface Riga {
  articolo_id: string;
  codice: string;
  descrizione: string;
  categoria: string | null;
  um_uscita: string;
  quantita: string;
  valore: string;
  ultimo_costo: string | null;
}

const q = (r: Riga) => daDatabase(r.quantita);
const scoperto = (r: Riga) => Boolean(q(r)?.lt(0));

const COLONNE: Colonna<Riga>[] = [
  { chiave: 'codice', titolo: 'Codice', valore: (r) => r.codice, nowrap: true },
  { chiave: 'descrizione', titolo: 'Descrizione', valore: (r) => r.descrizione },
  { chiave: 'categoria', titolo: 'Categoria', valore: (r) => r.categoria, filtro: 'elenco' },
  {
    chiave: 'quantita', titolo: 'Quantità', tipo: 'quantita', valore: (r) => r.quantita,
    aiuto: 'Quantità oggi nel magazzino centrale, in unità di uscita. In rosso se negativa (scoperto).',
    mostra: (r) => <Text span c={scoperto(r) ? 'red' : undefined} fw={scoperto(r) ? 700 : undefined} fz="sm">{quantita(r.quantita)}</Text>,
  },
  { chiave: 'unita', titolo: 'Unità', valore: (r) => r.um_uscita, filtro: 'elenco' },
  { chiave: 'valore', titolo: 'Valore', tipo: 'euro', valore: (r) => r.valore, aiuto: 'Valore FIFO/FEFO della merce in giacenza: somma dei valori residui dei lotti, al centesimo.' },
  {
    chiave: 'medio', titolo: 'Costo medio €', tipo: 'numero', decimali: 4,
    aiuto: 'Valore diviso quantità: il costo medio per unità della merce ancora in magazzino.',
    valore: (r) => (q(r)?.gt(0) ? new Big(r.valore).div(q(r)!) : null),
  },
  { chiave: 'ultimo', titolo: 'Ultimo costo €', tipo: 'numero', decimali: 4, valore: (r) => r.ultimo_costo, aiuto: 'Costo unitario dell\'ultimo acquisto (gli omaggi non contano): si usa per stimare il valore delle uscite oltre la giacenza.' },
  {
    chiave: 'stato', titolo: 'Stato', valore: (r) => (r.articolo_id === '' ? '' : scoperto(r) ? 'scoperto' : 'ok'),
    mostra: (r) => (scoperto(r) ? <Badge color="red" variant="light">scoperto</Badge> : null),
  },
];

export function Giacenze() {
  const { struttura, utenteId, ruolo, gestisceStruttura } = useSessione();
  const navigate = useNavigate();
  // rettifica da Excel (06/12/2026): economo e magazziniere; le quantità vanno in un inventario da controllare
  const puoRettificare = gestisceStruttura || ruolo === 'magazziniere';
  // un tocco: storia dei movimenti o scheda dell'articolo (19/10/2026)
  const { apri, finestra } = useApriArticolo();
  const [anche0, setAnche0] = useState(false);
  const { data } = useQuery<Riga>(
    `SELECT g.articolo_id, a.codice, a.descrizione, c.nome AS categoria, a.um_uscita, g.quantita, g.valore, g.ultimo_costo
     FROM giacenze g JOIN articoli a ON a.id = g.articolo_id LEFT JOIN categorie c ON c.id = a.categoria_id
     WHERE g.struttura_id = ?
     ORDER BY c.nome, a.descrizione`,
    [struttura?.id ?? ''],
  );
  const righe = data.filter((r) => anche0 || !(q(r) ?? new Big(0)).eq(0));

  if (!struttura) return <Text>Nessuna struttura disponibile.</Text>;
  return (
    <Stack>
      <Title order={2}>Giacenze magazzino centrale · {struttura.nome}</Title>
      <Text c="dimmed">Calcolate dal server con FIFO/FEFO. Il totale in fondo considera solo le righe filtrate. Tocca un articolo per la sua storia o la sua scheda.</Text>
      {puoRettificare && (
        <Group data-aiuto="giacenze.rettifica">
          <ModuloInventario
            etichetta="Rettifica da Excel: scarica modulo"
            testId="rettifica-excel"
            chiediOra
            prepara={() => ({
              dati: { tipo: 'magazzino', struttura: { id: struttura.id, nome: struttura.nome ?? '' }, ora: new Date().toISOString(), titolo: `Inventario magazzino ${struttura.nome}` },
              colonneInfo: ['Giacenza teorica'],
              righe: righe.map((r) => ({
                articoloId: r.articolo_id, codice: r.codice, descrizione: r.descrizione, categoria: r.categoria, um: r.um_uscita, info: [q(r)],
              })),
            })}
            usa={async (conteggi, ora) => {
              const id = await apriInventarioCompilato(
                { tipo: 'inventario', strutturaId: struttura.id, ora: ora ?? new Date().toISOString(), note: 'Rettifica da modulo Excel' }, conteggi, utenteId,
              );
              notifications.show({ color: 'green', message: `Inventario aperto con ${conteggi.length} articoli contati: controlla e sistema le differenze.` });
              navigate(`/magazzino/${id}`);
            }}
          />
        </Group>
      )}
      <Switch data-aiuto="giacenze.zero" label="Mostra anche a zero" checked={anche0} onChange={(e) => setAnche0(e.currentTarget.checked)} />
      <TabellaDati
        titolo="Giacenze magazzino centrale"
        colonne={COLONNE}
        righe={righe}
        chiave={(r) => r.articolo_id}
        onRiga={(r) => r.articolo_id && apri(r.articolo_id)}
        contesto={[`Struttura: ${struttura.nome}`, anche0 ? 'Compresi gli articoli a zero' : 'Esclusi gli articoli a zero']}
        minWidth={820}
        vuoto="Nessuna giacenza."
        piede={(f) => [{
          articolo_id: '', codice: '', descrizione: `Totale (${f.length} articoli)`, categoria: null, um_uscita: '',
          quantita: '', valore: f.reduce((t, r) => t.plus(r.valore), new Big(0)).toFixed(2), ultimo_costo: null,
        }]}
      />
      {finestra}
      <Text size="xs" c="dimmed">«Scoperto» = è uscita più merce di quella caricata: manca un carico (D1).</Text>
    </Stack>
  );
}
