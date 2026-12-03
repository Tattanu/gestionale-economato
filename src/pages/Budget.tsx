import { Alert, Badge, Button, Checkbox, Group, Modal, Paper, Radio, Select, SimpleGrid, Stack, Text, TextInput, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useEffect, useState } from 'react';
import { TabellaDati, type Colonna } from '../components/TabellaDati';
import { daDatabase, leggiInput, perDatabase } from '../lib/decimale';
import { REGOLE_PERDITE } from '../lib/dominio';
import { data as fData, euro, numero } from '../lib/formato';
import { db } from '../lib/powersync/db';
import { aggiorna, inserisci } from '../lib/scrittura';
import { useSessione } from '../lib/sessione';
import { confrontaVoce, pulisciVoce } from '../lib/vociElenco';

const BASI: Record<string, string> = {
  colazione: 'presenze a colazione',
  pranzo: 'presenze a pranzo',
  cena: 'presenze a cena',
  ai: 'presenze All Inclusive',
  totali: 'presenze totali',
  forfait: 'importo fisso (forfait)',
  presenza: 'presenze di un tipo nuovo',
};

// avviso «presenze mancanti» dei budget sui tipi di presenza nuovi (scelto dall'amministratore, 19/10/2026)
const AVVISI: Record<string, string> = {
  ogni_giorno: 'ogni giorno di stagione',
  se_speso: 'solo nei giorni con speso su questo budget',
  nessuno: 'nessun avviso',
};

// nomi che non possono diventare tipi di presenza (colonne e basi già esistenti)
const CODICI_RISERVATI = ['colazione', 'pranzo', 'cena', 'ai', 'totali', 'forfait', 'presenza', 'bb', 'hb', 'fb', 'data'];

/** Codice da un nome: minuscole senza accenti, «_» al posto di spazi e simboli. */
function codiceDa(nome: string): string {
  return nome.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]+/g, '_').replace(/^_|_$/g, '').slice(0, 30);
}

interface Tipo {
  id: string;
  codice: string;
  nome: string;
  base: string;
  nel_costo_pasto: number;
  tipo_presenza_id: string | null;
  avviso_presenze: string | null;
  attivo: number;
}
interface TipoPresenza {
  id: string;
  codice: string;
  nome: string;
  attivo: number;
}

const SQL_TIPI_PRESENZA = 'SELECT id, codice, nome, attivo FROM tipi_presenza ORDER BY ordine, nome';

/** Base di calcolo a parole (per i tipi nuovi: «presenze Infant»). */
function nomeBase(t: Tipo, tipiPresenza: TipoPresenza[]): string {
  if (t.base !== 'presenza') return BASI[t.base] ?? t.base;
  return `presenze ${tipiPresenza.find((p) => p.id === t.tipo_presenza_id)?.nome ?? '?'}`;
}

interface Stag {
  id: string;
  anno: number;
  apertura: string;
  chiusura: string;
  preapertura_inizio: string | null;
  preapertura_fine: string | null;
  forfait_importo: string | null;
  /** Fase 3f: 'budget' o 'costo_pasto' */
  regola_perdite: string | null;
}

