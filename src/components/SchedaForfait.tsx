import { Alert, Badge, Button, Group, Paper, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { Link } from 'react-router';
import type { StatoForfait } from '../lib/calcoli/budget';
import { linkDocumenti } from '../lib/dati/filtriDocumenti';
import { data as fData, euro } from '../lib/formato';

// Forfait di pre-apertura (Fase 4d, decisioni del 03/12/2026): sezione del Report budget e scheda della pagina
// principale. Avviso arancione se la proiezione a fine periodo supera il forfait.

function Voce({ titolo, valore, colore, testid }: { titolo: string; valore: string; colore?: string; testid?: string }) {
  return (
    <Paper withBorder p="xs">
      <Text size="xs" c="dimmed">{titolo}</Text>
      <Text fw={700} c={colore} data-testid={testid}>{valore}</Text>
    </Paper>
  );
}

export function SchedaForfait({ f, compatta = false, link = true }: { f: StatoForfait; compatta?: boolean; link?: boolean }) {
  const periodo = `dal ${fData(f.inizio)} al ${fData(f.fine)}`;
  const titolo = f.fase === 'chiusa' ? 'Forfait di pre-apertura (chiuso)' : f.fase === 'prima' ? 'Forfait di pre-apertura (non ancora iniziato)' : 'Forfait di pre-apertura';
  const rosso = 'var(--mantine-color-red-text)';
  return (
    <Paper withBorder p="md" data-testid="scheda-forfait" data-aiuto="forfait.scheda">
      <Stack gap="xs">
        <Group justify="space-between" wrap="wrap">
          <div>
            <Title order={4}>{titolo}</Title>
            <Text size="sm" c="dimmed">
              {euro(f.importo)} {periodo}
              {f.fase === 'in_corso' ? ` · giorno ${f.giorniTrascorsi} di ${f.giorniTotali}` : ''}
            </Text>
          </div>
          <Group gap="xs">
            {f.oltre && <Badge color="orange" variant="light">oltre il forfait</Badge>}
            {compatta && <Button component={Link} to="/report" size="sm" variant="light">Apri il Report</Button>}
          </Group>
        </Group>
        <SimpleGrid cols={{ base: 2, sm: compatta ? 4 : 3, lg: compatta ? 4 : 6 }}>
          <Voce titolo="Speso" valore={euro(f.speso)} testid="forfait-speso" />
          <Voce titolo="Residuo" valore={euro(f.residuo)} colore={f.residuo.lt(0) ? rosso : undefined} testid="forfait-residuo" />
          {f.fase !== 'chiusa' && (
            <Voce
              titolo={compatta ? 'Disponibile al giorno' : `Disponibile al giorno (${f.giorniRestanti} giorni restanti)`}
              valore={f.disponibileAlGiorno ? euro(f.disponibileAlGiorno) : '—'}
              colore={f.disponibileAlGiorno?.lt(0) ? rosso : undefined}
              testid="forfait-disponibile"
            />
          )}
          {f.fase === 'in_corso' && <Voce titolo="Proiezione a fine periodo" valore={euro(f.proiezione)} colore={f.oltre ? rosso : undefined} testid="forfait-proiezione" />}
          {!compatta && f.fase === 'in_corso' && <Voce titolo="Media giornaliera finora" valore={euro(f.mediaGiornaliera)} />}
          {!compatta && <Voce titolo="Forfait" valore={euro(f.importo)} />}
        </SimpleGrid>
        {f.oltre && (
          <Alert color="orange" variant="light" p="xs" data-testid="avviso-forfait">
            {f.fase === 'chiusa'
              ? `Speso ${euro(f.speso.minus(f.importo))} oltre il forfait.`
              : `Al ritmo attuale si arriva a ${euro(f.proiezione)}: ${euro(f.proiezione.minus(f.importo))} oltre il forfait. Per restare nel forfait si possono spendere ${f.disponibileAlGiorno ? euro(f.disponibileAlGiorno) : '0,00 €'} al giorno.`}
          </Alert>
        )}
        {!f.fuoriPeriodo.eq(0) && (
          <Text size="sm" c="orange">
            {euro(f.fuoriPeriodo)} di merce sulla destinazione «Pre-apertura» hanno una data fuori dal periodo: non contano nel forfait (controlla la destinazione).
          </Text>
        )}
        {link && !compatta && (
          <Group>
            <Button component={Link} to={linkDocumenti({ dal: f.inizio, al: f.fine, dest: ['pre_apertura'] })} size="xs" variant="subtle">Vedi i documenti della pre-apertura</Button>
          </Group>
        )}
      </Stack>
    </Paper>
  );
}
