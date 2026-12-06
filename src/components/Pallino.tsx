import { Button, Group, Paper, Stack, Text } from '@mantine/core';
import { Link } from 'react-router';
import { riassumi, type Livello, type Segnalazione } from '../lib/dati/segnalazioni';

// Pallini e righe delle segnalazioni (scelte dell'utente del 06/12/2026): numero dentro un cerchietto, rosso solo per le
// cose molto importanti, poi arancio e giallo. Vedi lib/dati/segnalazioni.tsx.

const COLORE: Record<Livello, { sfondo: string; testo: string }> = {
  rosso: { sfondo: 'var(--mantine-color-red-filled)', testo: 'white' },
  arancio: { sfondo: 'var(--mantine-color-orange-filled)', testo: 'white' },
  giallo: { sfondo: 'var(--mantine-color-yellow-filled)', testo: 'var(--mantine-color-dark-9)' },
};

const NOME: Record<Livello, string> = { rosso: 'molto importante', arancio: 'da fare', giallo: 'da tenere d\'occhio' };

export function Pallino({ n, livello, piccolo = false }: { n: number; livello: Livello; piccolo?: boolean }) {
  const c = COLORE[livello];
  const lato = piccolo ? 16 : 20;
  return (
    <span
      className="pallino"
      data-livello={livello}
      data-testid="pallino"
      aria-label={`${n} ${NOME[livello]}`}
      style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        minWidth: lato, height: lato, padding: '0 5px', borderRadius: lato / 2,
        background: c.sfondo, color: c.testo, fontSize: piccolo ? 10 : 12, fontWeight: 700, lineHeight: 1,
      }}
    >
      {n > 99 ? '99+' : n}
    </span>
  );
}

/** Pallino riassuntivo di un gruppo di segnalazioni (niente se il gruppo è vuoto). */
export function PallinoDi({ s, piccolo }: { s: Segnalazione[]; piccolo?: boolean }) {
  const r = riassumi(s);
  return r ? <Pallino n={r.n} livello={r.livello} piccolo={piccolo} /> : null;
}

/**
 * Una segnalazione: pallino, titolo (in «Oggi» solo quello, generico) o anche il dettaglio (nella pagina d'area), tasto
 * che porta dove si risolve.
 */
export function RigaSegnalazione({ s, dettaglio = false }: { s: Segnalazione; dettaglio?: boolean }) {
  const colore = s.livello === 'rosso' ? 'red' : s.livello === 'arancio' ? 'orange' : 'yellow';
  return (
    <Paper withBorder p="xs" data-testid={`avviso-${s.chiave}`} data-livello={s.livello}
      style={{ borderLeft: `4px solid ${COLORE[s.livello].sfondo}` }}>
      <Group justify="space-between" wrap="nowrap" gap="xs">
        <Group gap="xs" wrap="nowrap" style={{ minWidth: 0 }}>
          <Pallino n={s.n} livello={s.livello} />
          <Stack gap={0} style={{ minWidth: 0 }}>
            <Text fz="sm" fw={600}>{s.titolo}</Text>
            {dettaglio && <Text fz="sm" c="dimmed">{s.dettaglio}</Text>}
          </Stack>
        </Group>
        <Button component={Link} to={s.link} size="compact-sm" variant="light" color={colore} style={{ flexShrink: 0 }}>{s.azione}</Button>
      </Group>
    </Paper>
  );
}
