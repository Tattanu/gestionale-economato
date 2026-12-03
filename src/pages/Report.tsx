import { Alert, Badge, Button, Group, Paper, SegmentedControl, SimpleGrid, Stack, Text, TextInput, Title } from '@mantine/core';
import { useQuery } from '@powersync/react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { TabellaDati, type Colonna } from '../components/TabellaDati';
import { AIUTI } from '../lib/aiuto/testi';
import { NESSUNA, SCARICO_DIRETTO, linkDocumenti } from '../lib/dati/filtriDocumenti';
import { nelCostoPasto, report, statoForfait, type RigaReport, type TipoBudget } from '../lib/calcoli/budget';
import { SchedaForfait } from '../components/SchedaForfait';
import {
  SQL_DA_STIMARE,
  SQL_IMPORTI,
  SQL_PRESENZE,
  SQL_PRESENZE_ALTRE,
  SQL_SPESO,
  SQL_STAGIONI,
  SQL_TIPI,
  aggiungiGiorni,
  periodoPredefinito,
  giorni,
  giorniReport,
  lunedi,
  movimentiSpeso,
  sommaPer,
  stagioneConForfait,
  stagioneDelGiorno,
  type RigaDaStimare,
  type RigaImporto,
  type RigaPresenze,
  type RigaPresenzeAltre,
  type RigaSpeso,
  type RigaStagione,
} from '../lib/dati/report';
import { Big } from '../lib/decimale';
import { data as fData, euro, numero, oggiRoma } from '../lib/formato';
import { PERDITE } from '../lib/dominio';
import { useSessione } from '../lib/sessione';

type Giorno = ReturnType<typeof giorniReport>[number];

function conSegno(v: Big | null, unita = ' €'): string {
  if (v === null) return '—';
  const s = numero(v, 2);
  return (v.gt(0) ? '+' : '') + s + unita;
}
function perc(v: Big | null): string {
  if (v === null) return '—';
  return (v.gt(0) ? '+' : '') + numero(v, 1) + ' %';
}
/** Esito a parole (la stampa è in bianco e nero: mai solo il colore). */
// esito scritto a parole e colorato: non si tronca mai e si legge anche in stampa
function Esito({ scostamento }: { scostamento: Big }) {
  const [testo, colore] = scostamento.eq(0)
    ? ['in linea', 'dimmed']
    : scostamento.gt(0)
      ? ['● sopra budget', 'var(--mantine-color-red-text)']
      : ['● sotto budget', 'var(--mantine-color-green-text)'];
  return <Text span fz="sm" fw={700} c={colore} style={{ whiteSpace: 'nowrap' }}>{testo}</Text>;
}

