import { Alert, Group, Paper, Select, SimpleGrid, Stack, Text, TextInput, Title } from '@mantine/core';
import { useQuery } from '@powersync/react';
import { useMemo, useState } from 'react';
import { TabellaDati, type Colonna } from '../components/TabellaDati';
import { consumoReparto, inventariDelPeriodo, type ConteggioReparto, type InventarioChiuso, type MovimentoReparto } from '../lib/calcoli/consumoReparto';
import { Big } from '../lib/decimale';
import { data as fData, euro, oggiRoma } from '../lib/formato';
import { useSessione } from '../lib/sessione';

// Consumo reale dei reparti (Fase 4c, decisioni del 03/12/2026): per ogni reparto e articolo, nel periodo,
// consumo = merce contata all'inizio + trasferito − resi − merce contata alla fine. La merce contata è quella
// dell'ultimo inventario di reparto chiuso (prima del periodo / fino alla sua fine); senza inventari tutto il
// trasferito è consumato. Solo informativo: il budget resta sul trasferito.

interface Inv extends InventarioChiuso {
  numero: number | null;
  anno: number | null;
}

interface Riga {
  chiave: string;
  reparto: string;
  codice: string;
  descrizione: string;
  um: string;
  iniziale: Big;
  trasferito: Big;
  resi: Big;
  finale: Big;
  consumo: Big;
  trasferitoV: Big;
  consumoV: Big;
  stima: boolean;
}

const trentaGiorniFa = () => {
  const d = new Date();
  d.setDate(d.getDate() - 30);
  return oggiRoma(d);
};
const descriviInv = (i: Inv | null) =>
  i ? `${i.numero ? `n. ${i.anno}/${String(i.numero).padStart(4, '0')}` : 'n. provvisorio'} del ${fData(i.data)}` : 'nessuno';

const COLONNE: Colonna<Riga>[] = [
  { chiave: 'reparto', titolo: 'Reparto', valore: (r) => r.reparto, filtro: 'elenco' },
  { chiave: 'codice', titolo: 'Codice', valore: (r) => r.codice, nowrap: true },
  { chiave: 'descrizione', titolo: 'Descrizione', valore: (r) => r.descrizione },
  { chiave: 'um', titolo: 'U.M.', valore: (r) => r.um, filtro: 'elenco' },
  { chiave: 'iniziale', titolo: 'Inventario iniziale', tipo: 'quantita', valore: (r) => (r.chiave === 'totale' ? null : r.iniziale.toString()), aiuto: 'Contato nell\'ultimo inventario di reparto chiuso prima del periodo (nessuno o non contato = zero).' },
  { chiave: 'trasferito', titolo: 'Trasferito', tipo: 'quantita', valore: (r) => (r.chiave === 'totale' ? null : r.trasferito.toString()), aiuto: 'Spostato dal magazzino centrale al reparto nel periodo.' },
  { chiave: 'resi', titolo: 'Resi', tipo: 'quantita', valore: (r) => (r.chiave === 'totale' ? null : r.resi.toString()), aiuto: 'Riportato dal reparto al magazzino nel periodo.' },
  { chiave: 'finale', titolo: 'Inventario finale', tipo: 'quantita', valore: (r) => (r.chiave === 'totale' ? null : r.finale.toString()), aiuto: 'Contato nell\'ultimo inventario di reparto chiuso fino alla fine del periodo (nessuno o non contato = zero).' },
  { chiave: 'consumo', titolo: 'Consumo reale', tipo: 'quantita', valore: (r) => (r.chiave === 'totale' ? null : r.consumo.toString()), aiuto: 'Iniziale + trasferito − resi − finale. Negativo: nel reparto c\'è più merce di quella arrivata (conteggio o spostamento da controllare).' },
  { chiave: 'trasferito_euro', titolo: 'Trasferito netto €', tipo: 'euro', valore: (r) => r.trasferitoV.toFixed(2), aiuto: 'Trasferito meno resi, al valore FIFO/FEFO: è lo speso che va nel budget.' },
  { chiave: 'consumo_euro', titolo: 'Consumo reale €', tipo: 'euro', valore: (r) => r.consumoV.toFixed(2), aiuto: 'Valore del consumo reale: trasferito e resi al valore FIFO/FEFO, merce contata all\'ultimo costo.' },
  {
    chiave: 'scorta', titolo: 'Scorta nel reparto €', tipo: 'euro', valore: (r) => r.trasferitoV.minus(r.consumoV).toFixed(2),
    aiuto: 'Trasferito netto meno consumo reale: positivo = la scorta del reparto è cresciuta (speso nel budget ma non ancora consumato).',
  },
];