export function Budget() {
  const { struttura, gestisceAnagrafica } = useSessione();
  const { data: stagioni } = useQuery<Stag>('SELECT * FROM stagioni WHERE struttura_id = ? ORDER BY anno DESC', [struttura?.id ?? '']);
  const [scelta, setScelta] = useState<string | null>(null);
  const [scheda, setScheda] = useState<Stag | 'nuova' | null>(null);
  const stagione = stagioni.find((s) => s.id === scelta) ?? stagioni[0] ?? null;

  if (!struttura) return <Text>Nessuna struttura disponibile.</Text>;
  return (
    <Stack>
      <Group justify="space-between" wrap="wrap">
        <Title order={2}>Budget e stagione · {struttura.nome}</Title>
        {gestisceAnagrafica && <Button size="md" onClick={() => setScheda('nuova')} data-aiuto="budget.nuova-stagione">＋ Nuova stagione</Button>}
      </Group>
      <Text c="dimmed" size="sm">
        Gli importi unitari sono fissati a inizio stagione e non cambiano durante la stagione. Li inserisce
        l'amministratore; il budget del giorno è presenze della base × importo.
      </Text>
      {stagioni.length === 0 ? (
        <Alert color="yellow">Nessuna stagione: senza stagione non c'è budget.</Alert>
      ) : (
        <>
          <Group wrap="wrap" align="end">
            <Select
              label="Stagione"
              data-aiuto="budget.stagione"
              data={stagioni.map((s) => ({ value: s.id, label: String(s.anno) }))}
              value={stagione?.id ?? null}
              onChange={setScelta}
              allowDeselect={false}
              size="md"
              w={140}
            />
            {stagione && (
              <Text pb={6}>
                Apertura {fData(stagione.apertura)} · chiusura {fData(stagione.chiusura)}
                {stagione.preapertura_inizio && ` · pre-apertura dal ${fData(stagione.preapertura_inizio)} al ${fData(stagione.preapertura_fine)}, forfait ${euro(stagione.forfait_importo)}`}
                {' · perdite: '}
                <span data-aiuto="budget.regola-perdite" data-testid="regola-perdite">
                  {stagione.regola_perdite === 'costo_pasto' ? 'dentro il costo pasto, in parti uguali tra i pasti' : 'con il loro budget'}
                </span>
              </Text>
            )}
            {gestisceAnagrafica && stagione && <Button variant="default" onClick={() => setScheda(stagione)} data-aiuto="budget.modifica-date">Modifica date</Button>}
          </Group>
          {stagione && <Importi stagione={stagione} />}
        </>
      )}
      <TipiPresenza />
      <TipiBudget />
      {scheda && <SchedaStagione stagione={scheda === 'nuova' ? null : scheda} onChiudi={() => setScheda(null)} />}
    </Stack>
  );
}

function Importi({ stagione }: { stagione: Stag }) {
  const { struttura, utenteId, gestisceAnagrafica } = useSessione();
  const { data: tipi } = useQuery<Tipo>('SELECT * FROM tipi_budget WHERE attivo = 1 ORDER BY ordine, nome');
  const { data: tipiPresenza } = useQuery<TipoPresenza>(SQL_TIPI_PRESENZA);
  const { data: importi } = useQuery<{ id: string; tipo_budget_id: string; importo_unitario: string }>(
    'SELECT id, tipo_budget_id, importo_unitario FROM importi_budget WHERE stagione_id = ?',
    [stagione.id],
  );
  const [valori, setValori] = useState<Record<string, string>>({});
  useEffect(() => {
    setValori(Object.fromEntries(importi.map((i) => [i.tipo_budget_id, numero(i.importo_unitario, 4).replace(/,?0{1,2}$/, '')])));
  }, [importi]);

  const salva = async () => {
    for (const t of tipi.filter((x) => x.base !== 'forfait')) {
      const testo = valori[t.id]?.trim();
      if (!testo) continue;
      const v = leggiInput(testo);
      if (!v || v.lt(0)) {
        notifications.show({ color: 'red', message: `${t.nome}: importo non valido.` });
        return;
      }
      const esistente = importi.find((i) => i.tipo_budget_id === t.id);
      if (esistente) {
        if (!v.eq(daDatabase(esistente.importo_unitario) ?? -1)) {
          await aggiorna('importi_budget', esistente.id, utenteId!, { importo_unitario: perDatabase(v) });
        }
      } else {
        await inserisci('importi_budget', utenteId!, {
          struttura_id: struttura!.id, stagione_id: stagione.id, tipo_budget_id: t.id, importo_unitario: perDatabase(v), attivo: 1,
        });
      }
    }
    notifications.show({ color: 'green', message: 'Importi salvati.' });
  };

  return (
    <Paper withBorder p="md" data-aiuto="budget.importi">
      <Title order={4} mb="sm">Importi unitari {stagione.anno}</Title>
      <TabellaDati
        id="Importi unitari"
        titolo={`Importi unitari ${stagione.anno}`}
        colonne={[
          {
            chiave: 'nome', titolo: 'Budget', valore: (t) => t.nome,
            mostra: (t) => <>{t.nome} {t.nel_costo_pasto ? <Badge size="xs" variant="outline">costo pasto</Badge> : null}</>,
          },
          { chiave: 'pasto', titolo: 'Nel costo pasto', valore: (t) => (t.nel_costo_pasto ? 'sì' : 'no') },
          { chiave: 'base', titolo: 'Base di calcolo', valore: (t) => nomeBase(t, tipiPresenza) },
          {
            chiave: 'importo', titolo: '€ per presenza', tipo: 'numero', decimali: 4,
            valore: (t) => leggiInput(valori[t.id] ?? ''),
            testo: (t) => valori[t.id] ?? '',
            mostra: (t) => (
              <TextInput
                value={valori[t.id] ?? ''}
                onChange={(e) => setValori({ ...valori, [t.id]: e.currentTarget.value })}
                inputMode="decimal"
                placeholder="0,00"
                disabled={!gestisceAnagrafica}
                w={120}
                rightSection="€"
                aria-label={`Importo ${t.nome}`}
              />
            ),
          },
        ] satisfies Colonna<Tipo>[]}
        righe={tipi.filter((t) => t.base !== 'forfait')}
        chiave={(t) => t.id}
        minWidth={620}
      />
      <Text size="sm" c="dimmed" mt="xs">Costo pasto del giorno = budget colazione + budget pranzo + budget cena (mai presenze × somma degli importi).</Text>
      {gestisceAnagrafica && <Button mt="sm" color="green" onClick={salva}>Salva importi</Button>}
    </Paper>
  );
}