export function Report() {
  const { struttura, strutture, ruolo } = useSessione();
  const oggi = oggiRoma();
  // null = periodo predefinito (stagione intera fino a oggi), finché l'operatore non lo cambia
  const [dalScelto, setDal] = useState<string | null>(null);
  const [alScelto, setAl] = useState<string | null>(null);
  const vistaGruppo = ruolo === 'amministratore' || ruolo === 'direzione' || ruolo === 'controllore';
  const [ambito, setAmbito] = useState<string>('struttura');

  const { data: tipiRighe } = useQuery<TipoBudget & { id: string }>(SQL_TIPI);
  const { data: stagioni } = useQuery<RigaStagione>(SQL_STAGIONI);
  const { data: importi } = useQuery<RigaImporto>(SQL_IMPORTI);
  const { data: reparti } = useQuery<{ id: string; nome: string }>('SELECT id, nome FROM reparti');
  const { data: categorie } = useQuery<{ id: string; nome: string }>('SELECT id, nome FROM categorie');
  const { data: articoli } = useQuery<{ id: string; codice: string; descrizione: string }>(
    'SELECT id, codice, descrizione FROM articoli',
  );

  const ids = ambito === 'gruppo' ? strutture.map((s) => s.id) : struttura ? [struttura.id] : [];
  const chiaveIds = ids.join(',');
  const predefinito = periodoPredefinito(stagioni, ids, oggi);
  const dal = dalScelto ?? predefinito.dal;
  const al = alScelto ?? predefinito.al;
  const fineDati = al >= dal ? al : dal;
  // dati da caricare: dall'inizio della stagione (per i progressivi) o del mese, fino ad "al"
  const inizioDati = useMemo(() => {
    let min = [dal, aggiungiGiorni(fineDati, -6), `${fineDati.slice(0, 8)}01`, lunedi(fineDati)].sort()[0];
    for (const id of ids) {
      const st = stagioneDelGiorno(stagioni, id, fineDati);
      if (st && st.apertura < min) min = st.apertura;
      // Fase 4d: il forfait si segue dall'inizio della pre-apertura
      const sf = stagioneConForfait(stagioni, id, fineDati);
      if (sf?.preapertura_inizio && sf.preapertura_inizio < min && sf.preapertura_inizio <= fineDati) min = sf.preapertura_inizio;
    }
    return min;
  }, [dal, fineDati, stagioni, chiaveIds]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data: presenze } = useQuery<RigaPresenze>(SQL_PRESENZE, [inizioDati, fineDati]);
  const { data: presenzeAltre } = useQuery<RigaPresenzeAltre>(SQL_PRESENZE_ALTRE, [inizioDati, fineDati]);
  const { data: valorizzati } = useQuery<RigaSpeso>(SQL_SPESO, [inizioDati, fineDati]);
  const { data: daStimare } = useQuery<RigaDaStimare>(SQL_DA_STIMARE, [inizioDati, fineDati]);

  const tipi = tipiRighe as TipoBudget[];
  const speso = useMemo(() => movimentiSpeso(valorizzati, daStimare).filter((s) => ids.includes(s.struttura_id)), [valorizzati, daStimare, chiaveIds]); // eslint-disable-line react-hooks/exhaustive-deps

  const calcola = (dataDa: string, dataA: string): Giorno[] =>
    ids.flatMap((id) => giorniReport(id, giorni(dataDa, dataA), presenze, stagioni, importi, speso, presenzeAltre));

  const periodo = useMemo(() => calcola(dal, fineDati), [dal, fineDati, presenze, presenzeAltre, stagioni, importi, speso, tipi]); // eslint-disable-line react-hooks/exhaustive-deps
  const r = useMemo(() => report(tipi, periodo), [tipi, periodo]);
  const spesoPeriodo = speso.filter((s) => s.data >= dal && s.data <= fineDati);

  if (!struttura) return <Text>Nessuna struttura disponibile.</Text>;

  const nonAttribuito = spesoPeriodo.filter((s) => !s.destinazione).reduce((t, s) => t.plus(s.importo), new Big(0));
  const venditaDiretta = spesoPeriodo
    .filter((s) => s.destinazione === 'vendita_diretta_bar')
    .reduce((t, s) => t.plus(s.importo), new Big(0));
  const provvisori = spesoPeriodo.filter((s) => s.provvisorio).length;
  // Fase 3f: distruzioni e differenze dei resi; con la regola «costo_pasto» sono anche nei tre pasti
  const perdite = spesoPeriodo.filter((s) => s.destinazione === PERDITE).reduce((t, s) => t.plus(s.importo), new Big(0));
  const perditeNelPasto = periodo.reduce((t, g) => t.plus(g.perditeNelPasto), new Big(0));

  // progressivi riferiti all'ultimo giorno del periodo
  const progressivi = [
    { nome: 'Giorno', da: fineDati },
    { nome: 'Settimana', da: lunedi(fineDati) },
    { nome: 'Mese', da: `${fineDati.slice(0, 8)}01` },
    ...(ids.length === 1 && stagioneDelGiorno(stagioni, ids[0], fineDati)
      ? [{ nome: 'Stagione', da: stagioneDelGiorno(stagioni, ids[0], fineDati)!.apertura }]
      : []),
  ].map((p) => ({ ...p, cp: report(tipi, calcola(p.da, fineDati)).costoPasto }));

  const ultimi7 = giorni(aggiungiGiorni(fineDati, -6), fineDati).map((g) => ({ data: g, ...report(tipi, calcola(g, g)) }));

  // proiezione a fine stagione al ritmo attuale (una struttura)
  const st = ids.length === 1 ? stagioneDelGiorno(stagioni, ids[0], fineDati) : null;
  let proiezione: null | { trascorsi: number; totali: number; speso: Big; budget: Big } = null;
  if (st) {
    const trascorsi = giorni(st.apertura, fineDati).length;
    const totali = giorni(st.apertura, st.chiusura).length;
    const cp = progressivi.find((p) => p.nome === 'Stagione')!.cp;
    proiezione = {
      trascorsi,
      totali,
      speso: cp.speso.div(trascorsi).times(totali),
      budget: cp.budget.div(trascorsi).times(totali),
    };
  }

  // Fase 4d: forfait di pre-apertura alla fine del periodo (una struttura)
  const stForfait = ids.length === 1 ? stagioneConForfait(stagioni, ids[0], fineDati) : null;
  const statoPre = stForfait && stForfait.preapertura_inizio! <= fineDati ? statoForfait(stForfait, speso, fineDati) : null;

  // anomalie: presenze senza trasferimenti, trasferimenti senza presenze
  const anomalie: Anomalia[] = [];
  for (const g of periodo) {
    const pres = g.presenze.colazione;
    const sp = Object.entries(g.speso).reduce((t, [, v]) => t.plus(v ?? 0), new Big(0));
    const struttura = strutture.find((s) => s.id === g.struttura)?.codice ?? '';
    const a = (problema: string) => anomalie.push({ data: g.data, struttura, problema });
    if (pres > 0 && sp.eq(0)) a(`presenze (${pres}) ma nessun trasferimento`);
    if (pres === 0 && sp.gt(0)) a(`trasferimenti (${euro(sp)}) ma nessuna presenza`);
    if (!g.inStagione && (pres > 0 || sp.gt(0))) a('giorno fuori dalle date di stagione (nessun budget)');
  }

  const conLink = ambito !== 'gruppo';
  const pasto = tipi.filter(nelCostoPasto).map((t) => t.codice);
  const periodoLink = { dal, al: fineDati };
  const perStruttura = ids.map((id) => ({ id, r: report(tipi, periodo.filter((g) => g.struttura === id)) }));
  const contesto = [
    ambito === 'gruppo' ? `Gruppo: ${strutture.map((s) => s.codice).join(', ')}` : `Struttura: ${struttura.nome}`,
    `Periodo: ${dal === fineDati ? fData(dal) : `dal ${fData(dal)} al ${fData(fineDati)}`} · medie ponderate (totale speso ÷ totale presenze)`,
  ];
  const nomiReparti = new Map(reparti.map((x) => [x.id, x.nome]));
  const nomiCategorie = new Map(categorie.map((x) => [x.id, x.nome]));
  const nomiArticoli = new Map(articoli.map((x) => [x.id, `${x.codice} · ${x.descrizione}`]));
  const totaleBudgetato = spesoPeriodo.filter((s) => s.destinazione !== 'vendita_diretta_bar').reduce((t, s) => t.plus(s.importo), new Big(0));

  const imposta = (a: string, b: string) => {
    setDal(a);
    setAl(b);
  };

  return (
    <Stack>
      <Group justify="space-between" wrap="wrap">
        <Title order={2}>Report budget</Title>
        {vistaGruppo && strutture.length > 1 && (
          <SegmentedControl
            data-aiuto="report.ambito"
            value={ambito}
            onChange={setAmbito}
            data={[
              { value: 'struttura', label: struttura.nome },
              { value: 'gruppo', label: 'Gruppo' },
            ]}
          />
        )}
      </Group>
      <Group wrap="wrap" align="end" data-aiuto="report.periodo">
        <TextInput label="Dal" type="date" value={dal} onChange={(e) => setDal(e.currentTarget.value)} size="md" />
        <TextInput label="Al" type="date" value={al} onChange={(e) => setAl(e.currentTarget.value)} size="md" />
        <Button variant="default" onClick={() => imposta(predefinito.dal, predefinito.al)}>Stagione</Button>
        <Button variant="default" onClick={() => imposta(oggi, oggi)}>Oggi</Button>
        <Button variant="default" onClick={() => imposta(aggiungiGiorni(oggi, -1), aggiungiGiorni(oggi, -1))}>Ieri</Button>
        <Button variant="default" onClick={() => imposta(aggiungiGiorni(oggi, -6), oggi)}>Ultimi 7 giorni</Button>
        <Button variant="default" onClick={() => imposta(`${oggi.slice(0, 8)}01`, oggi)}>Mese</Button>
      </Group>
      <Text c="dimmed">
        {ambito === 'gruppo' ? `Gruppo: ${strutture.map((s) => s.codice).join(', ')}` : struttura.nome} ·{' '}
        {dal === fineDati ? fData(dal) : `dal ${fData(dal)} al ${fData(fineDati)}`} · medie ponderate (totale speso ÷
        totale presenze)
      </Text>
      {provvisori > 0 && (
        <Alert color="yellow">
          {provvisori} righe hanno un valore provvisorio (non ancora calcolato dal server, oppure merce uscita oltre la
          giacenza): i totali possono cambiare.
          {conLink && <VediDocumenti a={linkDocumenti({ ...periodoLink, provv: true })} testo="Vedi i documenti con valori provvisori" />}
        </Alert>
      )}

      {statoPre && <SchedaForfait f={statoPre} link={conLink} />}

      <TabellaDati
        titolo="Costo pasto"
        titoloVisibile
        aiuto={AIUTI['report.costo-pasto'].testo}
        colonne={[
          ...colonneBudget,
          ...colonnaDocumenti<RigaBudget>(conLink, (x) => linkDocumenti({ ...periodoLink, dest: x.codice === 'totale' ? pasto : [x.codice] })),
        ]}
        righe={r.righe.filter((x) => x.nelCostoPasto) as RigaBudget[]}
        chiave={(x) => x.codice}
        contesto={contesto}
        minWidth={900}
        // il totale vale solo con tutte le righe: con un filtro non sarebbe più il costo pasto
        piede={(f, tutte) =>
          f.length === tutte.length ? [{ codice: 'totale', nome: 'Totale costo pasto', nelCostoPasto: true, presenze: null, ...r.costoPasto }] : []
        }
      />
      {!perditeNelPasto.eq(0) && (
        <Text size="sm" c="dimmed" data-testid="perdite-nel-pasto">
          Lo speso del costo pasto comprende {euro(perditeNelPasto)} di perdite e distruzioni, divise in parti uguali tra colazione,
          pranzo e cena (regola della stagione scelta dall'amministratore). Le perdite restano visibili anche nel loro rigo qui sotto.
        </Text>
      )}
      <TabellaDati
        titolo="Altri budget"
        aiutoBreve={false}
        aiuto={AIUTI['report.altri-budget'].testo}
        titoloVisibile
        colonne={[...colonneBudget, ...colonnaDocumenti<RigaBudget>(conLink, (x) => linkDocumenti({ ...periodoLink, dest: [x.codice] }))]}
        righe={r.righe.filter((x) => !x.nelCostoPasto) as RigaBudget[]}
        chiave={(x) => x.codice}
        contesto={contesto}
        minWidth={900}
      />

      <SimpleGrid cols={{ base: 1, sm: 3 }}>
        <Paper withBorder p="sm" data-aiuto="report.non-attribuito">
          <Text fw={600}>Speso non attribuito</Text>
          <Text size="sm" c="dimmed">Merce spostata ai reparti senza destinazione: non entra in nessun budget.</Text>
          <Text size="xl" fw={700}>{euro(nonAttribuito)}</Text>
          <Group gap="xs" mt={4}>
            {nonAttribuito.gt(0) && <Badge color="orange" variant="light">da attribuire</Badge>}
            {conLink && <VediDocumenti a={linkDocumenti({ ...periodoLink, tipo: 'spostamento', dest: [NESSUNA] })} testo="Vedi i documenti da attribuire" />}
          </Group>
        </Paper>
        <Paper withBorder p="sm" data-aiuto="report.vendita">
          <Text fw={600}>Vendita diretta bar</Text>
          <Text size="sm" c="dimmed">Fuori da ogni budget.</Text>
          <Text size="xl" fw={700}>{euro(venditaDiretta)}</Text>
          {conLink && <VediDocumenti a={linkDocumenti({ ...periodoLink, dest: ['vendita_diretta_bar'] })} testo="Vedi i documenti" />}
        </Paper>
        <Paper withBorder p="sm" data-aiuto="report.perdite">
          <Text fw={600}>Perdite e distruzioni</Text>
          <Text size="sm" c="dimmed">
            Merce distrutta e differenze dei resi al fornitore{perditeNelPasto.eq(0) ? '.' : ': in questa stagione sono dentro il costo pasto.'}
          </Text>
          <Text size="xl" fw={700} data-testid="totale-perdite">{euro(perdite)}</Text>
          {conLink && <VediDocumenti a={linkDocumenti({ ...periodoLink, dest: [PERDITE] })} testo="Vedi i documenti" />}
        </Paper>
      </SimpleGrid>

      <TabellaDati
        id="Progressivi costo pasto"
        titolo={`Progressivi costo pasto al ${fData(fineDati)}`}
        aiutoBreve={false}
        aiuto={AIUTI['report.progressivi'].testo}
        titoloVisibile
        colonne={[
          { chiave: 'periodo', titolo: 'Periodo', valore: (p) => p.nome, filtro: 'elenco' },
          { chiave: 'da', titolo: 'Dal', tipo: 'data', valore: (p) => p.da },
          ...colonneCosto<(typeof progressivi)[number]>((p) => p.cp),
          ...colonnaDocumenti<(typeof progressivi)[number]>(conLink, (p) => linkDocumenti({ dal: p.da, al: fineDati, dest: pasto })),
        ]}
        righe={progressivi}
        chiave={(p) => p.nome}
        contesto={contesto}
        minWidth={900}
      />

      {proiezione && (
        <Paper withBorder p="sm" data-aiuto="report.proiezione">
          <Text fw={600}>Proiezione a fine stagione (al ritmo attuale)</Text>
          <Text size="sm" c="dimmed">
            Giorno {proiezione.trascorsi} di {proiezione.totali}: media giornaliera finora × giorni di stagione.
          </Text>
          <Group gap="xl" mt="xs" wrap="wrap">
            <Text>Speso previsto <b>{euro(proiezione.speso)}</b></Text>
            <Text>Budget previsto <b>{euro(proiezione.budget)}</b></Text>
            <Text>Scostamento previsto <b>{conSegno(proiezione.speso.minus(proiezione.budget))}</b></Text>
          </Group>
        </Paper>
      )}

      <TabellaDati
        id="Ultimi 7 giorni costo pasto"
        titolo={`Ultimi 7 giorni al ${fData(fineDati)} · costo pasto`}
        aiutoBreve={false}
        aiuto={AIUTI['report.ultimi7'].testo}
        titoloVisibile
        colonne={[
          { chiave: 'giorno', titolo: 'Giorno', tipo: 'data', valore: (g) => g.data },
          { chiave: 'presenze', titolo: 'Presenze', tipo: 'numero', valore: (g) => g.righe.find((x) => x.codice === 'colazione')?.presenze ?? 0 },
          ...colonneCosto<(typeof ultimi7)[number]>((g) => g.costoPasto),
          ...colonnaDocumenti<(typeof ultimi7)[number]>(conLink, (g) => linkDocumenti({ dal: g.data, al: g.data, dest: pasto })),
        ]}
        righe={ultimi7}
        chiave={(g) => g.data}
        contesto={contesto}
        minWidth={900}
      />

      {ambito === 'gruppo' && (
        <TabellaDati
          titolo="Vista di gruppo · costo pasto nel periodo"
          aiutoBreve={false}
          titoloVisibile
          colonne={[
            { chiave: 'struttura', titolo: 'Struttura', valore: (x) => strutture.find((s) => s.id === x.id)?.nome ?? '' },
            ...colonneCosto<(typeof perStruttura)[number]>((x) => x.r.costoPasto),
          ]}
          righe={perStruttura}
          chiave={(x) => x.id}
          contesto={contesto}
          minWidth={900}
        />
      )}

      <Title order={3} data-aiuto="report.dove">Dove va lo speso (periodo, esclusa vendita diretta)</Title>
      <Dettaglio titolo="Speso per reparto" voce="Reparto" contesto={contesto} totale={totaleBudgetato}
        link={conLink ? (x) => linkDocumenti({ ...periodoLink, reparto: x.chiave === 'Scarico diretto' ? SCARICO_DIRETTO : x.chiave }) : undefined}
        righe={voci(sommaPer(spesoPeriodo, (s) => s.reparto_id ?? 'Scarico diretto'), new Map([...nomiReparti, ['Scarico diretto', 'Scarico diretto (mat. consumo)']]))} />
      <Dettaglio titolo="Speso per categoria" voce="Categoria" contesto={contesto} totale={totaleBudgetato}
        link={conLink ? (x) => linkDocumenti({ ...periodoLink, categoria: x.chiave }) : undefined}
        righe={voci(sommaPer(spesoPeriodo, (s) => s.categoria_id), nomiCategorie)} />
      <Dettaglio titolo="Speso per articolo" voce="Articolo" contesto={contesto} totale={totaleBudgetato}
        link={conLink ? (x) => linkDocumenti({ ...periodoLink, articolo: x.chiave }) : undefined}
        righe={voci(sommaPer(spesoPeriodo, (s) => s.articolo_id), nomiArticoli)} />

      <TabellaDati
        titolo="Giorni da controllare"
        aiutoBreve={false}
        aiuto={AIUTI['report.anomalie'].testo}
        titoloVisibile
        colonne={[
          { chiave: 'giorno', titolo: 'Giorno', tipo: 'data', valore: (a) => a.data },
          ...(ids.length > 1 ? [{ chiave: 'struttura', titolo: 'Struttura', valore: (a: Anomalia) => a.struttura }] : []),
          { chiave: 'problema', titolo: 'Problema', valore: (a) => a.problema, mostra: (a) => <>⚠ {a.problema}</> },
          ...colonnaDocumenti<Anomalia>(conLink, (a) => linkDocumenti({ dal: a.data, al: a.data })),
        ]}
        righe={anomalie}
        chiave={(a) => `${a.data}|${a.struttura}|${a.problema}`}
        contesto={contesto}
        minWidth={600}
        vuoto="Nessuna anomalia nel periodo."
      />
    </Stack>
  );
}

interface Anomalia {
  data: string;
  struttura: string;
  problema: string;
}

/** Riga con budget e speso: una voce di budget, il costo pasto di un periodo o di un giorno. */
interface Costo {
  budget: Big;
  speso: Big;
  scostamento: Big;
  scostamentoPct: Big | null;
  perPresenza: Big | null;
  budgetPerPresenza: Big | null;
}

const esito = (s: Big) => (s.eq(0) ? 'in linea' : s.gt(0) ? 'sopra budget' : 'sotto budget');

function colonneCosto<T>(c: (r: T) => Costo): Colonna<T>[] {
  return [
    { chiave: 'budget', titolo: 'Budget €', tipo: 'euro', valore: (r) => c(r).budget, aiuto: 'Budget del periodo: per ogni giorno, presenze della base × importo unitario della stagione, sommati.' },
    { chiave: 'speso', titolo: 'Speso €', tipo: 'euro', valore: (r) => c(r).speso, aiuto: 'Valore FIFO/FEFO della merce trasferita nel periodo con quella destinazione (trasferito = consumato).' },
    { chiave: 'perPresenza', titolo: '€ per presenza', tipo: 'euro', aiuto: 'Media ponderata: speso totale diviso presenze totali del periodo (mai media delle medie giornaliere).', valore: (r) => c(r).perPresenza, testo: (r) => (c(r).perPresenza ? euro(c(r).perPresenza) : '—') },
    { chiave: 'budgetPerPresenza', titolo: 'Budget per presenza', tipo: 'euro', aiuto: 'Budget totale diviso presenze totali del periodo: il riferimento con cui confrontare il € per presenza.', valore: (r) => c(r).budgetPerPresenza, testo: (r) => (c(r).budgetPerPresenza ? euro(c(r).budgetPerPresenza) : '—') },
    { chiave: 'scostamento', titolo: 'Scostamento €', tipo: 'euro', aiuto: 'Speso meno budget. Positivo = speso più del budget; negativo = risparmio.', valore: (r) => c(r).scostamento, testo: (r) => conSegno(c(r).scostamento) },
    { chiave: 'scostamentoPct', titolo: 'Scostamento %', tipo: 'percentuale', aiuto: 'Scostamento diviso budget, in percentuale.', valore: (r) => c(r).scostamentoPct, testo: (r) => perc(c(r).scostamentoPct) },
    { chiave: 'esito', titolo: 'Esito', nowrap: true, aiuto: 'Il risultato a parole: sopra budget, sotto budget o in linea (leggibile anche in stampa).', valore: (r) => esito(c(r).scostamento), mostra: (r) => <Esito scostamento={c(r).scostamento} /> },
  ];
}

type RigaBudget = Omit<RigaReport, 'presenze'> & { presenze: number | null };

const colonneBudget: Colonna<RigaBudget>[] = [
  { chiave: 'nome', titolo: 'Budget', valore: (r) => r.nome },
  { chiave: 'presenze', titolo: 'Presenze', tipo: 'numero', aiuto: 'Presenze della base della voce nel periodo (es. pranzo = FB+AI). Per le voci sulle presenze totali vale la colazione.', valore: (r) => r.presenze, testo: (r) => (r.presenze === null ? '—' : numero(String(r.presenze), 0)) },
  ...colonneCosto<RigaBudget>((r) => r),
];

interface Voce {
  chiave: string;
  nome: string;
  v: Big;
}

function voci(m: Map<string, Big>, nomi: Map<string, string>): Voce[] {
  return [...m.entries()].map(([k, v]) => ({ chiave: k, nome: nomi.get(k) ?? k, v }));
}

function Dettaglio({ titolo, voce, righe, totale, contesto, link }: { titolo: string; voce: string; righe: Voce[]; totale: Big; contesto: string[]; link?: (x: Voce) => string }) {
  return (
    <TabellaDati
      titolo={titolo}
      titoloVisibile
      aiutoBreve={false}
      colonne={[
        { chiave: 'nome', titolo: voce, valore: (x) => x.nome, filtro: 'testo' },
        { chiave: 'speso', titolo: 'Speso €', tipo: 'euro', valore: (x) => x.v },
        { chiave: 'quota', titolo: '% sul totale', tipo: 'percentuale', decimali: 1, valore: (x) => (totale.gt(0) ? x.v.div(totale).times(100) : null) },
        ...colonnaDocumenti<Voce>(Boolean(link), (x) => (x.chiave === 'totale' ? null : link!(x))),
      ]}
      righe={righe}
      chiave={(x) => x.chiave}
      contesto={contesto}
      ordine={{ chiave: 'speso', verso: 'desc' }}
      limite={10}
      minWidth={500}
      vuoto="Nessun movimento."
      piede={(f) => [{ chiave: 'totale', nome: 'Totale', v: f.reduce((t, x) => t.plus(x.v), new Big(0)) }]}
    />
  );
}

/** Pulsante che apre l'elenco Magazzino con i filtri che hanno prodotto il dato. */
function VediDocumenti({ a, testo = 'Vedi →' }: { a: string; testo?: string }) {
  return (
    <Button component={Link} to={a} size="compact-sm" variant="light" color="violet" data-aiuto="report.vedi-documenti" onClick={(e: React.MouseEvent) => e.stopPropagation()}>
      {testo} →
    </Button>
  );
}

/** Colonna con il pulsante «Documenti» (nessuna colonna nella vista di gruppo). */
function colonnaDocumenti<T>(attiva: boolean, link: (r: T) => string | null): Colonna<T>[] {
  if (!attiva) return [];
  return [{
    chiave: 'documenti', titolo: 'Documenti', soloVideo: true, valore: () => null,
    aiuto: 'Apre l\'elenco Magazzino con i filtri già impostati: i documenti che hanno prodotto il dato di questa riga.',
    mostra: (r) => {
      const a = link(r);
      return a ? <VediDocumenti a={a} testo="Vedi" /> : null;
    },
  }];
}
