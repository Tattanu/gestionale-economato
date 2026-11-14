import { AppShell, Burger, Button, Group, NavLink, ScrollArea, Select, Stack, Text, Title } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import { NavLink as RouterLink, Outlet, useLocation, useNavigate } from 'react-router';
import { etichettaRuolo } from '../lib/dominio';
import { useSessione } from '../lib/sessione';
import { AiutoProlungato } from './AiutoProlungato';
import { Aspetto } from './Aspetto';
import { Guida } from './Guida';
import { RicercaGlobale } from './RicercaGlobale';
import { StatoSincronizzazione } from './StatoSincronizzazione';

const VOCI = [
  { percorso: '/', etichetta: 'Pagina principale' },
  { percorso: '/report', etichetta: 'Report budget' },
  { percorso: '/magazzino', etichetta: 'Magazzino' },
  { percorso: '/fatture', etichetta: 'Fatture' },
  { percorso: '/listini', etichetta: 'Listini' },
  { percorso: '/giacenze', etichetta: 'Giacenze' },
  { percorso: '/storia', etichetta: 'Storia articolo' },
  { percorso: '/presenze', etichetta: 'Presenze' },
  { percorso: '/budget', etichetta: 'Budget e stagione' },
  { percorso: '/articoli', etichetta: 'Articoli' },
  { percorso: '/categorie', etichetta: 'Categorie' },
  { percorso: '/reparti', etichetta: 'Reparti' },
  { percorso: '/strutture', etichetta: 'Strutture' },
  { percorso: '/utenti', etichetta: 'Utenti', soloGestori: true },
  { percorso: '/registro', etichetta: 'Registro modifiche', soloAmministratore: true },
  { percorso: '/respinti', etichetta: 'Operazioni respinte' },
  // 20/10/2026: manuale completo, da ogni pagina
  { percorso: '/manuale', etichetta: '📖 Manuale' },
];

export function Layout() {
  const [aperto, { toggle, close }] = useDisclosure();
  const { profilo, ruolo, strutture, struttura, scegliStruttura, esci, gestisceStruttura, gestisceAnagrafica } =
    useSessione();
  const posizione = useLocation();
  const navigate = useNavigate();
  // React Router tiene in history.state.idx la posizione nella cronologia dell'app
  const puoTornare = ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0;
  const indietro = () => (puoTornare ? navigate(-1) : navigate('/'));

  const voci = VOCI.filter(
    (v) => (!v.soloGestori || gestisceStruttura) && (!v.soloAmministratore || gestisceAnagrafica),
  );

  const uscita = async () => {
    try {
      await esci();
    } catch (e) {
      notifications.show({ color: 'red', title: 'Impossibile uscire', message: (e as Error).message, autoClose: false });
    }
  };

  return (
    <AppShell
      // la barra di ricerca (20/10/2026): su schermi stretti va su una riga sua
      header={{ height: { base: 158, sm: 112, lg: 64 } }}
      navbar={{ width: 240, breakpoint: 'sm', collapsed: { mobile: !aperto } }}
      padding="md"
    >
      <AppShell.Header px="md" py={8}>
        <Group justify="space-between" wrap="wrap" gap="xs" h="100%">
          <Group gap="sm" wrap="nowrap">
            <Burger opened={aperto} onClick={toggle} hiddenFrom="sm" size="md" aria-label="Menu" />
            {/* sugli schermi piccoli il titolo lascia posto a struttura e «Indietro» */}
            <Title order={3} style={{ whiteSpace: 'nowrap' }} visibleFrom="xs">
              Economato
            </Title>
            {strutture.length > 0 && (
              <Select
                aria-label="Struttura"
                data={strutture.map((s) => ({ value: s.id, label: `${s.codice} · ${s.nome}` }))}
                value={struttura?.id ?? null}
                onChange={(v) => v && scegliStruttura(v)}
                allowDeselect={false}
                w={{ base: 170, sm: 220 }}
                data-aiuto="struttura"
              />
            )}
            {/* nella barra in alto: resta fermo mentre la pagina scorre (richiesta del 19/10/2026) */}
            {(puoTornare || posizione.pathname !== '/') && (
              <Button variant="default" onClick={indietro} aria-label="Indietro" data-aiuto="indietro" px="sm" style={{ flexShrink: 0 }}>
                ← Indietro
              </Button>
            )}
          </Group>
          <div style={{ flex: '1 1 380px', maxWidth: 520 }}>
            <RicercaGlobale />
          </div>
          <Group gap="xs" wrap="nowrap">
            <Guida />
            <Aspetto />
            <span data-aiuto="stato-sync"><StatoSincronizzazione /></span>
          </Group>
        </Group>
      </AppShell.Header>

      <AppShell.Navbar p="sm">
        {/* le voci scorrono; utente ed «Esci» restano sempre visibili in fondo, anche su schermi bassi */}
        <AppShell.Section grow component={ScrollArea} type="auto" data-testid="menu-voci">
          <Stack gap={4}>
            {voci.map((v) => (
              <NavLink
                key={v.percorso}
                component={RouterLink}
                to={v.percorso}
                label={v.etichetta}
                data-aiuto={v.percorso === '/' ? 'menu.principale' : `menu${v.percorso.replace('/', '.')}`}
                active={v.percorso === '/' ? posizione.pathname === '/' : posizione.pathname.startsWith(v.percorso)}
                onClick={close}
                py="md"
              />
            ))}
          </Stack>
        </AppShell.Section>
        <AppShell.Section pt="sm">
          <Stack gap={4}>
            <Text size="sm" fw={600} data-aiuto="utente">
              {profilo?.nome}
            </Text>
            <Text size="sm" c="dimmed">
              {etichettaRuolo(ruolo)}
            </Text>
            <Button variant="default" onClick={uscita} data-aiuto="esci">
              Esci
            </Button>
          </Stack>
        </AppShell.Section>
      </AppShell.Navbar>

      <AppShell.Main>
        <Outlet />
        <AiutoProlungato />
      </AppShell.Main>
    </AppShell>
  );
}