export function ConsumoReparti() {
  const { struttura } = useSessione();
  const [dal, setDal] = useState(trentaGiorniFa);
  const [al, setAl] = useState(() => oggiRoma());
  const [repartoId, setRepartoId] = useState<string | null>(null);
  const sid = struttura?.id ?? '';

  const { data: reparti } = useQuery<{ id: string; nome: string }>('SELECT id, nome FROM reparti WHERE struttura_id = ? ORDER BY nome', [sid]);
  const { data: inventari } = useQuery<Inv>(
    `SELECT id, reparto_id, data, ora_riferimento, numero, anno FROM documenti
      WHERE struttura_id = ? AND tipo = 'inventario_reparto' AND stato = 'chiuso' AND annullato = 0 AND data <= ?`,
    [sid, al],
  );
  const periodo = useMemo(() => inventariDelPeriodo(inventari, dal, al), [inventari, dal, al]);
  const idsInv = useMemo(() => {
    const s = new Set<string>();
    for (const p of periodo.values()) {
      if (p.inizio) s.add(p.inizio.id);
      if (p.fine) s.add(p.fine.id);
    }
    return JSON.stringify([...s]);
  }, [periodo]);
  const { data: conteggi } = useQuery<ConteggioReparto & { documento_id: string }>(
    `SELECT rd.documento_id, rd.articolo_id, rd.quantita_uscita AS quantita, rd.importo, g.ultimo_costo
       FROM righe_documento rd LEFT JOIN giacenze g ON g.id = rd.struttura_id || ':' || rd.articolo_id
      WHERE rd.documento_id IN (SELECT value FROM json_each(?)) AND rd.annullata = 0`,
    [idsInv],
  );
  const { data: movimenti } = useQuery<MovimentoReparto & { reparto_id: string }>(
    `SELECT d.reparto_id, rd.articolo_id, d.tipo, rd.quantita_uscita AS quantita, v.importo, g.ultimo_costo
       FROM righe_documento rd JOIN documenti d ON d.id = rd.documento_id
       LEFT JOIN valorizzazioni v ON v.id = rd.id
       LEFT JOIN giacenze g ON g.id = d.struttura_id || ':' || rd.articolo_id
      WHERE d.struttura_id = ? AND d.tipo IN ('spostamento', 'reso_reparto') AND d.annullato = 0 AND rd.annullata = 0
        AND d.data BETWEEN ? AND ?`,
    [sid, dal, al],
  );
  const { data: articoli } = useQuery<{ id: string; codice: string; descrizione: string; um_uscita: string }>(
    'SELECT id, codice, descrizione, um_uscita FROM articoli',
  );

  const { righe, perReparto } = useMemo(() => {
    const art = new Map(articoli.map((a) => [a.id, a]));
    const nomi = new Map(reparti.map((r) => [r.id, r.nome]));
    const ids = new Set([...movimenti.map((m) => m.reparto_id), ...periodo.keys()]);
    const righe: Riga[] = [];
    const perReparto: { id: string; nome: string; inizio: Inv | null; fine: Inv | null; trasferito: Big; consumo: Big; stima: boolean }[] = [];
    for (const rid of ids) {
      if (repartoId && rid !== repartoId) continue;
      const p = periodo.get(rid) ?? { inizio: null, fine: null };
      const calcoli = consumoReparto(
        conteggi.filter((c) => c.documento_id === p.inizio?.id),
        movimenti.filter((m) => m.reparto_id === rid),
        conteggi.filter((c) => c.documento_id === p.fine?.id),
      );
      const tot = { id: rid, nome: nomi.get(rid) ?? '?', inizio: p.inizio as Inv | null, fine: p.fine as Inv | null, trasferito: new Big(0), consumo: new Big(0), stima: false };
      for (const [aid, c] of calcoli) {
        // articoli senza movimenti e uguali all'inizio e alla fine (stesso inventario): nulla da mostrare
        if (c.trasferito.q.eq(0) && c.resi.q.eq(0) && c.consumo.q.eq(0) && c.consumo.v.eq(0)) continue;
        const a = art.get(aid);
        const trasferitoV = c.trasferito.v.minus(c.resi.v);
        righe.push({
          chiave: `${rid}:${aid}`, reparto: tot.nome, codice: a?.codice ?? '?', descrizione: a?.descrizione ?? '', um: a?.um_uscita ?? '',
          iniziale: c.iniziale.q, trasferito: c.trasferito.q, resi: c.resi.q, finale: c.finale.q, consumo: c.consumo.q,
          trasferitoV, consumoV: c.consumo.v, stima: c.stima,
        });
        tot.trasferito = tot.trasferito.plus(trasferitoV);
        tot.consumo = tot.consumo.plus(c.consumo.v);
        tot.stima ||= c.stima;
      }
      perReparto.push(tot);
    }
    perReparto.sort((a, b) => a.nome.localeCompare(b.nome));
    righe.sort((a, b) => a.reparto.localeCompare(b.reparto) || a.descrizione.localeCompare(b.descrizione));
    return { righe, perReparto };
  }, [articoli, reparti, movimenti, conteggi, periodo, repartoId]);

  if (!struttura) return <Text>Nessuna struttura disponibile.</Text>;
  return (
    <Stack>
      <Title order={2}>Consumo reale dei reparti · {struttura.nome}</Title>
      <Text c="dimmed">
        Consumo reale = inventario di reparto iniziale + trasferito − resi − inventario finale. Senza inventari di reparto tutto il
        trasferito risulta consumato. Solo informativo: il budget resta sul trasferito.
      </Text>
      <Group wrap="wrap" align="end">
        <TextInput label="Dal" type="date" value={dal} onChange={(e) => setDal(e.currentTarget.value)} size="md" data-aiuto="consumo-reparti.periodo" />
        <TextInput label="Al" type="date" value={al} onChange={(e) => setAl(e.currentTarget.value)} size="md" data-aiuto="consumo-reparti.periodo" />
        <Select label="Reparto" placeholder="Tutti" clearable data={reparti.map((r) => ({ value: r.id, label: r.nome }))} value={repartoId} onChange={setRepartoId} size="md" />
      </Group>
      {dal > al && <Alert color="orange">La data iniziale è dopo quella finale.</Alert>}
      <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} data-aiuto="consumo-reparti.riepilogo">
        {perReparto.map((r) => (
          <Paper key={r.id} withBorder p="sm" data-testid={`consumo-${r.nome}`}>
            <Text fw={700}>{r.nome}</Text>
            <Text size="xs" c="dimmed">
              Inventario iniziale: {descriviInv(r.inizio)} · finale: {r.fine && r.fine.id !== r.inizio?.id ? descriviInv(r.fine) : 'nessuno nel periodo (tutto il trasferito è consumato)'}
            </Text>
            <Group justify="space-between" mt={4}>
              <Text size="sm">Trasferito netto {euro(r.trasferito)}</Text>
              <Text size="sm" fw={700}>Consumo {euro(r.consumo)}{r.stima ? ' (stima)' : ''}</Text>
            </Group>
          </Paper>
        ))}
      </SimpleGrid>
      <TabellaDati
        titolo={`Consumo reale dei reparti dal ${fData(dal)} al ${fData(al)}`}
        id="consumo-reparti"
        colonne={COLONNE}
        righe={righe}
        chiave={(r) => r.chiave}
        minWidth={1100}
        limite={500}
        contesto={[`Struttura: ${struttura.nome}`, `Periodo: dal ${fData(dal)} al ${fData(al)}`,
          ...perReparto.map((r) => `${r.nome}: inventario iniziale ${descriviInv(r.inizio)}, finale ${r.fine && r.fine.id !== r.inizio?.id ? descriviInv(r.fine) : 'nessuno'}`)]}
        vuoto="Nessun movimento né inventario di reparto nel periodo."
        piede={(f) => [{
          chiave: 'totale', reparto: '', codice: '', descrizione: `Totale (${f.length} righe)`, um: '',
          iniziale: new Big(0), trasferito: new Big(0), resi: new Big(0), finale: new Big(0), consumo: new Big(0), stima: false,
          trasferitoV: f.reduce((t, r) => t.plus(r.trasferitoV), new Big(0)),
          consumoV: f.reduce((t, r) => t.plus(r.consumoV), new Big(0)),
        }]}
      />
    </Stack>
  );
}
