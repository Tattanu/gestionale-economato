import { Alert, Badge, Button, Checkbox, Group, List, Modal, ScrollArea, Select, Stack, Text, TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMemo, useState } from 'react';
import { creaFirme, normaNome, pianoImport, raggruppaComune } from '../lib/calcoli/comune';
import { useDatiComune, type Ricettario } from '../lib/dati/ricette';
import { db } from '../lib/powersync/db';
import { inserisci } from '../lib/scrittura';
import { useSessione } from '../lib/sessione';

// Fase 5b-2 — import nel ricettario (decisioni del 03/12/2026): un ricettario intero di qualsiasi struttura e anno
// (tutto spuntato tranne i piatti che ci sono già) oppure singole ricette dal comune. La ricetta importata è una
// copia indipendente con origine_id = ricetta di partenza. I semilavorati arrivano da soli; se nel ricettario c'è già
// una ricetta con lo stesso nome si usa quella.

const COMUNE = 'comune';

interface Voce { id: string; nome: string; nomeRicetta: string; categoria: string | null; dettaglio: string; giaCe: boolean }

export function ImportaRicette({ destinazione, nomeDestinazione, onChiudi }: { destinazione: Ricettario; nomeDestinazione: string; onChiudi: () => void }) {
  const { utenteId } = useSessione();
  const dati = useDatiComune();
  const [origine, setOrigine] = useState<string | null>(null);
  const [cerca, setCerca] = useState('');
  const [scelte, setScelte] = useState<string[]>([]);
  const [lavoro, setLavoro] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);

  // nomi già nel ricettario di destinazione
  const nomiQui = useMemo(
    () => new Map(dati.ricette.filter((r) => r.ricettario_id === destinazione.id).map((r) => [normaNome(r.nome), r.id])),
    [dati.ricette, destinazione.id],
  );
  // ricettari da cui importare: tutti tranne questo
  const ricettari = useMemo(() => {
    const m = new Map<string, { id: string; etichetta: string; anno: number; n: number }>();
    for (const r of dati.ricette) {
      if (r.ricettario_id === destinazione.id) continue;
      const x = m.get(r.ricettario_id) ?? { id: r.ricettario_id, etichetta: `${r.struttura} ${r.anno}`, anno: r.anno, n: 0 };
      x.n++;
      m.set(r.ricettario_id, x);
    }
    return [...m.values()].sort((a, b) => b.anno - a.anno || a.etichetta.localeCompare(b.etichetta, 'it'));
  }, [dati.ricette, destinazione.id]);

  const voci = useMemo<Voce[]>(() => {
    if (!origine) return [];
    if (origine === COMUNE) {
      return raggruppaComune(dati.ricette, creaFirme(dati.ricette, dati.righe)).map((v) => ({
        id: v.rappresentante.id, nome: v.nome, nomeRicetta: v.nomeRicetta, categoria: v.rappresentante.categoria,
        dettaglio: v.usataIn.join(', '), giaCe: nomiQui.has(normaNome(v.nomeRicetta)),
      }));
    }
    return dati.ricette.filter((r) => r.ricettario_id === origine)
      .sort((a, b) => (a.categoria ?? '~').localeCompare(b.categoria ?? '~', 'it') || a.nome.localeCompare(b.nome, 'it'))
      .map((r) => ({ id: r.id, nome: r.nome, nomeRicetta: r.nome, categoria: r.categoria, dettaglio: '', giaCe: nomiQui.has(normaNome(r.nome)) }));
  }, [origine, dati, nomiQui]);

  const scegliOrigine = (v: string | null) => {
    setOrigine(v);
    setCerca('');
    setErrore(null);
    // ricettario intero: tutto spuntato tranne quello che c'è già; dal comune si scelgono le singole ricette
    setScelte(v && v !== COMUNE ? dati.ricette.filter((r) => r.ricettario_id === v && !nomiQui.has(normaNome(r.nome))).map((r) => r.id) : []);
  };

  const daId = useMemo(() => new Map(dati.ricette.map((r) => [r.id, r])), [dati.ricette]);
  const piano = useMemo(() => pianoImport(scelte, daId, dati.righe, nomiQui), [scelte, daId, dati.righe, nomiQui]);
  const visibili = voci.filter((v) => !cerca.trim() || normaNome(`${v.nome} ${v.categoria ?? ''}`).includes(normaNome(cerca)));
  const n = piano.daCopiare.length;

  const importa = async () => {
    if (!utenteId || !n) return;
    setLavoro(true);
    setErrore(null);
    try {
      const nuovi = new Map(piano.giaPresenti);
      // una scrittura alla volta (inserisci usa il database fuori da una transazione); prima i semilavorati
      {
        for (const id of piano.daCopiare) {
          const r = await db.get<Record<string, string | number | null>>(
            'SELECT nome, nomi, categoria_id, porzioni, procedimento, allergeni_aggiunti, nota_aggiunti, coalesce(solo_semilavorato, 0) AS solo_semilavorato FROM ricette WHERE id = ?', [id],
          );
          const nuovo = await inserisci('ricette', utenteId, {
            ...r, ricettario_id: destinazione.id, struttura_id: destinazione.struttura_id, origine_id: id, attivo: 1,
          });
          nuovi.set(id, nuovo);
          const righe = await db.getAll<Record<string, string | number | null>>(
            'SELECT ingrediente_id, semilavorato_id, quantita, unita, note, ordine FROM righe_ricetta WHERE ricetta_id = ? AND attivo = 1 ORDER BY ordine', [id],
          );
          for (const x of righe) {
            await inserisci('righe_ricetta', utenteId, {
              ...x, semilavorato_id: x.semilavorato_id ? nuovi.get(String(x.semilavorato_id)) ?? null : null,
              ricetta_id: nuovo, struttura_id: destinazione.struttura_id, attivo: 1,
            });
          }
        }
      }
      notifications.show({ color: 'green', message: `${n === 1 ? '1 ricetta importata' : `${n} ricette importate`} in ${nomeDestinazione}.` });
      onChiudi();
    } catch (e) {
      setErrore((e as Error).message);
    } finally {
      setLavoro(false);
    }
  };

  return (
    <Modal opened onClose={onChiudi} title={`Importa ricette in ${nomeDestinazione}`} size="lg">
      <Stack>
        <Select
          label="Da dove"
          placeholder="Scegli il ricettario comune o un ricettario"
          data-aiuto="ricette.importa-origine"
          data={[
            { value: COMUNE, label: 'Ricettario comune (singole ricette)' },
            ...ricettari.map((r) => ({ value: r.id, label: `${r.etichetta} (${r.n} ricette, intero)` })),
          ]}
          value={origine}
          onChange={scegliOrigine}
          searchable
          size="md"
        />
        {origine && (
          <>
            <Group justify="space-between">
              <TextInput placeholder="Cerca un piatto" value={cerca} onChange={(e) => setCerca(e.currentTarget.value)} style={{ flex: 1 }} aria-label="Cerca un piatto da importare" />
              <Button variant="default" size="xs" onClick={() => setScelte([...new Set([...scelte, ...visibili.filter((v) => !v.giaCe).map((v) => v.id)])])}>Spunta tutti</Button>
              <Button variant="default" size="xs" onClick={() => setScelte([])}>Togli tutti</Button>
            </Group>
            <ScrollArea.Autosize mah={340} type="auto">
              <Stack gap={6}>
                {visibili.map((v) => (
                  <Checkbox
                    key={v.id}
                    disabled={v.giaCe}
                    checked={scelte.includes(v.id)}
                    onChange={(e) => setScelte(e.currentTarget.checked ? [...scelte, v.id] : scelte.filter((x) => x !== v.id))}
                    label={
                      <Group gap={6}>
                        <Text size="sm">{v.nome}</Text>
                        {v.categoria && <Text size="xs" c="dimmed">{v.categoria}</Text>}
                        {v.giaCe && <Badge size="xs" color="gray" variant="light">già c'è</Badge>}
                      </Group>
                    }
                    description={v.dettaglio || undefined}
                  />
                ))}
                {!visibili.length && <Text size="sm" c="dimmed">Nessun piatto.</Text>}
              </Stack>
            </ScrollArea.Autosize>
          </>
        )}
        {piano.aggiunti.size > 0 && (
          <Alert color="blue" title="Arrivano anche i semilavorati">
            <List size="sm">{[...piano.aggiunti].map(([id, per]) => <List.Item key={id}>{daId.get(id)?.nome} (dentro {per})</List.Item>)}</List>
          </Alert>
        )}
        {piano.giaPresenti.size > 0 && (
          <Text size="sm" c="dimmed">
            Semilavorati già nel ricettario, usati al posto della copia: {[...piano.giaPresenti.keys()].map((id) => daId.get(id)?.nome).join(', ')}.
          </Text>
        )}
        {piano.saltate.length > 0 && (
          <Alert color="orange">
            Saltate perché c'è già un piatto con lo stesso nome: {piano.saltate.map((id) => daId.get(id)?.nome).join(', ')}.
          </Alert>
        )}
        {errore && <Alert color="red">{errore}</Alert>}
        <Group justify="flex-end">
          <Button variant="default" onClick={onChiudi}>Annulla</Button>
          <Button onClick={importa} loading={lavoro} disabled={!n} data-aiuto="ricette.importa-conferma">
            {n === 1 ? 'Importa 1 ricetta' : `Importa ${n} ricette`}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
