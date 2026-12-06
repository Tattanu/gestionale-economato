import {
  Alert,
  Badge,
  Button,
  Group,
  Modal,
  MultiSelect,
  Paper,
  Radio,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Textarea,
  Title,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { CercaArticolo, type ArticoloScelto } from '../../components/CercaArticolo';
import { ModuloInventario } from '../../components/ModuloInventario';
import { nellIntervallo, togliEccedenza } from '../../lib/calcoli/sistemazione';
import { aggiungiARiga, aggiungiAScaricoNuovo, applicaRiduzioni, registraConteggi } from '../../lib/dati/conteggi';
import { TabellaDati, type Colonna } from '../../components/TabellaDati';
import { calcolaRiga, leggiAmbito, perCampoDataOra, riepiloga, type Ambito, type Calcolo, type ConteggioDb } from '../../lib/calcoli/inventario';
import { Big, daDatabase, leggiInput } from '../../lib/decimale';
import { TIPI_DOCUMENTO, VENDITA_DIRETTA } from '../../lib/dominio';
import { data as fData, dataOra, euro, quantita as fQuantita } from '../../lib/formato';
import { db } from '../../lib/powersync/db';
import { useTelefono } from '../../lib/schermo';
import { useSessione } from '../../lib/sessione';

// Inventario del magazzino centrale (Fase 4b, decisioni del 03/12/2026): completo o parziale, riferito a data e ora
// (il lavoro non si ferma), giacenza teorica visibile mentre si conta, lo contano economo e magazzinieri, lo chiude
// l'economo. Ogni quantità scritta si registra subito sul dispositivo (anche senza rete): non c'è un «Salva».

const CARICHI = "('giacenza_iniziale','carico_manuale','carico_fattura','carico_ddt','reso_reparto')";

interface DocInventario {
  id: string;
  struttura_id: string;
  numero: number | null;
  anno: number | null;
  data: string;
  ora_riferimento: string;
  stato: 'aperto' | 'chiuso';
  ambito: string | null;
  note: string | null;
  annullato: number;
  motivo_annullo: string | null;
}

interface ArticoloInv {
  id: string;
  codice: string;
  descrizione: string;
  um_uscita: string;
  categoria: string | null;
  giacenza: string | null;
  ultimo_costo: string | null;
}

type Vista = 'tutti' | 'da_contare' | 'contati' | 'differenze';

/** Riga di uno spostamento verso un reparto, candidata per sistemare le differenze. */
interface RigaSpost {
  id: string;
  articolo_id: string;
  quantita_uscita: string;
  destinazione: string | null;
  documento_id: string;
  numero: number | null;
  anno: number | null;
  data: string;
  ora: string;
  reparto_id: string;
  reparto: string | null;
}

/** Ammanco da assegnare: scelta fatta nella finestra. */
interface Assegna {
  articolo: ArticoloInv;
  quantita: Big;
}

const testoQuantita = (q: Big | null) => (q ? q.toString().replace('.', ',') : '');
const segno = (v: Big) => (v.gt(0) ? '+' : '');

function ColoreDifferenza({ c, um }: { c: Calcolo; um: string }) {
  if (!c.differenza) return <Text size="sm" c="dimmed">—</Text>;
  const colore = c.differenza.lt(0) ? 'var(--mantine-color-red-text)' : c.differenza.gt(0) ? 'var(--mantine-color-blue-text)' : 'dimmed';
  return (
    <Text size="sm" c={colore} fw={c.differenza.eq(0) ? 400 : 700} style={{ whiteSpace: 'nowrap' }}>
      {segno(c.differenza)}{fQuantita(c.differenza)} {um}
      {c.valore && !c.differenza.eq(0) ? ` · ${segno(c.valore)}${euro(c.valore)}${c.stima ? ' (stima)' : ''}` : ''}
    </Text>
  );
}

/** Apertura di un inventario: ora di riferimento, cosa si conta, note. */
function NuovoInventario() {
  const navigate = useNavigate();
  const { struttura, utenteId, ruolo, gestisceStruttura } = useSessione();
  const [ora, setOra] = useState(perCampoDataOra(new Date()));
  // ora lasciata com'è proposta: vale l'istante esatto dell'apertura (con i secondi), non il minuto mostrato
  const [oraCambiata, setOraCambiata] = useState(false);
  const [tipo, setTipo] = useState<Ambito['tipo']>('tutto');
  const [ids, setIds] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [errore, setErrore] = useState<string | null>(null);
  const { data: categorie } = useQuery<{ id: string; nome: string }>('SELECT id, nome FROM categorie WHERE attivo = 1 ORDER BY nome');
  const { data: articoli } = useQuery<{ id: string; codice: string; descrizione: string }>(
    'SELECT id, codice, descrizione FROM articoli WHERE attivo = 1 ORDER BY descrizione',
  );
  const puo = gestisceStruttura || ruolo === 'magazziniere';

  const apri = async () => {
    setErrore(null);
    if (!struttura) return setErrore('Scegli prima la struttura.');
    const istante = oraCambiata ? new Date(ora) : new Date();
    if (!ora || Number.isNaN(istante.getTime())) return setErrore('Indica data e ora di riferimento.');
    if (istante.getTime() > Date.now() + 5 * 60_000) return setErrore("L'ora di riferimento non può essere nel futuro.");
    if (tipo !== 'tutto' && ids.length === 0) return setErrore(tipo === 'categorie' ? 'Scegli almeno una categoria.' : 'Scegli almeno un articolo.');
    const ambito: Ambito = tipo === 'tutto' ? { tipo } : { tipo, ids };
    const id = crypto.randomUUID();
    const adesso = new Date().toISOString();
    await db.execute(
      `INSERT INTO documenti (id, struttura_id, tipo, data, ora_riferimento, stato, ambito, note, consegnato_da, annullato,
                              creato_il, creato_da, modificato_il, modificato_da)
       VALUES (?, ?, 'inventario', ?, ?, 'aperto', ?, ?, ?, 0, ?, ?, ?, ?)`,
      [id, struttura.id, perCampoDataOra(istante).slice(0, 10), istante.toISOString(), JSON.stringify(ambito), note.trim() || null, utenteId, adesso, utenteId, adesso, utenteId],
    );
    notifications.show({ color: 'green', message: 'Inventario aperto: ora si conta.' });
    navigate(`/magazzino/${id}`, { replace: true });
  };

  return (
    <Stack maw={800}>
      <Group justify="space-between">
        <Title order={2}>{TIPI_DOCUMENTO.inventario.etichetta}</Title>
        <Button variant="default" onClick={() => navigate('/magazzino')}>Torna all'elenco</Button>
      </Group>
      <Text size="sm" c="dimmed">{TIPI_DOCUMENTO.inventario.descrizione}</Text>
      {!puo && <Alert color="gray">Il tuo ruolo non apre inventari.</Alert>}
      <Paper withBorder p="md">
        <Stack>
          <TextInput
            type="datetime-local"
            label="Data e ora di riferimento"
            description="Il momento a cui si riferisce il conteggio: i movimenti registrati dopo non lo toccano"
            value={ora}
            onChange={(e) => { setOra(e.currentTarget.value); setOraCambiata(true); }}
            data-aiuto="inventario.ora"
            size="md"
          />
          <div data-aiuto="inventario.ambito">
            <Text size="sm" fw={500} mb={4}>Cosa si conta</Text>
            <SegmentedControl
              value={tipo}
              onChange={(v) => { setTipo(v as Ambito['tipo']); setIds([]); }}
              data={[
                { value: 'tutto', label: 'Tutto il magazzino' },
                { value: 'categorie', label: 'Alcune categorie' },
                { value: 'articoli', label: 'Alcuni articoli' },
              ]}
              size="md"
              fullWidth
            />
          </div>
          {tipo === 'categorie' && (
            <MultiSelect label="Categorie" searchable data={categorie.map((c) => ({ value: c.id, label: c.nome }))} value={ids} onChange={setIds} size="md" />
          )}
          {tipo === 'articoli' && (
            <MultiSelect
              label="Articoli"
              searchable
              limit={50}
              data={articoli.map((a) => ({ value: a.id, label: `${a.codice} · ${a.descrizione}` }))}
              value={ids}
              onChange={setIds}
              size="md"
            />
          )}
          <Textarea label="Note" value={note} onChange={(e) => setNote(e.currentTarget.value)} autosize minRows={1} />
          {errore && <Alert color="red">{errore}</Alert>}
          <Group>
            <Button size="md" onClick={apri} disabled={!puo} data-aiuto="inventario.apri">Apri inventario</Button>
          </Group>
        </Stack>
      </Paper>
    </Stack>
  );
}

/** Conteggio, chiusura e consultazione di un inventario. */
function SchedaInventario({ doc }: { doc: DocInventario }) {
  const navigate = useNavigate();
  const telefono = useTelefono();
  const { utenteId, ruolo, gestisceStruttura, profilo, struttura } = useSessione();
  const chiuso = doc.stato === 'chiuso';
  const ambito = leggiAmbito(doc.ambito);
  const ids = JSON.stringify(ambito.tipo === 'tutto' ? [] : ambito.ids);

  const { data: articoli } = useQuery<ArticoloInv>(
    `SELECT a.id, a.codice, a.descrizione, a.um_uscita, c.nome AS categoria, g.quantita AS giacenza, g.ultimo_costo
       FROM articoli a LEFT JOIN categorie c ON c.id = a.categoria_id
       LEFT JOIN giacenze g ON g.id = ?1 || ':' || a.id
       JOIN strutture s ON s.id = ?1
      WHERE (a.attivo = 1 AND NOT (a.materiale_consumo = 1 AND s.scarico_materiale_consumo = 'al_carico') AND (
              (?2 = 'tutto' AND g.id IS NOT NULL)
           OR (?2 = 'categorie' AND a.categoria_id IN (SELECT value FROM json_each(?3)))
           OR (?2 = 'articoli' AND a.id IN (SELECT value FROM json_each(?3)))))
         OR a.id IN (SELECT articolo_id FROM righe_documento WHERE documento_id = ?4)
      ORDER BY c.nome, a.descrizione`,
    [doc.struttura_id, ambito.tipo, ids, doc.id],
  );
  // per tornare dalla giacenza di oggi a quella dell'ora di riferimento: movimenti già inviati fatti dopo (si tolgono)
  // e movimenti non ancora inviati (senza numero dal server) fatti prima (si aggiungono)
  const { data: correzioni } = useQuery<{ articolo_id: string; correzione: string }>(
    `SELECT rd.articolo_id,
            sum((CASE WHEN d.tipo IN ${CARICHI} THEN rd.quantita_uscita
                      WHEN d.tipo = 'inventario' THEN -coalesce(v.quantita_uscita, 0)
                      ELSE -rd.quantita_uscita END)
                * (CASE WHEN d.numero IS NULL THEN (CASE WHEN dopo THEN 0 ELSE 1 END) ELSE (CASE WHEN dopo THEN -1 ELSE 0 END) END)) AS correzione
       FROM (SELECT d.*, (d.data > ?3 OR (d.data = ?3 AND julianday(coalesce(d.ora_riferimento, d.creato_il)) > julianday(?4))) AS dopo
               FROM documenti d WHERE d.struttura_id = ?1 AND d.annullato = 0 AND d.id <> ?2 AND d.tipo <> 'inventario_reparto'
                 AND (d.tipo <> 'inventario' OR d.stato = 'chiuso')) d
       JOIN righe_documento rd ON rd.documento_id = d.id
       LEFT JOIN valorizzazioni v ON v.id = rd.id
      WHERE rd.annullata = 0
      GROUP BY rd.articolo_id`,
    [doc.struttura_id, doc.id, doc.data, doc.ora_riferimento],
  );
  // spostamenti già inviati corretti sul dispositivo (sistemazione delle differenze) e non ancora ricalcolati dal
  // server: la giacenza di oggi non li comprende ancora, si aggiunge la differenza con la quantità valorizzata
  const { data: inSospeso } = useQuery<{ articolo_id: string; correzione: string }>(
    `SELECT rd.articolo_id,
            round(-sum((CASE WHEN rd.annullata = 1 THEN 0 ELSE rd.quantita_uscita END) - coalesce(v.quantita_uscita, 0)), 3) AS correzione
       FROM righe_documento rd JOIN documenti d ON d.id = rd.documento_id
       LEFT JOIN valorizzazioni v ON v.id = rd.id
      WHERE d.struttura_id = ?1 AND d.tipo = 'spostamento' AND d.numero IS NOT NULL AND d.annullato = 0
        AND NOT (d.data > ?2 OR (d.data = ?2 AND julianday(coalesce(d.ora_riferimento, d.creato_il)) > julianday(?3)))
      GROUP BY rd.articolo_id
     HAVING abs(correzione) > 0.0005`,
    [doc.struttura_id, doc.data, doc.ora_riferimento],
  );
  // per sistemare le differenze: righe degli spostamenti verso i reparti prima di questo inventario, dalla più recente
  const { data: spostamenti } = useQuery<RigaSpost>(
    `SELECT rd.id, rd.articolo_id, rd.quantita_uscita, rd.destinazione, d.id AS documento_id, d.numero, d.anno, d.data,
            coalesce(d.ora_riferimento, d.creato_il) AS ora, d.reparto_id, r.nome AS reparto
       FROM righe_documento rd JOIN documenti d ON d.id = rd.documento_id LEFT JOIN reparti r ON r.id = d.reparto_id
      WHERE d.struttura_id = ?1 AND d.tipo = 'spostamento' AND d.annullato = 0 AND rd.annullata = 0
        AND rd.articolo_id IN (SELECT articolo_id FROM righe_documento WHERE documento_id = ?4 AND annullata = 0)
        AND NOT (d.data > ?2 OR (d.data = ?2 AND julianday(coalesce(d.ora_riferimento, d.creato_il)) > julianday(?3)))
      ORDER BY d.data DESC, julianday(coalesce(d.ora_riferimento, d.creato_il)) DESC, rd.creato_il DESC`,
    [doc.struttura_id, doc.data, doc.ora_riferimento, doc.id],
  );
  // inventario chiuso precedente di ogni articolo: le eccedenze non risalgono oltre
  const { data: precedenti } = useQuery<{ articolo_id: string; data: string; ora: string }>(
    `SELECT ri.articolo_id, di.data, max(di.ora_riferimento) AS ora
       FROM righe_documento ri JOIN documenti di ON di.id = ri.documento_id
      WHERE di.struttura_id = ?1 AND di.tipo = 'inventario' AND di.stato = 'chiuso' AND di.annullato = 0 AND ri.annullata = 0 AND di.id <> ?4
        AND (di.data < ?2 OR (di.data = ?2 AND julianday(di.ora_riferimento) < julianday(?3)))
      GROUP BY ri.articolo_id`,
    [doc.struttura_id, doc.data, doc.ora_riferimento, doc.id],
  );
  const { data: reparti } = useQuery<{ id: string; nome: string }>(
    'SELECT id, nome FROM reparti WHERE struttura_id = ? AND attivo = 1 ORDER BY nome', [doc.struttura_id],
  );
  const { data: tipiBudget } = useQuery<{ codice: string; nome: string }>(
    "SELECT codice, nome FROM tipi_budget WHERE attivo = 1 AND codice <> 'materiale_consumo' ORDER BY ordine",
  );
  const { data: conteggi } = useQuery<ConteggioDb & { articolo_id: string }>(
    `SELECT rd.id, rd.articolo_id, rd.quantita, rd.annullata, v.quantita_uscita AS vq, v.importo AS vimp
       FROM righe_documento rd LEFT JOIN valorizzazioni v ON v.id = rd.id
      WHERE rd.documento_id = ? ORDER BY rd.creato_il, rd.id`,
    [doc.id],
  );

  const puoScrivere = gestisceStruttura || ruolo === 'magazziniere';
  const sola = !puoScrivere || Boolean(doc.annullato) || (chiuso && !gestisceStruttura);
  const [vista, setVista] = useState<Vista>('tutti');
  const [scritti, setScritti] = useState<Record<string, string>>({});
  const [aggiunti, setAggiunti] = useState<ArticoloScelto[]>([]);
  const [conferma, setConferma] = useState<'chiudi' | 'riapri' | null>(null);
  const [annullo, setAnnullo] = useState<string | null>(null);
  const campi = useRef(new Map<string, HTMLInputElement>());
  const [daFuoco, setDaFuoco] = useState<string | null>(null);

  const correzione = useMemo(() => {
    const m = new Map(correzioni.map((c) => [c.articolo_id, c.correzione]));
    for (const c of inSospeso) m.set(c.articolo_id, new Big(daDatabase(m.get(c.articolo_id) ?? '0') ?? 0).plus(daDatabase(c.correzione) ?? 0).toString());
    return m;
  }, [correzioni, inSospeso]);
  // sistemazione delle differenze: economo e magazziniere, a inventario aperto
  const sistema = !sola && !chiuso;
  const [assegna, setAssegna] = useState<Assegna | null>(null);
  const candidati = useMemo(() => {
    const prec = new Map(precedenti.map((p) => [p.articolo_id, { data: p.data, ora: p.ora }]));
    const m = new Map<string, RigaSpost[]>();
    for (const r of spostamenti) {
      if (!nellIntervallo({ data: r.data, ora: r.ora }, { data: doc.data, ora: doc.ora_riferimento }, prec.get(r.articolo_id) ?? null)) continue;
      m.set(r.articolo_id, [...(m.get(r.articolo_id) ?? []), r]);
    }
    return m;
  }, [spostamenti, precedenti, doc.data, doc.ora_riferimento]);
  const perArticolo = useMemo(() => {
    const m = new Map<string, ConteggioDb[]>();
    for (const c of conteggi) m.set(c.articolo_id, [...(m.get(c.articolo_id) ?? []), c]);
    return m;
  }, [conteggi]);
  // articoli aggiunti a mano durante il conteggio (fuori dall'elenco): in cima finché non arrivano dal database
  const elenco: ArticoloInv[] = useMemo(() => {
    const presenti = new Set(articoli.map((a) => a.id));
    const extra = aggiunti.filter((a) => !presenti.has(a.id)).map((a) => ({
      id: a.id, codice: a.codice, descrizione: a.descrizione, um_uscita: a.um_uscita, categoria: null, giacenza: null, ultimo_costo: null,
    }));
    return [...extra, ...articoli];
  }, [articoli, aggiunti]);
  const calcoli = useMemo(
    () => new Map(elenco.map((a) => [a.id, calcolaRiga({
      giacenza: a.giacenza, correzione: correzione.get(a.id) ?? null, ultimo_costo: a.ultimo_costo, conteggi: perArticolo.get(a.id) ?? [],
    }, chiuso)])),
    [elenco, correzione, perArticolo, chiuso],
  );
  const riepilogo = riepiloga([...calcoli.values()]);
  const visibili = elenco.filter((a) => {
    const c = calcoli.get(a.id)!;
    if (vista === 'da_contare') return !c.contata;
    if (vista === 'contati') return Boolean(c.contata);
    if (vista === 'differenze') return Boolean(c.differenza && !c.differenza.eq(0));
    return true;
  });

  useEffect(() => {
    if (!daFuoco) return;
    const el = campi.current.get(daFuoco);
    if (el) {
      el.focus();
      el.select();
      setDaFuoco(null);
    }
  });

  /** Registra il conteggio di un articolo: vuoto = non contato (le righe si annullano, mai cancellate). */
  const registra = async (a: ArticoloInv, testo: string) => {
    const righe = (perArticolo.get(a.id) ?? []).filter((c) => !c.annullata);
    const attuale = righe.length ? righe.reduce((s, c) => s.plus(daDatabase(c.quantita) ?? 0), new Big(0)) : null;
    const pulito = testo.trim();
    const q = pulito === '' ? null : leggiInput(pulito);
    if (pulito !== '' && (!q || q.lt(0) || q.c.length - q.e - 1 > 3)) {
      notifications.show({ color: 'red', message: `${a.codice}: quantità non valida (zero o più, al massimo 3 decimali).` });
      return;
    }
    if ((q === null && attuale === null) || (q && attuale && q.eq(attuale))) return;
    const adesso = new Date().toISOString();
    try {
      await db.writeTransaction(async (tx) => {
        // il conteggio scritto è il totale dell'articolo: la prima riga lo prende, le altre si annullano
        for (const [i, c] of righe.entries()) {
          if (q && i === 0) {
            await tx.execute('UPDATE righe_documento SET quantita = ?, quantita_uscita = ?, modificato_il = ?, modificato_da = ? WHERE id = ?',
              [q.toFixed(), q.toFixed(), adesso, utenteId, c.id]);
          } else {
            await tx.execute('UPDATE righe_documento SET annullata = 1, modificato_il = ?, modificato_da = ? WHERE id = ?', [adesso, utenteId, c.id]);
          }
        }
        if (q && righe.length === 0) {
          await tx.execute(
            `INSERT INTO righe_documento (id, documento_id, struttura_id, articolo_id, quantita, unita, quantita_uscita, annullata,
                                          creato_il, creato_da, modificato_il, modificato_da)
             VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
            [crypto.randomUUID(), doc.id, doc.struttura_id, a.id, q.toFixed(), a.um_uscita, q.toFixed(), adesso, utenteId, adesso, utenteId],
          );
        }
      });
      setScritti((s) => {
        const { [a.id]: _, ...resto } = s;
        return resto;
      });
    } catch (e) {
      notifications.show({ color: 'red', message: (e as Error).message });
    }
  };

  /** Eccedenza: cala gli spostamenti verso i reparti, dall'ultimo al primo. */
  const togli = async (a: ArticoloInv, silenzioso = false) => {
    const c = calcoli.get(a.id);
    if (!c?.differenza || c.differenza.lte(0)) return false;
    const righe = (candidati.get(a.id) ?? []).map((r) => ({ id: r.id, quantita_uscita: daDatabase(r.quantita_uscita) ?? new Big(0) }));
    const { riduzioni, resto } = togliEccedenza(c.differenza, righe);
    if (riduzioni.length === 0) return false;
    await applicaRiduzioni(riduzioni, a.um_uscita, utenteId);
    if (!silenzioso) {
      notifications.show({
        color: 'green',
        message: `${a.codice}: tolti ${fQuantita(c.differenza.minus(resto))} ${a.um_uscita} da ${riduzioni.length === 1 ? 'uno spostamento' : `${riduzioni.length} spostamenti`}`
          + (resto.gt(0) ? `; ${fQuantita(resto)} ${a.um_uscita} restano come eccedenza.` : '.'),
      });
    }
    return true;
  };
  const togliTutte = async () => {
    let n = 0;
    for (const a of elenco) if (await togli(a, true)) n++;
    notifications.show({ color: 'green', message: n ? `Eccedenze tolte dagli spostamenti per ${n} ${n === 1 ? 'articolo' : 'articoli'}.` : 'Nessuna eccedenza da togliere dagli spostamenti.' });
  };

  const cambiaStato = async (stato: 'aperto' | 'chiuso') => {
    await db.execute('UPDATE documenti SET stato = ?, modificato_il = ?, modificato_da = ? WHERE id = ?', [stato, new Date().toISOString(), utenteId, doc.id]);
    setConferma(null);
    notifications.show({
      color: 'green',
      message: stato === 'chiuso' ? 'Inventario chiuso: il server corregge le giacenze e valorizza le differenze.' : 'Inventario riaperto: le sue differenze non contano più finché non lo richiudi.',
    });
  };
  const confermaAnnullo = async () => {
    if (!annullo?.trim()) return;
    await db.execute('UPDATE documenti SET annullato = 1, motivo_annullo = ?, modificato_il = ?, modificato_da = ? WHERE id = ?',
      [annullo.trim(), new Date().toISOString(), utenteId, doc.id]);
    setAnnullo(null);
  };
  const stampa = async () => {
    try {
      const [{ datiStruttura }, { modelloInventario }, { scaricaPdf }] = await Promise.all([
        import('../../lib/stampa/carica'), import('../../lib/stampa/modello'), import('../../lib/stampa/pdf'),
      ]);
      scaricaPdf(modelloInventario(
        { ...doc, annullato: Boolean(doc.annullato), ambito: descriviAmbito },
        elenco.map((a) => ({ codice: a.codice, descrizione: a.descrizione, um: a.um_uscita, ...calcoli.get(a.id)! })),
        await datiStruttura(doc.struttura_id),
      ), profilo?.nome ?? '');
    } catch (e) {
      notifications.show({ color: 'red', title: 'Stampa non riuscita', message: (e as Error).message });
    }
  };

  const descriviAmbito = ambito.tipo === 'tutto' ? 'tutto il magazzino' : ambito.tipo === 'categorie'
    ? `${ambito.ids.length} ${ambito.ids.length === 1 ? 'categoria' : 'categorie'}` : `${ambito.ids.length} ${ambito.ids.length === 1 ? 'articolo' : 'articoli'}`;
  const numero = doc.numero ? `n. ${doc.anno}/${String(doc.numero).padStart(4, '0')}` : 'numero provvisorio (in attesa di invio)';

  const campoConta = (a: ArticoloInv, c: Calcolo) => (
    <TextInput
      aria-label={`Contato ${a.codice}`}
      data-testid={`conta-${a.codice}`}
      data-conta
      onClick={(e) => e.stopPropagation()}
      ref={(el) => { if (el) campi.current.set(a.id, el); else campi.current.delete(a.id); }}
      value={scritti[a.id] ?? testoQuantita(c.contata)}
      placeholder="da contare"
      inputMode="decimal"
      disabled={sola}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => { const v = e.currentTarget.value; setScritti((s) => ({ ...s, [a.id]: v })); }}
      onBlur={(e) => void registra(a, e.currentTarget.value)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        // Invio: si registra e si passa al campo successivo, nell'ordine in cui la tabella mostra le righe
        const tutti = [...document.querySelectorAll<HTMLInputElement>('input[data-conta]')];
        const dopo = tutti[tutti.indexOf(e.currentTarget) + 1];
        if (dopo) { dopo.focus(); dopo.select(); } else e.currentTarget.blur();
      }}
      rightSection={<Text size="xs" c="dimmed">{a.um_uscita}</Text>}
      rightSectionWidth={40}
      w={telefono ? '100%' : 140}
      size="sm"
    />
  );

  const colonne: Colonna<ArticoloInv>[] = [
    { chiave: 'codice', titolo: 'Codice', valore: (a) => a.codice, nowrap: true },
    { chiave: 'descrizione', titolo: 'Descrizione', valore: (a) => a.descrizione },
    { chiave: 'categoria', titolo: 'Categoria', valore: (a) => a.categoria, filtro: 'elenco' },
    {
      chiave: 'teorica', titolo: 'Teorica', tipo: 'quantita', valore: (a) => calcoli.get(a.id)!.teorica.toString(),
      aiuto: 'Giacenza teorica all’ora di riferimento, secondo i documenti.',
      mostra: (a) => <Text span size="sm" style={{ whiteSpace: 'nowrap' }} data-testid={`teorica-${a.codice}`}>{fQuantita(calcoli.get(a.id)!.teorica)} {a.um_uscita}</Text>,
    },
    {
      chiave: 'contata', titolo: 'Contata', sempre: true, valore: (a) => calcoli.get(a.id)!.contata?.toString() ?? null,
      testo: (a) => (calcoli.get(a.id)!.contata ? fQuantita(calcoli.get(a.id)!.contata) : ''),
      mostra: (a) => campoConta(a, calcoli.get(a.id)!),
    },
    {
      chiave: 'differenza', titolo: 'Differenza', tipo: 'quantita', valore: (a) => calcoli.get(a.id)!.differenza?.toString() ?? null,
      mostra: (a) => <span data-testid={`differenza-${a.codice}`}><ColoreDifferenza c={calcoli.get(a.id)!} um={a.um_uscita} /></span>,
    },
    ...(sistema ? [{
      chiave: 'sistema', titolo: 'Sistema', sempre: true, valore: () => null,
      mostra: (a: ArticoloInv) => {
        const c = calcoli.get(a.id)!;
        if (!c.differenza || c.differenza.eq(0)) return null;
        const ci = (candidati.get(a.id) ?? []).length > 0;
        return c.differenza.gt(0) ? (
          <Button size="compact-sm" variant="light" color="blue" disabled={!ci} data-testid={`togli-${a.codice}`}
            title={ci ? 'Cala gli ultimi spostamenti verso i reparti' : 'Nessuno spostamento da calare: entra all\'ultimo costo'}
            onClick={(e) => { e.stopPropagation(); void togli(a); }}>
            {ci ? 'Togli dagli spostamenti' : 'Nessuno spostamento'}
          </Button>
        ) : (
          <Button size="compact-sm" variant="light" color="red" data-testid={`assegna-${a.codice}`}
            onClick={(e) => { e.stopPropagation(); setAssegna({ articolo: a, quantita: c.differenza!.abs() }); }}>
            Assegna…
          </Button>
        );
      },
    }] : []),
    {
      chiave: 'valore', titolo: 'Valore differenza', tipo: 'euro', valore: (a) => calcoli.get(a.id)!.valore?.toFixed(2) ?? null, nascosta: true,
      aiuto: 'Negativo = ammanco. Da aperto è una stima all’ultimo costo.',
    },
  ];

  return (
    <Stack maw={1100}>
      <Group justify="space-between" wrap="wrap">
        <div>
          <Title order={2}>{TIPI_DOCUMENTO.inventario.etichetta}</Title>
          <Text c="dimmed">
            {numero} · riferito al {dataOra(doc.ora_riferimento)} · {descriviAmbito}
            {doc.annullato ? ' · ANNULLATO' : ''}
          </Text>
        </div>
        <Group>
          <Badge size="lg" color={chiuso ? 'green' : 'orange'} data-testid="stato-inventario">{chiuso ? 'Chiuso' : 'Aperto'}</Badge>
          <Button variant="default" onClick={() => navigate('/magazzino')}>Torna all'elenco</Button>
          <Button color="red" variant="light" onClick={stampa} data-aiuto="documento.stampa">Stampa (PDF)</Button>
        </Group>
      </Group>
      {doc.annullato ? <Alert color="red">Annullato: {doc.motivo_annullo}</Alert> : null}
      {doc.note && <Text size="sm">Note: {doc.note}</Text>}
      {!doc.annullato && !chiuso && (
        <Alert color="blue" variant="light" title="Inventario aperto: si conta">
          Scrivi la quantità contata di ogni articolo (anche 0) e premi Invio: si registra subito, anche senza rete, e si passa al
          successivo. Accanto vedi la giacenza teorica all'ora di riferimento. Il lavoro non si ferma: i movimenti registrati dopo
          quell'ora non toccano l'inventario. Gli articoli non contati restano come sono. Quando avete finito, l'economo lo chiude.
        </Alert>
      )}
      {!doc.annullato && chiuso && (
        <Alert color="green" variant="light" title="Inventario chiuso">
          Le giacenze sono portate alle quantità contate: gli ammanchi escono al costo FIFO/FEFO e le eccedenze entrano all'ultimo
          costo, sulle «Perdite e distruzioni» del {dataOra(doc.ora_riferimento).slice(0, 10)}.
          {gestisceStruttura ? ' Puoi ancora correggere un conteggio: le differenze si ricalcolano.' : ''}
        </Alert>
      )}

      <SimpleGrid cols={{ base: 2, sm: 4 }} data-aiuto="inventario.riepilogo" data-testid="riepilogo-inventario">
        <Paper withBorder p="xs"><Text size="xs" c="dimmed">Contati</Text><Text fw={700}>{riepilogo.contati} di {riepilogo.articoli}</Text></Paper>
        <Paper withBorder p="xs"><Text size="xs" c="dimmed">Ammanchi</Text><Text fw={700} c="var(--mantine-color-red-text)">{euro(riepilogo.ammanchi)}</Text></Paper>
        <Paper withBorder p="xs"><Text size="xs" c="dimmed">Eccedenze</Text><Text fw={700} c="var(--mantine-color-blue-text)">{euro(riepilogo.eccedenze)}</Text></Paper>
        <Paper withBorder p="xs">
          <Text size="xs" c="dimmed">Differenza sulle perdite{riepilogo.stima ? ' (stima)' : ''}</Text>
          <Text fw={700}>{euro(riepilogo.netto)}</Text>
        </Paper>
      </SimpleGrid>

      {!sola && (
        <Group wrap="wrap" align="end">
          {!chiuso && gestisceStruttura && (
            <Button color="green" onClick={() => setConferma('chiudi')} data-aiuto="inventario.chiudi">Chiudi inventario</Button>
          )}
          {chiuso && gestisceStruttura && (
            <Button variant="light" color="orange" onClick={() => setConferma('riapri')} data-aiuto="inventario.riapri">Riapri</Button>
          )}
          <Button color="red" variant="subtle" onClick={() => setAnnullo('')}>Annulla inventario</Button>
        </Group>
      )}

      {!sola && (
        <ModuloInventario
          documentoId={doc.id}
          prepara={() => ({
            dati: { tipo: 'magazzino', struttura: { id: doc.struttura_id, nome: struttura?.nome ?? '' }, documentoId: doc.id, ora: doc.ora_riferimento, titolo: `Inventario magazzino ${fData(doc.data)}` },
            colonneInfo: ['Giacenza teorica'],
            righe: elenco.map((a) => ({
              articoloId: a.id, codice: a.codice, descrizione: a.descrizione, categoria: a.categoria, um: a.um_uscita,
              info: [calcoli.get(a.id)!.teorica], contata: calcoli.get(a.id)!.contata,
            })),
          })}
          usa={async (conteggi) => {
            const n = await registraConteggi({ id: doc.id, struttura_id: doc.struttura_id, tipo: 'inventario' }, conteggi, utenteId);
            notifications.show({ color: 'green', message: `Quantità dal file: ${n} ${n === 1 ? 'articolo cambiato' : 'articoli cambiati'}.` });
            setVista('differenze');
          }}
        />
      )}

      {sistema && riepilogo.contati > 0 && (
        <Alert color="orange" variant="light" title="Sistema le differenze" data-aiuto="inventario.sistema">
          <Text size="sm">
            <b>In blu</b> c'è più merce del previsto: «Togli dagli spostamenti» cala l'ultimo spostamento dell'articolo verso un reparto
            (se non basta, quelli prima, fino all'inventario precedente) e lo speso del reparto cala nel giorno dello spostamento.
            {' '}<b>In rosso</b> manca merce: con «Assegna…» scegli lo spostamento o il reparto a cui aggiungerla, oppure lasciala sulle
            «Perdite e distruzioni». Le differenze rimaste vanno sulle perdite quando l'economo chiude l'inventario.
          </Text>
          <Button mt="xs" size="xs" variant="light" color="blue" onClick={() => void togliTutte()} data-testid="togli-tutte">
            Togli tutte le eccedenze dagli spostamenti
          </Button>
        </Alert>
      )}

      {!sola && (
        <Paper withBorder p="sm" bg="var(--mantine-color-blue-light)" data-aiuto="inventario.aggiungi">
          <Text size="sm" fw={600} mb={4}>＋ Articolo trovato in magazzino ma non nell'elenco</Text>
          <CercaArticolo
            onScelto={(a) => {
              setAggiunti((x) => (x.some((y) => y.id === a.id) ? x : [a, ...x]));
              setVista('tutti');
              setDaFuoco(a.id);
            }}
          />
        </Paper>
      )}

      <Group wrap="wrap" align="end">
        <SegmentedControl
          value={vista}
          onChange={(v) => setVista(v as Vista)}
          data={[
            { value: 'tutti', label: 'Tutti' },
            { value: 'da_contare', label: `Da contare (${riepilogo.daContare})` },
            { value: 'contati', label: 'Contati' },
            { value: 'differenze', label: 'Con differenza' },
          ]}
          data-aiuto="inventario.vista"
        />
      </Group>

      <TabellaDati
        titolo={`Inventario del magazzino · ${dataOra(doc.ora_riferimento)}`}
        id="inventario-magazzino"
        colonne={colonne}
        righe={visibili}
        chiave={(a) => a.id}
        limite={5000}
        minWidth={900}
        contesto={[`Riferito al ${dataOra(doc.ora_riferimento)}`, `Cosa si conta: ${descriviAmbito}`]}
        vuoto="Nessun articolo da mostrare."
      />

      {assegna && (
        <FinestraAssegna
          key={assegna.articolo.id}
          assegna={assegna}
          candidati={candidati.get(assegna.articolo.id) ?? []}
          reparti={reparti}
          destinazioni={[...tipiBudget.map((t) => ({ value: t.codice, label: t.nome })), { value: VENDITA_DIRETTA.valore, label: VENDITA_DIRETTA.etichetta }]}
          onChiudi={() => setAssegna(null)}
          onRiga={async (r) => {
            await aggiungiARiga(r.id, daDatabase(r.quantita_uscita) ?? new Big(0), assegna.quantita, assegna.articolo.um_uscita, utenteId);
            notifications.show({ color: 'green', message: `${assegna.articolo.codice}: ${fQuantita(assegna.quantita)} ${assegna.articolo.um_uscita} aggiunti allo spostamento verso ${r.reparto ?? ''}.` });
            setAssegna(null);
          }}
          onNuovo={async (repartoId, destinazione) => {
            await aggiungiAScaricoNuovo(doc, repartoId, { id: assegna.articolo.id, um: assegna.articolo.um_uscita }, assegna.quantita, destinazione, utenteId);
            notifications.show({ color: 'green', message: `${assegna.articolo.codice}: scarico verso ${reparti.find((x) => x.id === repartoId)?.nome ?? ''} registrato.` });
            setAssegna(null);
          }}
        />
      )}

      <Modal opened={conferma !== null} onClose={() => setConferma(null)} title={conferma === 'chiudi' ? 'Chiudere l\'inventario?' : 'Riaprire l\'inventario?'}>
        {conferma === 'chiudi' ? (
          <Stack>
            <Text size="sm">
              Contati {riepilogo.contati} articoli su {riepilogo.articoli}. Ammanchi {euro(riepilogo.ammanchi)}, eccedenze {euro(riepilogo.eccedenze)}
              {' '}(stima: i valori esatti li calcola il server al costo FIFO/FEFO).
            </Text>
            {riepilogo.daContare > 0 && (
              <Alert color="orange" variant="light">
                {riepilogo.daContare} {riepilogo.daContare === 1 ? 'articolo non contato resta' : 'articoli non contati restano'} come sono.
              </Alert>
            )}
            <Text size="sm">Le giacenze si portano alle quantità contate e la differenza va su «Perdite e distruzioni».</Text>
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setConferma(null)}>No</Button>
              <Button color="green" onClick={() => cambiaStato('chiuso')}>Sì, chiudi</Button>
            </Group>
          </Stack>
        ) : (
          <Stack>
            <Text size="sm">Le differenze di questo inventario smettono di contare finché non lo richiudi.</Text>
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setConferma(null)}>No</Button>
              <Button color="orange" onClick={() => cambiaStato('aperto')}>Sì, riapri</Button>
            </Group>
          </Stack>
        )}
      </Modal>
      <Modal opened={annullo !== null} onClose={() => setAnnullo(null)} title="Annulla inventario">
        <Stack>
          <TextInput label="Motivo (obbligatorio)" value={annullo ?? ''} onChange={(e) => setAnnullo(e.currentTarget.value)} />
          <Group justify="flex-end">
            <Button color="red" disabled={!annullo?.trim()} onClick={confermaAnnullo}>Annulla inventario</Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  );
}

const nomeDestinazione = (v: string | null, elenco: { value: string; label: string }[]) =>
  (v ? elenco.find((d) => d.value === v)?.label ?? v : 'senza destinazione');

/** Ammanco: a quale spostamento o reparto aggiungerlo, oppure lasciarlo sulle perdite. */
function FinestraAssegna({ assegna, candidati, reparti, destinazioni, onChiudi, onRiga, onNuovo }: {
  assegna: Assegna;
  candidati: RigaSpost[];
  reparti: { id: string; nome: string }[];
  destinazioni: { value: string; label: string }[];
  onChiudi: () => void;
  onRiga: (r: RigaSpost) => Promise<void>;
  onNuovo: (repartoId: string, destinazione: string | null) => Promise<void>;
}) {
  const a = assegna.articolo;
  const ultimi = candidati.slice(0, 5);
  const [scelta, setScelta] = useState<string>(ultimi[0] ? `riga:${ultimi[0].id}` : 'nuovo');
  const [repartoId, setRepartoId] = useState<string | null>(ultimi[0]?.reparto_id ?? null);
  const [destinazione, setDestinazione] = useState<string | null>(ultimi[0]?.destinazione ?? null);
  const [lavoro, setLavoro] = useState(false);
  const conferma = async () => {
    setLavoro(true);
    try {
      if (scelta === 'perdite') onChiudi();
      else if (scelta === 'nuovo') await onNuovo(repartoId!, destinazione);
      else await onRiga(ultimi.find((r) => `riga:${r.id}` === scelta)!);
    } catch (e) {
      notifications.show({ color: 'red', message: (e as Error).message });
    } finally {
      setLavoro(false);
    }
  };
  return (
    <Modal opened onClose={onChiudi} title={`Ammanco di ${fQuantita(assegna.quantita)} ${a.um_uscita} · ${a.codice} ${a.descrizione}`} size="lg">
      <Stack>
        <Text size="sm">Dove è andata la merce che manca? Il valore è quello FIFO/FEFO e va sullo speso del reparto scelto.</Text>
        <Radio.Group value={scelta} onChange={setScelta}>
          <Stack gap="xs">
            {ultimi.map((r) => (
              <Radio key={r.id} value={`riga:${r.id}`} data-testid={`scelta-riga-${r.id}`}
                label={`Aggiungi allo spostamento ${r.numero ? `n. ${r.anno}/${String(r.numero).padStart(4, '0')}` : 'non ancora numerato'} del ${fData(r.data)} verso ${r.reparto ?? ''} · ${nomeDestinazione(r.destinazione, destinazioni)} (ora ${fQuantita(daDatabase(r.quantita_uscita))} ${a.um_uscita})`} />
            ))}
            <Radio value="nuovo" label="Scarico nuovo verso un reparto, all'ora dell'inventario" data-testid="scelta-nuovo" />
            <Radio value="perdite" label="Lascia su «Perdite e distruzioni»" data-testid="scelta-perdite" />
          </Stack>
        </Radio.Group>
        {scelta === 'nuovo' && (
          <Group grow align="end">
            <Select label="Reparto" data={reparti.map((r) => ({ value: r.id, label: r.nome }))} value={repartoId} onChange={setRepartoId} searchable data-testid="nuovo-reparto" />
            <Select label="Destinazione" placeholder="senza destinazione" data={destinazioni} value={destinazione} onChange={setDestinazione} clearable data-testid="nuovo-destinazione" />
          </Group>
        )}
        {ultimi.length === 0 && <Text size="xs" c="dimmed">Nessuno spostamento di questo articolo dall'inventario precedente.</Text>}
        <Group justify="flex-end">
          <Button variant="default" onClick={onChiudi}>Annulla</Button>
          <Button color={scelta === 'perdite' ? 'gray' : 'green'} onClick={conferma} loading={lavoro} disabled={scelta === 'nuovo' && !repartoId} data-testid="conferma-assegna">
            {scelta === 'perdite' ? 'Lascia sulle perdite' : 'Conferma'}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

/** Pagina dell'inventario: apertura (nuovo) o scheda del documento. */
export function Inventario({ id }: { id: string | undefined }) {
  const { data: docs, isLoading } = useQuery<DocInventario>('SELECT * FROM documenti WHERE id = ?', [id ?? '']);
  if (!id) return <NuovoInventario />;
  if (!docs[0]) return <Text>{isLoading ? 'Caricamento…' : 'Inventario non trovato (forse non ancora sincronizzato).'}</Text>;
  return <SchedaInventario doc={docs[0]} />;
}
