import { Button, Drawer, List, Stack, Tabs, Text, Title } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { Link, useLocation } from 'react-router';
import { GUIDA_INTERFACCIA, GUIDA_PAGINE, GUIDA_PROGRAMMA, chiavePagina, type Guida as TipoGuida } from '../lib/aiuto/testi';

function Contenuto({ guida }: { guida: TipoGuida }) {
  return (
    <Stack gap="md">
      <Text>{guida.intro}</Text>
      {guida.sezioni.map((s) => (
        <Stack key={s.titolo} gap={4}>
          <Title order={5}>{s.titolo}</Title>
          <List spacing={6} size="sm">
            {s.punti.map((p) => (
              <List.Item key={p}>{p}</List.Item>
            ))}
          </List>
        </Stack>
      ))}
    </Stack>
  );
}

/** Pulsante «? Guida» con la guida della pagina corrente, del programma e dell'interfaccia. */
export function Guida() {
  const [aperta, { open, close }] = useDisclosure();
  const pagina = GUIDA_PAGINE[chiavePagina(useLocation().pathname)];
  return (
    <>
      <Button variant="light" color="indigo" onClick={open} data-aiuto="guida" aria-label="Guida">
        ? Guida
      </Button>
      <Drawer opened={aperta} onClose={close} position="right" size="lg" title={<Title order={3}>Guida</Title>}>
        {/* la guida rapida rimanda al manuale completo */}
        <Button component={Link} to="/manuale" onClick={close} fullWidth variant="light" color="teal" mb="md" data-aiuto="manuale">
          📖 Apri il manuale completo
        </Button>
        <Tabs defaultValue="pagina">
          <Tabs.List grow mb="md">
            <Tabs.Tab value="pagina">Questa pagina</Tabs.Tab>
            <Tabs.Tab value="programma">Il programma</Tabs.Tab>
            <Tabs.Tab value="interfaccia">Come si usa</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="pagina">
            <Title order={4} mb="xs">{pagina.titolo}</Title>
            <Contenuto guida={pagina} />
          </Tabs.Panel>
          <Tabs.Panel value="programma"><Contenuto guida={GUIDA_PROGRAMMA} /></Tabs.Panel>
          <Tabs.Panel value="interfaccia"><Contenuto guida={GUIDA_INTERFACCIA} /></Tabs.Panel>
        </Tabs>
      </Drawer>
    </>
  );
}
