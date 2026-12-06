import { Alert, Badge, Button, Group, Paper, Stack, Text, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useState } from 'react';
import { Link } from 'react-router';
import { aggiungiGiorni } from '../lib/dati/report';
import { nomeAllergene } from '../lib/dominio';
import { data as formatoData, dataOra, oggiRoma } from '../lib/formato';
import { usePreferenza } from '../lib/preferenze';
import { aggiorna } from '../lib/scrittura';
import { useSessione } from '../lib/sessione';

// Fase 5b-3 (decisioni del 03/12/2026).
// - Avvisi di cambio degli allergeni dei piatti: li scrive il server (avvisi_allergeni) quando l'elenco degli allergeni
//   di un piatto cambia, in più o in meno. Li vedono economo, chef, controllore, ricevimento e direzione; ognuno li
//   segna come visti per conto suo (preferenza dell'utente, come «Da rivedere»).
// - Domanda di fine stagione all'economo: dalla data di chiusura della stagione, «Chiudere il ricettario?»; con
//   «Tienilo aperto» la domanda torna dopo 30 giorni.

interface Avviso {
  id: string;
  ricetta_id: string;
  nome: string;
  struttura: string;
  anno: number;
  aggiunti: string;
  tolti: string;
  motivo: string;
  modificato_il: string;
}

const firma = (a: Avviso) => `${a.id}@${a.modificato_il}`;
const codici = (t: string) => t.split(',').map((x) => x.trim()).filter(Boolean);

/** Avvisi di cambio degli allergeni non ancora visti da chi è collegato (anche per il pallino del menu). */
export function useAvvisiAllergeni(): { voci: Avviso[]; segna: (a: Avviso) => void; segnaTutto: () => void } {
  const [valore, salva] = usePreferenza('Avvisi allergeni');
  // senza «visto»: dagli ultimi 7 giorni
  let visto = `${aggiungiGiorni(oggiRoma(), -7)}T00:00:00Z`;
  let singole: string[] = [];
  try {
    const p = JSON.parse(valore ?? '{}');
    if (typeof p.visto === 'string') visto = p.visto;
    if (Array.isArray(p.singole)) singole = p.singole.filter((x: unknown) => typeof x === 'string');
  } catch {
    // preferenza rovinata: si riparte dagli ultimi 7 giorni
  }
  const { data } = useQuery<Avviso>(
    `SELECT a.id, a.ricetta_id, r.nome, coalesce(sc.nome, s.nome, '') AS struttura, rc.anno, a.aggiunti, a.tolti, a.motivo, a.modificato_il
       FROM avvisi_allergeni a JOIN ricette r ON r.id = a.ricetta_id JOIN ricettari rc ON rc.id = r.ricettario_id
       LEFT JOIN strutture_comune sc ON sc.id = a.struttura_id LEFT JOIN strutture s ON s.id = a.struttura_id
      WHERE a.annullato = 0 AND julianday(a.modificato_il) > julianday(?)
      ORDER BY a.modificato_il DESC`,
    [visto],
  );
  const viste = new Set(singole);
  const voci = data.filter((a) => !viste.has(firma(a)));
  const segnaTutto = () => salva(JSON.stringify({ visto: new Date().toISOString(), singole: [] }));
  const segna = (a: Avviso) => {
    const ancora = new Set(data.map(firma));
    salva(JSON.stringify({ visto, singole: [...singole.filter((x) => ancora.has(x)), firma(a)] }));
  };
  return { voci, segna, segnaTutto };
}

