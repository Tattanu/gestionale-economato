import { Alert, Badge, Button, Checkbox, Chip, Group, Modal, NumberInput, ScrollArea, Select, SimpleGrid, Stack, Text, TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useMemo, useState } from 'react';
import type { Libro, PiattoLibro } from '../lib/calcoli/libro';
import { descriviModello, griglia, impagina } from '../lib/cartellini/impostazioni';
import { useAspettoCartellini, useModelliPerStampa } from '../lib/dati/cartellini';
import { usePreferenza } from '../lib/preferenze';
import { stampaCartelliniPdf } from '../lib/stampa/cartellini';
import { AnteprimaCartellino } from './AnteprimaCartellino';

// Fase 5d — stampa dei cartellini dal libro allergeni (decisioni del 05/12/2026): tutti i piatti del libro già
// spuntati, si tolgono quelli che non servono e si scelgono le copie. I piatti «da verificare» partono senza spunta;
// spuntarli chiede una conferma prima della stampa. Modello scelto (ricordato per utente) con lingue e segni di taglio
// ritoccabili per questa stampa.

export function StampaCartellini({ libro, titolo, onChiudi }: { libro: Libro; titolo: string; onChiudi: () => void }) {
  const modelli = useModelliPerStampa();
  const { logo, colori } = useAspettoCartellini();
  const { data: lingueDb } = useQuery<{ codice: string; nome: string }>('SELECT codice, nome FROM lingue WHERE attivo = 1 ORDER BY ordine, nome');
  const [modelloPreferito, salvaModello] = usePreferenza('Cartellini modello');
  const modello = modelli.find((m) => m.id === modelloPreferito) ?? modelli[0];

  // un piatto servito a pranzo e a cena (libro di tutto il giorno) si propone una volta sola
  const piatti = useMemo(() => {
    const visti = new Set<string>();
    return libro.piatti.filter((p) => (visti.has(p.id) ? false : (visti.add(p.id), true)));
  }, [libro]);
  const [copie, setCopie] = useState<Record<string, number>>(() =>
    Object.fromEntries(piatti.map((p) => [p.id, p.daVerificare ? 0 : 1])));
  const [ritocchi, setRitocchi] = useState<{ lingue?: string[]; segniTaglio?: boolean }>({});
  const [cerca, setCerca] = useState('');
  const [conferma, setConferma] = useState(false);
  const [lavoro, setLavoro] = useState(false);

  if (!modello) return null;
  const imp = { ...modello.impostazioni, ...ritocchi };
  const scelti = piatti.filter((p) => (copie[p.id] ?? 0) > 0);
  const totale = scelti.reduce((a, p) => a + (copie[p.id] ?? 0), 0);
  const fogli = new Set(impagina(totale, imp).map((_, n) => (imp.lati === 'fronte_retro' ? Math.floor(n / 2) : n))).size;
  const daVerificare = scelti.filter((p) => p.daVerificare).length;
  const visibili = cerca.trim()
    ? piatti.filter((p) => `${p.nome} ${Object.values(p.nomi).join(' ')}`.toLowerCase().includes(cerca.trim().toLowerCase()))
    : piatti;
  const esempio: PiattoLibro | undefined = scelti[0] ?? piatti[0];

  const spunta = (p: PiattoLibro, si: boolean) => setCopie((c) => ({ ...c, [p.id]: si ? Math.max(1, c[p.id] ?? 0) : 0 }));
  const stampa = async () => {
    setConferma(false);
    setLavoro(true);
    try {
      await stampaCartelliniPdf(scelti.map((p) => ({ piatto: p, copie: copie[p.id] ?? 0 })), imp, colori, logo, `Cartellini ${titolo}`);
    } catch (e) {
      notifications.show({ color: 'red', message: `Non è stato possibile preparare i cartellini: ${(e as Error).message}` });
    } finally {
      setLavoro(false);
    }
  };

  return (
    <Modal opened onClose={onChiudi} title={`Cartellini · ${titolo}`} size="xl">
      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="lg">
        <Stack gap="xs">
          <Select
            label="Modello" data-aiuto="libro.cartellini-modello" allowDeselect={false}
            data={modelli.map((m) => ({ value: m.id, label: m.nome }))} value={modello.id}
            onChange={(v) => {
              if (!v) return;
              salvaModello(v);
              setRitocchi({});
            }}
          />
          <Text size="xs" c="dimmed">{descriviModello(imp)}</Text>
          <Group gap="xs">
            <Chip checked disabled size="xs">Italiano</Chip>
            <Chip.Group multiple value={imp.lingue} onChange={(v) => setRitocchi((r) => ({ ...r, lingue: lingueDb.map((l) => l.codice).filter((c) => v.includes(c)) }))}>
              {lingueDb.map((l) => <Chip key={l.codice} value={l.codice} size="xs">{l.nome}</Chip>)}
            </Chip.Group>
          </Group>
          <Checkbox size="sm" label="Segni di taglio" checked={imp.segniTaglio} onChange={(e) => setRitocchi((r) => ({ ...r, segniTaglio: e.currentTarget.checked }))} />
          {esempio && <AnteprimaCartellino impostazioni={imp} colori={colori} logo={logo} piatto={esempio} larghezzaMax={360} />}
        </Stack>
        <Stack gap="xs">
          <Group justify="space-between">
            <Text size="sm" fw={500}>Piatti ({scelti.length} di {piatti.length})</Text>
            <Group gap={4}>
              <Button size="compact-xs" variant="subtle" onClick={() => setCopie(Object.fromEntries(piatti.map((p) => [p.id, Math.max(1, copie[p.id] ?? 0)])))}>Tutti</Button>
              <Button size="compact-xs" variant="subtle" onClick={() => setCopie({})}>Nessuno</Button>
            </Group>
          </Group>
          <TextInput size="xs" placeholder="Cerca un piatto" value={cerca} onChange={(e) => setCerca(e.currentTarget.value)} />
          <ScrollArea.Autosize mah={360} data-testid="cartellini-piatti">
            <Stack gap={6}>
              {visibili.map((p) => {
                const n = copie[p.id] ?? 0;
                return (
                  <Group key={p.id} justify="space-between" wrap="nowrap" gap="xs">
                    <Checkbox
                      checked={n > 0} onChange={(e) => spunta(p, e.currentTarget.checked)}
                      label={<Text size="sm" c={p.daVerificare ? 'red' : undefined}>{p.nome}{p.daVerificare && <Badge ml={6} size="xs" color="red" variant="light">da verificare</Badge>}</Text>}
                    />
                    <NumberInput
                      aria-label={`Copie di ${p.nome}`} size="xs" w={70} min={0} max={50} value={n}
                      onChange={(v) => setCopie((c) => ({ ...c, [p.id]: Math.max(0, Math.min(50, Math.floor(Number(v) || 0))) }))}
                    />
                  </Group>
                );
              })}
            </Stack>
          </ScrollArea.Autosize>
          {piatti.some((p) => p.daVerificare) && (
            <Text size="xs" c="dimmed">I piatti da verificare partono senza spunta: prima conviene confermare le schede dei prodotti.</Text>
          )}
        </Stack>
      </SimpleGrid>
      <Group justify="space-between" mt="lg">
        <Text size="sm" data-testid="cartellini-totale">
          {totale === 1 ? '1 cartellino' : `${totale} cartellini`} · {fogli === 1 ? '1 foglio' : `${fogli} fogli`} A4 ({griglia(imp).perFoglio} per foglio)
        </Text>
        <Group>
          <Button variant="default" onClick={onChiudi}>Chiudi</Button>
          <Button disabled={!totale} loading={lavoro} onClick={() => (daVerificare ? setConferma(true) : void stampa())} data-aiuto="libro.cartellini-stampa">
            Stampa i cartellini (PDF)
          </Button>
        </Group>
      </Group>
      <Modal opened={conferma} onClose={() => setConferma(false)} title="Ci sono piatti da verificare" centered>
        <Stack>
          <Alert color="red" variant="light">
            {daVerificare === 1 ? 'Hai spuntato 1 piatto' : `Hai spuntato ${daVerificare} piatti`} con allergeni da verificare: sul cartellino
            andrebbero solo gli allergeni noti finora, e al buffet il cliente non vede l’avviso.
          </Alert>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setConferma(false)}>Annulla</Button>
            <Button color="red" onClick={() => void stampa()}>Stampa lo stesso</Button>
          </Group>
        </Stack>
      </Modal>
    </Modal>
  );
}
