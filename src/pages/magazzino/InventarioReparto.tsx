import { Alert, Badge, Button, Group, Modal, Paper, Select, SimpleGrid, Stack, Text, TextInput, Textarea, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { CercaArticolo, type ArticoloScelto } from '../../components/CercaArticolo';
import { ModuloInventario } from '../../components/ModuloInventario';
import { apriInventarioCompilato, registraConteggi } from '../../lib/dati/conteggi';
import { TabellaDati, type Colonna } from '../../components/TabellaDati';
import { consumoReparto, type ConsumoArticolo, type ConteggioReparto, type MovimentoReparto } from '../../lib/calcoli/consumoReparto';
import { perCampoDataOra } from '../../lib/calcoli/inventario';
import { Big, daDatabase, leggiInput } from '../../lib/decimale';
import { TIPI_DOCUMENTO } from '../../lib/dominio';
import { data as fData, dataOra, euro, quantita as fQuantita } from '../../lib/formato';
import { db } from '../../lib/powersync/db';
import { useTelefono } from '../../lib/schermo';
import { useSessione } from '../../lib/sessione';

// Inventario di reparto (Fase 4c, decisioni del 03/12/2026): facoltativo e solo informativo. Di solito lo conta il
// personale del reparto (cuoco, barista) e lo scrive l'economato; lo chiudono economo e magazziniere. Non tocca
// giacenze né budget: serve al consumo reale = inventario precedente + arrivato al reparto − resi − contato.
// Ogni quantità scritta si registra subito sul dispositivo (anche senza rete).

interface DocReparto {
  id: string;
  struttura_id: string;
  reparto_id: string;
  reparto: string | null;
  numero: number | null;
  anno: number | null;
  data: string;
  ora_riferimento: string;
  stato: 'aperto' | 'chiuso';
  ricevuto_da: string | null;
  note: string | null;
  annullato: number;
  motivo_annullo: string | null;
}

interface ArticoloRep {
  id: string;
  codice: string;
  descrizione: string;
  um_uscita: string;
  categoria: string | null;
  ultimo_costo: string | null;
}

interface RigaConteggio {
  id: string;
  articolo_id: string;
  quantita: string;
  annullata: number;
  importo: string | null;
}

interface Riga extends ArticoloRep {
  contata: Big | null;
  calcolo: ConsumoArticolo;
  arrivati: Big;
  valore: Big | null;
}

const nessunMovimento = (): ConsumoArticolo => {
  const z = () => ({ q: new Big(0), v: new Big(0) });
  return { iniziale: z(), trasferito: z(), resi: z(), finale: z(), consumo: z(), stima: false };
};
const senza = (x: Record<string, string>, k: string) => {
  const copia = { ...x };
  delete copia[k];
  return copia;
};
const testoQuantita = (q: Big | null) => (q ? q.toString().replace('.', ',') : '');
const numeroDoc = (d: { numero: number | null; anno: number | null }) =>
  d.numero ? `n. ${d.anno}/${String(d.numero).padStart(4, '0')}` : 'n. provvisorio';

/** Apertura: reparto, data e ora del conteggio, chi ha contato, note. */
function NuovoInventarioReparto() {
  const navigate = useNavigate();
  const { struttura, utenteId, ruolo, gestisceStruttura } = useSessione();
  const [repartoId, setRepartoId] = useState<string | null>(null);
  const [ora, setOra] = useState(perCampoDataOra(new Date()));
  const [oraCambiata, setOraCambiata] = useState(false);
  const [chi, setChi] = useState('');
  const [note, setNote] = useState('');
  const [errore, setErrore] = useState<string | null>(null);
  const { data: reparti } = useQuery<{ id: string; nome: string }>(
    'SELECT id, nome FROM reparti WHERE struttura_id = ? AND attivo = 1 ORDER BY nome', [struttura?.id ?? ''],
  );
  const puo = gestisceStruttura || ruolo === 'magazziniere';
  // modulo Excel (06/12/2026): la merce arrivata al reparto dall'ultimo inventario chiuso (il primo: 30 giorni) e
  // quella contata la volta prima
  const { data: proposti } = useQuery<{ id: string; codice: string; descrizione: string; categoria: string | null; um_uscita: string; arrivati: string | null }>(
    `WITH prec AS (SELECT id, data, ora_riferimento FROM documenti
                    WHERE tipo = 'inventario_reparto' AND reparto_id = ?1 AND stato = 'chiuso' AND annullato = 0
                    ORDER BY data DESC, julianday(ora_riferimento) DESC LIMIT 1),
          mov AS (SELECT rd.articolo_id, sum(CASE WHEN d.tipo = 'spostamento' THEN rd.quantita_uscita ELSE -rd.quantita_uscita END) AS arrivati
                    FROM righe_documento rd JOIN documenti d ON d.id = rd.documento_id
                   WHERE d.reparto_id = ?1 AND d.tipo IN ('spostamento', 'reso_reparto') AND d.annullato = 0 AND rd.annullata = 0
                     AND (CASE WHEN (SELECT id FROM prec) IS NULL THEN d.data >= date('now', '-30 days')
                               ELSE julianday(coalesce(d.ora_riferimento, d.creato_il)) > julianday((SELECT ora_riferimento FROM prec)) END)
                   GROUP BY rd.articolo_id)
     SELECT a.id, a.codice, a.descrizione, c.nome AS categoria, a.um_uscita, round(mov.arrivati, 3) AS arrivati
       FROM articoli a LEFT JOIN categorie c ON c.id = a.categoria_id LEFT JOIN mov ON mov.articolo_id = a.id
      WHERE a.id IN (SELECT articolo_id FROM mov)
         OR a.id IN (SELECT articolo_id FROM righe_documento WHERE documento_id = (SELECT id FROM prec) AND annullata = 0)
      ORDER BY c.nome, a.descrizione`,
    [repartoId ?? ''],
  );
  const reparto = reparti.find((r) => r.id === repartoId) ?? null;

  const apri = async () => {
    setErrore(null);
    if (!struttura) return setErrore('Scegli prima la struttura.');
    if (!repartoId) return setErrore('Scegli il reparto.');
    const istante = oraCambiata ? new Date(ora) : new Date();
    if (!ora || Number.isNaN(istante.getTime())) return setErrore('Indica data e ora del conteggio.');
    if (istante.getTime() > Date.now() + 5 * 60_000) return setErrore("L'ora del conteggio non può essere nel futuro.");
    const id = crypto.randomUUID();
    const adesso = new Date().toISOString();
    await db.execute(
      `INSERT INTO documenti (id, struttura_id, tipo, data, ora_riferimento, stato, reparto_id, ricevuto_da, note, consegnato_da,
                              annullato, creato_il, creato_da, modificato_il, modificato_da)
       VALUES (?, ?, 'inventario_reparto', ?, ?, 'aperto', ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
      [id, struttura.id, perCampoDataOra(istante).slice(0, 10), istante.toISOString(), repartoId, chi.trim() || null,
        note.trim() || null, utenteId, adesso, utenteId, adesso, utenteId],
    );
    notifications.show({ color: 'green', message: 'Inventario di reparto aperto: scrivi le quantità contate.' });
    navigate(`/magazzino/${id}`, { replace: true });
  };

  return (
    <Stack maw={800}>
      <Group justify="space-between">
        <Title order={2}>{TIPI_DOCUMENTO.inventario_reparto.etichetta}</Title>
        <Button variant="default" onClick={() => navigate('/magazzino')}>Torna all'elenco</Button>
      </Group>
      <Text size="sm" c="dimmed">{TIPI_DOCUMENTO.inventario_reparto.descrizione}</Text>
      {!puo && <Alert color="gray">Il tuo ruolo non scrive inventari.</Alert>}
      <Paper withBorder p="md">
        <Stack>
          <Select
            label="Reparto"
            data={reparti.map((r) => ({ value: r.id, label: r.nome }))}
            value={repartoId}
            onChange={setRepartoId}
            searchable
            size="md"
            data-aiuto="inventario-reparto.reparto"
          />
          <TextInput
            type="datetime-local"
            label="Data e ora del conteggio"
            description="Quando il reparto ha contato la merce: la merce arrivata dopo non è compresa"
            value={ora}
            onChange={(e) => { setOra(e.currentTarget.value); setOraCambiata(true); }}
            size="md"
            data-aiuto="inventario-reparto.ora"
          />
          <TextInput label="Chi ha contato" placeholder="es. il capo cuoco" value={chi} onChange={(e) => setChi(e.currentTarget.value)} size="md" />
          <Textarea label="Note" value={note} onChange={(e) => setNote(e.currentTarget.value)} autosize minRows={1} />
          {errore && <Alert color="red">{errore}</Alert>}
          <Group>
            <Button size="md" onClick={apri} disabled={!puo} data-aiuto="inventario-reparto.apri">Apri inventario di reparto</Button>
          </Group>
          {puo && struttura && (
            <Stack gap={4}>
              <Text size="sm" c="dimmed">Oppure con Excel: scarica il modulo del reparto, fallo compilare e ricaricalo; l'inventario si apre già compilato.</Text>
              <ModuloInventario
                testId="modulo-reparto"
                chiediOra
                disabled={!reparto}
                prepara={() => ({
                  dati: {
                    tipo: 'reparto', struttura: { id: struttura.id, nome: struttura.nome ?? '' }, reparto: reparto!, ora: new Date().toISOString(),
                    titolo: `Inventario reparto ${reparto!.nome}`,
                  },
                  colonneInfo: ['Arrivati al reparto'],
                  righe: proposti.map((a) => ({
                    articoloId: a.id, codice: a.codice, descrizione: a.descrizione, categoria: a.categoria, um: a.um_uscita, info: [daDatabase(a.arrivati)],
                  })),
                })}
                usa={async (conteggi, oraFile) => {
                  const id = await apriInventarioCompilato(
                    { tipo: 'inventario_reparto', strutturaId: struttura.id, repartoId, ora: oraFile ?? new Date().toISOString(), note: note.trim() || 'Da modulo Excel', chi: chi.trim() || null },
                    conteggi, utenteId,
                  );
                  notifications.show({ color: 'green', message: `Inventario di reparto aperto con ${conteggi.length} articoli contati.` });
                  navigate(`/magazzino/${id}`, { replace: true });
                }}
              />
            </Stack>
          )}
        </Stack>
      </Paper>
    </Stack>
  );
}

/** Conteggio, chiusura e consultazione. */
function SchedaInventarioReparto({ doc }: { doc: DocReparto }) {
  const navigate = useNavigate();
  const telefono = useTelefono();
  const { utenteId, ruolo, gestisceStruttura, profilo, struttura } = useSessione();
  const chiuso = doc.stato === 'chiuso';
  const puoScrivere = gestisceStruttura || ruolo === 'magazziniere';
  const sola = !puoScrivere || Boolean(doc.annullato) || chiuso;

  // inventario precedente dello stesso reparto (chiuso, prima di questo)
  const { data: precedenti } = useQuery<{ id: string; data: string; ora_riferimento: string; numero: number | null; anno: number | null }>(
    `SELECT id, data, ora_riferimento, numero, anno FROM documenti
      WHERE tipo = 'inventario_reparto' AND reparto_id = ?1 AND stato = 'chiuso' AND annullato = 0 AND id <> ?2
        AND (data < ?3 OR (data = ?3 AND julianday(ora_riferimento) < julianday(?4)))
      ORDER BY data DESC, julianday(ora_riferimento) DESC LIMIT 1`,
    [doc.reparto_id, doc.id, doc.data, doc.ora_riferimento],
  );
  const prec = precedenti[0] ?? null;
  const { data: contiPrec } = useQuery<ConteggioReparto>(
    `SELECT rd.articolo_id, rd.quantita_uscita AS quantita, rd.importo, g.ultimo_costo
       FROM righe_documento rd LEFT JOIN giacenze g ON g.id = rd.struttura_id || ':' || rd.articolo_id
      WHERE rd.documento_id = ? AND rd.annullata = 0`,
    [prec?.id ?? ''],
  );
  // merce arrivata al reparto (spostamenti) e riportata (resi) dal precedente a questo; il primo: ultimi 30 giorni
  const dal30 = useMemo(() => {
    const d = new Date(`${doc.data}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 30);
    return d.toISOString().slice(0, 10);
  }, [doc.data]);
  const { data: movimenti } = useQuery<MovimentoReparto>(
    `SELECT rd.articolo_id, d.tipo, rd.quantita_uscita AS quantita, v.importo, g.ultimo_costo
       FROM righe_documento rd JOIN documenti d ON d.id = rd.documento_id
       LEFT JOIN valorizzazioni v ON v.id = rd.id
       LEFT JOIN giacenze g ON g.id = d.struttura_id || ':' || rd.articolo_id
      WHERE d.struttura_id = ?1 AND d.reparto_id = ?2 AND d.tipo IN ('spostamento', 'reso_reparto') AND d.annullato = 0 AND rd.annullata = 0
        AND (CASE WHEN ?3 = '' THEN d.data >= ?7
                  ELSE (d.data > ?3 OR (d.data = ?3 AND julianday(coalesce(d.ora_riferimento, d.creato_il)) > julianday(?4))) END)
        AND (d.data < ?5 OR (d.data = ?5 AND julianday(coalesce(d.ora_riferimento, d.creato_il)) <= julianday(?6)))`,
    [doc.struttura_id, doc.reparto_id, prec?.data ?? '', prec?.ora_riferimento ?? '', doc.data, doc.ora_riferimento, dal30],
  );
  const { data: conteggi } = useQuery<RigaConteggio>(
    'SELECT id, articolo_id, quantita, annullata, importo FROM righe_documento WHERE documento_id = ? ORDER BY creato_il, id',
    [doc.id],
  );
  const [aggiunti, setAggiunti] = useState<string[]>([]);
  const ids = useMemo(
    () => [...new Set([...aggiunti, ...movimenti.map((m) => m.articolo_id), ...contiPrec.map((c) => c.articolo_id), ...conteggi.map((c) => c.articolo_id)])],
    [aggiunti, movimenti, contiPrec, conteggi],
  );
  const { data: articoli } = useQuery<ArticoloRep>(
    `SELECT a.id, a.codice, a.descrizione, a.um_uscita, c.nome AS categoria, g.ultimo_costo
       FROM articoli a LEFT JOIN categorie c ON c.id = a.categoria_id LEFT JOIN giacenze g ON g.id = ?1 || ':' || a.id
      WHERE a.id IN (SELECT value FROM json_each(?2))
      ORDER BY c.nome, a.descrizione`,
    [doc.struttura_id, JSON.stringify(ids)],
  );

  const [scritti, setScritti] = useState<Record<string, string>>({});
  const [conferma, setConferma] = useState<'chiudi' | 'riapri' | null>(null);
  const [annullo, setAnnullo] = useState<string | null>(null);

  const perArticolo = useMemo(() => {
    const m = new Map<string, RigaConteggio[]>();
    for (const c of conteggi) m.set(c.articolo_id, [...(m.get(c.articolo_id) ?? []), c]);
    return m;
  }, [conteggi]);
  const righe: Riga[] = useMemo(() => {
    const finale: ConteggioReparto[] = [];
    const contate = new Map<string, Big>();
    for (const a of articoli) {
      const valide = (perArticolo.get(a.id) ?? []).filter((c) => !c.annullata);
      if (!valide.length) continue;
      contate.set(a.id, valide.reduce((t, c) => t.plus(daDatabase(c.quantita) ?? 0), new Big(0)));
      for (const c of valide) finale.push({ articolo_id: a.id, quantita: c.quantita, importo: c.importo, ultimo_costo: a.ultimo_costo });
    }
    const calcoli = consumoReparto(prec ? contiPrec : [], movimenti, finale);
    return articoli.map((a) => {
      const calcolo = calcoli.get(a.id) ?? nessunMovimento();
      const contata = contate.get(a.id) ?? null;
      return { ...a, contata, calcolo, arrivati: calcolo.trasferito.q.minus(calcolo.resi.q), valore: contata ? calcolo.finale.v : null };
    });
  }, [articoli, perArticolo, contiPrec, movimenti, prec]);

  // consumo: solo con un inventario precedente; da aperto solo per gli articoli contati (chiuso: non contato = zero)
  const conConsumo = (r: Riga) => Boolean(prec) && (chiuso || r.contata !== null);
  const totali = useMemo(() => {
    let valore = new Big(0);
    let arrivati = new Big(0);
    let consumo = new Big(0);
    let contati = 0;
    let stima = false;
    for (const r of righe) {
      arrivati = arrivati.plus(r.calcolo.trasferito.v).minus(r.calcolo.resi.v);
      if (r.contata) { contati++; valore = valore.plus(r.valore ?? 0); }
      if (conConsumo(r)) consumo = consumo.plus(r.calcolo.consumo.v);
      if (r.calcolo.stima) stima = true;
    }
    return { valore, arrivati, consumo, contati, stima };
  }, [righe, chiuso, prec]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Registra il conteggio di un articolo: vuoto = non contato (le righe si annullano, mai cancellate). */
  const registra = async (a: ArticoloRep, testo: string) => {
    const valide = (perArticolo.get(a.id) ?? []).filter((c) => !c.annullata);
    const attuale = valide.length ? valide.reduce((s, c) => s.plus(daDatabase(c.quantita) ?? 0), new Big(0)) : null;
    const pulito = testo.trim();
    const q = pulito === '' ? null : leggiInput(pulito);
    if (pulito !== '' && (!q || q.lt(0) || q.c.length - q.e - 1 > 3)) {
      notifications.show({ color: 'red', message: `${a.codice}: quantità non valida (zero o più, al massimo 3 decimali).` });
      return;
    }
    if ((q === null && attuale === null) || (q && attuale && q.eq(attuale))) {
      setScritti((x) => senza(x, a.id));
      return;
    }
    const adesso = new Date().toISOString();
    try {
      await db.writeTransaction(async (tx) => {
        for (const [i, c] of valide.entries()) {
          if (q && i === 0) {
            // il valore lo ricalcola il server all'ultimo costo
            await tx.execute('UPDATE righe_documento SET quantita = ?, quantita_uscita = ?, importo = NULL, modificato_il = ?, modificato_da = ? WHERE id = ?',
              [q.toFixed(), q.toFixed(), adesso, utenteId, c.id]);
          } else {
            await tx.execute('UPDATE righe_documento SET annullata = 1, modificato_il = ?, modificato_da = ? WHERE id = ?', [adesso, utenteId, c.id]);
          }
        }
        if (q && valide.length === 0) {
          await tx.execute(
            `INSERT INTO righe_documento (id, documento_id, struttura_id, articolo_id, quantita, unita, quantita_uscita, annullata,
                                          creato_il, creato_da, modificato_il, modificato_da)
             VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
            [crypto.randomUUID(), doc.id, doc.struttura_id, a.id, q.toFixed(), a.um_uscita, q.toFixed(), adesso, utenteId, adesso, utenteId],
          );
        }
      });
      setScritti((x) => senza(x, a.id));
    } catch (e) {
      notifications.show({ color: 'red', message: (e as Error).message });
    }
  };

  const cambiaStato = async (stato: 'aperto' | 'chiuso') => {
    await db.execute('UPDATE documenti SET stato = ?, modificato_il = ?, modificato_da = ? WHERE id = ?', [stato, new Date().toISOString(), utenteId, doc.id]);
    setConferma(null);
    notifications.show({ color: 'green', message: stato === 'chiuso' ? 'Inventario di reparto chiuso.' : 'Inventario di reparto riaperto: puoi correggere i conteggi.' });
  };
  const confermaAnnullo = async () => {
    if (!annullo?.trim()) return;
    await db.execute('UPDATE documenti SET annullato = 1, motivo_annullo = ?, modificato_il = ?, modificato_da = ? WHERE id = ?',
      [annullo.trim(), new Date().toISOString(), utenteId, doc.id]);
    setAnnullo(null);
  };
  const stampa = async () => {
    try {
      const [{ datiStruttura }, { modelloInventarioReparto }, { scaricaPdf }] = await Promise.all([
        import('../../lib/stampa/carica'), import('../../lib/stampa/modello'), import('../../lib/stampa/pdf'),
      ]);
      scaricaPdf(modelloInventarioReparto(
        { ...doc, annullato: Boolean(doc.annullato), reparto: doc.reparto ?? '', precedente: prec ? `${numeroDoc(prec)} del ${dataOra(prec.ora_riferimento)}` : null },
        righe.map((r) => ({
          codice: r.codice, descrizione: r.descrizione, um: r.um_uscita, precedente: prec ? r.calcolo.iniziale.q : null, arrivati: r.arrivati,
          contata: r.contata, valore: r.valore, consumo: conConsumo(r) ? r.calcolo.consumo.q : null, consumoValore: conConsumo(r) ? r.calcolo.consumo.v : null,
        })),
        await datiStruttura(doc.struttura_id),
      ), profilo?.nome ?? '');
    } catch (e) {
      notifications.show({ color: 'red', title: 'Stampa non riuscita', message: (e as Error).message });
    }
  };

  /** Invio: registra e passa al campo successivo, nell'ordine in cui la tabella mostra le righe. */
  const prossimo = (el: HTMLInputElement) => {
    const campi = [...document.querySelectorAll<HTMLInputElement>('input[data-conta]')];
    const dopo = campi[campi.indexOf(el) + 1];
    if (dopo) { dopo.focus(); dopo.select(); } else el.blur();
  };

  const colonne: Colonna<Riga>[] = [
    { chiave: 'codice', titolo: 'Codice', valore: (r) => r.codice, nowrap: true },
    { chiave: 'descrizione', titolo: 'Descrizione', valore: (r) => r.descrizione },
    { chiave: 'categoria', titolo: 'Categoria', valore: (r) => r.categoria, filtro: 'elenco' },
    ...(prec ? [{
      chiave: 'precedente', titolo: 'Inventario precedente', tipo: 'quantita' as const, valore: (r: Riga) => r.calcolo.iniziale.q.toString(),
      aiuto: `Contato nell'inventario ${numeroDoc(prec)} del ${dataOra(prec.ora_riferimento)} (non contato = zero).`,
    }] : []),
    {
      chiave: 'arrivati', titolo: prec ? 'Arrivati' : 'Arrivati (30 giorni)', tipo: 'quantita', valore: (r) => r.arrivati.toString(),
      aiuto: 'Spostato dal magazzino al reparto meno i resi, dall\'inventario precedente (il primo: negli ultimi 30 giorni) all\'ora di questo conteggio.',
    },
    {
      chiave: 'contata', titolo: 'Contata', sempre: true, valore: (r) => (r.contata ? r.contata.toString() : null),
      testo: (r) => (r.contata ? fQuantita(r.contata) : ''),
      mostra: (r) => (
        <TextInput
          aria-label={`Contato ${r.codice}`}
          data-testid={`conta-${r.codice}`}
          data-conta
          value={scritti[r.id] ?? testoQuantita(r.contata)}
          placeholder="da contare"
          inputMode="decimal"
          disabled={sola}
          onClick={(e) => e.stopPropagation()}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => { const v = e.currentTarget.value; setScritti((s) => ({ ...s, [r.id]: v })); }}
          onBlur={(e) => void registra(r, e.currentTarget.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); prossimo(e.currentTarget); } }}
          rightSection={<Text size="xs" c="dimmed">{r.um_uscita}</Text>}
          rightSectionWidth={40}
          w={telefono ? '100%' : 140}
          size="sm"
        />
      ),
    },
    { chiave: 'valore', titolo: 'Valore', tipo: 'euro', valore: (r) => r.valore?.toFixed(2) ?? null, aiuto: 'Quantità contata × ultimo costo d\'acquisto.' },
    ...(prec ? [
      {
        chiave: 'consumo', titolo: 'Consumo', tipo: 'quantita' as const, valore: (r: Riga) => (conConsumo(r) ? r.calcolo.consumo.q.toString() : null),
        aiuto: 'Consumo reale = inventario precedente + arrivati − contata. Negativo: c\'è più merce di quella arrivata (controlla il conteggio o uno spostamento mancante).',
      },
      { chiave: 'consumo_euro', titolo: 'Consumo €', tipo: 'euro' as const, valore: (r: Riga) => (conConsumo(r) ? r.calcolo.consumo.v.toFixed(2) : null) },
    ] : []),
  ];

  return (
    <Stack maw={1200}>
      <Group justify="space-between" wrap="wrap">
        <div>
          <Title order={2}>{TIPI_DOCUMENTO.inventario_reparto.etichetta} · {doc.reparto ?? ''}</Title>
          <Text c="dimmed">
            {doc.numero ? numeroDoc(doc) : 'numero provvisorio (in attesa di invio)'} · contato il {dataOra(doc.ora_riferimento)}
            {doc.ricevuto_da ? ` da ${doc.ricevuto_da}` : ''}{doc.annullato ? ' · ANNULLATO' : ''}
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
      <Alert color={chiuso ? 'green' : 'blue'} variant="light" title={chiuso ? 'Inventario di reparto chiuso' : 'Si scrive il conteggio del reparto'}>
        Solo informativo: non cambia giacenze né budget. {prec
          ? `Il consumo reale si calcola dall'inventario precedente (${numeroDoc(prec)} del ${fData(prec.data)}).`
          : 'Primo inventario di questo reparto: il consumo reale si vedrà dal prossimo, e nel report «Consumo dei reparti».'}
        {!chiuso && ' L\'elenco propone la merce arrivata al reparto e quella contata la volta prima; scrivi la quantità (anche 0) e premi Invio. Un articolo non contato vale zero.'}
      </Alert>

      <SimpleGrid cols={{ base: 2, sm: 4 }} data-testid="riepilogo-inventario" data-aiuto="inventario-reparto.riepilogo">
        <Paper withBorder p="xs"><Text size="xs" c="dimmed">Contati</Text><Text fw={700}>{totali.contati} di {righe.length}</Text></Paper>
        <Paper withBorder p="xs"><Text size="xs" c="dimmed">Valore contato</Text><Text fw={700}>{euro(totali.valore)}</Text></Paper>
        <Paper withBorder p="xs"><Text size="xs" c="dimmed">Arrivato al reparto</Text><Text fw={700}>{euro(totali.arrivati)}</Text></Paper>
        <Paper withBorder p="xs">
          <Text size="xs" c="dimmed">Consumo reale{totali.stima ? ' (stima)' : ''}</Text>
          <Text fw={700} data-testid="consumo-totale">{prec ? euro(totali.consumo) : '—'}</Text>
        </Paper>
      </SimpleGrid>

      {!doc.annullato && puoScrivere && (
        <Group wrap="wrap">
          {!chiuso && <Button color="green" onClick={() => setConferma('chiudi')} data-aiuto="inventario-reparto.chiudi">Chiudi inventario</Button>}
          {chiuso && <Button variant="light" color="orange" onClick={() => setConferma('riapri')}>Riapri per correggere</Button>}
          <Button color="red" variant="subtle" onClick={() => setAnnullo('')}>Annulla inventario</Button>
        </Group>
      )}

      {!sola && (
        <ModuloInventario
          testId="modulo-reparto"
          documentoId={doc.id}
          prepara={() => ({
            dati: {
              tipo: 'reparto', struttura: { id: doc.struttura_id, nome: struttura?.nome ?? '' }, reparto: { id: doc.reparto_id, nome: doc.reparto ?? '' },
              documentoId: doc.id, ora: doc.ora_riferimento, titolo: `Inventario reparto ${doc.reparto ?? ''} ${fData(doc.data)}`,
            },
            colonneInfo: prec ? ['Inventario precedente', 'Arrivati'] : ['Arrivati (30 giorni)'],
            righe: righe.map((r) => ({
              articoloId: r.id, codice: r.codice, descrizione: r.descrizione, categoria: r.categoria, um: r.um_uscita,
              info: prec ? [r.calcolo.iniziale.q, r.arrivati] : [r.arrivati], contata: r.contata,
            })),
          })}
          usa={async (conteggi) => {
            const n = await registraConteggi({ id: doc.id, struttura_id: doc.struttura_id, tipo: 'inventario_reparto' }, conteggi, utenteId);
            notifications.show({ color: 'green', message: `Quantità dal file: ${n} ${n === 1 ? 'articolo cambiato' : 'articoli cambiati'}.` });
          }}
        />
      )}

      {!sola && (
        <Paper withBorder p="sm" bg="var(--mantine-color-blue-light)" data-aiuto="inventario.aggiungi">
          <Text size="sm" fw={600} mb={4}>＋ Articolo trovato nel reparto ma non nell'elenco</Text>
          <CercaArticolo onScelto={(a: ArticoloScelto) => setAggiunti((x) => (x.includes(a.id) ? x : [a.id, ...x]))} />
        </Paper>
      )}

      <TabellaDati
        titolo={`Inventario di reparto · ${doc.reparto ?? ''} · ${fData(doc.data)}`}
        id="inventario-reparto"
        colonne={colonne}
        righe={righe}
        chiave={(r) => r.id}
        limite={2000}
        minWidth={900}
        vuoto="Nessun articolo arrivato al reparto: aggiungi quelli trovati con la ricerca qui sopra."
        contesto={[`Reparto: ${doc.reparto ?? ''}`, `Contato il ${dataOra(doc.ora_riferimento)}${doc.ricevuto_da ? ` da ${doc.ricevuto_da}` : ''}`]}
      />

      <Modal opened={conferma !== null} onClose={() => setConferma(null)} title={conferma === 'chiudi' ? 'Chiudere l\'inventario di reparto?' : 'Riaprire l\'inventario?'}>
        <Stack>
          {conferma === 'chiudi' ? (
            <>
              <Text size="sm">Contati {totali.contati} articoli su {righe.length}, valore {euro(totali.valore)}.</Text>
              {totali.contati < righe.length && (
                <Alert color="orange" variant="light">Gli articoli non contati valgono zero: tutta la merce arrivata risulterà consumata.</Alert>
              )}
            </>
          ) : (
            <Text size="sm">Potrai correggere i conteggi; il consumo si ricalcola.</Text>
          )}
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setConferma(null)}>No</Button>
            <Button color={conferma === 'chiudi' ? 'green' : 'orange'} onClick={() => cambiaStato(conferma === 'chiudi' ? 'chiuso' : 'aperto')}>
              {conferma === 'chiudi' ? 'Sì, chiudi' : 'Sì, riapri'}
            </Button>
          </Group>
        </Stack>
      </Modal>
      <Modal opened={annullo !== null} onClose={() => setAnnullo(null)} title="Annulla inventario di reparto">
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

/** Pagina dell'inventario di reparto: apertura (nuovo) o scheda del documento. */
export function InventarioReparto({ id }: { id: string | undefined }) {
  const { data: docs, isLoading } = useQuery<DocReparto>(
    'SELECT d.*, r.nome AS reparto FROM documenti d LEFT JOIN reparti r ON r.id = d.reparto_id WHERE d.id = ?', [id ?? ''],
  );
  if (!id) return <NuovoInventarioReparto />;
  if (!docs[0]) return <Text>{isLoading ? 'Caricamento…' : 'Inventario non trovato (forse non ancora sincronizzato).'}</Text>;
  return <SchedaInventarioReparto doc={docs[0]} />;
}
