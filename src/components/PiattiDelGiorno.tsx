import { Alert, Button, Checkbox, Group, Modal, ScrollArea, Select, Stack, Text, TextInput, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useMemo, useState } from 'react';
import { normaNome } from '../lib/calcoli/comune';
import { cambiScelta, giornoSettimana, pianoCopia, ricetteScelte, type RigaPiattoGiorno } from '../lib/calcoli/piattiGiorno';
import type { RicettaRiga } from '../lib/dati/ricette';
import type { Voce } from '../lib/dati/elenchi';
import { aggiungiGiorni } from '../lib/dati/report';
import { data as formatoData } from '../lib/formato';
import { aggiorna, inserisci } from '../lib/scrittura';
import { useSessione } from '../lib/sessione';
import { useTelefono } from '../lib/schermo';

// Fase 5c-2 — scelta dei piatti del giorno e «Copia da…» (decisioni del 03/12/2026).
// Una scrittura alla volta, fuori da una transazione (come l'import delle ricette): togliere la spunta disattiva la riga.

interface Comuni {
  ricette: RicettaRiga[];
  righe: RigaPiattoGiorno[];
  struttura: string;
  data: string;
  servizioId: string;
  /** es. «Cena di sabato 06/06/2027» */
  titolo: string;
  onChiudi: () => void;
}

async function scrivi(p: Comuni, utenteId: string, voglio: Iterable<string>) {
  const c = cambiScelta(p.righe, voglio);
  for (const id of c.daRiattivare) await aggiorna('piatti_del_giorno', id, utenteId, { attivo: 1 });
  for (const id of c.daDisattivare) await aggiorna('piatti_del_giorno', id, utenteId, { attivo: 0 });
  for (const ricetta_id of c.daInserire) {
    await inserisci('piatti_del_giorno', utenteId, { struttura_id: p.struttura, data: p.data, servizio_id: p.servizioId, ricetta_id, ordine: 0, attivo: 1 });
  }
  return c;
}

export function ScegliPiatti(p: Comuni) {
  const { utenteId } = useSessione();
  const telefono = useTelefono();
  const [spunte, setSpunte] = useState<Set<string>>(() => ricetteScelte(p.righe));
  const [cerca, setCerca] = useState('');
  const [lavoro, setLavoro] = useState(false);
  // i «solo semilavorato» non si propongono, a meno che siano già stati scelti
  const proposte = p.ricette.filter((r) => !r.solo_semilavorato || spunte.has(r.id));
  const visibili = proposte.filter((r) => !cerca.trim() || normaNome(`${r.nome} ${r.categoria ?? ''}`).includes(normaNome(cerca)));
  const gruppi = useMemo(() => {
    const g = new Map<string, RicettaRiga[]>();
    for (const r of visibili) g.set(r.categoria ?? 'Senza categoria', [...(g.get(r.categoria ?? 'Senza categoria') ?? []), r]);
    return [...g.entries()];
  }, [visibili]);
  const cambia = (id: string, si: boolean) => {
    const n = new Set(spunte);
    if (si) n.add(id);
    else n.delete(id);
    setSpunte(n);
  };

  const salva = async () => {
    if (!utenteId) return;
    setLavoro(true);
    try {
      await scrivi(p, utenteId, spunte);
      notifications.show({ color: 'green', message: `${p.titolo}: ${spunte.size} piatti.` });
      p.onChiudi();
    } catch (e) {
      notifications.show({ color: 'red', message: `Non salvato: ${(e as Error).message}` });
    } finally {
      setLavoro(false);
    }
  };

  return (
    <Modal opened onClose={p.onChiudi} title={`Piatti: ${p.titolo}`} size="lg" fullScreen={telefono}>
      <Stack>
        <TextInput placeholder="Cerca un piatto" value={cerca} onChange={(e) => setCerca(e.currentTarget.value)} aria-label="Cerca un piatto" />
        <Text size="sm" c="dimmed">{spunte.size} piatti scelti. Le ricette «solo semilavorato» non compaiono.</Text>
        <ScrollArea.Autosize mah={telefono ? undefined : 420}>
          <Stack gap="sm">
            {gruppi.map(([categoria, ricette]) => (
              <div key={categoria}>
                <Title order={6} c="dimmed">{categoria}</Title>
                <Stack gap={6} mt={4}>
                  {ricette.map((r) => (
                    <Checkbox key={r.id} label={r.nome} checked={spunte.has(r.id)} onChange={(e) => cambia(r.id, e.currentTarget.checked)} />
                  ))}
                </Stack>
              </div>
            ))}
            {!gruppi.length && <Text c="dimmed">Nessun piatto trovato.</Text>}
          </Stack>
        </ScrollArea.Autosize>
        <Group justify="flex-end">
          <Button variant="default" onClick={p.onChiudi}>Annulla</Button>
          <Button color="green" onClick={salva} loading={lavoro}>Salva</Button>
        </Group>
      </Stack>
    </Modal>
  );
}