export function RiquadroAvvisiAllergeni() {
  const { voci, segna, segnaTutto } = useAvvisiAllergeni();
  // compatto (06/12/2026): i primi 3, gli altri con «Mostra tutti», per non spingere in basso il libro allergeni
  const [tutti, setTutti] = useState(false);
  if (!voci.length) return null;
  const visibili = tutti ? voci : voci.slice(0, 3);

  return (
    <Paper withBorder p="md" id="avvisi-allergeni" data-aiuto="principale.avvisi-allergeni" style={{ borderColor: 'var(--mantine-color-orange-6)' }}>
      <Stack gap="xs">
        <Group justify="space-between">
          <Title order={4}>Allergeni dei piatti cambiati</Title>
          <Button size="xs" variant="default" onClick={segnaTutto}>Tutto visto</Button>
        </Group>
        <Text size="sm" c="dimmed">Controlla il libro allergeni e i cartellini di questi piatti.</Text>
        {visibili.map((a) => (
          <Paper key={a.id} withBorder p="xs" data-testid="avviso-allergeni">
            <Group justify="space-between" wrap="nowrap" align="flex-start">
              <div>
                <Text fw={600}>{a.nome} <Text span size="sm" c="dimmed">· {a.struttura} {a.anno}</Text></Text>
                <Group gap={4} my={4}>
                  {codici(a.aggiunti).map((c) => <Badge key={c} color="orange" variant="filled">+ {nomeAllergene(c)}</Badge>)}
                  {codici(a.tolti).map((c) => <Badge key={c} color="gray" variant="light">− {nomeAllergene(c)}</Badge>)}
                </Group>
                <Text size="xs" c="dimmed">{a.motivo} · {dataOra(a.modificato_il)}</Text>
              </div>
              <Group gap={4} wrap="nowrap">
                <Button size="xs" variant="light" component={Link} to={`/ricette/${a.ricetta_id}`}>Apri</Button>
                <Button size="xs" variant="default" onClick={() => segna(a)}>Visto</Button>
              </Group>
            </Group>
          </Paper>
        ))}
        {voci.length > 3 && (
          <Button variant="subtle" size="xs" onClick={() => setTutti((x) => !x)} data-testid="tutti-avvisi-allergeni" style={{ alignSelf: 'flex-start' }}>
            {tutti ? 'Mostra solo i primi 3' : `Mostra tutti (${voci.length})`}
          </Button>
        )}
      </Stack>
    </Paper>
  );
}

export function DomandaChiusuraRicettari() {
  const { utenteId, strutture } = useSessione();
  const oggi = oggiRoma();
  const { data } = useQuery<{ id: string; anno: number; struttura_id: string; chiusura: string }>(
    `SELECT rc.id, rc.anno, rc.struttura_id, st.chiusura
       FROM ricettari rc JOIN stagioni st ON st.struttura_id = rc.struttura_id AND st.anno = rc.anno AND st.attivo = 1
      WHERE rc.stato = 'aperto' AND st.chiusura IS NOT NULL AND st.chiusura <= ?
        AND (rc.rimanda_chiusura_al IS NULL OR rc.rimanda_chiusura_al <= ?)
      ORDER BY rc.anno`,
    [oggi, oggi],
  );
  const nome = (id: string) => strutture.find((s) => s.id === id)?.nome ?? '';
  const visibili = data.filter((r) => strutture.some((s) => s.id === r.struttura_id));
  if (!visibili.length || !utenteId) return null;
  const chiudi = async (id: string, etichetta: string) => {
    await aggiorna('ricettari', id, utenteId, { stato: 'chiuso' });
    notifications.show({ color: 'green', message: `Ricettario ${etichetta} chiuso: ora è in sola lettura.` });
  };
  const rimanda = async (id: string) => {
    await aggiorna('ricettari', id, utenteId, { rimanda_chiusura_al: aggiungiGiorni(oggi, 30) });
    notifications.show({ message: 'Ricettario lasciato aperto: te lo richiedo tra 30 giorni.' });
  };
  return (
    <Stack gap="xs" data-aiuto="principale.chiusura-ricettario">
      {visibili.map((r) => {
        const etichetta = `${nome(r.struttura_id)} ${r.anno}`;
        return (
          <Alert key={r.id} color="orange" title={`Chiudere il ricettario ${etichetta}?`} data-testid="domanda-chiusura">
            <Stack gap="xs">
              <Text size="sm">
                La stagione è finita il {formatoData(r.chiusura)}. Chiuso, il ricettario resta in sola lettura (puoi
                riaprirlo dal Ricettario). Se serve ancora, tienilo aperto: te lo richiedo tra 30 giorni.
              </Text>
              <Group>
                <Button color="orange" onClick={() => chiudi(r.id, etichetta)}>Chiudi il ricettario</Button>
                <Button variant="default" onClick={() => rimanda(r.id)}>Tienilo aperto</Button>
              </Group>
            </Stack>
          </Alert>
        );
      })}
    </Stack>
  );
}
