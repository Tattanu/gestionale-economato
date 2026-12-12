import {
  ActionIcon,
  Alert,
  Autocomplete,
  Badge,
  Button,
  Group,
  Modal,
  Paper,
  SegmentedControl,
  Select,
  Stack,
  Text,
  TextInput,
  Textarea,
  Title,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { CercaArticolo, type ArticoloScelto } from '../../components/CercaArticolo';
import { SelectConNuovo } from '../../components/SelectConNuovo';
import { StampaDocumento } from '../../components/StampaDocumento';
import { giacenzePerRiga, type GiacenzaRiga } from '../../lib/calcoli/giacenzaDocumento';
import { creaReparto, creaTipoReparto, useTipiReparto } from '../../lib/dati/elenchi';
import { Big, daDatabase, leggiInput } from '../../lib/decimale';
import { PERDITE, TIPI_DOCUMENTO, VENDITA_DIRETTA, type TipoDocumento } from '../../lib/dominio';
import { data as fData, euro, oggiRoma, quantita as fQuantita } from '../../lib/formato';
import { normalizzaNumeroDdt } from '../../lib/fatture/ddt';
import { db } from '../../lib/powersync/db';
import { useSessione } from '../../lib/sessione';
import { ArticoloNuovoDdt, CampoFornitore, type FornitoreDdt } from './ComponentiDdt';
import { TRASPORTO_VUOTO, ritiroPerCampo, trasportoPerDatabase, type Trasporto } from '../../lib/dati/trasporto';
import { CampiTrasporto, CampoMotivo, SceltaFattura } from './ComponentiReso';
import { Inventario } from './Inventario';
import { InventarioReparto } from './InventarioReparto';

interface RigaEdit {
  id: string;
  nuova: boolean;
  articolo_id: string;
  codice: string;
  descrizione: string;
  um_acquisto: string;
  um_uscita: string;
  fattore: string;
  quantita: string; // testo digitato (formato italiano)
  unita: string;
  destinazione: string | null;
  /** testo scritto quando l'elenco delle destinazioni non era ancora arrivato */
  destinazioneScritta?: string;
  prezzo: string; // carichi: € per unità scelta (digitato)
  scadenza: string;
  lotto: string;
  annullata: boolean;
  originale?: string; // per capire se è cambiata
  valore?: { importo: string; provvisorio: number } | null;
  /** quantità in unità di uscita salvata in precedenza (per togliere il documento dalla giacenza del server) */
  qSalvata?: string | null;
  /** Fase 3e: abbuoni delle note di credito sul lotto */
  abbuonato?: string | null;
  /** Fase 3f, reso: valore riconosciuto dalla nota di credito */
  valoreNota?: string | null;
  /** Fase 3f, reso: valore proposto dal programma (si aggiorna finché l'operatore non lo cambia) */
  proposto?: string;
  /** Fase 4a, reso dal reparto: riga dello spostamento d'origine (null = senza origine, all'ultimo costo) */
  origine?: string | null;
}

/** Fase 4a: riga di uno spostamento verso il reparto, possibile origine di un reso. */
interface Origine {
  id: string;
  articolo_id: string;
  data: string;
  numero: number | null;
  anno: number | null;
  quantita_uscita: string;
  destinazione: string | null;
  importo: string | null;
  /** quantità già restituita con altri resi */
  reso: string | null;
}

const restituibile = (o: Origine) => (daDatabase(o.quantita_uscita) ?? new Big(0)).minus(daDatabase(o.reso) ?? 0);

interface DocDb {
  id: string;
  tipo: TipoDocumento;
  numero: number | null;
  anno: number | null;
  data: string;
  reparto_id: string | null;
  ricevuto_da: string | null;
  note: string | null;
  annullato: number;
  motivo_annullo: string | null;
  consegnato_da: string | null;
  struttura_id: string;
  fattura_id: string | null;
  fornitore_id: string | null;
  numero_ddt: string | null;
  // Fase 3f: reso al fornitore e distruzione
  nota_id: string | null;
  motivo_id: string | null;
  indirizzo_destinatario: string | null;
  causale_trasporto: string | null;
  trasportatore: string | null;
  ritiro_il: string | null;
  colli: number | null;
  peso: string | null;
  aspetto_beni: string | null;
  porto: string | null;
}

const trasportoDaDoc = (d: DocDb): Trasporto => ({
  indirizzo_destinatario: d.indirizzo_destinatario ?? '',
  causale_trasporto: d.causale_trasporto ?? '',
  trasportatore: d.trasportatore ?? '',
  ritiro_il: ritiroPerCampo(d.ritiro_il),
  colli: d.colli === null || d.colli === undefined ? '' : String(d.colli),
  peso: d.peso ?? '',
  aspetto_beni: d.aspetto_beni ?? '',
  porto: d.porto ?? '',
});

const firma = (r: RigaEdit) => JSON.stringify([r.articolo_id, r.quantita, r.unita, r.destinazione, r.prezzo, r.scadenza, r.lotto, r.annullata, r.origine ?? null]);

function quantitaUscita(r: RigaEdit): Big | null {
  const q = leggiInput(r.quantita);
  if (!q) return null;
  return r.unita === r.um_uscita ? q : q.times(daDatabase(r.fattore) ?? 1);
}

/** Valore della riga: carichi = quantità × prezzo; uscite = valore calcolato dal server o stima. */
function importoCarico(r: RigaEdit): Big | null {
  const q = leggiInput(r.quantita);
  const p = leggiInput(r.prezzo);
  if (!q || !p) return null;
  return q.times(p).round(2, Big.roundHalfUp);
}

/** Giacenza attuale e dopo il documento; in rosso se negativa (consentito, D1). */
function Giacenza({ g, unita, nuovo, carico }: { g: GiacenzaRiga; unita: string; nuovo: boolean; carico: boolean }) {
  const casella = (etichetta: string, v: Big, testId: string) => {
    const neg = v.lt(0);
    return (
      <Paper withBorder px="xs" py={4} bg={neg ? 'var(--mantine-color-red-light)' : undefined} style={neg ? { borderColor: 'var(--mantine-color-red-6)' } : undefined} data-testid={testId}>
        <Text size="xs" c={neg ? 'var(--mantine-color-red-text)' : 'dimmed'}>{etichetta}</Text>
        <Text fw={700} c={neg ? 'var(--mantine-color-red-text)' : undefined} style={{ whiteSpace: 'nowrap' }}>
          {fQuantita(v)} {unita}
        </Text>
      </Paper>
    );
  };
  return (
    <Group gap="xs" wrap="nowrap" align="stretch" data-aiuto="documento.giacenza">
      {casella(nuovo ? 'Giacenza attuale' : 'Giacenza senza questo documento', g.attuale, 'giacenza-attuale')}
      {casella(carico ? 'Dopo il carico' : 'Dopo questo documento', g.dopo, 'giacenza-dopo')}
      {g.dopo.lt(0) && !g.attuale.lt(0) && (
        <Text size="xs" c="var(--mantine-color-red-text)" maw={170} style={{ alignSelf: 'center' }}>
          Esce più della giacenza: consentito, valore provvisorio fino al prossimo carico.
        </Text>
      )}
    </Group>
  );
}

/** Reso (Fase 3f): valore proposto, € per unità di uscita: costo dei lotti della fattura scelta, altrimenti l'ultimo costo. */
function costoPropostoReso(
  articoloId: string,
  costiFattura: { articolo_id: string; valore: string; quantita: string }[],
  ultimoCosto: Map<string, string | null>,
): Big | null {
  const c = costiFattura.find((x) => x.articolo_id === articoloId);
  const q = daDatabase(c?.quantita ?? null);
  if (c && q && q.gt(0)) return (daDatabase(c.valore) ?? new Big(0)).div(q);
  return daDatabase(ultimoCosto.get(articoloId) ?? null);
}

const prezzoTesto = (v: Big | null) => (v ? v.toFixed(4).replace(/0+$/, '').replace(/\.$/, '').replace('.', ',') : '');

/** Reso (Fase 3f): costo della merce uscita, calcolato dal server, e differenza che va sulle perdite. */
function PerditaReso({ v, salvata }: { v?: { importo: string; perdita: string | null }; salvata: boolean }) {
  if (!v || !salvata) return null;
  const perdita = daDatabase(v.perdita);
  const testo = !perdita || perdita.eq(0)
    ? ' · nessuna differenza'
    : ` · differenza ${euro(perdita.abs())} ${perdita.gt(0) ? 'in più sulle perdite' : 'in meno sulle perdite (il fornitore riconosce di più)'}`;
  return (
    <Text size="xs" c={perdita?.gt(0) ? 'var(--mantine-color-red-text)' : 'dimmed'} mt={4} data-testid="perdita-reso">
      Costo della merce uscita dal magazzino: {euro(v.importo)}{testo}
    </Text>
  );
}

/** Pagina di un documento di magazzino; l'inventario (Fase 4b) ha una pagina sua. */
export function Documento() {
  const { id, tipo: tipoNuovo } = useParams();
  const { data: tipi } = useQuery<{ tipo: string }>('SELECT tipo FROM documenti WHERE id = ?', [id ?? '']);
  const tipo = id ? tipi[0]?.tipo : tipoNuovo;
  if (tipo === 'inventario') return <Inventario id={id} />;
  if (tipo === 'inventario_reparto') return <InventarioReparto id={id} />;
  return <DocumentoMovimento key={id ?? tipoNuovo} />;
}

function DocumentoMovimento() {
  const { id, tipo: tipoNuovo } = useParams();
  const navigate = useNavigate();
  const { struttura, utenteId, ruolo, gestisceStruttura } = useSessione();
  const nuovo = !id;

  const { data: docs } = useQuery<DocDb>('SELECT * FROM documenti WHERE id = ?', [id ?? '']);
  const doc = docs[0] ?? null;
  const tipo = (doc?.tipo ?? tipoNuovo) as TipoDocumento;
  const info = TIPI_DOCUMENTO[tipo];
  const strutturaId = doc?.struttura_id ?? struttura?.id ?? '';

  const { data: reparti } = useQuery<{ id: string; nome: string; destinazioni_ammesse: string }>(
    'SELECT id, nome, destinazioni_ammesse FROM reparti WHERE struttura_id = ? AND attivo = 1 ORDER BY nome',
    [strutturaId],
  );
  const { data: tipiBudget, isLoading: caricaBudget } = useQuery<{ codice: string; nome: string }>(
    "SELECT codice, nome FROM tipi_budget WHERE attivo = 1 AND codice <> 'materiale_consumo' ORDER BY ordine",
  );
  const { data: modo } = useQuery<{ scarico_materiale_consumo: string }>(
    'SELECT scarico_materiale_consumo FROM strutture WHERE id = ?',
    [strutturaId],
  );

  const [data, setData] = useState(oggiRoma());
  const [repartoId, setRepartoId] = useState<string | null>(null);
  const [ricevutoDa, setRicevutoDa] = useState('');
  const [note, setNote] = useState('');
  const [righe, setRighe] = useState<RigaEdit[]>([]);
  const [caricato, setCaricato] = useState(nuovo);
  const [errore, setErrore] = useState<string | null>(null);
  const [annullo, setAnnullo] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  // reparto scritto prima che l'elenco dei reparti fosse pronto: si sceglie appena arriva
  const [repartoScritto, setRepartoScritto] = useState<string | null>(null);
  // reparto nuovo creato al volo (economo e amministratore): il suo tipo
  const tipiReparto = useTipiReparto();
  const [tipoNuovoReparto, setTipoNuovoReparto] = useState<string | null>('altro');
  // Fase 3d: carico da DDT (fornitore e numero del DDT, articolo nuovo dal DDT)
  const ddt = tipo === 'carico_ddt';
  const [fornitoreId, setFornitoreId] = useState<string | null>(null);
  const [numeroDdt, setNumeroDdt] = useState('');
  const [articoloNuovo, setArticoloNuovo] = useState(false);
  const { data: fornitoriScelti } = useQuery<FornitoreDdt>('SELECT id, ragione_sociale, sigla FROM fornitori WHERE id = ?', [fornitoreId ?? '']);
  const fornitore = fornitoriScelti[0] ?? null;
  // Fase 3f: reso al fornitore (fattura d'acquisto facoltativa, dati di trasporto) e distruzione (motivo)
  const reso = tipo === 'reso_fornitore';
  const distruzione = tipo === 'distruzione';
  const [fatturaId, setFatturaId] = useState<string | null>(null);
  const [motivoId, setMotivoId] = useState<string | null>(null);
  const [trasporto, setTrasporto] = useState<Trasporto>(TRASPORTO_VUOTO);
  // costo dei lotti della fattura scelta, per proporre il valore del reso (€ per unità di uscita)
  const { data: costiFattura } = useQuery<{ articolo_id: string; valore: string; quantita: string }>(
    `SELECT rd.articolo_id,
            sum(rd.importo - coalesce((SELECT sum(ab.importo) FROM abbuoni ab WHERE ab.riga_documento_id = rd.id AND ab.annullato = 0), 0)) AS valore,
            sum(rd.quantita_uscita) AS quantita
       FROM righe_documento rd JOIN documenti d ON d.id = rd.documento_id
      WHERE d.fattura_id = ? AND d.tipo IN ('carico_fattura', 'carico_ddt') AND d.annullato = 0 AND rd.annullata = 0 AND rd.importo IS NOT NULL
      GROUP BY rd.articolo_id`,
    [reso ? (fatturaId ?? '') : ''],
  );
  const { data: resiPrecedenti } = useQuery<{ indirizzo_destinatario: string | null; trasportatore: string | null }>(
    `SELECT indirizzo_destinatario, trasportatore FROM documenti
      WHERE tipo = 'reso_fornitore' AND fornitore_id = ? AND id <> ? ORDER BY creato_il DESC LIMIT 20`,
    [reso ? (fornitoreId ?? '') : '', id ?? ''],
  );
  // Fase 4a: reso dal reparto; le possibili origini sono gli spostamenti verso quel reparto, dal più recente
  const resoReparto = tipo === 'reso_reparto';
  const conReparto = tipo === 'spostamento' || resoReparto;
  const { data: origini } = useQuery<Origine>(
    `SELECT rd.id, rd.articolo_id, d.data, d.numero, d.anno, rd.quantita_uscita, rd.destinazione, v.importo,
            (SELECT sum(x.quantita_uscita) FROM righe_documento x JOIN documenti dx ON dx.id = x.documento_id
              WHERE x.riga_origine_id = rd.id AND x.annullata = 0 AND dx.annullato = 0 AND dx.id <> ?) AS reso
       FROM righe_documento rd JOIN documenti d ON d.id = rd.documento_id
       LEFT JOIN valorizzazioni v ON v.id = rd.id
      WHERE d.tipo = 'spostamento' AND d.struttura_id = ? AND d.reparto_id = ? AND d.annullato = 0 AND rd.annullata = 0
      ORDER BY d.data DESC, rd.creato_il DESC LIMIT 1000`,
    [id ?? '', strutturaId, resoReparto ? (repartoId ?? '') : ''],
  );
  const { data: notaAbbinata } = useQuery<{ id: string; numero: string; data: string }>(
    'SELECT id, numero, data FROM fatture WHERE id = ?',
    [doc?.nota_id ?? ''],
  );

  // carica il documento esistente una volta
  useEffect(() => {
    if (nuovo || !doc || caricato) return;
    (async () => {
      setData(doc.data);
      setRepartoId(doc.reparto_id);
      setRicevutoDa(doc.ricevuto_da ?? '');
      setNote(doc.note ?? '');
      setFornitoreId(doc.fornitore_id);
      setNumeroDdt(doc.numero_ddt ?? '');
      setFatturaId(doc.tipo === 'reso_fornitore' ? doc.fattura_id : null);
      setMotivoId(doc.motivo_id);
      setTrasporto(trasportoDaDoc(doc));
      const rs = await db.getAll<{
        id: string;
        articolo_id: string;
        quantita: string;
        quantita_uscita: string | null;
        unita: string;
        destinazione: string | null;
        importo: string | null;
        scadenza: string | null;
        lotto: string | null;
        annullata: number;
        codice: string;
        descrizione: string;
        um_acquisto: string;
        um_uscita: string;
        fattore: string;
        vimporto: string | null;
        vprovv: number | null;
        abbuonato: string | null;
        valore_nota: string | null;
        riga_origine_id: string | null;
      }>(
        `SELECT rd.id, rd.articolo_id, rd.quantita, rd.quantita_uscita, rd.unita, rd.destinazione, rd.importo, rd.scadenza, rd.lotto, rd.annullata,
                a.codice, a.descrizione, a.um_acquisto, a.um_uscita, a.fattore_conversione AS fattore,
                v.importo AS vimporto, v.provvisorio AS vprovv, rd.valore_nota, rd.riga_origine_id,
                (SELECT sum(ab.importo) FROM abbuoni ab WHERE ab.riga_documento_id = rd.id AND ab.annullato = 0) AS abbuonato
         FROM righe_documento rd JOIN articoli a ON a.id = rd.articolo_id
         LEFT JOIN valorizzazioni v ON v.id = rd.id
         WHERE rd.documento_id = ? ORDER BY rd.creato_il, rd.id`,
        [doc.id],
      );
      setRighe(
        rs.map((r) => {
          const q = daDatabase(r.quantita) ?? new Big(0);
          const imp = daDatabase(r.importo);
          const riga: RigaEdit = {
            id: r.id,
            nuova: false,
            articolo_id: r.articolo_id,
            codice: r.codice,
            descrizione: r.descrizione,
            um_acquisto: r.um_acquisto,
            um_uscita: r.um_uscita,
            fattore: r.fattore,
            quantita: fQuantita(q),
            unita: r.unita,
            destinazione: r.destinazione,
            prezzo: imp && q.gt(0) ? imp.div(q).toFixed(4).replace(/0+$/, '').replace(/\.$/, '').replace('.', ',') : '',
            scadenza: r.scadenza ?? '',
            lotto: r.lotto ?? '',
            annullata: Boolean(r.annullata),
            valore: r.vimporto != null ? { importo: r.vimporto, provvisorio: r.vprovv ?? 0 } : null,
            qSalvata: r.annullata ? null : r.quantita_uscita,
            abbuonato: r.abbuonato,
            valoreNota: r.valore_nota,
            origine: r.riga_origine_id,
          };
          return { ...riga, originale: firma(riga) };
        }),
      );
      setCaricato(true);
    })();
  }, [nuovo, doc, caricato]);

  // valori aggiornati dal server mentre la pagina è aperta
  const { data: valori } = useQuery<{ id: string; importo: string; provvisorio: number; perdita: string | null }>(
    'SELECT id, importo, provvisorio, perdita FROM valorizzazioni WHERE documento_id = ?',
    [id ?? ''],
  );
  const { data: costi } = useQuery<{ articolo_id: string; ultimo_costo: string | null; quantita: string }>(
    'SELECT articolo_id, ultimo_costo, quantita FROM giacenze WHERE struttura_id = ?',
    [strutturaId],
  );
  useEffect(() => {
    if (!repartoScritto || repartoId || reparti.length === 0) return;
    const t = repartoScritto.toLowerCase();
    const r = reparti.find((x) => x.nome.toLowerCase().startsWith(t)) ?? reparti.find((x) => x.nome.toLowerCase().includes(t));
    if (r) setRepartoId(r.id);
    setRepartoScritto(null);
  }, [repartoScritto, repartoId, reparti]);
  const reparto = reparti.find((r) => r.id === repartoId);
  const ammesse: string[] = (() => {
    try {
      return JSON.parse(reparto?.destinazioni_ammesse ?? '[]');
    } catch {
      return [];
    }
  })();
  // le perdite si scrivono con la distruzione, non con lo spostamento
  const opzioniDest = [
    ...tipiBudget.filter((t) => t.codice !== PERDITE).map((t) => ({ value: t.codice, label: t.nome })),
    { value: VENDITA_DIRETTA.valore, label: VENDITA_DIRETTA.etichetta },
  ].filter((o) => ammesse.length === 0 || ammesse.includes(o.value));
  // destinazione scritta prima che arrivasse l'elenco dei budget: si applica appena l'elenco c'è
  useEffect(() => {
    if (caricaBudget || (repartoScritto && !repartoId)) return;
    if (!righe.some((r) => r.destinazioneScritta)) return;
    setRighe((rs) =>
      rs.map((r) => {
        if (!r.destinazioneScritta) return r;
        const t = r.destinazioneScritta;
        const d = opzioniDest.find((o) => o.label.toLowerCase().startsWith(t)) ?? opzioniDest.find((o) => o.label.toLowerCase().includes(t));
        return { ...r, destinazione: r.destinazione ?? d?.value ?? null, destinazioneScritta: undefined };
      }),
    );
  });
  const ultimoCosto = useMemo(() => new Map(costi.map((c) => [c.articolo_id, c.ultimo_costo])), [costi]);
  // reso: il valore proposto segue la fattura scelta, anche se i suoi costi arrivano dopo l'articolo o la fattura
  // cambia dopo; un valore cambiato dall'operatore non si tocca più
  useEffect(() => {
    if (!reso) return;
    setRighe((rs) => {
      let cambiate = false;
      const nuove = rs.map((r) => {
        if (!r.nuova || r.proposto === undefined || r.prezzo !== r.proposto) return r;
        const p = prezzoTesto(costoPropostoReso(r.articolo_id, costiFattura, ultimoCosto));
        if (p === r.prezzo) return r;
        cambiate = true;
        return { ...r, prezzo: p, proposto: p };
      });
      return cambiate ? nuove : rs;
    });
  }, [reso, costiFattura, ultimoCosto]);
  const giacenzaServer = useMemo(() => new Map(costi.map((c) => [c.articolo_id, daDatabase(c.quantita) ?? new Big(0)])), [costi]);
  const { data: nomiRicevuti } = useQuery<{ ricevuto_da: string }>(
    `SELECT DISTINCT ricevuto_da FROM documenti WHERE struttura_id = ? AND reparto_id = ? AND ricevuto_da IS NOT NULL AND ricevuto_da <> ''
     ORDER BY creato_il DESC LIMIT 20`,
    [strutturaId, repartoId ?? ''],
  );

  if (!info) return <Text>Tipo di documento sconosciuto.</Text>;
  if (!nuovo && !doc) return <Text>Documento non trovato (forse non ancora sincronizzato).</Text>;

  const puoScrivere = gestisceStruttura || (ruolo === 'magazziniere' && !info.soloEconomo);
  // il carico da fattura si crea e si corregge solo dalla fattura: qui si consulta
  const daFattura = tipo === 'carico_fattura';
  // DDT già abbinato alla fattura: quantità e valori vengono dalla fattura
  const ddtAbbinato = ddt && Boolean(doc?.fattura_id);
  // reso con la nota di credito abbinata: il valore viene dalla nota (per correggerlo si annulla la nota)
  const resoChiuso = reso && Boolean(doc?.nota_id);
  const sola = !puoScrivere || Boolean(doc?.annullato) || daFattura || ddtAbbinato || resoChiuso;
  // distruzione: proposte le perdite, oppure un altro budget (es. merce rovinata durante la cena)
  const opzioniDistruzione = [
    ...tipiBudget.filter((t) => t.codice === PERDITE),
    ...tipiBudget.filter((t) => t.codice !== PERDITE),
  ].map((t) => ({ value: t.codice, label: t.nome }));
  const costoReso = (articoloId: string) => costoPropostoReso(articoloId, costiFattura, ultimoCosto);
  const consumoAlCarico = modo[0]?.scarico_materiale_consumo === 'al_carico';

  /** Fase 4a: origini possibili di un articolo (spostamenti verso il reparto fino al giorno del reso) */
  const originiDi = (articoloId: string) => origini.filter((o) => o.articolo_id === articoloId && o.data <= data);
  /** quantità che resta da restituire per un'origine, contando anche le altre righe di questo documento */
  const restaDa = (o: Origine, rigaId: string) =>
    righe
      .filter((x) => x.id !== rigaId && !x.annullata && x.origine === o.id)
      .reduce((t, x) => t.minus(quantitaUscita(x) ?? 0), restituibile(o));
  const aggiungi = (a: ArticoloScelto) => {
    const ultima = [...righe].reverse().find((r) => !r.annullata);
    // reso dal reparto: proposto l'ultimo spostamento di quell'articolo con merce ancora da restituire
    const nuovoId = crypto.randomUUID();
    const proposta = resoReparto ? (originiDi(a.id).find((o) => restaDa(o, nuovoId).gt(0)) ?? null) : null;
    setRighe((rs) => [
      ...rs,
      {
        id: nuovoId,
        nuova: true,
        articolo_id: a.id,
        codice: a.codice,
        descrizione: a.descrizione,
        um_acquisto: a.um_acquisto,
        um_uscita: a.um_uscita,
        fattore: a.fattore_conversione,
        quantita: '',
        unita: a.um_uscita,
        destinazione:
          tipo === 'spostamento' ? (ultima?.destinazione ?? (ammesse.length === 1 ? ammesse[0] : null))
            : distruzione ? PERDITE : resoReparto ? (proposta?.destinazione ?? null) : null,
        destinazioneScritta: tipo === 'spostamento' ? ultima?.destinazioneScritta : undefined,
        prezzo: reso ? prezzoTesto(costoReso(a.id)) : '',
        proposto: reso ? prezzoTesto(costoReso(a.id)) : undefined,
        origine: resoReparto ? (proposta?.id ?? null) : undefined,
        scadenza: '',
        lotto: '',
        annullata: false,
      },
    ]);
  };
  const cambia = (rid: string, campi: Partial<RigaEdit>) => setRighe((rs) => rs.map((r) => (r.id === rid ? { ...r, ...campi } : r)));
  const togli = (r: RigaEdit) =>
    r.nuova ? setRighe((rs) => rs.filter((x) => x.id !== r.id)) : cambia(r.id, { annullata: !r.annullata });

  const valoreRiga = (r: RigaEdit): { v: Big | null; provv: boolean } => {
    // reso: il valore riconosciuto dalla nota, oppure quello scritto; vuoto = il costo della merce che esce
    if (reso && r.valoreNota) return { v: new Big(r.valoreNota), provv: false };
    if (reso && r.prezzo.trim()) return { v: importoCarico(r), provv: false };
    if (info.carico) {
      const v = importoCarico(r);
      if (v || !ddt || r.prezzo.trim()) return { v, provv: false };
      // DDT senza prezzo: ultimo costo noto, provvisorio fino alla fattura
      const q = quantitaUscita(r);
      const c = daDatabase(ultimoCosto.get(r.articolo_id) ?? null);
      return { v: q && c ? q.times(c).round(2, Big.roundHalfUp) : null, provv: true };
    }
    const srv = valori.find((v) => v.id === r.id);
    // reso dal reparto: il server lo registra come speso negativo; qui si mostra il valore che rientra
    if (srv && r.originale === firma(r)) return { v: resoReparto ? new Big(srv.importo).abs() : new Big(srv.importo), provv: Boolean(srv.provvisorio) };
    const q = quantitaUscita(r);
    const o = resoReparto && r.origine ? origini.find((x) => x.id === r.origine) : undefined;
    const qo = daDatabase(o?.quantita_uscita ?? null);
    const vo = daDatabase(o?.importo ?? null);
    const c = o && qo && vo && qo.gt(0) ? vo.div(qo) : daDatabase(ultimoCosto.get(r.articolo_id) ?? null);
    return { v: q && c ? q.times(c).round(2, Big.roundHalfUp) : null, provv: true };
  };
  const giacenze = giacenzePerRiga(
    righe.map((r) => ({ id: r.id, articolo_id: r.articolo_id, quantitaUscita: quantitaUscita(r), annullata: r.annullata, qSalvata: r.qSalvata })),
    giacenzaServer,
    info.carico || resoReparto,
    Boolean(doc?.numero) && !doc?.annullato,
  );
  const attive = righe.filter((r) => !r.annullata);
  // giacenza iniziale di merce che c'è già (es. rimasta dalla stagione scorsa): risulterebbe doppia (12/12/2026)
  const giaInGiacenza = tipo === 'giacenza_iniziale' && !sola
    ? [...new Set(attive.filter((r) => giacenze.get(r.id)?.attuale.gt(0)).map((r) => r.codice))]
    : [];
  const testataCambiata = (d: DocDb) =>
    d.data !== data || d.reparto_id !== repartoId || (d.ricevuto_da ?? '') !== ricevutoDa.trim() || (d.note ?? '') !== note.trim() ||
    ((ddt || reso) && d.fornitore_id !== fornitoreId) || (ddt && (d.numero_ddt ?? '') !== numeroDdt.trim()) ||
    (reso && (d.fattura_id !== fatturaId ||
      JSON.stringify(trasportoPerDatabase(trasportoDaDoc(d))) !== JSON.stringify(trasportoPerDatabase(trasporto)))) ||
    (distruzione && d.motivo_id !== motivoId);
  const modificato = nuovo
    ? righe.length > 0 || Boolean(repartoId) || ricevutoDa.trim() !== '' || note.trim() !== '' || Boolean(fornitoreId) || numeroDdt.trim() !== '' ||
      Boolean(fatturaId) || Boolean(motivoId)
    : Boolean(doc) && caricato && (testataCambiata(doc!) || righe.some((r) => r.nuova || r.originale !== firma(r)));
  // rilegge il documento salvato, scartando le modifiche
  function ricarica() {
    setRighe([]);
    setErrore(null);
    setCaricato(false);
  }
  const totale = attive.reduce((t, r) => t.plus(valoreRiga(r).v ?? 0), new Big(0));
  const totaleProvv = attive.some((r) => valoreRiga(r).provv);

  const salva = async () => {
    setErrore(null);
    if (!data) return setErrore('Indica la data.');
    if (tipo === 'spostamento' && !repartoId) return setErrore('Scegli il reparto che riceve la merce.');
    if (resoReparto && !repartoId) return setErrore('Scegli il reparto che riporta la merce.');
    if (ddt) {
      if (!fornitoreId) return setErrore('Scegli il fornitore del DDT.');
      if (!numeroDdt.trim()) return setErrore('Scrivi il numero del DDT.');
      // lo stesso DDT registrato due volte farebbe entrare due volte la merce
      const n = normalizzaNumeroDdt(numeroDdt);
      const stessi = await db.getAll<{ id: string; numero_ddt: string; data: string }>(
        "SELECT id, numero_ddt, data FROM documenti WHERE tipo = 'carico_ddt' AND struttura_id = ? AND fornitore_id = ? AND annullato = 0 AND id <> ?",
        [strutturaId, fornitoreId, doc?.id ?? ''],
      );
      const doppio = stessi.find((d) => normalizzaNumeroDdt(d.numero_ddt) === n && d.data.slice(0, 4) === data.slice(0, 4));
      if (doppio) return setErrore(`Il DDT n. ${doppio.numero_ddt} del ${fData(doppio.data)} di questo fornitore è già registrato.`);
    }
    if (reso && !fornitoreId) return setErrore('Scegli il fornitore a cui si restituisce la merce.');
    if (distruzione && !motivoId) return setErrore('Scegli il motivo della distruzione (puoi crearne uno nuovo).');
    if (attive.length === 0) return setErrore('Aggiungi almeno un articolo.');
    for (const r of attive) {
      const q = leggiInput(r.quantita);
      if (!q || q.lte(0)) return setErrore(`${r.codice}: quantità non valida.`);
      if (q.c.length - q.e - 1 > 3) return setErrore(`${r.codice}: al massimo 3 decimali.`);
      if (reso && r.prezzo.trim()) {
        const p = leggiInput(r.prezzo);
        if (!p || p.lt(0)) return setErrore(`${r.codice}: valore del reso non valido (puoi anche lasciarlo vuoto).`);
      }
      if (info.carico && !(ddt && !r.prezzo.trim())) {
        const p = leggiInput(r.prezzo);
        if (!p || p.lt(0)) return setErrore(ddt ? `${r.codice}: prezzo non valido (puoi anche lasciarlo vuoto).` : `${r.codice}: indica il prezzo per ${r.unita}.`);
      }
      if (r.destinazione && ammesse.length > 0 && !ammesse.includes(r.destinazione)) {
        return setErrore(`${r.codice}: destinazione non ammessa per il reparto ${reparto?.nome}.`);
      }
    }
    setSalvando(true);
    const adesso = new Date().toISOString();
    const docId = doc?.id ?? crypto.randomUUID();
    try {
      await db.writeTransaction(async (tx) => {
        const testata: Record<string, string | number | null> = {
          data,
          reparto_id: conReparto ? repartoId : null,
          ricevuto_da: ricevutoDa.trim() || null,
          note: note.trim() || null,
          fornitore_id: ddt || reso ? fornitoreId : null,
          numero_ddt: ddt ? numeroDdt.trim() : null,
          // Fase 3f
          ...(reso ? { fattura_id: fatturaId, ...trasportoPerDatabase(trasporto) } : {}),
          ...(distruzione ? { motivo_id: motivoId } : {}),
        };
        const colonne = Object.keys(testata);
        if (nuovo) {
          await tx.execute(
            `INSERT INTO documenti (id, struttura_id, tipo, consegnato_da, annullato, ${colonne.join(', ')}, creato_il, creato_da, modificato_il, modificato_da)
             VALUES (?, ?, ?, ?, 0, ${colonne.map(() => '?').join(', ')}, ?, ?, ?, ?)`,
            [docId, strutturaId, tipo, utenteId, ...colonne.map((c) => testata[c]), adesso, utenteId, adesso, utenteId],
          );
        } else if (doc && testataCambiata(doc)) {
          await tx.execute(
            `UPDATE documenti SET ${colonne.map((c) => `${c} = ?`).join(', ')}, modificato_il = ?, modificato_da = ? WHERE id = ?`,
            [...colonne.map((c) => testata[c]), adesso, utenteId, docId],
          );
        }
        let ordine = 0;
        for (const r of righe) {
          ordine++;
          const q = leggiInput(r.quantita) ?? new Big(0);
          const qU = quantitaUscita(r);
          const imp = info.carico || reso ? importoCarico(r) : null;
          const campi = {
            articolo_id: r.articolo_id,
            quantita: q.toFixed(),
            unita: r.unita,
            quantita_uscita: qU ? qU.round(3).toFixed() : null,
            importo: imp ? imp.toFixed(2) : null,
            destinazione:
              tipo === 'spostamento' || resoReparto ? r.destinazione : tipo === 'scarico_consumo' ? 'materiale_consumo' : distruzione ? (r.destinazione ?? PERDITE) : null,
            riga_origine_id: resoReparto ? (r.origine ?? null) : null,
            scadenza: r.scadenza || null,
            lotto: r.lotto.trim() || null,
            annullata: r.annullata ? 1 : 0,
          };
          if (r.nuova) {
            if (r.annullata) continue;
            // l'ora di creazione fissa l'ordine delle righe per il FIFO
            const creato = new Date(Date.now() + ordine).toISOString();
            const cols = Object.keys(campi);
            await tx.execute(
              `INSERT INTO righe_documento (id, documento_id, struttura_id, ${cols.join(', ')}, creato_il, creato_da, modificato_il, modificato_da)
               VALUES (?, ?, ?, ${cols.map(() => '?').join(', ')}, ?, ?, ?, ?)`,
              [r.id, docId, strutturaId, ...cols.map((c) => campi[c as keyof typeof campi]), creato, utenteId, adesso, utenteId],
            );
          } else if (r.annullata && r.originale !== firma(r)) {
            // riga annullata: si registra solo l'annullamento, il resto della riga salvata non si tocca
            await tx.execute('UPDATE righe_documento SET annullata = 1, modificato_il = ?, modificato_da = ? WHERE id = ?', [adesso, utenteId, r.id]);
          } else if (r.originale !== firma(r)) {
            const cols = Object.keys(campi);
            await tx.execute(
              `UPDATE righe_documento SET ${cols.map((c) => `${c} = ?`).join(', ')}, modificato_il = ?, modificato_da = ? WHERE id = ?`,
              [...cols.map((c) => campi[c as keyof typeof campi]), adesso, utenteId, r.id],
            );
          }
        }
      });
      notifications.show({ color: 'green', message: `${info.breve} salvato.` });
      if (nuovo) navigate('/magazzino');
      else ricarica();
    } catch (e) {
      setErrore((e as Error).message);
    } finally {
      setSalvando(false);
    }
  };

  /**
   * Inserimento senza mouse: Invio passa al campo successivo.
   * Testata (data, reparto, chi riceve) → ricerca articolo → Invio aggiunge l'articolo e porta alla quantità →
   * campi della riga (quantità, destinazione o prezzo/scadenza/lotto) → dall'ultimo si torna alla ricerca, pronti per il prossimo.
   * Ricerca vuota + Invio = pulsante Salva. Ctrl+Invio salva da qualsiasi campo.
   */
  const gestisciInvio = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Enter' || e.shiftKey || e.altKey || e.nativeEvent.isComposing || sola) return;
    const el = e.target as HTMLElement;
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      void salva();
      return;
    }
    const ruolo = el.getAttribute('data-invio');
    if (!ruolo || ruolo === 'salva') return;
    // elenco a discesa aperto con una voce evidenziata: Invio la sceglie e, subito dopo, si va avanti
    const lista = el.getAttribute('aria-expanded') === 'true' ? document.getElementById(el.getAttribute('aria-controls') ?? '') : null;
    const voceScelta = lista?.querySelector('[data-combobox-selected]');
    // «＋ Crea …»: si apre la finestra della voce nuova, il cursore resta lì
    if (voceScelta?.textContent?.startsWith('＋ Crea')) return;
    const campo = el.getAttribute('data-campo');
    const scritto = (el as HTMLInputElement).value?.trim().toLowerCase() ?? '';
    const corrisponde = <T extends { label: string }>(xs: T[]) =>
      xs.find((x) => x.label.toLowerCase().startsWith(scritto)) ?? xs.find((x) => x.label.toLowerCase().includes(scritto));
    /**
     * Reparto e destinazione: la scelta la registra il documento, senza aspettare l'elenco (con Invio premuto subito
     * dopo aver scritto, l'elenco poteva non avere ancora aggiornato la voce evidenziata e la scelta si perdeva).
     * Vale la voce evidenziata (anche scelta con le frecce) se corrisponde al testo scritto; altrimenti la prima voce
     * che corrisponde al testo.
     */
    const scegli = <T extends { value: string; label: string }>(xs: T[]): T | undefined => {
      const evidenziata = xs.find((x) => x.value === voceScelta?.getAttribute('value'));
      if (evidenziata && (!scritto || evidenziata.label.toLowerCase().includes(scritto))) return evidenziata;
      return scritto ? corrisponde(xs) : undefined;
    };
    let gestita = false;
    if (campo === 'reparto') {
      const r = scegli(reparti.map((x) => ({ value: x.id, label: x.nome })));
      if (r) {
        if (r.value !== repartoId) setRepartoId(r.value);
        gestita = true;
      } else if (scritto && reparti.length === 0) setRepartoScritto(scritto);
    }
    if (campo?.startsWith('destinazione:')) {
      const rid = campo.slice('destinazione:'.length);
      const d = scegli(opzioniDest);
      if (caricaBudget && scritto) {
        cambia(rid, { destinazioneScritta: scritto });
        gestita = true;
      } else if (d) {
        cambia(rid, { destinazione: d.value });
        gestita = true;
      }
    }
    // altri elenchi: la voce evidenziata la sceglie l'elenco stesso
    const sceglieVoce = Boolean(voceScelta) && !gestita;
    const radice = e.currentTarget;
    const vai = (dest: HTMLElement | null | undefined) => {
      if (!dest) return;
      const sposta = () => {
        dest.focus();
        if (dest instanceof HTMLInputElement && dest.type !== 'date') dest.select();
      };
      if (sceglieVoce) {
        setTimeout(sposta, 0); // prima l'elenco registra la scelta
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      sposta();
    };
    const utilizzabili = (xs: NodeListOf<HTMLElement>) => [...xs].filter((x) => !(x as HTMLInputElement).disabled && x.offsetParent !== null);
    const cerca = radice.querySelector<HTMLElement>('[data-invio="cerca"]');
    if (ruolo === 'cerca') {
      if ((el as HTMLInputElement).value.trim() === '' && attive.length > 0) vai(radice.querySelector<HTMLElement>('[data-invio="salva"]'));
      return; // con del testo ci pensa la ricerca: aggiunge l'articolo
    }
    if (ruolo === 'testa') {
      const campi = utilizzabili(radice.querySelectorAll('[data-invio="testa"], [data-invio="cerca"]'));
      vai(campi[campi.indexOf(el) + 1] ?? cerca);
      return;
    }
    if (ruolo === 'riga') {
      const campi = utilizzabili(el.closest('[data-riga]')!.querySelectorAll('[data-invio="riga"]'));
      vai(campi[campi.indexOf(el) + 1] ?? cerca);
    }
  };
  // seleziona tutto entrando nel campo: si scrive subito sopra al valore precedente
  const selezionaTutto = (e: React.FocusEvent<HTMLInputElement>) => e.currentTarget.select();

  const confermaAnnullo = async () => {
    if (!doc || !annullo?.trim()) return;
    await db.execute('UPDATE documenti SET annullato = 1, motivo_annullo = ?, modificato_il = ?, modificato_da = ? WHERE id = ?', [
      annullo.trim(), new Date().toISOString(), utenteId, doc.id,
    ]);
    setAnnullo(null);
    notifications.show({ message: 'Documento annullato: resta nello storico, non conta più nei valori.' });
  };

  const numero = doc?.numero ? `n. ${doc.anno}/${String(doc.numero).padStart(4, '0')}` : nuovo ? 'nuovo' : 'numero provvisorio (in attesa di invio)';

  return (
    <Stack maw={1100} onKeyDownCapture={gestisciInvio}>
      <Group justify="space-between" wrap="wrap">
        <div>
          <Title order={2}>{info.etichetta}</Title>
          <Text c="dimmed">
            {numero}
            {doc?.annullato ? ' · ANNULLATO' : ''}
          </Text>
        </div>
        <Group>
          <Button variant="default" onClick={() => navigate('/magazzino')}>Torna all'elenco</Button>
          {!nuovo && doc && (
            <StampaDocumento
              tipo="magazzino"
              id={doc.id}
              sceltaValori={!info.carico}
              bloccato={modificato ? 'Ci sono modifiche non salvate: salva (o annulla le modifiche) e poi stampa.' : null}
            />
          )}
          {!nuovo && !sola && <Button color="red" variant="light" onClick={() => setAnnullo('')} data-aiuto="documento.annulla-documento">Annulla documento</Button>}
        </Group>
      </Group>
      <Text size="sm" c="dimmed">{info.descrizione}</Text>
      {doc?.annullato ? <Alert color="red">Annullato: {doc.motivo_annullo}</Alert> : null}
      {!nuovo && !sola && (
        <Alert color="blue" variant="light" title="Puoi modificare questo documento">
          Aggiungi articoli nel riquadro qui sotto, cambia quantità o destinazioni, togli una riga con ✕, poi premi «Salva modifiche».
          Ogni correzione resta nel registro modifiche.
        </Alert>
      )}
      {daFattura && doc?.fattura_id && (
        <Alert color="blue" variant="light" title="Carico creato da una fattura">
          Si consulta qui; righe e valori vengono dalla fattura.{' '}
          <Link to={`/fatture/${doc.fattura_id}`}>Apri la fattura</Link>
        </Alert>
      )}
      {ddtAbbinato && doc?.fattura_id && (
        <Alert color="blue" variant="light" title="DDT abbinato alla fattura" data-testid="ddt-abbinato">
          Quantità e valori di questo DDT vengono ora dalla fattura (vale la fattura) e lo speso dei giorni passati è ricalcolato.{' '}
          <Link to={`/fatture/${doc.fattura_id}`}>Apri la fattura</Link>
        </Alert>
      )}
      {ddt && !ddtAbbinato && (
        <Alert color="gray" variant="light">
          Il prezzo è facoltativo: senza prezzo la merce vale l'ultimo costo noto, come valore provvisorio. Quando importi la fattura
          di questo fornitore il DDT si abbina e prende quantità e prezzi della fattura.
        </Alert>
      )}
      {resoChiuso && (
        <Alert color="blue" variant="light" title="Reso chiuso dalla nota di credito" data-testid="reso-chiuso">
          Il valore riconosciuto viene dalla nota di credito
          {notaAbbinata[0] ? <> <Link to={`/fatture/${notaAbbinata[0].id}`}>n. {notaAbbinata[0].numero} del {fData(notaAbbinata[0].data)}</Link></> : null};
          la differenza con il costo della merce va sulle perdite. Per correggere il reso si annulla prima la nota.
        </Alert>
      )}
      {resoReparto && !doc?.annullato && !sola && (
        <Alert color="gray" variant="light">
          Per ogni articolo il programma propone l'ultimo spostamento verso questo reparto con merce ancora da restituire: la merce
          rientra allo stesso costo con cui era uscita e lo speso del reparto cala oggi, nel giorno del reso, sulla stessa
          destinazione (puoi cambiarla).
        </Alert>
      )}
      {reso && !resoChiuso && !doc?.annullato && (
        <Alert color="gray" variant="light">
          Il valore del reso è proposto dal costo della merce (della fattura scelta, o l'ultimo costo) e si può cambiare. Quando
          arriva la nota di credito del fornitore la abbini dalla pagina della nota: il suo valore prende il posto di questo.
        </Alert>
      )}
      {!nuovo && doc && !doc.annullato && sola && !daFattura && !ddtAbbinato && !resoChiuso && (
        <Alert color="gray" variant="light">Sola consultazione: il tuo ruolo non può modificare questo tipo di documento.</Alert>
      )}
      {giaInGiacenza.length > 0 && (
        <Alert color="orange" title="Merce già in giacenza" data-testid="giacenza-doppia">
          {giaInGiacenza.slice(0, 5).join(', ')}{giaInGiacenza.length > 5 ? ` e altri ${giaInGiacenza.length - 5}` : ''}: la quantità
          scritta qui si <b>aggiunge</b> a quella già in magazzino. La merce rimasta dalla stagione scorsa prosegue da sola, con i
          suoi costi: per correggere le quantità usa l'<Link to="/magazzino/nuovo/inventario">inventario del magazzino</Link>.
        </Alert>
      )}
      {tipo === 'scarico_consumo' && consumoAlCarico && (
        <Alert color="yellow">
          In questa struttura il materiale di consumo va sul budget al carico della fattura e non resta in giacenza: lo
          scarico diretto non serve (impostazione nella scheda Strutture).
        </Alert>
      )}

      <Paper withBorder p="md">
        <Group grow wrap="wrap" align="start">
          <TextInput data-invio="testa" data-aiuto="documento.data" label={ddt ? 'Data del DDT' : 'Data'} description={ddt ? 'Giorno in cui è arrivata la merce' : 'Giorno del movimento (e del consumo)'} type="date" value={data} onChange={(e) => setData(e.currentTarget.value)} disabled={sola} size="md" />
          {ddt && <CampoFornitore value={fornitoreId} onChange={setFornitoreId} disabled={sola} />}
          {reso && (
            <CampoFornitore
              value={fornitoreId}
              onChange={(f) => {
                if (f !== fornitoreId) setFatturaId(null);
                setFornitoreId(f);
              }}
              disabled={sola}
              descrizione="A chi si restituisce la merce"
            />
          )}
          {reso && <SceltaFattura strutturaId={strutturaId} fornitoreId={fornitoreId} value={fatturaId} onChange={setFatturaId} disabled={sola} />}
          {distruzione && <CampoMotivo value={motivoId} onChange={setMotivoId} disabled={sola} />}
          {ddt && (
            <TextInput data-invio="testa" data-aiuto="ddt.numero" label="Numero del DDT" description="Come è scritto sul documento di trasporto" value={numeroDdt} onChange={(e) => setNumeroDdt(e.currentTarget.value)} disabled={sola} size="md" />
          )}
          {conReparto && (
            <SelectConNuovo
              label={resoReparto ? 'Reparto che restituisce' : 'Reparto che riceve'}
              data-aiuto="documento.reparto"
              data-invio="testa"
              data-campo="reparto"
              selectFirstOptionOnChange
              onFocus={selezionaTutto}
              autoFocus={nuovo}
              description={resoReparto ? 'Da dove torna la merce' : 'Dove va la merce'}
              data={reparti.map((r) => ({ value: r.id, label: r.nome }))}
              value={repartoId}
              onChange={setRepartoId}
              disabled={sola}
              searchable
              size="md"
              nuovaVoce={gestisceStruttura ? {
                titolo: 'Nuovo reparto',
                crea: async (t) => {
                  if (!tipoNuovoReparto) throw new Error('Scegli il tipo del reparto.');
                  return creaReparto(t, tipoNuovoReparto, strutturaId, utenteId!);
                },
                campi: (
                  <SelectConNuovo
                    label="Tipo di reparto"
                    data-aiuto="voce.tipo-reparto"
                    description="Le destinazioni ammesse si impostano dopo, se servono, nella pagina Reparti"
                    data={tipiReparto}
                    value={tipoNuovoReparto}
                    onChange={setTipoNuovoReparto}
                    nuovaVoce={{ titolo: 'Nuovo tipo di reparto', crea: (t) => creaTipoReparto(t, utenteId!) }}
                    size="md"
                  />
                ),
              } : undefined}
            />
          )}
          {conReparto && (
            <Autocomplete
              label={resoReparto ? 'Chi riporta' : 'Chi riceve'}
              data-aiuto={resoReparto ? 'reso-reparto.chi-riporta' : 'documento.chi-riceve'}
              data-invio="testa"
              description={resoReparto ? 'Chi riconsegna la merce al magazzino' : 'Chi prende in carico la merce nel reparto'}
              placeholder="nome e cognome"
              data={nomiRicevuti.map((n) => n.ricevuto_da)}
              value={ricevutoDa}
              onChange={setRicevutoDa}
              disabled={sola}
              size="md"
            />
          )}
        </Group>
        <Textarea
          data-aiuto="documento.note"
          label={distruzione ? 'Note (dettagli del motivo, chi ha deciso, testimoni…)' : 'Note'}
          value={note}
          onChange={(e) => setNote(e.currentTarget.value)}
          disabled={sola}
          autosize
          minRows={1}
          mt="sm"
        />
      </Paper>
      {reso && (
        <CampiTrasporto
          valore={trasporto}
          onChange={setTrasporto}
          disabled={sola}
          suggerimenti={{
            indirizzi: [...new Set(resiPrecedenti.map((r) => r.indirizzo_destinatario).filter((x): x is string => Boolean(x)))],
            trasportatori: [...new Set(resiPrecedenti.map((r) => r.trasportatore).filter((x): x is string => Boolean(x)))],
          }}
        />
      )}

      {!sola && (
        <Paper withBorder p="md" bg="var(--mantine-color-blue-light)" style={{ borderColor: 'var(--mantine-color-blue-filled)' }} data-aiuto="documento.aggiungi">
          <Text fw={700} c="var(--mantine-color-blue-light-color)" mb={4}>＋ Aggiungi articoli</Text>
          <Text size="sm" c="dimmed" mb="xs">Scrivi codice o descrizione (o usa il lettore di codici a barre) e premi Invio, oppure tocca l'articolo: si aggiunge in fondo. Con ↑ ↓ scegli tra i risultati. Invio a ricerca vuota porta a Salva.</Text>
          <CercaArticolo
            onScelto={aggiungi}
            autoFocus={nuovo && !conReparto && !ddt}
            giacenze={giacenzaServer}
            filtroConsumo={tipo === 'scarico_consumo' ? 'solo' : conReparto ? 'escludi' : null}
          />
          {ddt && (
            <Group mt="xs" gap="xs">
              <Button size="sm" variant="light" onClick={() => setArticoloNuovo(true)} disabled={!fornitore} data-aiuto="ddt.articolo-nuovo">＋ Articolo nuovo dal DDT</Button>
              {!fornitore && <Text size="xs" c="dimmed">Prima scegli il fornitore.</Text>}
            </Group>
          )}
        </Paper>
      )}

      <Stack gap="sm">
        {righe.map((r, i) => {
          const val = valoreRiga(r);
          const qU = quantitaUscita(r);
          return (
            <Paper key={r.id} withBorder p="sm" opacity={r.annullata ? 0.5 : 1} data-riga={r.id}>
              <Group justify="space-between" wrap="nowrap" align="start">
                <Text fw={600}>
                  {i + 1}. {r.codice} · {r.descrizione} {r.annullata && <Badge color="gray">riga annullata</Badge>}
                  <Button component={Link} to={`/storia/${r.articolo_id}`} variant="subtle" size="compact-sm" ml="xs" data-aiuto="documento.storia">storia</Button>
                </Text>
                {!sola && (
                  <ActionIcon variant="subtle" color={r.annullata ? 'blue' : 'red'} size="lg" onClick={() => togli(r)} aria-label={r.annullata ? 'Ripristina riga' : 'Togli riga'} data-aiuto="documento.togli">
                    {r.annullata ? '↺' : '✕'}
                  </ActionIcon>
                )}
              </Group>
              <Group wrap="wrap" align="end" mt="xs">
                <TextInput
                  label="Quantità"
                  data-aiuto="documento.quantita"
                  data-invio="riga"
                  onFocus={selezionaTutto}
                  onKeyDown={(e) => {
                    // U cambia unità (acquisto/uscita) senza mouse
                    if ((e.key === 'u' || e.key === 'U') && r.um_acquisto !== r.um_uscita) {
                      e.preventDefault();
                      cambia(r.id, { unita: r.unita === r.um_uscita ? r.um_acquisto : r.um_uscita });
                    }
                  }}
                  value={r.quantita}
                  onChange={(e) => cambia(r.id, { quantita: e.currentTarget.value })}
                  inputMode="decimal"
                  disabled={sola || r.annullata}
                  size="md"
                  w={120}
                  autoFocus={r.nuova && i === righe.length - 1}
                />
                {r.um_acquisto !== r.um_uscita ? (
                  <SegmentedControl
                    data-aiuto="documento.unita"
                    value={r.unita}
                    onChange={(u) => cambia(r.id, { unita: u })}
                    data={[r.um_uscita, r.um_acquisto]}
                    disabled={sola || r.annullata}
                    size="md"
                  />
                ) : (
                  <Text pb={8}>{r.unita}</Text>
                )}
                {r.unita !== r.um_uscita && qU && <Text c="dimmed" pb={8}>= {fQuantita(qU)} {r.um_uscita}</Text>}
                {!r.annullata && giacenze.get(r.id) && (
                  <Giacenza g={giacenze.get(r.id)!} unita={r.um_uscita} nuovo={nuovo} carico={info.carico || resoReparto} />
                )}
                {resoReparto && (
                  <Select
                    label="Spostamento d'origine"
                    data-aiuto="reso-reparto.origine"
                    data-invio="riga"
                    placeholder="nessuno = all'ultimo costo"
                    data={originiDi(r.articolo_id).map((o) => ({
                      value: o.id,
                      label: `${o.numero ? `n. ${o.anno}/${String(o.numero).padStart(4, '0')}` : 'n. provvisorio'} del ${fData(o.data)} · ${fQuantita(o.quantita_uscita)} ${r.um_uscita} · da restituire ${fQuantita(restaDa(o, r.id))}`,
                    }))}
                    value={r.origine ?? null}
                    onChange={(v) => {
                      const o = origini.find((x) => x.id === v);
                      cambia(r.id, { origine: v, ...(o ? { destinazione: o.destinazione } : {}) });
                    }}
                    clearable
                    disabled={sola || r.annullata}
                    size="md"
                    w={330}
                  />
                )}
                {conReparto && (
                  <Select
                    label="Destinazione (facoltativa)"
                    data-aiuto="documento.destinazione"
                    data-invio="riga"
                    data-campo={`destinazione:${r.id}`}
                    searchable
                    selectFirstOptionOnChange
                    onFocus={selezionaTutto}
                    placeholder="nessuna = non attribuito"
                    data={opzioniDest}
                    value={r.destinazione}
                    onChange={(d) => cambia(r.id, { destinazione: d, destinazioneScritta: undefined })}
                    clearable
                    disabled={sola || r.annullata}
                    size="md"
                    w={260}
                  />
                )}
                {distruzione && (
                  <Select
                    label="Dove va il costo"
                    data-aiuto="distruzione.destinazione"
                    data-invio="riga"
                    searchable
                    data={opzioniDistruzione}
                    value={r.destinazione ?? PERDITE}
                    onChange={(d) => cambia(r.id, { destinazione: d ?? PERDITE })}
                    disabled={sola || r.annullata}
                    size="md"
                    w={260}
                  />
                )}
                {reso && (
                  <TextInput
                    label={`Valore del reso € per ${r.unita}`}
                    description="Proposto dal costo; vuoto = il costo"
                    data-invio="riga"
                    onFocus={selezionaTutto}
                    data-aiuto="reso.valore"
                    value={r.valoreNota ? '' : r.prezzo}
                    placeholder={r.valoreNota ? 'dalla nota di credito' : undefined}
                    onChange={(e) => cambia(r.id, { prezzo: e.currentTarget.value })}
                    inputMode="decimal"
                    disabled={sola || r.annullata}
                    size="md"
                    w={170}
                  />
                )}
                {info.carico && (
                  <>
                    <TextInput
                      label={ddt ? `Prezzo € per ${r.unita} (facoltativo)` : `Prezzo € per ${r.unita}`}
                      data-invio="riga"
                      onFocus={selezionaTutto}
                      data-aiuto="documento.prezzo"
                      value={r.prezzo}
                      onChange={(e) => cambia(r.id, { prezzo: e.currentTarget.value })}
                      inputMode="decimal"
                      disabled={sola || r.annullata}
                      size="md"
                      w={150}
                    />
                    <TextInput data-invio="riga" data-aiuto="documento.scadenza" label="Scadenza" type="date" value={r.scadenza} onChange={(e) => cambia(r.id, { scadenza: e.currentTarget.value })} disabled={sola || r.annullata} size="md" />
                    <TextInput data-invio="riga" label="Lotto" value={r.lotto} onChange={(e) => cambia(r.id, { lotto: e.currentTarget.value })} disabled={sola || r.annullata} size="md" w={130} />
                  </>
                )}
                <Text pb={8} ml="auto" fw={600} style={{ whiteSpace: 'nowrap' }} data-aiuto="documento.valore">
                  {val.v ? euro(val.v) : '—'} {val.provv && val.v && <Badge size="xs" variant="outline">provvisorio</Badge>}
                </Text>
              </Group>
              {r.abbuonato && Number(r.abbuonato) > 0 && val.v && (
                <Text size="xs" c="blue.8" mt={4} data-testid="abbuono-riga">
                  Abbuono da nota di credito: −{euro(r.abbuonato)} · costo netto del lotto {euro(val.v.minus(r.abbuonato))}
                </Text>
              )}
              {reso && !r.annullata && <PerditaReso v={valori.find((v) => v.id === r.id)} salvata={r.originale === firma(r)} />}
              {conReparto && !r.destinazione && !r.annullata && (
                <Text size="xs" c="orange" mt={4}>Senza destinazione: conterà come «speso non attribuito».</Text>
              )}
              {resoReparto && !r.annullata && (() => {
                const o = r.origine ? origini.find((x) => x.id === r.origine) : undefined;
                const q = quantitaUscita(r);
                if (!r.origine) {
                  return <Text size="xs" c="orange" mt={4} data-testid="reso-senza-origine">Senza spostamento d'origine: rientra all'ultimo costo d'acquisto.</Text>;
                }
                if (o && q && q.gt(restaDa(o, r.id))) {
                  return (
                    <Text size="xs" c="var(--mantine-color-red-text)" mt={4} data-testid="reso-oltre-uscito">
                      Restituisci più di quanto resta da quello spostamento ({fQuantita(restaDa(o, r.id))} {r.um_uscita}): consentito, ma controlla.
                    </Text>
                  );
                }
                return null;
              })()}
            </Paper>
          );
        })}
        {righe.length === 0 && <Text c="dimmed">Nessun articolo: cercane uno qui sopra.</Text>}
      </Stack>

      {errore && <Alert color="red">{errore}</Alert>}
      {/* barra sempre visibile in fondo allo schermo */}
      <Paper
        withBorder
        shadow="md"
        p="sm"
        className="barra-salva"
        style={{ position: 'sticky', bottom: 'calc(var(--app-shell-footer-offset, 0rem) + 8px)', zIndex: 5, borderColor: modificato && !sola ? 'var(--mantine-color-orange-filled)' : undefined }}
      >
        <Group justify="space-between" wrap="wrap" gap="xs">
          <Stack gap={0}>
            <Text size="lg">
              {attive.length} {attive.length === 1 ? 'riga' : 'righe'} · totale <b>{euro(totale)}</b>{' '}
              {totaleProvv && <Badge variant="outline">provvisorio</Badge>}
            </Text>
            {!sola && (modificato ? (
              <Text size="sm" fw={700} c="var(--mantine-color-orange-text)" data-testid="stato-modifiche">● Modifiche non salvate</Text>
            ) : (
              <Text size="sm" c="dimmed" data-testid="stato-modifiche">Nessuna modifica da salvare</Text>
            ))}
          </Stack>
          {!sola && (
            <Group gap="xs">
              {modificato && (
                <Button size="lg" variant="default" onClick={() => (nuovo ? navigate('/magazzino') : ricarica())} data-aiuto="documento.annulla-modifiche">
                  {nuovo ? 'Annulla' : 'Annulla modifiche'}
                </Button>
              )}
              <Button size="lg" color="green" onClick={salva} loading={salvando} disabled={!nuovo && !modificato} data-aiuto="documento.salva" data-invio="salva">
                {nuovo ? 'Salva documento' : 'Salva modifiche'}
              </Button>
            </Group>
          )}
        </Group>
      </Paper>
      {!nuovo && doc && <Text size="xs" c="dimmed">Data documento {fData(doc.data)}. Le correzioni restano nel registro modifiche.</Text>}

      {articoloNuovo && fornitore && (
        <ArticoloNuovoDdt
          fornitore={fornitore}
          onChiudi={() => setArticoloNuovo(false)}
          onCreato={(a) => {
            setArticoloNuovo(false);
            aggiungi(a);
          }}
        />
      )}
      <Modal opened={annullo !== null} onClose={() => setAnnullo(null)} title="Annulla documento">
        <Stack>
          <Text size="sm">
            Il documento non si cancella: resta nello storico come annullato e i valori si ricalcolano senza di lui.
          </Text>
          <Textarea label="Motivo (obbligatorio)" value={annullo ?? ''} onChange={(e) => setAnnullo(e.currentTarget.value)} autosize minRows={2} />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setAnnullo(null)}>Indietro</Button>
            <Button color="red" disabled={!annullo?.trim()} onClick={confermaAnnullo}>Annulla documento</Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  );
}
