import {
  Alert,
  Badge,
  Button,
  Group,
  Modal,
  MultiSelect,
  Paper,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Table,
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
import { calcolaRiga, leggiAmbito, perCampoDataOra, riepiloga, type Ambito, type Calcolo, type ConteggioDb } from '../../lib/calcoli/inventario';
import { Big, daDatabase, leggiInput } from '../../lib/decimale';
import { TIPI_DOCUMENTO } from '../../lib/dominio';
import { dataOra, euro, quantita as fQuantita } from '../../lib/formato';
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
  const { utenteId, ruolo, gestisceStruttura, profilo } = useSessione();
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
               FROM documenti d WHERE d.struttura_id = ?1 AND d.annullato = 0 AND d.id <> ?2
                 AND (d.tipo <> 'inventario' OR d.stato = 'chiuso')) d
       JOIN righe_documento rd ON rd.documento_id = d.id
       LEFT JOIN valorizzazioni v ON v.id = rd.id
      WHERE rd.annullata = 0
      GROUP BY rd.articolo_id`,
    [doc.struttura_id, doc.id, doc.data, doc.ora_riferimento],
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
  const [cerca, setCerca] = useState('');
  const [scritti, setScritti] = useState<Record<string, string>>({});
  const [aggiunti, setAggiunti] = useState<ArticoloScelto[]>([]);
  const [conferma, setConferma] = useState<'chiudi' | 'riapri' | null>(null);
  const [annullo, setAnnullo] = useState<string | null>(null);
  const campi = useRef(new Map<string, HTMLInputElement>());
  const [daFuoco, setDaFuoco] = useState<string | null>(null);

  const correzione = useMemo(() => new Map(correzioni.map((c) => [c.articolo_id, c.correzione])), [correzioni]);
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
  const t = cerca.trim().toLowerCase();
  const visibili = elenco.filter((a) => {
    const c = calcoli.get(a.id)!;
    if (t && !`${a.codice} ${a.descrizione} ${a.categoria ?? ''}`.toLowerCase().includes(t)) return false;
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
        // Invio: si registra e si passa all'articolo successivo dell'elenco
        const i = visibili.findIndex((x) => x.id === a.id);
        const dopo = visibili[i + 1];
        if (dopo) setDaFuoco(dopo.id);
        else e.currentTarget.blur();
      }}
      rightSection={<Text size="xs" c="dimmed">{a.um_uscita}</Text>}
      rightSectionWidth={40}
      w={telefono ? '100%' : 140}
      size="sm"
    />
  );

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
        <Paper withBorder p="sm" bg="var(--mantine-color-blue-light)" data-aiuto="inventario.aggiungi">
          <Text size="sm" fw={600} mb={4}>＋ Articolo trovato in magazzino ma non nell'elenco</Text>
          <CercaArticolo
            onScelto={(a) => {
              setAggiunti((x) => (x.some((y) => y.id === a.id) ? x : [a, ...x]));
              setVista('tutti');
              setCerca('');
              setDaFuoco(a.id);
            }}
          />
        </Paper>
      )}

      <Group wrap="wrap" align="end">
        <TextInput label="Cerca" placeholder="codice, descrizione, categoria" value={cerca} onChange={(e) => setCerca(e.currentTarget.value)} w={telefono ? '100%' : 260} />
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

      {telefono ? (
        <Stack gap="xs">
          {visibili.map((a) => {
            const c = calcoli.get(a.id)!;
            return (
              <Paper key={a.id} withBorder p="xs" data-testid="riga-inventario">
                <Text size="sm" fw={600}>{a.codice} · {a.descrizione}</Text>
                <Group justify="space-between" wrap="nowrap" mt={4}>
                  <Text size="xs" c="dimmed">Teorica {fQuantita(c.teorica)} {a.um_uscita}</Text>
                  <ColoreDifferenza c={c} um={a.um_uscita} />
                </Group>
                <div style={{ marginTop: 4 }}>{campoConta(a, c)}</div>
              </Paper>
            );
          })}
        </Stack>
      ) : (
        <Table striped withTableBorder>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Codice</Table.Th>
              <Table.Th>Descrizione</Table.Th>
              <Table.Th>Categoria</Table.Th>
              <Table.Th ta="right" data-aiuto="inventario.teorica">Teorica</Table.Th>
              <Table.Th>Contata</Table.Th>
              <Table.Th>Differenza</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {visibili.map((a) => {
              const c = calcoli.get(a.id)!;
              return (
                <Table.Tr key={a.id} data-testid="riga-inventario">
                  <Table.Td>{a.codice}</Table.Td>
                  <Table.Td>{a.descrizione}</Table.Td>
                  <Table.Td>{a.categoria ?? ''}</Table.Td>
                  <Table.Td ta="right" style={{ whiteSpace: 'nowrap' }} data-testid={`teorica-${a.codice}`}>{fQuantita(c.teorica)} {a.um_uscita}</Table.Td>
                  <Table.Td>{campoConta(a, c)}</Table.Td>
                  <Table.Td data-testid={`differenza-${a.codice}`}><ColoreDifferenza c={c} um={a.um_uscita} /></Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      )}
      {visibili.length === 0 && <Text c="dimmed">Nessun articolo da mostrare.</Text>}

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

/** Pagina dell'inventario: apertura (nuovo) o scheda del documento. */
export function Inventario({ id }: { id: string | undefined }) {
  const { data: docs, isLoading } = useQuery<DocInventario>('SELECT * FROM documenti WHERE id = ?', [id ?? '']);
  if (!id) return <NuovoInventario />;
  if (!docs[0]) return <Text>{isLoading ? 'Caricamento…' : 'Inventario non trovato (forse non ancora sincronizzato).'}</Text>;
  return <SchedaInventario doc={docs[0]} />;
}