function SchedaStagione({ stagione, onChiudi }: { stagione: Stag | null; onChiudi: () => void }) {
  const { struttura, utenteId } = useSessione();
  const [anno, setAnno] = useState(String(stagione?.anno ?? new Date().getFullYear() + 1));
  const [apertura, setApertura] = useState(stagione?.apertura ?? '');
  const [chiusura, setChiusura] = useState(stagione?.chiusura ?? '');
  const [preIni, setPreIni] = useState(stagione?.preapertura_inizio ?? '');
  const [preFine, setPreFine] = useState(stagione?.preapertura_fine ?? '');
  const [forfait, setForfait] = useState(stagione?.forfait_importo ? numero(stagione.forfait_importo, 2) : '');
  const [regolaPerdite, setRegolaPerdite] = useState(stagione?.regola_perdite ?? 'budget');
  const [errore, setErrore] = useState<string | null>(null);

  const salva = async () => {
    const a = Number(anno);
    if (!a || !apertura || !chiusura) return setErrore('Anno, apertura e chiusura sono obbligatori.');
    if (chiusura < apertura) return setErrore('La chiusura è prima dell\'apertura.');
    if (!apertura.startsWith(anno)) return setErrore('L\'apertura deve cadere nell\'anno della stagione.');
    const f = forfait.trim() ? leggiInput(forfait) : null;
    if (forfait.trim() && (!f || f.lt(0))) return setErrore('Forfait non valido.');
    if ((preIni || preFine) && (!preIni || !preFine || preFine < preIni)) return setErrore('Date di pre-apertura non valide.');
    if (!stagione && (await db.getOptional('SELECT id FROM stagioni WHERE struttura_id = ? AND anno = ?', [struttura!.id, a]))) {
      return setErrore(`Esiste già la stagione ${a}.`);
    }
    const dati = {
      anno: a, apertura, chiusura,
      preapertura_inizio: preIni || null, preapertura_fine: preFine || null,
      forfait_importo: f ? perDatabase(f, 2) : null, regola_perdite: regolaPerdite, attivo: 1,
    };
    if (stagione) await aggiorna('stagioni', stagione.id, utenteId!, dati);
    else await inserisci('stagioni', utenteId!, { ...dati, struttura_id: struttura!.id });
    notifications.show({ color: 'green', message: `Stagione ${a} salvata.` });
    onChiudi();
  };

  return (
    <Modal opened onClose={onChiudi} title={stagione ? `Stagione ${stagione.anno}` : 'Nuova stagione'} size="lg">
      <Stack>
        <SimpleGrid cols={{ base: 1, sm: 3 }}>
          <TextInput label="Anno" value={anno} onChange={(e) => setAnno(e.currentTarget.value)} disabled={!!stagione} inputMode="numeric" />
          <TextInput label="Apertura" type="date" value={apertura} onChange={(e) => setApertura(e.currentTarget.value)} />
          <TextInput label="Chiusura" type="date" value={chiusura} onChange={(e) => setChiusura(e.currentTarget.value)} />
        </SimpleGrid>
        <Text fw={600}>Pre-apertura (facoltativa)</Text>
        <SimpleGrid cols={{ base: 1, sm: 3 }}>
          <TextInput label="Dal" type="date" value={preIni} onChange={(e) => setPreIni(e.currentTarget.value)} />
          <TextInput label="Al" type="date" value={preFine} onChange={(e) => setPreFine(e.currentTarget.value)} />
          <TextInput label="Forfait €" value={forfait} onChange={(e) => setForfait(e.currentTarget.value)} inputMode="decimal" />
        </SimpleGrid>
        <Text size="sm" c="dimmed">Durante la pre-apertura il Report budget e la pagina principale mostrano speso, residuo, disponibile al giorno e proiezione del forfait (merce spostata con destinazione «Pre-apertura»).</Text>
        <Radio.Group
          label="Perdite e distruzioni in questa stagione"
          description="Merce distrutta e differenze dei resi al fornitore. Vale per tutta la stagione."
          value={regolaPerdite}
          onChange={setRegolaPerdite}
          data-aiuto="budget.regola-perdite"
        >
          <Stack gap={6} mt={6}>
            {REGOLE_PERDITE.map((r) => <Radio key={r.value} value={r.value} label={r.label} />)}
          </Stack>
        </Radio.Group>
        {regolaPerdite === 'budget' && (
          <Text size="sm" c="dimmed">L'importo per presenza del budget «Perdite e distruzioni» si scrive tra gli importi unitari della stagione.</Text>
        )}
        {errore && <Alert color="red">{errore}</Alert>}
        <Group justify="flex-end">
          <Button variant="default" onClick={onChiudi}>Annulla</Button>
          <Button onClick={salva}>Salva</Button>
        </Group>
      </Stack>
    </Modal>
  );
}

