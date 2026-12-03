import {
  ActionIcon, Alert, Autocomplete, Badge, Button, Checkbox, Chip, Group, List, Paper, Select, SimpleGrid, Stack, Text, TextInput, Textarea, Title,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { SelectConNuovo } from '../components/SelectConNuovo';
import { leggiAllergeni, scriviAllergeni } from '../lib/calcoli/allergeni';
import { allergeniIngrediente, allergeniPiatto, creaGiro, leggiNomi, scriviNomi, type DatiPiatti } from '../lib/calcoli/ricette';
import { creaCategoriaPiatto, useCategoriePiatti } from '../lib/dati/elenchi';
import { useDatiPiatti, type RicettaRiga, type Ricettario } from '../lib/dati/ricette';
import { daDatabase, leggiInput, perDatabase } from '../lib/decimale';
import { ALLERGENI, nomeAllergene } from '../lib/dominio';
import { quantita as formatoQuantita } from '../lib/formato';
import { db } from '../lib/powersync/db';
import { aggiorna, inserisci } from '../lib/scrittura';
import { useSessione } from '../lib/sessione';
import { AllergeniPiattoBadge } from './Ricette';

// Fase 5b — scheda della ricetta (decisioni del 03/12/2026): nome in italiano (obbligatorio) e nelle altre lingue,
// categoria, ingredienti o semilavorati con quantità e unità FACOLTATIVE (mai bloccanti), allergeni aggiunti a mano con
// una nota facoltativa (solo aggiungere), procedimento. Gli allergeni del piatto si ricalcolano a ogni modifica, prima di salvare.

const UNITA = ['g', 'kg', 'ml', 'l', 'pz', 'cucchiaio', 'cucchiaino', 'q.b.'];
const NUOVA = 'nuova';

interface RigaScheda {
  chiave: string;
  id: string | null;
  ingrediente_id: string | null;
  semilavorato_id: string | null;
  quantita: string;
  unita: string;
  note: string;
}

const CRITERIO: Record<string, string> = {
  in_casa: 'in magazzino',
  ultimo_carico: 'ultimo carico',
  tutte: 'mai caricato: tutte le marche',
};

export function Ricetta() {
  const { id: idParam } = useParams();
  const [parametri] = useSearchParams();
  const navigate = useNavigate();
  const { utenteId, scriveRicette, strutture } = useSessione();
  const nuova = idParam === NUOVA;
  const id = nuova ? null : idParam ?? null;

  const { data: trovate } = useQuery<RicettaRiga>('SELECT r.*, NULL AS categoria, NULL AS ordine_categoria FROM ricette r WHERE r.id = ?', [id ?? '']);
  const ricetta = trovate[0] ?? null;
  const ricettarioId = ricetta?.ricettario_id ?? parametri.get('ricettario');
  const { data: ricettari } = useQuery<Ricettario>('SELECT * FROM ricettari WHERE id = ?', [ricettarioId ?? '']);
  const ricettario = ricettari[0] ?? null;
  const { data: righeDb, isLoading: caricaRighe } = useQuery<RigaScheda & { ordine: number }>(
    `SELECT id, id AS chiave, ingrediente_id, semilavorato_id, quantita, coalesce(unita, '') AS unita, coalesce(note, '') AS note, ordine
       FROM righe_ricetta WHERE ricetta_id = ? AND attivo = 1 ORDER BY ordine`, [id ?? ''],
  );
  const { data: lingue } = useQuery<{ codice: string; nome: string }>('SELECT codice, nome FROM lingue WHERE attivo = 1 ORDER BY ordine, nome');
  const { data: ingredienti } = useQuery<{ id: string; nome: string }>('SELECT id, nome FROM ingredienti WHERE attivo = 1 ORDER BY nome');
  const { data: altre } = useQuery<{ id: string; nome: string }>(
    'SELECT id, nome FROM ricette WHERE ricettario_id = ? AND attivo = 1 AND id != ? ORDER BY nome', [ricettarioId ?? '', id ?? ''],
  );
  const categorie = useCategoriePiatti();
  const dati = useDatiPiatti(ricettarioId, ricettario?.struttura_id ?? null);

  // Fase 5b-2: le ricette delle altre strutture (dal ricettario comune) si leggono soltanto
  const miaStruttura = !!ricettario && strutture.some((s) => s.id === ricettario.struttura_id);
  const modifica = scriveRicette && !!ricettario && ricettario.stato !== 'chiuso' && miaStruttura;
  const { data: dove } = useQuery<{ struttura: string; anno: number }>(
    `SELECT coalesce(sc.nome, s.nome, '?') AS struttura, rc.anno FROM ricettari rc
       LEFT JOIN strutture_comune sc ON sc.id = rc.struttura_id LEFT JOIN strutture s ON s.id = rc.struttura_id WHERE rc.id = ?`,
    [ricettarioId ?? ''],
  );
  const { data: origini } = useQuery<{ struttura: string; anno: number }>(
    `SELECT coalesce(sc.nome, s.nome, '?') AS struttura, rc.anno FROM ricette r JOIN ricettari rc ON rc.id = r.ricettario_id
       LEFT JOIN strutture_comune sc ON sc.id = rc.struttura_id LEFT JOIN strutture s ON s.id = rc.struttura_id WHERE r.id = ?`,
    [ricetta?.origine_id ?? ''],
  );

  // stato della scheda: si riempie una volta sola, quando i dati sono arrivati
  const [pronta, setPronta] = useState(nuova);
  const [nome, setNome] = useState('');
  const [nomi, setNomi] = useState<Record<string, string>>({});
  const [categoria, setCategoria] = useState<string | null>(null);
  const [porzioni, setPorzioni] = useState('');
  const [soloSemilavorato, setSoloSemilavorato] = useState(false);
  const [procedimento, setProcedimento] = useState('');
  const [aggiunti, setAggiunti] = useState<string[]>([]);
  const [notaAggiunti, setNotaAggiunti] = useState('');
  const [righe, setRighe] = useState<RigaScheda[]>([]);
  const [errore, setErrore] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);

  useEffect(() => {
    if (pronta || !ricetta || caricaRighe) return;
    setNome(ricetta.nome);
    setNomi(leggiNomi(ricetta.nomi));
    setCategoria(ricetta.categoria_id);
    setPorzioni(ricetta.porzioni ? formatoQuantita(daDatabase(ricetta.porzioni)) : '');
    setSoloSemilavorato(!!ricetta.solo_semilavorato);
    setProcedimento(ricetta.procedimento ?? '');
    setAggiunti(leggiAllergeni(ricetta.allergeni_aggiunti));
    setNotaAggiunti(ricetta.nota_aggiunti ?? '');
    setRighe(righeDb.map((r) => ({ ...r, quantita: r.quantita ? formatoQuantita(daDatabase(r.quantita)) : '' })));
    setPronta(true);
  }, [pronta, ricetta, righeDb, caricaRighe]);

  const chiave = id ?? '__nuova__';
  // dati del calcolo con la scheda così com'è ora (anche non salvata)
  const datiOra = useMemo<DatiPiatti>(() => ({
    ...dati,
    righe: new Map(dati.righe).set(chiave, righe.map((r) => ({ ingrediente_id: r.ingrediente_id, semilavorato_id: r.semilavorato_id }))),
    aggiunti: new Map(dati.aggiunti).set(chiave, aggiunti.join(',')),
    nomi: new Map(dati.nomi).set(chiave, nome || 'questa ricetta'),
  }), [dati, chiave, righe, aggiunti, nome]);
  const piatto = allergeniPiatto(chiave, datiOra);
  const nomeDi = (r: RigaScheda) => dati.nomi.get(r.ingrediente_id ?? r.semilavorato_id ?? '') ?? '?';

  const aggiungi = (r: Partial<RigaScheda>) =>
    setRighe([...righe, { chiave: crypto.randomUUID(), id: null, ingrediente_id: null, semilavorato_id: null, quantita: '', unita: '', note: '', ...r }]);
  const cambia = (k: string, campo: Partial<RigaScheda>) => setRighe(righe.map((r) => (r.chiave === k ? { ...r, ...campo } : r)));
  const sposta = (i: number, verso: -1 | 1) => {
    const j = i + verso;
    if (j < 0 || j >= righe.length) return;
    const nuove = [...righe];
    [nuove[i], nuove[j]] = [nuove[j], nuove[i]];
    setRighe(nuove);
  };

  const semilavoratiScegli = altre.filter((s) => !righe.some((r) => r.semilavorato_id === s.id) && !creaGiro(chiave, s.id, datiOra.righe));

  const salva = async () => {
    setErrore(null);
    const n = nome.trim();
    if (!n) return setErrore('Scrivi il nome del piatto in italiano.');
    if (!ricettario) return setErrore('Ricettario non trovato.');
    if (await db.getOptional('SELECT id FROM ricette WHERE ricettario_id = ? AND attivo = 1 AND lower(trim(nome)) = lower(?) AND id != ?', [ricettario.id, n, id ?? ''])) {
      return setErrore(`Nel ricettario c'è già il piatto «${n}».`);
    }
    const porz = leggiInput(porzioni);
    if (porzioni.trim() && (!porz || porz.lte(0))) return setErrore('Porzioni: scrivi un numero (es. 10) oppure lascia vuoto.');
    for (const r of righe) {
      const q = leggiInput(r.quantita);
      if (r.quantita.trim() && (!q || q.lte(0))) return setErrore(`Quantità di «${nomeDi(r)}»: scrivi un numero (es. 0,25) oppure lascia vuoto.`);
    }
    setSalvo(true);
    try {
      const datiRicetta = {
        nome: n,
        nomi: scriviNomi(nomi),
        categoria_id: categoria,
        porzioni: porz ? perDatabase(porz) : null,
        procedimento: procedimento.trim() || null,
        solo_semilavorato: soloSemilavorato ? 1 : 0,
        allergeni_aggiunti: aggiunti.length ? scriviAllergeni(aggiunti) : null,
        // motivo facoltativo (richiesta dell'utente del 03/12/2026: mai bloccare il salvataggio)
        nota_aggiunti: aggiunti.length ? notaAggiunti.trim() || null : null,
      };
      let rid = id;
      if (rid) await aggiorna('ricette', rid, utenteId!, datiRicetta);
      else rid = await inserisci('ricette', utenteId!, { ...datiRicetta, ricettario_id: ricettario.id, struttura_id: ricettario.struttura_id, attivo: 1 });
      // righe: mai cancellate; quelle tolte si disattivano
      const tenute = new Set(righe.map((r) => r.id).filter(Boolean));
      for (const r of righeDb) if (!tenute.has(r.id)) await aggiorna('righe_ricetta', r.id!, utenteId!, { attivo: 0 });
      for (const [i, r] of righe.entries()) {
        const q = leggiInput(r.quantita);
        const campi = { quantita: q ? perDatabase(q, 3) : null, unita: r.unita.trim() || null, note: r.note.trim() || null, ordine: i };
        if (r.id) await aggiorna('righe_ricetta', r.id, utenteId!, campi);
        else await inserisci('righe_ricetta', utenteId!, {
          ...campi, ricetta_id: rid, struttura_id: ricettario.struttura_id, ingrediente_id: r.ingrediente_id, semilavorato_id: r.semilavorato_id, attivo: 1,
        });
      }
      notifications.show({ color: 'green', message: `Ricetta ${n} salvata.` });
      navigate(`/ricette?anno=${ricettario.anno}`);
    } catch (e) {
      setErrore((e as Error).message);
    } finally {
      setSalvo(false);
    }
  };

  const togli = async () => {
    if (!id || !ricettario) return;
    const usata = await db.getAll<{ nome: string }>(
      `SELECT r.nome FROM righe_ricetta rr JOIN ricette r ON r.id = rr.ricetta_id
        WHERE rr.semilavorato_id = ? AND rr.attivo = 1 AND r.attivo = 1`, [id],
    );
    if (usata.length) return setErrore(`È un semilavorato di: ${usata.map((u) => u.nome).join(', ')}. Toglilo prima da quelle ricette.`);
    await aggiorna('ricette', id, utenteId!, { attivo: 0 });
    notifications.show({ color: 'red', message: `${nome} tolta dal ricettario.` });
    navigate(`/ricette?anno=${ricettario.anno}`);
  };

  if (!nuova && !ricetta) return <Text>Ricetta non trovata (forse non è ancora arrivata su questo dispositivo).</Text>;
  if (!pronta) return <Text>Caricamento…</Text>;

  return (
    <Stack maw={900}>
      <Group justify="space-between" wrap="wrap">
        <Title order={2}>{nuova ? 'Nuova ricetta' : nome || 'Ricetta'}</Title>
        {ricettario?.stato === 'chiuso' && <Badge color="gray" size="lg">ricettario chiuso: sola lettura</Badge>}
      </Group>
      {(dove[0] || ricetta?.origine_id) && (
        <Text c="dimmed" size="sm" data-aiuto="ricetta.origine">
          {dove[0] ? `Ricettario ${dove[0].struttura} ${dove[0].anno}` : ''}
          {ricetta?.origine_id ? ` · importata da ${origini[0] ? `${origini[0].struttura} ${origini[0].anno}` : 'un altro ricettario'}` : ''}
          {ricettario && !miaStruttura ? ' · altra struttura: sola lettura' : ''}
        </Text>
      )}

      <Paper withBorder p="md" data-aiuto="ricetta.allergeni">
        <Stack gap={6}>
          <Group gap="xs"><Text fw={600}>Allergeni del piatto:</Text><AllergeniPiattoBadge a={piatto} /></Group>
          {piatto.daVerificare && (
            <List size="sm" c="orange">{piatto.motivi.map((m) => <List.Item key={m}>{m}</List.Item>)}</List>
          )}
        </Stack>
      </Paper>

      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        <TextInput label="Nome del piatto (italiano)" required value={nome} onChange={(e) => setNome(e.currentTarget.value)} disabled={!modifica} size="md" data-aiuto="ricetta.nome" />
        {lingue.map((l) => (
          <TextInput key={l.codice} label={`Nome in ${l.nome.toLowerCase()}`} value={nomi[l.codice] ?? ''} disabled={!modifica} size="md" data-aiuto="ricetta.lingue"
            onChange={(e) => setNomi({ ...nomi, [l.codice]: e.currentTarget.value })} />
        ))}
        <SelectConNuovo label="Categoria" data={categorie} value={categoria} onChange={setCategoria} clearable searchable disabled={!modifica} size="md" data-aiuto="ricetta.categoria"
          nuovaVoce={modifica ? { titolo: 'Nuova categoria di piatti', crea: (t) => creaCategoriaPiatto(t, utenteId!) } : undefined} />
        <TextInput label="Porzioni (facoltativo)" placeholder="es. 10" value={porzioni} onChange={(e) => setPorzioni(e.currentTarget.value)} disabled={!modifica} size="md" inputMode="decimal" data-aiuto="ricetta.porzioni" />
      </SimpleGrid>
      <Checkbox
        label="Solo semilavorato (non si serve da solo): non entra nel libro allergeni né tra i piatti del giorno"
        checked={soloSemilavorato} disabled={!modifica} onChange={(e) => setSoloSemilavorato(e.currentTarget.checked)} data-aiuto="ricetta.solo-semilavorato"
      />

      <Title order={4}>Ingredienti</Title>
      {!righe.length && <Text c="dimmed" size="sm">Nessun ingrediente: aggiungili qui sotto. Le quantità si possono scrivere anche dopo.</Text>}
      {righe.map((r, i) => {
        const ing = r.ingrediente_id ? allergeniIngrediente(dati.marche.get(r.ingrediente_id) ?? []) : null;
        const semi = r.semilavorato_id ? allergeniPiatto(r.semilavorato_id, datiOra) : null;
        return (
          <Paper key={r.chiave} withBorder p="xs" data-testid="riga-ricetta">
            <Stack gap={6}>
              <Group justify="space-between" wrap="nowrap" align="flex-start">
                <div>
                  <Group gap={6}>
                    {r.semilavorato_id && <Badge size="sm" color="cyan" variant="light">semilavorato</Badge>}
                    <Text fw={600}>{nomeDi(r)}</Text>
                  </Group>
                  {ing && (
                    <Text size="xs" c="dimmed">
                      {ing.senzaProdotti ? 'nessun prodotto collegato' : `${ing.marche.map((m) => m.descrizione).join(', ')} (${CRITERIO[ing.criterio ?? ''] ?? ''})`}
                    </Text>
                  )}
                  <Group gap={4} mt={4}>
                    {(ing?.allergeni ?? semi?.allergeni ?? []).map((c) => <Badge key={c} size="sm" variant="light">{nomeAllergene(c)}</Badge>)}
                    {((ing && (ing.daVerificare.length > 0 || ing.senzaProdotti)) || semi?.daVerificare) && <Badge size="sm" color="orange" variant="light">da verificare</Badge>}
                  </Group>
                </div>
                {modifica && (
                  <Group gap={4} wrap="nowrap">
                    <ActionIcon variant="default" aria-label="Sposta su" onClick={() => sposta(i, -1)} disabled={i === 0}>↑</ActionIcon>
                    <ActionIcon variant="default" aria-label="Sposta giù" onClick={() => sposta(i, 1)} disabled={i === righe.length - 1}>↓</ActionIcon>
                    <ActionIcon color="red" variant="light" aria-label={`Togli ${nomeDi(r)}`} onClick={() => setRighe(righe.filter((x) => x.chiave !== r.chiave))}>✕</ActionIcon>
                  </Group>
                )}
              </Group>
              <Group gap="xs" grow>
                <TextInput aria-label={`Quantità di ${nomeDi(r)}`} placeholder="quantità" value={r.quantita} disabled={!modifica} inputMode="decimal" data-aiuto="ricetta.quantita"
                  onChange={(e) => cambia(r.chiave, { quantita: e.currentTarget.value })} />
                <Autocomplete aria-label={`Unità di ${nomeDi(r)}`} placeholder="unità" data={UNITA} value={r.unita} disabled={!modifica}
                  onChange={(v) => cambia(r.chiave, { unita: v })} />
                <TextInput aria-label={`Note di ${nomeDi(r)}`} placeholder="note" value={r.note} disabled={!modifica}
                  onChange={(e) => cambia(r.chiave, { note: e.currentTarget.value })} />
              </Group>
            </Stack>
          </Paper>
        );
      })}
      {modifica && (
        <SimpleGrid cols={{ base: 1, sm: 2 }}>
          <Select label="Aggiungi un ingrediente" placeholder="Cerca" searchable clearable value={null} size="md" data-aiuto="ricetta.ingrediente"
            data={ingredienti.map((i) => ({ value: i.id, label: i.nome }))} nothingFoundMessage="Nessun ingrediente: crealo in «Ingredienti»"
            onChange={(v) => v && aggiungi({ ingrediente_id: v })} />
          <Select label="Aggiungi un semilavorato" placeholder="Un'altra ricetta del ricettario" searchable clearable value={null} size="md" data-aiuto="ricetta.semilavorato"
            data={semilavoratiScegli.map((s) => ({ value: s.id, label: s.nome }))} nothingFoundMessage="Nessuna ricetta da usare"
            onChange={(v) => v && aggiungi({ semilavorato_id: v })} />
        </SimpleGrid>
      )}

      <Paper withBorder p="md" data-aiuto="ricetta.aggiunti">
        <Stack gap="xs">
          <Text fw={600}>Allergeni aggiunti a mano</Text>
          <Text size="sm" c="dimmed">Per quello che non è negli ingredienti (es. sesamo nella guarnizione). Si aggiungono soltanto: quelli calcolati restano sempre.</Text>
          <Chip.Group multiple value={aggiunti} onChange={(v) => modifica && setAggiunti(leggiAllergeni(v.join(',')))}>
            <Group gap={6}>
              {ALLERGENI.map((a) => (
                <Chip key={a.codice} value={a.codice} color="grape" size="sm" disabled={!modifica || (piatto.calcolati.includes(a.codice) && !aggiunti.includes(a.codice))}>
                  {a.nome}
                </Chip>
              ))}
            </Group>
          </Chip.Group>
          {aggiunti.length > 0 && (
            <TextInput label="Motivo (facoltativo)" placeholder="es. sesamo nella guarnizione" value={notaAggiunti} disabled={!modifica} onChange={(e) => setNotaAggiunti(e.currentTarget.value)} />
          )}
        </Stack>
      </Paper>

      <Textarea label="Procedimento (facoltativo)" autosize minRows={3} value={procedimento} disabled={!modifica} onChange={(e) => setProcedimento(e.currentTarget.value)} data-aiuto="ricetta.procedimento" />

      {errore && <Alert color="red">{errore}</Alert>}
      {modifica && (
        <Group justify="space-between">
          {!nuova ? <Button color="red" variant="light" onClick={togli} data-aiuto="ricetta.togli">Togli dal ricettario</Button> : <span />}
          <Group>
            <Button variant="default" onClick={() => navigate(-1)} size="md">Annulla</Button>
            <Button color="green" onClick={salva} loading={salvo} size="md">Salva</Button>
          </Group>
        </Group>
      )}
    </Stack>
  );
}
