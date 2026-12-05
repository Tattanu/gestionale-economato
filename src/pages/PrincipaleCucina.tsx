import { Badge, Button, Group, Paper, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { useQuery } from '@powersync/react';
import { Link } from 'react-router';
import { RiquadroAvvisiAllergeni } from '../components/AvvisiRicette';
import { etichettaRuolo } from '../lib/dominio';
import { useSessione } from '../lib/sessione';

// Fase 5a — pagina principale di chef e ricevimento: poche cose, solo quelle che possono fare (regola «semplificare»,
// 03/12/2026). Niente costi, fatture, magazzino.

/** Saluto secondo l'ora di Roma, come nella pagina principale di gestione. */
function saluto(): string {
  const ora = Number(new Intl.DateTimeFormat('it-IT', { hour: 'numeric', hour12: false, timeZone: 'Europe/Rome' }).format(new Date()));
  return ora < 13 ? 'Buongiorno' : ora < 18 ? 'Buon pomeriggio' : 'Buonasera';
}

export function PrincipaleCucina() {
  const { profilo, ruolo, struttura, scriveRicette } = useSessione();
  const { data: daVerificare } = useQuery<{ n: number }>(
    'SELECT count(*) AS n FROM articoli WHERE attivo = 1 AND materiale_consumo = 0 AND allergeni_verificati_il IS NULL',
  );
  const { data: ingredienti } = useQuery<{ n: number }>('SELECT count(*) AS n FROM ingredienti WHERE attivo = 1');
  // Fase 5b: ricettario della stagione della struttura
  const { data: ricettari } = useQuery<{ anno: number; n: number }>(
    'SELECT rc.anno, (SELECT count(*) FROM ricette r WHERE r.ricettario_id = rc.id AND r.attivo = 1) AS n FROM ricettari rc WHERE rc.struttura_id = ? ORDER BY rc.anno DESC LIMIT 1',
    [struttura?.id ?? ''],
  );
  const { data: respinti } = useQuery<{ n: number }>('SELECT count(*) AS n FROM invii_respinti WHERE visto = 0');
  const nRespinti = respinti[0]?.n ?? 0;

  return (
    <Stack>
      <div>
        <Title order={2}>{saluto()}{profilo?.nome ? `, ${profilo.nome}` : ''}</Title>
        <Text c="dimmed">{etichettaRuolo(ruolo)}{struttura ? ` · ${struttura.nome}` : ''}</Text>
      </div>
      {nRespinti > 0 && (
        <Paper withBorder p="md">
          <Group justify="space-between">
            <Text c="red">{nRespinti} operazioni non accettate dal server</Text>
            <Button component={Link} to="/respinti" color="red" variant="light" size="md">Vedi</Button>
          </Group>
        </Paper>
      )}
      <RiquadroAvvisiAllergeni />
      <Paper withBorder p="md" data-aiuto="principale.ricettario">
        <Stack gap="xs">
          <Title order={4}>Ricettario</Title>
          <Text size="sm">{ricettari[0] ? `${struttura?.nome ?? ''} ${ricettari[0].anno}: ${ricettari[0].n} ricette` : 'Nessun ricettario aperto per questa struttura.'}</Text>
          <Group>
            <Button component={Link} to="/ricette" size="lg">Apri il ricettario</Button>
            <Button component={Link} to="/libro-allergeni" size="lg" variant="light" data-aiuto="principale.libro">Libro allergeni</Button>
          </Group>
        </Stack>
      </Paper>
      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        <Paper withBorder p="md" data-aiuto="principale.ingredienti">
          <Stack gap="xs">
            <Title order={4}>Ingredienti</Title>
            <Text size="sm" c="dimmed">Gruppi di prodotti equivalenti (es. «Panna da cucina»), con i loro allergeni.</Text>
            <Text size="sm">{ingredienti[0]?.n ?? 0} ingredienti</Text>
            <Button component={Link} to="/ingredienti" size="lg">Apri gli ingredienti</Button>
          </Stack>
        </Paper>
        <Paper withBorder p="md" data-aiuto="principale.allergeni">
          <Stack gap="xs">
            <Title order={4}>Allergeni dei prodotti</Title>
            <Text size="sm" c="dimmed">Allergeni di ogni prodotto, dalla scheda tecnica.</Text>
            {(daVerificare[0]?.n ?? 0) > 0
              ? <Badge color="orange" variant="light" size="lg">{daVerificare[0].n} prodotti da verificare (li verifica l’economo)</Badge>
              : <Badge color="green" variant="light" size="lg">Tutti verificati</Badge>}
            <Button component={Link} to="/allergeni" size="lg" variant="light">Apri gli allergeni</Button>
          </Stack>
        </Paper>
      </SimpleGrid>
      {!scriveRicette && (
        <Paper withBorder p="md">
          <Text>Ricettario, ingredienti e allergeni sono in sola lettura (l'economo può darti il permesso di scrivere le ricette). Libro allergeni, piatti del giorno e cartellini del buffet li prepari e stampi tu, dal Libro allergeni.</Text>
        </Paper>
      )}
    </Stack>
  );
}
