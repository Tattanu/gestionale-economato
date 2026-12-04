import { Alert, Button, Checkbox, Group, Modal, ScrollArea, Select, Stack, Tabs, Text, TextInput, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useState } from 'react';
import { normaNome } from '../lib/calcoli/comune';
import { cambiScelta, giornoSettimana, pianoCopia, ricetteScelte, type RigaPiattoGiorno } from '../lib/calcoli/piattiGiorno';
import type { RicettaRiga } from '../lib/dati/ricette';
import { aggiungiGiorni } from '../lib/dati/report';
import { data as formatoData } from '../lib/formato';
import { aggiorna, inserisci } from '../lib/scrittura';
import { useSessione } from '../lib/sessione';
import { useTelefono } from '../lib/schermo';

// Fase 5c-2 — scelta dei piatti del giorno e «Copia da…» (decisioni del 03-04/12/2026).
// Si lavora su un servizio o su tutto il giorno (una scheda per servizio, salvate insieme; la copia porta ogni
// servizio nel suo servizio). Una scrittura alla volta, fuori da una transazione: togliere la spunta disattiva la riga.

export const TUTTO_IL_GIORNO = 'tutti';

export type RigaGiorno = RigaPiattoGiorno & { servizio_id: string };

interface Comuni {
  ricette: RicettaRiga[];
  /** righe del giorno, di tutti i servizi */
  righe: RigaGiorno[];
  struttura: string;
  data: string;
  /** i servizi su cui si lavora: uno solo, oppure tutti (tutto il giorno) */
  servizi: { value: string; label: string }[];
  /** es. «Cena di sabato 06/06/2027» */
  titolo: string;
  onChiudi: () => void;
}

const delServizio = (righe: RigaGiorno[], s: string) => righe.filter((r) => r.servizio_id === s);

/** Scrive le scelte di ogni servizio; restituisce quanti piatti sono stati aggiunti. */
async function scrivi(p: Comuni, utenteId: string, voglio: Map<string, Set<string>>): Promise<number> {
  let aggiunti = 0;
  for (const [servizioId, scelte] of voglio) {
    const c = cambiScelta(delServizio(p.righe, servizioId), scelte);
    for (const id of c.daRiattivare) await aggiorna('piatti_del_giorno', id, utenteId, { attivo: 1 });
    for (const id of c.daDisattivare) await aggiorna('piatti_del_giorno', id, utenteId, { attivo: 0 });
    for (const ricetta_id of c.daInserire) {
      await inserisci('piatti_del_giorno', utenteId, { struttura_id: p.struttura, data: p.data, servizio_id: servizioId, ricetta_id, ordine: 0, attivo: 1 });
    }
    aggiunti += c.daRiattivare.length + c.daInserire.length;
  }
  return aggiunti;
}

function ElencoSpunte({ ricette, spunte, cambia }: { ricette: RicettaRiga[]; spunte: Set<string>; cambia: (id: string, si: boolean) => void }) {
  const telefono = useTelefono();
  const gruppi = new Map<string, RicettaRiga[]>();
  for (const r of ricette) gruppi.set(r.categoria ?? 'Senza categoria', [...(gruppi.get(r.categoria ?? 'Senza categoria') ?? []), r]);
  return (
    <ScrollArea.Autosize mah={telefono ? undefined : 400}>
      <Stack gap="sm">
        {[...gruppi.entries()].map(([categoria, elenco]) => (
          <div key={categoria}>
            <Title order={6} c="dimmed">{categoria}</Title>
            <Stack gap={6} mt={4}>
              {elenco.map((r) => (
                <Checkbox key={r.id} label={r.nome} checked={spunte.has(r.id)} onChange={(e) => cambia(r.id, e.currentTarget.checked)} />
              ))}
            </Stack>
          </div>
        ))}
        {!gruppi.size && <Text c="dimmed">Nessun piatto trovato.</Text>}
      </Stack>
    </ScrollArea.Autosize>
  );
}

