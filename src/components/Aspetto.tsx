import { Button, Menu, useMantineColorScheme } from '@mantine/core';

const SCELTE = [
  { valore: 'light', etichetta: '☀ Chiara' },
  { valore: 'dark', etichetta: '☾ Scura' },
  { valore: 'auto', etichetta: '◐ Automatica (come il dispositivo)' },
] as const;

/** Modalità chiara/scura: la scelta resta salvata su questo dispositivo. */
export function Aspetto() {
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  const attuale = SCELTE.find((s) => s.valore === colorScheme) ?? SCELTE[2];
  return (
    <Menu position="bottom-end" withinPortal>
      <Menu.Target>
        <Button variant="light" color="gray" data-aiuto="aspetto" aria-label="Aspetto">
          {attuale.etichetta.slice(0, 1)} Aspetto
        </Button>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>Aspetto su questo dispositivo</Menu.Label>
        {SCELTE.map((s) => (
          <Menu.Item key={s.valore} onClick={() => setColorScheme(s.valore)} fw={s.valore === colorScheme ? 700 : undefined}>
            {s.etichetta} {s.valore === colorScheme ? '✓' : ''}
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  );
}
