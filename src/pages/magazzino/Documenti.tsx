import { Alert, Badge, Button, CloseButton, Group, Select, Stack, Text, TextInput, Title } from '@mantine/core';
import { useQuery } from '@powersync/react';
import { useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { TabellaDati, type Colonna } from '../../components/TabellaDati';
import { SQL_STAGIONI, aggiungiGiorni, periodoPredefinito, type RigaStagione } from '../../lib/dati/report';
import {
  NESSUNA,
  SCARICO_DIRETTO,
  criteriAttivi,
  criteriDaParametri,
  repartoCorrisponde,
  rigaCorrisponde,
  valoreReport,
  type RigaFiltrabile,
} from '../../lib/dati/filtriDocumenti';
import { Big, daDatabase } from '../../lib/decimale';
import { DESTINAZIONI, TIPI_DOCUMENTO, type TipoDocumento } from '../../lib/dominio';
import { data as fData, dataOra, euro, oggiRoma } from '../../lib/formato';
import { useSessione } from '../../lib/sessione';

interface Riga {
  id: string;
  tipo: TipoDocumento;
  numero: number | null;
  anno: number | null;
  data: string;
  reparto_id: string | null;
  reparto: string | null;
  ricevuto_da: string | null;
  annullato: number;
  creato_il?: string;
  /** carico da DDT (Fase 3d) */
  numero_ddt?: string | null;
  fornitore?: string | null;
  fattura_id?: string | null;
  /** fattura da cui nasce il carico (o a cui è abbinato il DDT) */
  fattura_numero?: string | null;
  fattura_data?: string | null;
  fattura_fornitore?: string | null;
  /** Fase 3f: nota di credito del reso e motivo della distruzione */
  nota_numero?: string | null;
  motivo?: string | null;
  /** Fase 4b: inventario */
  stato?: string | null;
  ora_riferimento?: string | null;
  /** solo nella riga di totale */
  piede?: Big;
  qCorrPiede?: Big;
  vCorrPiede?: Big;
  nCorrPiede?: number;
}

interface RigaDoc extends RigaFiltrabile {
  documento_id: string;
  codice: string;
  descrizione: string;
  quantita_uscita: string | null;
  annullata: number;
}

interface Totale {
  n: number;
  v: Big;
  provv: boolean;
  contenuto: string[];
  /** righe che corrispondono ai filtri sul contenuto */
  nCorr: number;
  qCorr: Big;
  vCorr: Big;
}

/** documento di origine del carico, a parole (anche per la ricerca nella tabella) */
function origine(d: Riga): string {
  const fattura = d.fattura_numero ? `fattura n. ${d.fattura_numero} del ${fData(d.fattura_data ?? '')}` : '';
  if (d.tipo === 'reso_fornitore') {
    return [`Reso a ${d.fornitore ?? ''}`, fattura, d.nota_numero ? `nota di credito n. ${d.nota_numero}` : 'in attesa della nota di credito'].filter(Boolean).join(' · ');
  }
  if (d.tipo === 'distruzione') return d.motivo ? `Motivo: ${d.motivo}` : '';
  if (d.tipo === 'inventario_reparto') return `${d.stato === 'chiuso' ? 'Chiuso' : 'Aperto'} · contato alle ${dataOra(d.ora_riferimento ?? '').slice(-5)}`;
  if (d.tipo === 'inventario') return `${d.stato === 'chiuso' ? 'Chiuso' : 'Aperto, in conteggio'} · riferito alle ${dataOra(d.ora_riferimento ?? '').slice(-5)}`;
  if (d.numero_ddt) return `DDT n. ${d.numero_ddt} · ${d.fornitore ?? ''} · ${fattura || 'in attesa di fattura'}`;
  if (fattura) return `${fattura[0].toUpperCase()}${fattura.slice(1)} · ${d.fattura_fornitore ?? ''}`;
  return '';
}

export function Documenti() {
  const { struttura, ruolo, gestisceStruttura } = useSessione();
  const navigate = useNavigate();
  const oggi = oggiRoma();
  const [parametri, setParametri] = useSearchParams();
  const { data: stagioni } = useQuery<RigaStagione>(SQL_STAGIONI);
  const predefinito = periodoPredefinito(stagioni, struttura ? [struttura.id] : [], oggi);
  const dal = parametri.get('dal') ?? predefinito.dal;
  const al = parametri.get('al') ?? predefinito.al;
  const tipo = parametri.get('tipo');
  const repartoFiltro = parametri.get('reparto');
  const criteri = criteriDaParametri(parametri);
  const chiaveCriteri = JSON.stringify(criteri);
  const filtroRighe = criteriAttivi(criteri);
  const imposta = (k: string, v: string | null) => {
    const p = new URLSearchParams(parametri);
    if (v) p.set(k, v);
    else p.delete(k);
    setParametri(p, { replace: true });
  };

  const { data: articoli } = useQuery<{ id: string; codice: string; descrizione: string; um_uscita: string }>(
    'SELECT id, codice, descrizione, um_uscita FROM articoli ORDER BY descrizione',
  );
  const { data: reparti } = useQuery<{ id: string; nome: string }>('SELECT id, nome FROM reparti WHERE struttura_id = ?', [struttura?.id ?? '']);
  const { data: categorie } = useQuery<{ id: string; nome: string }>('SELECT id, nome FROM categorie');
  const { data: tipiBudget } = useQuery<{ codice: string; nome: string }>('SELECT codice, nome FROM tipi_budget');
  const articolo = articoli.find((a) => a.id === criteri.articolo) ?? null;

  const { data: docs } = useQuery<Riga>(
    `SELECT d.id, d.tipo, d.numero, d.anno, d.data, d.reparto_id, r.nome AS reparto, d.ricevuto_da, d.annullato, d.creato_il,
            d.numero_ddt, fo.ragione_sociale AS fornitore, d.fattura_id,
            f.numero AS fattura_numero, f.data AS fattura_data, ff.ragione_sociale AS fattura_fornitore,
            nc.numero AS nota_numero, m.nome AS motivo, d.stato, d.ora_riferimento
     FROM documenti d LEFT JOIN reparti r ON r.id = d.reparto_id LEFT JOIN fornitori fo ON fo.id = d.fornitore_id
     LEFT JOIN fatture f ON f.id = d.fattura_id LEFT JOIN fornitori ff ON ff.id = f.fornitore_id
     LEFT JOIN fatture nc ON nc.id = d.nota_id LEFT JOIN motivi_distruzione m ON m.id = d.motivo_id
     WHERE d.struttura_id = ? AND d.data BETWEEN ? AND ? AND (? IS NULL OR d.tipo = ?)
     ORDER BY d.data DESC, d.creato_il DESC LIMIT 1000`,
    [struttura?.id ?? '', dal, al, tipo, tipo],
  );
  // valori: importo del carico o valorizzazione del server (somme con big.js, mai virgola mobile)
  const { data: righe } = useQuery<RigaDoc>(
    `SELECT rd.documento_id, d.tipo, rd.articolo_id, a.categoria_id, rd.destinazione, a.codice, a.descrizione, rd.quantita_uscita,
            rd.importo, v.importo AS vimporto, v.provvisorio, v.perdita, rd.annullata
     FROM righe_documento rd JOIN documenti d ON d.id = rd.documento_id
     JOIN articoli a ON a.id = rd.articolo_id
     LEFT JOIN valorizzazioni v ON v.id = rd.id
     WHERE d.struttura_id = ? AND d.data BETWEEN ? AND ?
     ORDER BY rd.creato_il`,
    [struttura?.id ?? '', dal, al],
  );
  const totali = useMemo(() => {
    // per documento: righe, valore, contenuto (per la ricerca) e righe che corrispondono ai filtri sul contenuto
    const m = new Map<string, Totale>();
    for (const r of righe) {
      if (r.annullata) continue;
      const t = m.get(r.documento_id) ?? { n: 0, v: new Big(0), provv: false, contenuto: [], nCorr: 0, qCorr: new Big(0), vCorr: new Big(0) };
      t.n++;
      const imp = r.importo ?? r.vimporto;
      if (imp) t.v = t.v.plus(imp);
      if (!imp || r.provvisorio) t.provv = true;
      t.contenuto.push(`${r.codice} ${r.descrizione}`);
      if (filtroRighe && rigaCorrisponde(r, criteri)) {
        t.nCorr++;
        t.qCorr = t.qCorr.plus(daDatabase(r.quantita_uscita) ?? 0);
        t.vCorr = t.vCorr.plus(criteri.destinazioni?.length ? (valoreReport(r) ?? 0) : (imp ?? 0));
      }
      m.set(r.documento_id, t);
    }
    return m;
  }, [righe, chiaveCriteri]); // eslint-disable-line react-hooks/exhaustive-deps
  const elenco = docs.filter(
    (d) => repartoCorrisponde(d, repartoFiltro) && (!filtroRighe || (!d.annullato && (totali.get(d.id)?.nCorr ?? 0) > 0)),
  );

  // filtri attivi a parole, ognuno si toglie con ✕
  const nomeDest = (d: string) =>
    d === NESSUNA ? 'nessuna (speso non attribuito)' : (tipiBudget.find((t) => t.codice === d)?.nome ?? DESTINAZIONI.find((x) => x.valore === d)?.etichetta ?? d);
  const etichette: { chiave: string; testo: string }[] = [
    ...(criteri.destinazioni?.length ? [{ chiave: 'dest', testo: `Destinazione: ${criteri.destinazioni.map(nomeDest).join(', ')}` }] : []),
    ...(repartoFiltro ? [{ chiave: 'reparto', testo: `Reparto: ${repartoFiltro === SCARICO_DIRETTO ? 'scarico diretto (mat. consumo)' : (reparti.find((r) => r.id === repartoFiltro)?.nome ?? '…')}` }] : []),
    ...(criteri.categoria ? [{ chiave: 'categoria', testo: `Categoria: ${categorie.find((c) => c.id === criteri.categoria)?.nome ?? '…'}` }] : []),
    ...(criteri.provvisorio ? [{ chiave: 'provv', testo: 'Righe con valore provvisorio' }] : []),
  ];

  const colonne: Colonna<Riga>[] = [
    {
      chiave: 'numero', titolo: 'Numero', nowrap: true,
      aiuto: 'Anno/numero assegnato dal server alla sincronizzazione, per struttura, anno e tipo. «provvisorio» = non ancora inviato.',
      valore: (d) => (d.numero ? `${d.anno}/${String(d.numero).padStart(4, '0')}` : d.id ? 'provvisorio' : ''),
      mostra: (d) => (d.numero ? `${d.anno}/${String(d.numero).padStart(4, '0')}` : d.id ? <Badge variant="outline">provvisorio</Badge> : null),
    },
    { chiave: 'data', titolo: 'Data', tipo: 'data', valore: (d) => d.data, spareggio: (d) => d.creato_il,
      aiuto: 'Giorno del movimento. A parità di giorno, ordinando, l\'ultimo documento creato va sopra (conta l\'ora di creazione).' },
    { chiave: 'creato', titolo: 'Creato il', tipo: 'dataOra', valore: (d) => d.creato_il, nowrap: true, nascosta: true,
      aiuto: 'Giorno e ora in cui il documento è stato inserito (ora del dispositivo). Nascosta di partenza: si mostra con «Colonne».' },
    { chiave: 'tipo', titolo: 'Tipo', valore: (d) => TIPI_DOCUMENTO[d.tipo]?.breve ?? '', filtro: 'elenco' },
    { chiave: 'reparto', titolo: 'Reparto', valore: (d) => d.reparto ?? (d.id ? '—' : ''), filtro: 'elenco' },
    { chiave: 'ricevuto', titolo: 'Ricevuto da', valore: (d) => d.ricevuto_da },
    {
      chiave: 'origine', titolo: 'Documento di origine', filtro: 'testo',
      aiuto: 'Da dove nasce il carico: la fattura (numero, data, fornitore) per i carichi da fattura; il DDT (numero, fornitore) per i carichi da DDT, con la fattura abbinata o «in attesa di fattura» (fino ad allora il valore è provvisorio se manca il prezzo). Si cerca anche per numero di fattura.',
      valore: (d) => origine(d),
    },
    {
      chiave: 'contenuto', titolo: 'Contenuto', filtro: 'testo',
      aiuto: 'Codici e descrizioni degli articoli del documento: la ricerca e il filtro guardano anche qui, senza aprire i documenti.',
      valore: (d) => totali.get(d.id)?.contenuto.join(' · ') ?? '',
      mostra: (d) => <Text fz="sm" lineClamp={2} maw={360}>{totali.get(d.id)?.contenuto.join(' · ')}</Text>,
    },
    ...(filtroRighe
      ? ([
          ...(articolo
            ? [{ chiave: 'qCorr', tipo: 'quantita' as const, titolo: `${articolo.codice} (${articolo.um_uscita})`, valore: (d: Riga) => d.qCorrPiede ?? totali.get(d.id)?.qCorr ?? null }]
            : [{ chiave: 'nCorr', tipo: 'numero' as const, titolo: 'Righe trovate', aiuto: 'Quante righe del documento corrispondono ai filtri in alto.', valore: (d: Riga) => d.nCorrPiede ?? totali.get(d.id)?.nCorr ?? null }]),
          { chiave: 'vCorr', titolo: 'Valore righe trovate', tipo: 'euro', aiuto: 'Valore delle sole righe che corrispondono ai filtri in alto: sommato in fondo, è il dato del report.', valore: (d) => d.vCorrPiede ?? totali.get(d.id)?.vCorr ?? null },
        ] satisfies Colonna<Riga>[])
      : []),
    { chiave: 'righe', titolo: 'Righe', tipo: 'numero', valore: (d) => (d.id ? (totali.get(d.id)?.n ?? 0) : null) },
    {
      chiave: 'valore', titolo: 'Valore', tipo: 'euro', aiuto: 'Uscite: valore FIFO/FEFO dal server (provv. = stima). Carichi: somma degli importi.', valore: (d) => d.piede ?? totali.get(d.id)?.v ?? null,
      mostra: (d) => {
        const v = d.piede ?? totali.get(d.id)?.v;
        return <>{v ? euro(v) : '—'} {!d.piede && totali.get(d.id)?.provv && <Text span size="xs" c="dimmed">(provv.)</Text>}</>;
      },
    },
    {
      chiave: 'stato', titolo: 'Stato', valore: (d) => (!d.id ? '' : d.annullato ? 'annullato' : totali.get(d.id)?.provv ? 'valore provvisorio' : 'ok'),
      mostra: (d) => (d.annullato ? <Badge color="gray">annullato</Badge> : null),
    },
  ];

  if (!struttura) return <Text>Nessuna struttura disponibile.</Text>;
  const puoMovimentare = gestisceStruttura || ruolo === 'magazziniere';

  return (
    <Stack>
      <Group justify="space-between" wrap="wrap">
        <Title order={2}>Magazzino · {struttura.nome}</Title>
        {puoMovimentare && (
          <Group wrap="wrap">
            <Button size="md" onClick={() => navigate('/magazzino/nuovo/spostamento')} data-aiuto="magazzino.nuovo-spostamento">＋ Nuovo spostamento</Button>
            <Button size="md" variant="light" onClick={() => navigate('/magazzino/nuovo/scarico_consumo')} data-aiuto="magazzino.scarico-consumo">＋ Scarico mat. consumo</Button>
            {gestisceStruttura && (
              <Button size="md" variant="light" color="green" onClick={() => navigate('/magazzino/nuovo/carico_manuale')} data-aiuto="magazzino.carico-manuale">＋ Carico manuale</Button>
            )}
            {/* Fase 3d: merce arrivata con il DDT prima della fattura */}
            <Button size="md" variant="light" color="green" onClick={() => navigate('/magazzino/nuovo/carico_ddt')} data-aiuto="magazzino.carico-ddt">＋ Carico da DDT</Button>
            {/* Fase 3f: uscite che non sono consumo dei reparti */}
            {/* Fase 4a: merce che torna da un reparto */}
            <Button size="md" variant="light" color="teal" onClick={() => navigate('/magazzino/nuovo/reso_reparto')} data-aiuto="magazzino.reso-reparto">＋ Reso dal reparto</Button>
            <Button size="md" variant="light" color="orange" onClick={() => navigate('/magazzino/nuovo/reso_fornitore')} data-aiuto="magazzino.reso">＋ DDT di reso</Button>
            <Button size="md" variant="light" color="red" onClick={() => navigate('/magazzino/nuovo/distruzione')} data-aiuto="magazzino.distruzione">＋ Distruzione</Button>
            {/* Fase 4b: conteggio del magazzino centrale */}
            <Button size="md" variant="light" color="grape" onClick={() => navigate('/magazzino/nuovo/inventario')} data-aiuto="magazzino.inventario">＋ Inventario</Button>
            {/* Fase 4c: conteggio di un reparto, solo informativo */}
            <Button size="md" variant="light" color="grape" onClick={() => navigate('/magazzino/nuovo/inventario_reparto')} data-aiuto="magazzino.inventario-reparto">＋ Inventario di reparto</Button>
            {/* dal 16/10/2026 anche il magazziniere */}
            <Button size="md" variant="light" color="green" onClick={() => navigate('/magazzino/nuovo/giacenza_iniziale')} data-aiuto="magazzino.giacenza-iniziale">＋ Giacenza iniziale</Button>
          </Group>
        )}
      </Group>
      <Group wrap="wrap" align="end">
        <TextInput data-aiuto="magazzino.dal-al" label="Dal" type="date" value={dal} onChange={(e) => imposta('dal', e.currentTarget.value)} size="md" />
        <TextInput data-aiuto="magazzino.dal-al" label="Al" type="date" value={al} onChange={(e) => imposta('al', e.currentTarget.value)} size="md" />
        <Button variant="default" size="md" data-aiuto="magazzino.periodo" onClick={() => setParametri((p) => { p.delete('dal'); p.delete('al'); return p; }, { replace: true })}>
          Stagione
        </Button>
        <Button variant="default" size="md" data-aiuto="magazzino.periodo" onClick={() => setParametri((p) => { p.set('dal', aggiungiGiorni(oggi, -6)); p.set('al', oggi); return p; }, { replace: true })}>
          Ultimi 7 giorni
        </Button>
        <Button variant="default" size="md" data-aiuto="magazzino.periodo" onClick={() => setParametri((p) => { p.set('dal', '2000-01-01'); p.set('al', oggi); return p; }, { replace: true })}>
          Tutto lo storico
        </Button>
        <Select
          label="Tipo"
          data-aiuto="magazzino.tipo"
          placeholder="Tutti"
          clearable
          data={Object.entries(TIPI_DOCUMENTO).map(([k, v]) => ({ value: k, label: v.breve }))}
          value={tipo}
          onChange={(v) => imposta('tipo', v)}
          size="md"
        />
        <Select
          label="Contiene l'articolo"
          description="Solo i documenti con questo articolo"
          data-aiuto="magazzino.contiene"
          placeholder="Cerca per codice o descrizione"
          data={articoli.map((a) => ({ value: a.id, label: `${a.codice} · ${a.descrizione}` }))}
          value={criteri.articolo}
          onChange={(v) => imposta('articolo', v)}
          searchable
          clearable
          limit={50}
          nothingFoundMessage="Nessun articolo"
          size="md"
          style={{ flex: '1 1 300px' }}
        />
        {articolo && (
          <Button size="md" variant="light" color="indigo" onClick={() => navigate(`/storia/${articolo.id}`)} data-aiuto="magazzino.storia">
            Storia completa dell'articolo →
          </Button>
        )}
      </Group>
      {etichette.length > 0 && (
        <Alert color="violet" variant="light" p="xs" data-aiuto="magazzino.filtri-report">
          <Group gap="xs" wrap="wrap">
            <Text size="sm" fw={600}>Filtri sul contenuto:</Text>
            {etichette.map((e) => (
              <Badge key={e.chiave} size="lg" variant="white" color="violet" rightSection={<CloseButton size="xs" aria-label={`Togli ${e.testo}`} onClick={() => imposta(e.chiave, null)} />}>
                {e.testo}
              </Badge>
            ))}
            <Text size="xs" c="dimmed">Esclusi i documenti annullati. Apri un documento per correggerlo: tornando indietro l'elenco si aggiorna.</Text>
          </Group>
        </Alert>
      )}
      <Text size="sm" c="dimmed">
        Per trovare i documenti che contengono un articolo scegli «Contiene l'articolo», oppure scrivi nella casella «Cerca nella
        tabella» (cerca anche nel contenuto dei documenti).
      </Text>
      <TabellaDati
        titolo="Documenti di magazzino"
        colonne={colonne}
        righe={elenco}
        chiave={(d) => d.id}
        onRiga={(d) => navigate(`/magazzino/${d.id}`)}
        contesto={[
          `Struttura: ${struttura.nome}`,
          `Periodo: dal ${fData(dal)} al ${fData(al)}${tipo ? ` · tipo ${TIPI_DOCUMENTO[tipo as TipoDocumento]?.breve}` : ''}`,
          ...(articolo ? [`Documenti che contengono ${articolo.codice} · ${articolo.descrizione}`] : []),
          ...etichette.map((e) => e.testo),
        ]}
        minWidth={860}
        vuoto={filtroRighe || repartoFiltro ? 'Nessun documento del periodo corrisponde ai filtri.' : 'Nessun documento nel periodo.'}
        piede={(f) => {
          const validi = f.filter((d) => !d.annullato);
          const tot = (k: 'v' | 'qCorr' | 'vCorr') => validi.reduce((t, d) => t.plus(totali.get(d.id)?.[k] ?? 0), new Big(0));
          return [{
            id: '', tipo: '' as TipoDocumento, numero: null, anno: null, data: '', reparto_id: null, reparto: null, ricevuto_da: 'Totale (esclusi annullati)', annullato: 0,
            piede: tot('v'),
            ...(filtroRighe ? { qCorrPiede: tot('qCorr'), vCorrPiede: tot('vCorr'), nCorrPiede: validi.reduce((t, d) => t + (totali.get(d.id)?.nCorr ?? 0), 0) } : {}),
          }];
        }}
      />
    </Stack>
  );
}
