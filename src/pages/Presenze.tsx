import { Alert, Badge, Button, FileInput, Group, Modal, NumberInput, SegmentedControl, Select, SimpleGrid, Stack, Table, Text, TextInput, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { PromptIA } from '../components/PromptIA';
import { TabellaDati, type Colonna } from '../components/TabellaDati';
import { presenzeDaArrangiamenti } from '../lib/calcoli/budget';
import { presenzeMancanti, stagioneAttuale } from '../lib/calcoli/promemoria';
import { useQuadro } from '../lib/dati/principale';
import { SQL_STAGIONI, giorni, type RigaStagione } from '../lib/dati/report';
import { data as fData, oggiRoma } from '../lib/formato';
import { db } from '../lib/powersync/db';
import { applicaMappatura, campiPresenze, indovinaMappatura, leggiFile, type GiornoPresenze, type Mappatura, type TipoAltro } from '../lib/import/presenze';
import { aggiorna, inserisci, salvaConId } from '../lib/scrittura';
import { useSessione } from '../lib/sessione';

interface Riga {
  id: string;
  data: string;
  colazione: number;
  pranzo: number;
  cena: number;
  ai: number;
  bb: number | null;
  hb: number | null;
  fb: number | null;
  origine: string;
}

/** Tipi di presenza nuovi che hanno una colonna: attivi e usati da almeno un budget attivo (19/10/2026). */
const SQL_TIPI_ALTRI = `
  SELECT DISTINCT tp.id, tp.nome, tp.ordine FROM tipi_presenza tp
    JOIN tipi_budget tb ON tb.tipo_presenza_id = tp.id
   WHERE tp.attivo = 1 AND tb.attivo = 1 AND tb.base = 'presenza'
   ORDER BY tp.ordine, tp.nome`;

/** id della riga dei tipi nuovi: struttura + giorno + tipo (reinserire lo stesso giorno sostituisce). */
const idAltra = (struttura: string, data: string, tipo: string) => `${struttura}:${data}:${tipo}`;

const GIORNI_SETT = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
const giornoSett = (d: string) => GIORNI_SETT[new Date(`${d}T12:00:00Z`).getUTCDay()];

interface RigaGiorno {
  data: string;
  r: Riga | null;
  /** numeri dei tipi nuovi inseriti quel giorno, per id del tipo */
  altre: Record<string, number>;
  /** tipi nuovi che mancano quel giorno (secondo l'avviso del loro budget) */
  mancaAltre?: Set<string>;
  /** senza presenze: 'manca' = giorno di stagione fino a ieri da inserire */
  stato?: 'manca' | 'futuro' | 'fuori';
  /** solo nella riga di totale */
  totale?: string;
}

const conta = (k: 'colazione' | 'pranzo' | 'cena' | 'ai') => (x: RigaGiorno) => x.r?.[k] ?? null;
const ORIGINI: Record<string, string> = { import: 'file', manuale: 'a mano' };

function colonne(altri: TipoAltro[]): Colonna<RigaGiorno>[] {
  return [
    {
      chiave: 'giorno', titolo: 'Giorno', tipo: 'data', valore: (x) => x.data,
      testo: (x) => x.totale ?? `${giornoSett(x.data)} ${fData(x.data)}`,
    },
    { chiave: 'colazione', titolo: 'Colazione (totali)', tipo: 'numero', valore: conta('colazione'), aiuto: 'Presenze a colazione = BB+HB+FB+AI. Sono anche le presenze totali, base di frigobar, animazione e materiale di consumo.' },
    { chiave: 'pranzo', titolo: 'Pranzo', tipo: 'numero', valore: conta('pranzo'), aiuto: 'Presenze a pranzo = FB+AI.' },
    { chiave: 'cena', titolo: 'Cena', tipo: 'numero', valore: conta('cena'), aiuto: 'Presenze a cena = HB+FB+AI.' },
    { chiave: 'ai', titolo: 'AI', tipo: 'numero', valore: conta('ai'), aiuto: 'Presenze All Inclusive: base del budget AI bar.' },
    ...altri.map((t): Colonna<RigaGiorno> => ({
      chiave: `altra:${t.id}`, titolo: t.nome, tipo: 'numero',
      aiuto: `Presenze ${t.nome}: tipo di presenza nuovo, base del suo budget. Non entra nelle presenze totali; un giorno senza numero vale zero.`,
      valore: (x) => x.altre[t.id] ?? null,
      mostra: (x) => x.altre[t.id] !== undefined ? String(x.altre[t.id]) : x.mancaAltre?.has(t.id) ? <Badge color="orange" variant="light">⚠ manca</Badge> : null,
    })),
    {
      chiave: 'origine', titolo: 'Origine', filtro: 'elenco',
      aiuto: 'Da dove vengono le presenze: file importato o inserite a mano. «Da inserire» = giorno di stagione fino a ieri senza presenze.',
      valore: (x) =>
        x.totale ? '' : x.r ? (ORIGINI[x.r.origine] ?? x.r.origine) : x.stato === 'manca' ? 'da inserire' : x.stato === 'fuori' ? 'fuori stagione' : '',
      mostra: (x) =>
        x.totale ? null : x.r ? (
          <Badge variant="outline" color={x.r.origine === 'import' ? 'blue' : 'gray'}>{ORIGINI[x.r.origine] ?? x.r.origine}</Badge>
        ) : x.stato === 'manca' ? (
          <Badge color="orange" variant="filled">⚠ da inserire</Badge>
        ) : x.stato === 'fuori' ? (
          <Text span c="dimmed" fz="sm">fuori stagione</Text>
        ) : null,
    },
  ];
}

function ultimoDelMese(mese: string): string {
  const [a, m] = mese.split('-').map(Number);
  return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
}

export function Presenze() {
  const { struttura, scrivePresenze } = useSessione();
  const [parametri] = useSearchParams();
  const oggi = oggiRoma();
  // ?mese=AAAA-MM: si arriva sul mese indicato (es. dall'avviso della pagina principale)
  const [mese, setMese] = useState(/^\d{4}-\d{2}$/.test(parametri.get('mese') ?? '') ? parametri.get('mese')! : oggi.slice(0, 7));
  const [modifica, setModifica] = useState<string | null>(null);
  const [importa, setImporta] = useState(false);
  const dal = `${mese}-01`;
  const al = ultimoDelMese(mese);
  const { data } = useQuery<Riga>(
    'SELECT * FROM presenze WHERE struttura_id = ? AND data BETWEEN ? AND ? ORDER BY data',
    [struttura?.id ?? '', dal, al],
  );
  const { data: altri } = useQuery<TipoAltro>(SQL_TIPI_ALTRI);
  const { data: altreMese } = useQuery<{ data: string; tipo_presenza_id: string; numero: number }>(
    'SELECT data, tipo_presenza_id, numero FROM presenze_altre WHERE struttura_id = ? AND attivo = 1 AND data BETWEEN ? AND ?',
    [struttura?.id ?? '', dal, al],
  );
  // giorni di stagione fino a ieri senza presenze (in tutta la stagione, non solo nel mese)
  const { data: stagioni, isLoading: caricaStagioni } = useQuery<RigaStagione>(SQL_STAGIONI);
  const stagione = struttura ? stagioneAttuale(stagioni, struttura.id, oggi) : null;
  const { data: inserite, isLoading: caricaInserite } = useQuery<{ data: string }>(
    'SELECT data FROM presenze WHERE struttura_id = ? AND attivo = 1 AND data >= ?',
    [struttura?.id ?? '', stagione?.apertura ?? '9999-12-31'],
  );
  // tipi nuovi: giorni mancanti secondo l'avviso scelto sul budget (gli stessi della pagina principale)
  const { quadri, pronto } = useQuadro(struttura ? [struttura.id] : [], oggi);
  if (!struttura) return <Text>Nessuna struttura disponibile.</Text>;
  // presenze: le inseriscono e correggono economo e magazziniere (e l'amministratore)
  const puoScrivere = scrivePresenze;
  const perData = new Map(data.map((r) => [r.data, r]));
  const altrePerData = new Map<string, Record<string, number>>();
  for (const a of altreMese) altrePerData.set(a.data, { ...altrePerData.get(a.data), [a.tipo_presenza_id]: Number(a.numero) || 0 });
  // a letture finite: prima sembrerebbero mancare tutti i giorni
  const mancanti = caricaStagioni || caricaInserite ? [] : presenzeMancanti(stagione, inserite.map((x) => x.data), oggi);
  const altreMancanti = pronto ? (quadri[0]?.altreMancanti ?? []) : [];
  const mancaAltre = new Map<string, Set<string>>();
  for (const m of altreMancanti) for (const g of m.giorni) mancaAltre.set(g, new Set([...(mancaAltre.get(g) ?? []), m.tipo_presenza_id]));
  const daInserire = new Set(mancanti);
  const statoGiorno = (g: string): RigaGiorno['stato'] =>
    daInserire.has(g) ? 'manca' : g >= oggi ? 'futuro' : !stagione || g < stagione.apertura || g > stagione.chiusura ? 'fuori' : undefined;
  const apriGiorno = (g: string) => {
    setMese(g.slice(0, 7));
    setModifica(g);
  };
  const giornoBottone = (g: string) =>
    puoScrivere ? (
      <Button key={g} size="compact-sm" color="orange" variant="light" onClick={() => apriGiorno(g)}>{giornoSett(g)} {fData(g)}</Button>
    ) : (
      <Badge key={g} color="orange" variant="light">{giornoSett(g)} {fData(g)}</Badge>
    );
  const nMancanti = mancanti.length + altreMancanti.length;

  return (
    <Stack>
      <Group justify="space-between" wrap="wrap">
        <Title order={2}>Presenze · {struttura.nome}</Title>
        {puoScrivere && (
          <Group>
            <Button size="md" onClick={() => setImporta(true)} data-aiuto="presenze.importa">⤒ Importa da file</Button>
            <Button size="md" variant="light" onClick={() => setModifica(oggiRoma())} data-aiuto="presenze.inserisci">＋ Inserisci un giorno</Button>
          </Group>
        )}
      </Group>
      <Text c="dimmed" size="sm">
        Presenze per pasto dal gestionale alberghiero (già conteggiati arrivi e partenze). Presenze totali = colazione.
        {altri.length > 0 && ` Tipi nuovi (${altri.map((t) => t.nome).join(', ')}): fuori dalle presenze totali, un giorno senza numero vale zero.`}
        {' '}Le correzioni a mano restano nel registro modifiche.
      </Text>
      {nMancanti > 0 && (
        <Alert color="orange" title={mancanti.length === 0 ? 'Presenze da completare' : mancanti.length === 1 ? 'Manca 1 giorno' : `Mancano ${mancanti.length} giorni`} data-testid="presenze-mancanti">
          <Stack gap="xs">
            {mancanti.length > 0 && (
              <>
                <Text size="sm">
                  Giorni di stagione fino a ieri senza presenze: senza presenze il budget di quel giorno non si calcola.
                  {puoScrivere ? ' Tocca un giorno per inserirle.' : ''}
                </Text>
                <Group gap="xs">
                  {mancanti.slice(0, 40).map(giornoBottone)}
                  {mancanti.length > 40 && <Text size="sm">e altri {mancanti.length - 40}</Text>}
                </Group>
              </>
            )}
            {altreMancanti.map((m) => (
              <Stack key={m.tipo_presenza_id} gap={4} data-testid={`mancano-${m.nome}`}>
                <Text size="sm">
                  {m.nome}: {m.giorni.length === 1 ? 'manca 1 giorno' : `mancano ${m.giorni.length} giorni`} (il suo budget di quel giorno resterebbe a zero).
                </Text>
                <Group gap="xs">
                  {m.giorni.slice(0, 40).map(giornoBottone)}
                  {m.giorni.length > 40 && <Text size="sm">e altri {m.giorni.length - 40}</Text>}
                </Group>
              </Stack>
            ))}
          </Stack>
        </Alert>
      )}
      <TextInput data-aiuto="presenze.mese" label="Mese" type="month" value={mese} onChange={(e) => e.currentTarget.value && setMese(e.currentTarget.value)} size="md" w={200} />
      <TabellaDati
        titolo="Presenze"
        colonne={colonne(altri)}
        righe={giorni(dal, al).map((g): RigaGiorno => ({
          data: g, r: perData.get(g) ?? null, altre: altrePerData.get(g) ?? {}, mancaAltre: mancaAltre.get(g),
          stato: perData.has(g) ? undefined : statoGiorno(g),
        }))}
        evidenzia={(x) => x.stato === 'manca' || Boolean(x.mancaAltre?.size)}
        chiave={(x) => x.data}
        contesto={[`Struttura: ${struttura.nome}`, `Mese: ${mese.slice(5, 7)}/${mese.slice(0, 4)}`]}
        onRiga={puoScrivere ? (x) => setModifica(x.data) : undefined}
        minWidth={600 + altri.length * 90}
        limite={31}
        piede={(f) => {
          const somma = (k: 'colazione' | 'pranzo' | 'cena' | 'ai') => f.reduce((t, x) => t + (x.r?.[k] ?? 0), 0);
          return [{
            data: '', totale: `Totale (${f.filter((x) => x.r).length} giorni)`,
            r: { id: '', data: '', colazione: somma('colazione'), pranzo: somma('pranzo'), cena: somma('cena'), ai: somma('ai'), bb: null, hb: null, fb: null, origine: '' },
            altre: Object.fromEntries(altri.map((t) => [t.id, f.reduce((s, x) => s + (x.altre[t.id] ?? 0), 0)])),
          }];
        }}
      />
      {modifica && <SchedaGiorno data={modifica} riga={perData.get(modifica) ?? null} altri={altri} onChiudi={() => setModifica(null)} />}
      {importa && <ImportaFile altri={altri} onChiudi={() => setImporta(false)} />}
    </Stack>
  );
}

/** Salva i numeri dei tipi nuovi di un giorno (solo quelli nuovi o cambiati). */
async function salvaAltre(struttura: string, data: string, utenteId: string, valori: Record<string, number>, origine: 'manuale' | 'import') {
  for (const [tipo, numero] of Object.entries(valori)) {
    const id = idAltra(struttura, data, tipo);
    const prima = await db.getOptional<{ numero: number; attivo: number }>('SELECT numero, attivo FROM presenze_altre WHERE id = ?', [id]);
    if (prima && Number(prima.numero) === numero && prima.attivo) continue;
    await salvaConId('presenze_altre', id, utenteId, { struttura_id: struttura, data, tipo_presenza_id: tipo, numero, origine, attivo: 1 });
  }
}

const valoriDi = (r: Riga | null) => ({
  colazione: r?.colazione ?? 0,
  pranzo: r?.pranzo ?? 0,
  cena: r?.cena ?? 0,
  ai: r?.ai ?? 0,
  bb: r?.bb ?? 0,
  hb: r?.hb ?? 0,
  fb: r?.fb ?? 0,
});

function SchedaGiorno({ data: data0, riga, altri, onChiudi }: { data: string; riga: Riga | null; altri: TipoAltro[]; onChiudi: () => void }) {
  const { struttura, utenteId } = useSessione();
  const [data, setData] = useState(data0);
  const [modo, setModo] = useState<'pasti' | 'arrangiamenti'>(riga?.bb != null ? 'arrangiamenti' : 'pasti');
  const [v, setV] = useState(valoriDi(riga));
  // cambiando giorno nella finestra si ripartono dai numeri già salvati di quel giorno
  // (prima restavano quelli del giorno di partenza e il salvataggio li avrebbe scritti sull'altro giorno)
  const { data: rigaGiorno } = useQuery<Riga>('SELECT * FROM presenze WHERE id = ?', [`${struttura?.id ?? ''}:${data}`]);
  useEffect(() => {
    if (data === data0) return;
    const r = rigaGiorno[0] ?? null;
    setV(valoriDi(r));
    setModo(r?.bb != null ? 'arrangiamenti' : 'pasti');
    setScritte({});
  }, [data, rigaGiorno]); // eslint-disable-line react-hooks/exhaustive-deps
  const { data: altreGiorno } = useQuery<{ tipo_presenza_id: string; numero: number }>(
    'SELECT tipo_presenza_id, numero FROM presenze_altre WHERE struttura_id = ? AND data = ? AND attivo = 1',
    [struttura?.id ?? '', data],
  );
  // valori scritti dall'operatore; quelli non toccati restano quelli salvati del giorno scelto
  const [scritte, setScritte] = useState<Record<string, number>>({});
  const altra = (id: string) => scritte[id] ?? Number(altreGiorno.find((a) => a.tipo_presenza_id === id)?.numero ?? 0);
  const calcolate = modo === 'arrangiamenti' ? presenzeDaArrangiamenti(v) : v;
  const intero = (x: string | number) => Math.max(0, Math.round(Number(x) || 0));
  const n = (k: keyof typeof v) => (
    <NumberInput label={k === 'ai' ? 'AI' : k.length === 2 ? k.toUpperCase() : k[0].toUpperCase() + k.slice(1)} value={v[k]} onChange={(x) => setV({ ...v, [k]: intero(x) })} min={0} allowDecimal={false} thousandSeparator="." decimalSeparator="," size="md" />
  );
  const salva = async () => {
    await salvaConId('presenze', `${struttura!.id}:${data}`, utenteId!, {
      struttura_id: struttura!.id,
      data,
      colazione: calcolate.colazione,
      pranzo: calcolate.pranzo,
      cena: calcolate.cena,
      ai: calcolate.ai,
      bb: modo === 'arrangiamenti' ? v.bb : null,
      hb: modo === 'arrangiamenti' ? v.hb : null,
      fb: modo === 'arrangiamenti' ? v.fb : null,
      origine: 'manuale',
      attivo: 1,
    });
    await salvaAltre(struttura!.id, data, utenteId!, Object.fromEntries(altri.map((t) => [t.id, altra(t.id)])), 'manuale');
    notifications.show({ color: 'green', message: `Presenze del ${fData(data)} salvate.` });
    onChiudi();
  };
  return (
    <Modal opened onClose={onChiudi} title={riga ? `Correggi presenze del ${fData(data)}` : 'Inserisci presenze'} size="lg">
      <Stack>
        {!riga && <TextInput label="Giorno" type="date" value={data} onChange={(e) => setData(e.currentTarget.value)} size="md" />}
        <SegmentedControl
          value={modo}
          onChange={(m) => setModo(m as typeof modo)}
          data={[
            { value: 'pasti', label: 'Conteggi per pasto' },
            { value: 'arrangiamenti', label: 'Da arrangiamenti (BB/HB/FB/AI)' },
          ]}
        />
        {modo === 'pasti' ? (
          <SimpleGrid cols={{ base: 2, sm: 4 }}>{n('colazione')}{n('pranzo')}{n('cena')}{n('ai')}</SimpleGrid>
        ) : (
          <>
            <SimpleGrid cols={{ base: 2, sm: 4 }}>{n('bb')}{n('hb')}{n('fb')}{n('ai')}</SimpleGrid>
            <Text size="sm">
              Risultato: colazione {calcolate.colazione} (tutti) · pranzo {calcolate.pranzo} (FB+AI) · cena {calcolate.cena} (HB+FB+AI)
            </Text>
          </>
        )}
        {altri.length > 0 && (
          <>
            <Text fw={600} size="sm">Altri tipi di presenza (fuori dalle presenze totali)</Text>
            <SimpleGrid cols={{ base: 2, sm: 4 }}>
              {altri.map((t) => (
                <NumberInput key={t.id} label={t.nome} value={altra(t.id)} onChange={(x) => setScritte({ ...scritte, [t.id]: intero(x) })} min={0} allowDecimal={false} thousandSeparator="." decimalSeparator="," size="md" />
              ))}
            </SimpleGrid>
          </>
        )}
        {riga?.origine === 'import' && <Alert color="yellow">Questo giorno viene dal file: la correzione a mano resta nel registro modifiche.</Alert>}
        <Group justify="flex-end">
          <Button variant="default" onClick={onChiudi}>Annulla</Button>
          <Button color="green" onClick={salva}>Salva</Button>
        </Group>
      </Stack>
    </Modal>
  );
}

/** Prompt per l'assistente IA, con una colonna in più per ogni tipo di presenza nuovo. */
function promptPresenze(altri: TipoAltro[]): string {
  const titoli = ['DATA', 'COLAZIONE', 'PRANZO', 'CENA', 'AI', ...altri.map((t) => t.nome.toUpperCase().replace(/;/g, ' '))];
  const esempio = (d: string, n: number[]) => [d, ...n, ...altri.map(() => 0)].join(';');
  const regolaAltri = altri.length
    ? `\n6. ${altri.map((t) => t.nome.toUpperCase()).join(', ')}: le presenze di quel tipo nel giorno (${altri.map((t) => t.nome).join(', ')}), se il report le riporta; 0 se non ci sono.`
    : '';
  const n = altri.length ? 7 : 6;
  return `Ti allego un report del gestionale del mio albergo con le presenze per giorno (può essere PDF, Excel o testo). Trasformalo in un file CSV con queste regole precise:

1. Esattamente ${titoli.length} colonne, in quest'ordine, con questi titoli nella prima riga:
${titoli.join(';')}
2. Separatore punto e virgola (;). Una riga per giorno, in ordine di data. Niente righe di totale, medie, titoli o note.
3. DATA nel formato GG/MM/AAAA (es. 15/07/2026).
4. COLAZIONE, PRANZO, CENA: il numero di persone che hanno quel pasto quel giorno (arrivi e partenze come li conta il report).
5. AI: le presenze in All Inclusive di quel giorno (0 se non ci sono).${regolaAltri}
${n}. Solo numeri interi, senza punti delle migliaia. Non ricalcolare, non stimare e non inventare: se un giorno o un valore manca o non è chiaro, chiedimelo.
${n + 1}. Alla fine dammi il CSV in un unico blocco di testo da copiare (o come file .csv da scaricare) e, separatamente, l'elenco dei giorni di cui non sei sicuro.

Esempio del risultato:
${titoli.join(';')}
${esempio('15/07/2026', [480, 185, 320, 200])}
${esempio('16/07/2026', [500, 190, 330, 210])}`;
}

function ImportaFile({ altri, onChiudi }: { altri: TipoAltro[]; onChiudi: () => void }) {
  const { struttura, utenteId } = useSessione();
  const { data: salvate } = useQuery<{ id: string; colonne: string }>(
    "SELECT id, colonne FROM mappature_import WHERE struttura_id = ? AND nome = 'presenze'",
    [struttura?.id ?? ''],
  );
  const [file, setFile] = useState<File | null>(null);
  const [intestazioni, setIntestazioni] = useState<string[]>([]);
  const [righe, setRighe] = useState<string[][]>([]);
  const [mappa, setMappa] = useState<Mappatura>({});
  const [errore, setErrore] = useState<string | null>(null);
  const [attesa, setAttesa] = useState(false);
  const campi = campiPresenze(altri);

  const scegli = async (f: File | null) => {
    setFile(f);
    setErrore(null);
    if (!f) return;
    try {
      const [testa, ...corpo] = await leggiFile(f);
      setIntestazioni(testa ?? []);
      setRighe(corpo);
      // stessa associazione dell'ultima volta, se le intestazioni coincidono; i tipi nuovi mancanti si riconoscono dal nome
      let m: Mappatura | null = null;
      try {
        const s = JSON.parse(salvate[0]?.colonne ?? 'null');
        if (s && JSON.stringify(s.intestazioni) === JSON.stringify(testa)) m = s.mappa;
      } catch {
        /* nessuna associazione salvata valida */
      }
      const indovinata = indovinaMappatura(testa ?? [], altri);
      if (m) {
        // tipo nuovo creato dopo l'ultimo import: la sua colonna si riconosce dal nome, se libera
        for (const t of altri) {
          const k = `altra:${t.id}` as const;
          if (!(k in m) && indovinata[k] != null && !Object.values(m).includes(indovinata[k])) m[k] = indovinata[k];
        }
      }
      setMappa(m ?? indovinata);
    } catch (e) {
      setErrore((e as Error).message);
    }
  };

  const esito = righe.length ? applicaMappatura(righe, mappa, altri) : { validi: [] as GiornoPresenze[], errori: [] };
  const mancanti = campi.filter((c) => c.obbligatorio && mappa[c.campo] == null).map((c) => c.etichetta);
  const altriNelFile = altri.filter((t) => mappa[`altra:${t.id}`] != null);

  const importa = async () => {
    setAttesa(true);
    try {
      for (const { altre, ...g } of esito.validi) {
        await salvaConId('presenze', `${struttura!.id}:${g.data}`, utenteId!, {
          struttura_id: struttura!.id, ...g, origine: 'import', attivo: 1,
        });
        await salvaAltre(struttura!.id, g.data, utenteId!, altre, 'import');
      }
      const colonne = JSON.stringify({ intestazioni, mappa });
      if (salvate[0]) await aggiorna('mappature_import', salvate[0].id, utenteId!, { colonne });
      else await inserisci('mappature_import', utenteId!, { struttura_id: struttura!.id, nome: 'presenze', colonne, attivo: 1 });
      notifications.show({ color: 'green', message: `Importati ${esito.validi.length} giorni di presenze.` });
      onChiudi();
    } catch (e) {
      setErrore((e as Error).message);
    } finally {
      setAttesa(false);
    }
  };

  const opzioni = intestazioni.map((h, i) => ({ value: String(i), label: `${String.fromCharCode(65 + (i % 26))} · ${h || '(senza nome)'}` }));
  return (
    <Modal opened onClose={onChiudi} title="Importa presenze da file" size="xl">
      <Stack>
        <PromptIA
          titolo="Il file del gestionale alberghiero non si legge bene? Fallo sistemare dal tuo assistente IA"
          spiegazione="Report in PDF, colonne diverse, più tabelle in un foglio: copia il prompt, incollalo nel tuo assistente (ChatGPT, Claude, Gemini, Copilot…) e allega il file."
          prompt={promptPresenze(altri)}
          dopo="Salva la risposta come file .csv (es. con Blocco note: «Salva con nome», nome presenze.csv, codifica UTF-8) e caricalo qui sotto."
        />
        {altri.length > 0 && (
          <Text size="sm" c="dimmed" data-testid="istruzioni-altri">
            Colonne facoltative per i tipi nuovi: {altri.map((t) => `«${t.nome}»`).join(', ')} (titolo uguale al nome, si riconoscono da sole).
            Se il file non le ha, i numeri già inseriti di quei tipi restano come sono.
          </Text>
        )}
        <FileInput label="File esportato dal gestionale alberghiero (.csv o .xlsx)" accept=".csv,.txt,.xlsx" value={file} onChange={scegli} size="md" clearable />
        {intestazioni.length > 0 && (
          <>
            <Text size="sm">Associa le colonne del file (la scelta viene ricordata per i prossimi import):</Text>
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              {campi.map((c) => (
                <Select
                  key={c.campo}
                  label={c.etichetta}
                  data={opzioni}
                  value={mappa[c.campo] != null ? String(mappa[c.campo]) : null}
                  onChange={(x) => setMappa({ ...mappa, [c.campo]: x === null ? null : Number(x) })}
                  clearable={!c.obbligatorio}
                  required={c.obbligatorio}
                />
              ))}
            </SimpleGrid>
            {mancanti.length > 0 && <Alert color="orange">Mancano: {mancanti.join(', ')}.</Alert>}
            <Text fw={600}>
              Anteprima: {esito.validi.length} giorni validi
              {esito.validi.length > 0 && ` (dal ${fData(esito.validi[0].data)} al ${fData(esito.validi[esito.validi.length - 1].data)})`}
              {esito.errori.length > 0 && ` · ${esito.errori.length} righe scartate`}
            </Text>
            <Table.ScrollContainer minWidth={480}>
              <Table striped>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Giorno</Table.Th><Table.Th ta="right">Colazione</Table.Th><Table.Th ta="right">Pranzo</Table.Th><Table.Th ta="right">Cena</Table.Th><Table.Th ta="right">AI</Table.Th>
                    {altriNelFile.map((t) => <Table.Th key={t.id} ta="right">{t.nome}</Table.Th>)}
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {esito.validi.slice(0, 8).map((g) => (
                    <Table.Tr key={g.data}>
                      <Table.Td>{fData(g.data)}</Table.Td><Table.Td ta="right">{g.colazione}</Table.Td><Table.Td ta="right">{g.pranzo}</Table.Td><Table.Td ta="right">{g.cena}</Table.Td><Table.Td ta="right">{g.ai}</Table.Td>
                      {altriNelFile.map((t) => <Table.Td key={t.id} ta="right">{g.altre[t.id] ?? 0}</Table.Td>)}
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
            {esito.errori.length > 0 && (
              <Stack gap={2}>
                {esito.errori.slice(0, 8).map((e) => (
                  <Text key={e.riga} size="sm" c="orange">Riga {e.riga}: {e.messaggio}</Text>
                ))}
                {esito.errori.length > 8 && <Text size="sm" c="dimmed">… e altre {esito.errori.length - 8}</Text>}
              </Stack>
            )}
            <Text size="sm" c="dimmed">I giorni già presenti vengono sostituiti (la versione precedente resta nel registro modifiche).</Text>
          </>
        )}
        {errore && <Alert color="red">{errore}</Alert>}
        <Group justify="flex-end">
          <Button variant="default" onClick={onChiudi}>Annulla</Button>
          <Button onClick={importa} loading={attesa} disabled={esito.validi.length === 0 || mancanti.length > 0}>
            Importa {esito.validi.length} giorni
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