export function CopiaPiatti(p: Comuni & { servizi: Voce[] }) {
  const { utenteId } = useSessione();
  const [da, setDa] = useState(aggiungiGiorni(p.data, -7));
  const [servizio, setServizio] = useState(p.servizioId);
  const [lavoro, setLavoro] = useState(false);
  const { data: origine } = useQuery<{ ricetta_id: string; nome: string }>(
    `SELECT DISTINCT pg.ricetta_id, r.nome FROM piatti_del_giorno pg JOIN ricette r ON r.id = pg.ricetta_id
      WHERE pg.struttura_id = ? AND pg.data = ? AND pg.servizio_id = ? AND pg.attivo = 1 ORDER BY r.nome`,
    [p.struttura, da, servizio],
  );
  const scelte = ricetteScelte(p.righe);
  const piano = pianoCopia(origine, p.ricette, scelte);
  const nomeServizio = p.servizi.find((s) => s.value === servizio)?.label ?? '';

  const copia = async () => {
    if (!utenteId || !piano.aggiungi.length) return;
    setLavoro(true);
    try {
      await scrivi(p, utenteId, [...scelte, ...piano.aggiungi]);
      notifications.show({ color: 'green', message: `Aggiunti ${piano.aggiungi.length} piatti a ${p.titolo}.` });
      p.onChiudi();
    } catch (e) {
      notifications.show({ color: 'red', message: `Non copiato: ${(e as Error).message}` });
    } finally {
      setLavoro(false);
    }
  };

  return (
    <Modal opened onClose={p.onChiudi} title={`Copia i piatti in: ${p.titolo}`} size="md">
      <Stack>
        <Text size="sm">Scegli da quale giorno e servizio prendere i piatti: si aggiungono a quelli già scelti, poi puoi ritoccarli con «Scegli i piatti».</Text>
        <Group align="flex-end">
          <TextInput type="date" label="Dal giorno" value={da} onChange={(e) => e.currentTarget.value && setDa(e.currentTarget.value)} w={170} />
          <Select label="Servizio" data={p.servizi} value={servizio} onChange={(v) => v && setServizio(v)} allowDeselect={false} w={180} />
        </Group>
        <Text size="sm" c="dimmed">{nomeServizio} di {giornoSettimana(da)} {formatoData(da)}: {origine.length} piatti.</Text>
        {origine.length > 0 && (
          <Text size="sm" data-testid="piano-copia">
            Da aggiungere: <b>{piano.aggiungi.length}</b>{piano.giaPresenti ? ` · già scelti: ${piano.giaPresenti}` : ''}
          </Text>
        )}
        {piano.mancanti.length > 0 && (
          <Alert color="orange" variant="light" title="Non sono nel ricettario di questo anno">
            {piano.mancanti.join(', ')}
          </Alert>
        )}
        <Group justify="flex-end">
          <Button variant="default" onClick={p.onChiudi}>Annulla</Button>
          <Button onClick={copia} loading={lavoro} disabled={!piano.aggiungi.length}>Copia {piano.aggiungi.length} piatti</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