export function ScegliPiatti(p: Comuni) {
  const { utenteId } = useSessione();
  const telefono = useTelefono();
  const [spunte, setSpunte] = useState<Map<string, Set<string>>>(
    () => new Map(p.servizi.map((s) => [s.value, ricetteScelte(delServizio(p.righe, s.value))])),
  );
  const [scheda, setScheda] = useState(p.servizi[0]?.value ?? '');
  const [cerca, setCerca] = useState('');
  const [lavoro, setLavoro] = useState(false);
  const tutte = (s: string) => spunte.get(s) ?? new Set<string>();
  // i «solo semilavorato» non si propongono, a meno che siano già stati scelti
  const proposte = (s: string) => p.ricette.filter((r) => (!r.solo_semilavorato || tutte(s).has(r.id))
    && (!cerca.trim() || normaNome(`${r.nome} ${r.categoria ?? ''}`).includes(normaNome(cerca))));
  const cambia = (s: string) => (id: string, si: boolean) => {
    const n = new Set(tutte(s));
    if (si) n.add(id);
    else n.delete(id);
    setSpunte(new Map(spunte).set(s, n));
  };
  const totale = [...spunte.values()].reduce((a, s) => a + s.size, 0);

  const salva = async () => {
    if (!utenteId) return;
    setLavoro(true);
    try {
      await scrivi(p, utenteId, spunte);
      notifications.show({ color: 'green', message: `${p.titolo}: ${totale} piatti.` });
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
        <Text size="sm" c="dimmed">Le ricette «solo semilavorato» non compaiono.</Text>
        {p.servizi.length === 1 ? (
          <ElencoSpunte ricette={proposte(p.servizi[0].value)} spunte={tutte(p.servizi[0].value)} cambia={cambia(p.servizi[0].value)} />
        ) : (
          <Tabs value={scheda} onChange={(v) => v && setScheda(v)} keepMounted={false}>
            <Tabs.List>
              {p.servizi.map((s) => <Tabs.Tab key={s.value} value={s.value}>{s.label} ({tutte(s.value).size})</Tabs.Tab>)}
            </Tabs.List>
            {p.servizi.map((s) => (
              <Tabs.Panel key={s.value} value={s.value} pt="sm">
                <ElencoSpunte ricette={proposte(s.value)} spunte={tutte(s.value)} cambia={cambia(s.value)} />
              </Tabs.Panel>
            ))}
          </Tabs>
        )}
        <Group justify="space-between">
          <Text size="sm">{totale} piatti scelti</Text>
          <Group>
            <Button variant="default" onClick={p.onChiudi}>Annulla</Button>
            <Button color="green" onClick={salva} loading={lavoro}>Salva</Button>
          </Group>
        </Group>
      </Stack>
    </Modal>
  );
}

/** «Copia da…»: di base lo stesso giorno della settimana prima e lo stesso servizio (o tutto il giorno). */
export function CopiaPiatti(p: Comuni & { tuttoIlGiorno: boolean; tuttiIServizi: { value: string; label: string }[] }) {
  const { utenteId } = useSessione();
  const [da, setDa] = useState(aggiungiGiorni(p.data, -7));
  // tutto il giorno: ogni servizio nel suo servizio; un servizio: si può prendere da un altro servizio
  const [origineServizio, setOrigineServizio] = useState(p.servizi[0]?.value ?? '');
  const [lavoro, setLavoro] = useState(false);
  const { data: origine } = useQuery<{ ricetta_id: string; nome: string; servizio_id: string }>(
    `SELECT DISTINCT pg.ricetta_id, r.nome, pg.servizio_id FROM piatti_del_giorno pg JOIN ricette r ON r.id = pg.ricetta_id
      WHERE pg.struttura_id = ? AND pg.data = ? AND pg.attivo = 1 ORDER BY r.nome`,
    [p.struttura, da],
  );
  // per ogni servizio di destinazione, i piatti da prendere
  const piani = p.servizi.map((s) => {
    const daQui = p.tuttoIlGiorno ? s.value : origineServizio;
    const voci = origine.filter((o) => o.servizio_id === daQui);
    const scelte = ricetteScelte(delServizio(p.righe, s.value));
    return { servizio: s, voci, scelte, piano: pianoCopia(voci, p.ricette, scelte) };
  });
  const daAggiungere = piani.reduce((a, x) => a + x.piano.aggiungi.length, 0);
  const inOrigine = piani.reduce((a, x) => a + x.voci.length, 0);
  const mancanti = [...new Set(piani.flatMap((x) => x.piano.mancanti))];
  const nomeOrigine = p.tuttoIlGiorno ? 'Tutto il giorno' : (p.tuttiIServizi.find((s) => s.value === origineServizio)?.label ?? '');

  const copia = async () => {
    if (!utenteId || !daAggiungere) return;
    setLavoro(true);
    try {
      await scrivi(p, utenteId, new Map(piani.map((x) => [x.servizio.value, new Set([...x.scelte, ...x.piano.aggiungi])])));
      notifications.show({ color: 'green', message: `Aggiunti ${daAggiungere} piatti a ${p.titolo}.` });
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
        <Text size="sm">
          {p.tuttoIlGiorno
            ? 'Copia l’intera giornata: i piatti di ogni servizio vanno nello stesso servizio e si aggiungono a quelli già scelti.'
            : 'Scegli da quale giorno e servizio prendere i piatti: si aggiungono a quelli già scelti.'}
          {' '}Poi puoi ritoccarli con «Scegli i piatti».
        </Text>
        <Group align="flex-end">
          <TextInput type="date" label="Dal giorno" value={da} onChange={(e) => e.currentTarget.value && setDa(e.currentTarget.value)} w={170} />
          {p.tuttoIlGiorno
            ? <TextInput label="Servizio" value="Tutto il giorno" readOnly w={180} />
            : <Select label="Servizio" data={p.tuttiIServizi} value={origineServizio} onChange={(v) => v && setOrigineServizio(v)} allowDeselect={false} w={180} />}
        </Group>
        <Text size="sm" c="dimmed">{nomeOrigine} di {giornoSettimana(da)} {formatoData(da)}: {inOrigine} piatti.</Text>
        {inOrigine > 0 && (
          <Text size="sm" data-testid="piano-copia">
            Da aggiungere: <b>{daAggiungere}</b>
            {p.tuttoIlGiorno && ` (${piani.filter((x) => x.piano.aggiungi.length).map((x) => `${x.servizio.label.toLowerCase()} ${x.piano.aggiungi.length}`).join(', ')})`}
          </Text>
        )}
        {mancanti.length > 0 && (
          <Alert color="orange" variant="light" title="Non sono nel ricettario di questo anno">
            {mancanti.join(', ')}
          </Alert>
        )}
        <Group justify="flex-end">
          <Button variant="default" onClick={p.onChiudi}>Annulla</Button>
          <Button onClick={copia} loading={lavoro} disabled={!daAggiungere}>Copia {daAggiungere} piatti</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