function TipiPresenza() {
  const { utenteId, gestisceAnagrafica } = useSessione();
  const { data: tipi } = useQuery<TipoPresenza>(SQL_TIPI_PRESENZA);
  const { data: budget } = useQuery<{ nome: string; tipo_presenza_id: string }>(
    "SELECT nome, tipo_presenza_id FROM tipi_budget WHERE base = 'presenza' AND attivo = 1",
  );
  // null = finestra chiusa; 'nuovo' = tipo nuovo; altrimenti il tipo da rinominare
  const [scheda, setScheda] = useState<TipoPresenza | 'nuovo' | null>(null);
  const [nome, setNome] = useState('');
  const [errore, setErrore] = useState<string | null>(null);
  const apri = (t: TipoPresenza | 'nuovo') => {
    setScheda(t);
    setNome(t === 'nuovo' ? '' : t.nome);
    setErrore(null);
  };
  const altri = tipi.filter((t) => scheda === 'nuovo' || t.id !== scheda?.id);
  const confronto = confrontaVoce(nome, [...altri.map((t) => t.nome), 'Colazione', 'Pranzo', 'Cena', 'AI', 'All Inclusive', 'Totali']);
  const usatoDa = (t: TipoPresenza) => budget.filter((b) => b.tipo_presenza_id === t.id).map((b) => b.nome).join(', ');

  const salva = async () => {
    const n = pulisciVoce(nome);
    const codice = codiceDa(n);
    if (codice.length < 2) return setErrore('Scrivi il nome del tipo di presenza (almeno due lettere).');
    if (confronto.uguale) return setErrore(`Esiste già «${confronto.uguale}».`);
    if (scheda === 'nuovo') {
      if (tipi.some((t) => t.codice === codice) || CODICI_RISERVATI.includes(codice)) return setErrore('Nome già usato: scegline un altro.');
      await inserisci('tipi_presenza', utenteId!, { codice, nome: n, ordine: 100, attivo: 1 });
      notifications.show({ color: 'green', message: `Tipo di presenza «${n}» creato: ora crea il budget che lo usa (＋ Nuovo budget).` });
    } else if (scheda) {
      await aggiorna('tipi_presenza', scheda.id, utenteId!, { nome: n });
      notifications.show({ color: 'green', message: `Tipo di presenza rinominato in «${n}».` });
    }
    setScheda(null);
  };
  const cambiaStato = async (t: TipoPresenza) => {
    await aggiorna('tipi_presenza', t.id, utenteId!, { attivo: t.attivo ? 0 : 1 });
    notifications.show({
      color: t.attivo ? 'orange' : 'green',
      message: t.attivo ? `«${t.nome}» disattivato: la colonna non compare più nelle presenze.` : `«${t.nome}» riattivato.`,
    });
  };

  return (
    <Paper withBorder p="md">
      <Group justify="space-between" mb="sm">
        <Title order={4} data-aiuto="budget.tipi-presenza">Tipi di presenza nuovi (uguali per tutto il gruppo)</Title>
        {gestisceAnagrafica && <Button variant="light" onClick={() => apri('nuovo')} data-aiuto="budget.nuovo-tipo-presenza">＋ Nuovo tipo di presenza</Button>}
      </Group>
      <Text size="sm" c="dimmed" mb="xs">
        Colazione, pranzo, cena e AI ci sono sempre. Qui si aggiungono altri divisori dei budget (es. Infant per la
        Biberoneria): non entrano nelle presenze totali e la loro colonna compare nelle Presenze solo se un budget li usa.
      </Text>
      <TabellaDati
        titolo="Tipi di presenza"
        colonne={[
          { chiave: 'nome', titolo: 'Tipo di presenza', valore: (t) => t.nome },
          {
            chiave: 'budget', titolo: 'Usato dai budget', valore: usatoDa,
            mostra: (t) => usatoDa(t) || <Text span c="dimmed" fz="sm">nessuno (la colonna non compare)</Text>,
          },
          {
            chiave: 'stato', titolo: 'Stato', valore: (t) => (t.attivo ? 'attivo' : 'disattivato'),
            mostra: (t) => (t.attivo ? null : <Badge color="gray">disattivato</Badge>),
          },
          ...(gestisceAnagrafica ? [{
            chiave: 'azioni', titolo: 'Modifica', soloVideo: true, valore: () => null,
            mostra: (t: TipoPresenza) => (
              <Group gap="xs" wrap="nowrap">
                <Button size="compact-sm" variant="default" onClick={() => apri(t)} aria-label={`Rinomina ${t.nome}`}>Rinomina</Button>
                <Button size="compact-sm" variant="light" color={t.attivo ? 'red' : 'green'} onClick={() => cambiaStato(t)}>
                  {t.attivo ? 'Disattiva' : 'Riattiva'}
                </Button>
              </Group>
            ),
          }] : []),
        ] satisfies Colonna<TipoPresenza>[]}
        righe={tipi}
        chiave={(t) => t.id}
        gruppo
        minWidth={560}
        vuoto="Nessun tipo di presenza nuovo."
      />
      <Modal opened={scheda !== null} onClose={() => setScheda(null)} title={scheda === 'nuovo' ? 'Nuovo tipo di presenza' : 'Rinomina il tipo di presenza'}>
        <Stack>
          <TextInput label="Nome" value={nome} onChange={(e) => setNome(e.currentTarget.value)} placeholder="es. Infant" data-autofocus />
          {confronto.uguale ? (
            <Alert color="red">Esiste già «{confronto.uguale}».</Alert>
          ) : confronto.simili.length > 0 ? (
            <Alert color="orange">Forse cercavi: {confronto.simili.join(', ')}</Alert>
          ) : null}
          {scheda === 'nuovo' && (
            <Text size="sm" c="dimmed">Dopo, con «＋ Nuovo budget», crea il budget che lo usa come base e scegli quando avvisare se mancano le presenze.</Text>
          )}
          {errore && <Alert color="red">{errore}</Alert>}
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setScheda(null)}>Annulla</Button>
            <Button color={scheda === 'nuovo' ? undefined : 'green'} onClick={salva} disabled={Boolean(confronto.uguale)}>
              {scheda === 'nuovo' ? 'Crea' : 'Salva'}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Paper>
  );
}

