import { Button, Group, Paper, SimpleGrid, Stack, Text, Title, UnstyledButton } from '@mantine/core';
import { Link, Navigate, useParams } from 'react-router';
import { Stella, useAree } from '../components/Navigazione';
import { AIUTI } from '../lib/aiuto/testi';
import { diArea, diPagina, useSegnalazioni } from '../lib/dati/segnalazioni';
import { PallinoDi, RigaSegnalazione } from '../components/Pallino';

// Pagina d'area (menu in aree, scelta dell'utente del 06/12/2026): in alto i tasti delle azioni dell'area (colore principale =
// creare), sotto le pagine da consultare, con la stellina dei preferiti. Ogni ruolo vede solo ciò che può fare.

export function PaginaArea() {
  const { id } = useParams();
  const aree = useAree();
  const area = aree.find((a) => a.id === id);
  const { segnalazioni } = useSegnalazioni();
  if (!area) return <Navigate to="/" replace />;
  // solo le segnalazioni delle pagine che il ruolo vede in quest'area
  const daFare = diArea(segnalazioni, area);

  return (
    <Stack gap="lg" data-aiuto="pagina-area">
      <Stack gap={0}>
        <Title order={2}>{area.icona} {area.titolo}</Title>
        <Text c="dimmed">{area.domanda}</Text>
      </Stack>

      {/* segnalazioni dell'area (06/12/2026): con il dettaglio e il tasto che porta dove si risolve */}
      {daFare.length > 0 && (
        <Stack gap="xs" data-testid="da-fare-area" data-aiuto="area.da-fare">
          <Title order={4}>Da fare</Title>
          {daFare.map((s) => <RigaSegnalazione key={s.chiave} s={s} dettaglio />)}
        </Stack>
      )}

      {area.azioni.length > 0 && (
        <Stack gap="xs">
          <Title order={4}>Cosa vuoi fare</Title>
          <SimpleGrid cols={{ base: 1, xs: 2, lg: 3 }} spacing="sm" data-testid="azioni-area">
            {area.azioni.map((f) => (
              <Button
                key={f.chiave}
                component={Link}
                to={f.link}
                h="auto"
                py="sm"
                justify="flex-start"
                styles={{ label: { whiteSpace: 'normal', width: '100%' }, inner: { width: '100%' } }}
              >
                <Stack gap={2} align="flex-start" style={{ textAlign: 'left' }}>
                  <Text fw={700} c="white">{f.titolo}</Text>
                  <Text fz="xs" c="white" opacity={0.9}>{f.descrizione}</Text>
                </Stack>
              </Button>
            ))}
          </SimpleGrid>
        </Stack>
      )}

      {area.pagine.length > 0 && (
        <Stack gap="xs">
          <Title order={4}>Da consultare</Title>
          <SimpleGrid cols={{ base: 1, xs: 2, lg: 3 }} spacing="sm" data-testid="pagine-area">
            {area.pagine.map((p) => (
              <Paper key={p.link} withBorder p={0}>
                <Group wrap="nowrap" gap={0} align="stretch">
                  <UnstyledButton component={Link} to={p.link} p="sm" style={{ flex: 1 }} data-aiuto={AIUTI[`menu.${p.link.slice(1)}`] ? `menu.${p.link.slice(1)}` : undefined}>
                    <Group gap="xs" wrap="nowrap" justify="space-between">
                      <Text fw={600}>{p.etichetta}</Text>
                      <PallinoDi s={diPagina(segnalazioni, p.link)} />
                    </Group>
                    <Text fz="sm" c="dimmed">{p.descrizione}</Text>
                  </UnstyledButton>
                  <Group pr="xs"><Stella link={p.link} etichetta={p.etichetta} /></Group>
                </Group>
              </Paper>
            ))}
          </SimpleGrid>
        </Stack>
      )}
    </Stack>
  );
}
