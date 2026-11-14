import { Alert, Anchor, Box, Button, Collapse, Grid, Group, List, Paper, ScrollArea, Stack, Table, Text, TextInput, Title } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { AGGIORNATO_IL, CAPITOLI, testoSezione, type Blocco } from '../lib/aiuto/manuale';
import { normalizza } from '../lib/ricerca/catalogo';

// Manuale completo (richiesta del 20/10/2026): capitoli numerati, indice, ricerca con le parole evidenziate,
// collegamenti diretti alle sezioni (/manuale#id, anche dalla barra di ricerca) e stampa / PDF.

/** Evidenzia le parole cercate (senza contare maiuscole e accenti) in un pezzo di testo. */
function evidenzia(testo: string, parole: string[]): ReactNode {
  if (!parole.length) return testo;
  const norm = testo.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const segni: [number, number][] = [];
  for (const p of parole) {
    let i = norm.indexOf(p);
    while (i >= 0) {
      segni.push([i, i + p.length]);
      i = norm.indexOf(p, i + p.length);
    }
  }
  if (!segni.length) return testo;
  segni.sort((a, b) => a[0] - b[0]);
  const out: ReactNode[] = [];
  let da = 0;
  for (const [a, b] of segni) {
    if (a < da) continue;
    out.push(testo.slice(da, a), <mark key={a}>{testo.slice(a, b)}</mark>);
    da = b;
  }
  out.push(testo.slice(da));
  return out;
}

/** **grassetto** e parole evidenziate. */
function Ricco({ testo, parole }: { testo: string; parole: string[] }) {
  return (
    <>
      {testo.split(/(\*\*[^*]+\*\*)/).map((pezzo, i) =>
        pezzo.startsWith('**') && pezzo.endsWith('**')
          ? <b key={i}>{evidenzia(pezzo.slice(2, -2), parole)}</b>
          : <Fragment key={i}>{evidenzia(pezzo, parole)}</Fragment>,
      )}
    </>
  );
}