function TipiBudget() {
  const { utenteId, gestisceAnagrafica } = useSessione();
  const { data: tipi } = useQuery<Tipo>('SELECT * FROM tipi_budget ORDER BY ordine, nome');
  const { data: tipiPresenza } = useQuery<TipoPresenza>(SQL_TIPI_PRESENZA);
  const [nuovo, setNuovo] = useState(false);
  const [nome, setNome] = useState('');
  // base di calcolo; per un tipo di presenza nuovo: 'presenza:<id del tipo>'
  const [base, setBase] = useState<string | null>('totali');
  const [pasto, setPasto] = useState(false);
  const [avviso, setAvviso] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const suPresenza = base?.startsWith('presenza:') ?? false;

  const apri = () => {
    setNome('');
    setBase('totali');
    setPasto(false);
    setAvviso(null);
    setErrore(null);
    setNuovo(true);
  };

  const crea = async () => {
    const n = nome.trim();
    const codice = codiceDa(n);
    if (codice.length < 2 || !base) return setErrore('Indica nome e base di calcolo.');
    if (codice === 'vendita_diretta_bar' || tipi.some((t) => t.codice === codice)) return setErrore('Esiste già un budget con questo nome.');
    if (suPresenza && !avviso) return setErrore('Scegli quando avvisare se mancano le presenze.');
    await inserisci('tipi_budget', utenteId!, {
      codice, nome: n, ordine: 90, attivo: 1,
      ...(suPresenza
        ? { base: 'presenza', tipo_presenza_id: base.slice('presenza:'.length), avviso_presenze: avviso, nel_costo_pasto: 0 }
        : { base, tipo_presenza_id: null, avviso_presenze: null, nel_costo_pasto: pasto ? 1 : 0 }),
    });
    notifications.show({ color: 'green', message: `Budget «${n}» creato: ora è anche una destinazione degli spostamenti.` });
    setNuovo(false);
  };

  const basi = [
    ...Object.entries(BASI).filter(([value]) => value !== 'presenza').map(([value, label]) => ({ value, label })),
    ...tipiPresenza.filter((p) => p.attivo).map((p) => ({ value: `presenza:${p.id}`, label: `presenze ${p.nome} (tipo nuovo)` })),
  ];

  return (
    <Paper withBorder p="md">
      <Group justify="space-between" mb="sm">
        <Title order={4} data-aiuto="budget.tipi">Tipi di budget (uguali per tutto il gruppo)</Title>
        {gestisceAnagrafica && <Button variant="light" onClick={apri} data-aiuto="budget.nuovo-tipo">＋ Nuovo budget</Button>}
      </Group>
      <TabellaDati
        titolo="Tipi di budget"
        colonne={[
          { chiave: 'nome', titolo: 'Budget', valore: (t) => t.nome },
          { chiave: 'base', titolo: 'Base di calcolo', valore: (t) => nomeBase(t, tipiPresenza) },
          { chiave: 'pasto', titolo: 'Nel costo pasto', valore: (t) => (t.nel_costo_pasto ? 'sì' : 'no') },
          {
            chiave: 'avviso', titolo: 'Avviso presenze mancanti',
            valore: (t) => (t.base === 'presenza' ? AVVISI[t.avviso_presenze ?? ''] ?? '' : t.base === 'forfait' ? '' : 'ogni giorno di stagione'),
            aiuto: 'Quando la pagina principale e le Presenze avvisano che mancano le presenze. Colazione, pranzo, cena e AI: ogni giorno di stagione. Tipi di presenza nuovi: lo sceglie l\'amministratore creando il budget.',
          },
          {
            chiave: 'stato', titolo: 'Stato', valore: (t) => (t.attivo ? 'attivo' : 'disattivato'),
            mostra: (t) => (t.attivo ? null : <Badge color="gray">disattivato</Badge>),
          },
        ] satisfies Colonna<Tipo>[]}
        righe={tipi}
        chiave={(t) => t.id}
        gruppo
        minWidth={720}
      />
      <Modal opened={nuovo} onClose={() => setNuovo(false)} title="Nuovo budget">
        <Stack>
          <TextInput label="Nome" value={nome} onChange={(e) => setNome(e.currentTarget.value)} placeholder="es. Biberoneria" />
          <Select
            label="Base di calcolo"
            data={basi}
            value={base}
            onChange={setBase}
            allowDeselect={false}
            description={tipiPresenza.some((p) => p.attivo) ? undefined : 'Per un divisore nuovo (es. Infant) crea prima il tipo di presenza qui sopra.'}
          />
          {suPresenza ? (
            <>
              <Select
                label="Avviso se mancano le presenze"
                data={Object.entries(AVVISI).map(([value, label]) => ({ value, label }))}
                value={avviso}
                onChange={setAvviso}
                placeholder="Scegli quando avvisare"
                required
                data-aiuto="budget.avviso-presenze"
              />
              <Text size="sm" c="dimmed">
                Un giorno senza numero vale zero. I budget sui tipi di presenza nuovi non entrano nel costo pasto: nel
                Report sono tra gli «Altri budget».
              </Text>
            </>
          ) : (
            <Checkbox label="Fa parte del costo pasto" checked={pasto} onChange={(e) => setPasto(e.currentTarget.checked)} />
          )}
          {errore && <Alert color="red">{errore}</Alert>}
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setNuovo(false)}>Annulla</Button>
            <Button onClick={crea}>Crea</Button>
          </Group>
        </Stack>
      </Modal>
    </Paper>
  );
}