function VistaBlocco({ b, parole }: { b: Blocco; parole: string[] }) {
  switch (b.tipo) {
    case 'p':
      return <Text><Ricco testo={b.testo} parole={parole} /></Text>;
    case 'elenco':
      return <List spacing={6}>{b.voci.map((v) => <List.Item key={v}><Ricco testo={v} parole={parole} /></List.Item>)}</List>;
    case 'passi':
      return <List type="ordered" spacing={6}>{b.voci.map((v) => <List.Item key={v}><Ricco testo={v} parole={parole} /></List.Item>)}</List>;
    case 'nota':
      return <Alert color="green" variant="light" title="Consiglio"><Ricco testo={b.testo} parole={parole} /></Alert>;
    case 'attenzione':
      return <Alert color="orange" variant="light" title="Attenzione"><Ricco testo={b.testo} parole={parole} /></Alert>;
    case 'esempio':
      return <Alert color="blue" variant="light" title={<>Esempio · <Ricco testo={b.titolo} parole={parole} /></>}><Ricco testo={b.testo} parole={parole} /></Alert>;
    case 'tabella':
      return (
        // tabella di testo del manuale (non dati): impaginazione semplice, anche in stampa
        <Table.ScrollContainer minWidth={420}>
          <Table withTableBorder withColumnBorders striped verticalSpacing="xs">
            <Table.Thead><Table.Tr>{b.intestazioni.map((h) => <Table.Th key={h}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
            <Table.Tbody>
              {b.righe.map((r) => (
                <Table.Tr key={r.join('|')}>{r.map((c, i) => <Table.Td key={i}><Ricco testo={c} parole={parole} /></Table.Td>)}</Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      );
  }
}

function Indice({ onScelta }: { onScelta?: () => void }) {
  return (
    <Stack gap={2}>
      {CAPITOLI.map((c, i) => (
        <Box key={c.id}>
          <Anchor href={`#${c.id}`} fw={600} size="sm" onClick={onScelta}>{i + 1}. {c.titolo}</Anchor>
          <Stack gap={0} pl="sm">
            {c.sezioni.map((s, j) => (
              <Anchor key={s.id} href={`#${s.id}`} size="xs" c="dimmed" onClick={onScelta}>{i + 1}.{j + 1} {s.titolo}</Anchor>
            ))}
          </Stack>
        </Box>
      ))}
    </Stack>
  );
}

export function Manuale() {
  const [cerca, setCerca] = useState('');
  const [indiceAperto, { toggle: apriIndice, close: chiudiIndice }] = useDisclosure(false);
  const { hash } = useLocation();
  const parole = normalizza(cerca).split(' ').filter(Boolean);
  const visibili = useMemo(() => {
    if (!parole.length) return null;
    const ok = new Set<string>();
    for (const c of CAPITOLI) for (const s of c.sezioni) {
      const t = normalizza(testoSezione(c, s));
      if (parole.every((p) => t.includes(p))) ok.add(s.id);
    }
    return ok;
  }, [parole.join(' ')]); // eslint-disable-line react-hooks/exhaustive-deps

  // arrivando con #sezione (dall'indice o dalla barra di ricerca) si va lì
  useEffect(() => {
    if (!hash) return;
    const el = document.getElementById(decodeURIComponent(hash.slice(1)));
    if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }, [hash]);

  const trovate = visibili?.size ?? 0;
  return (
    <Stack maw={1200} className="manuale">
      {/* in stampa restano solo i capitoli */}
      <style>{`@media print {
        .mantine-AppShell-header, .mantine-AppShell-navbar, .solo-video { display: none !important; }
        .mantine-AppShell-main { padding: 0 !important; }
        .manuale mark { background: none; }
      } .manuale [id] { scroll-margin-top: 175px; }`}</style>
      <Group justify="space-between" wrap="wrap" align="flex-end">
        <div>
          <Title order={1}>Manuale del gestionale di economato</Title>
          <Text c="dimmed">Guida completa: come funziona, la logica che c'è dietro e come si usa. Aggiornata il {AGGIORNATO_IL}.</Text>
        </div>
        <Button variant="default" onClick={() => window.print()} className="solo-video" data-aiuto="manuale.stampa">🖨 Stampa / PDF</Button>
      </Group>
      <TextInput
        className="solo-video"
        size="md"
        placeholder="Cerca nel manuale (es. DDT, nota di credito, costo pasto, FIFO)…"
        aria-label="Cerca nel manuale"
        value={cerca}
        onChange={(e) => setCerca(e.currentTarget.value)}
        rightSection={cerca ? <Button size="compact-xs" variant="subtle" onClick={() => setCerca('')}>✕</Button> : null}
        data-aiuto="manuale.cerca"
      />
      {visibili && (
        <Text size="sm" c={trovate ? undefined : 'orange'} className="solo-video" data-testid="manuale-trovate">
          {trovate ? `${trovate} ${trovate === 1 ? 'sezione contiene' : 'sezioni contengono'} «${cerca.trim()}».` : `Nessuna sezione contiene «${cerca.trim()}»: prova con un'altra parola.`}
        </Text>
      )}
      <Box hiddenFrom="md" className="solo-video">
        <Button variant="light" fullWidth onClick={apriIndice}>{indiceAperto ? 'Chiudi l\'indice' : '☰ Indice'}</Button>
        <Collapse expanded={indiceAperto}><Paper withBorder p="sm" mt="xs"><Indice onScelta={chiudiIndice} /></Paper></Collapse>
      </Box>
      <Grid gap="xl">
        <Grid.Col span={{ base: 12, md: 3 }} visibleFrom="md" className="solo-video">
          <Paper withBorder p="sm" style={{ position: 'sticky', top: 80 }}>
            <Text fw={700} mb="xs">Indice</Text>
            <ScrollArea.Autosize mah="calc(100vh - 140px)"><Indice /></ScrollArea.Autosize>
          </Paper>
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 9 }}>
          <Stack gap="xl">
            {CAPITOLI.map((c, i) => {
              const sezioni = c.sezioni.filter((s) => !visibili || visibili.has(s.id));
              if (!sezioni.length) return null;
              return (
                <Stack key={c.id} gap="md" id={c.id} data-testid={`capitolo-${c.id}`}>
                  <div>
                    <Title order={2}>{i + 1}. {c.titolo}</Title>
                    {c.perChi && <Text size="sm" c="dimmed">Per: {c.perChi}</Text>}
                    <Text mt={4}>{c.intro}</Text>
                  </div>
                  {sezioni.map((s) => (
                    <Stack key={s.id} gap="sm" id={s.id}>
                      <Title order={3}>{i + 1}.{c.sezioni.indexOf(s) + 1} <Ricco testo={s.titolo} parole={parole} /></Title>
                      {s.blocchi.map((b, k) => <VistaBlocco key={k} b={b} parole={parole} />)}
                    </Stack>
                  ))}
                </Stack>
              );
            })}
          </Stack>
        </Grid.Col>
      </Grid>
    </Stack>
  );
}
