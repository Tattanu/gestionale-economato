import { ActionIcon, AppShell, Burger, Button, Group, Modal, NavLink, ScrollArea, Select, Stack, Text, Title } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import { useEffect } from 'react';
import { NavLink as RouterLink, Outlet, useLocation, useNavigate } from 'react-router';
import { etichettaRuolo } from '../lib/dominio';
import { vedePagina } from '../lib/menu';
import { useScriveSulTelefono, useTelefono } from '../lib/schermo';
import { useSessione } from '../lib/sessione';
import { AiutoProlungato } from './AiutoProlungato';
import { Aspetto } from './Aspetto';
import { Guida } from './Guida';
import { RicercaGlobale } from './RicercaGlobale';
import { StatoSincronizzazione } from './StatoSincronizzazione';
import { BarraAree, PreferitiERecenti, SceltaModo, TastoNuovo, VociAree } from './Navigazione';
import { useModoNavigazione, useRecenti } from '../lib/navigazione';

// Regola «semplificare» (03/12/2026): ogni ruolo vede solo le voci del suo lavoro; chi vede cosa è in lib/menu.ts.
const VOCI: { percorso: string; etichetta: string }[] = [
  { percorso: '/', etichetta: 'Pagina principale' },
  { percorso: '/report', etichetta: 'Report budget' },
  { percorso: '/consumo-reparti', etichetta: 'Consumo dei reparti' },
  { percorso: '/magazzino', etichetta: 'Magazzino' },
  { percorso: '/fatture', etichetta: 'Fatture' },
  { percorso: '/listini', etichetta: 'Listini' },
  { percorso: '/giacenze', etichetta: 'Giacenze' },
  { percorso: '/storia', etichetta: 'Storia articolo' },
  { percorso: '/presenze', etichetta: 'Presenze' },
  { percorso: '/budget', etichetta: 'Budget e stagione' },
  { percorso: '/articoli', etichetta: 'Articoli' },
  { percorso: '/ricette', etichetta: 'Ricettario' },
  { percorso: '/libro-allergeni', etichetta: 'Libro allergeni' },
  { percorso: '/cartellini', etichetta: 'Modelli dei cartellini' },
  { percorso: '/ingredienti', etichetta: 'Ingredienti' },
  { percorso: '/allergeni', etichetta: 'Allergeni dei prodotti' },
  { percorso: '/categorie', etichetta: 'Categorie' },
  { percorso: '/reparti', etichetta: 'Reparti' },
  { percorso: '/strutture', etichetta: 'Strutture' },
  { percorso: '/utenti', etichetta: 'Utenti' },
  { percorso: '/registro', etichetta: 'Registro modifiche' },
  { percorso: '/respinti', etichetta: 'Operazioni respinte' },
  // 20/10/2026: manuale completo, da ogni pagina
  { percorso: '/manuale', etichetta: '📖 Manuale' },
];

export function Layout() {
  const [aperto, { toggle, close }] = useDisclosure();
  const { profilo, ruolo, strutture, struttura, scegliStruttura, esci } = useSessione();
  const posizione = useLocation();
  const navigate = useNavigate();
  // React Router tiene in history.state.idx la posizione nella cronologia dell'app
  const puoTornare = ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0;
  const indietro = () => (puoTornare ? navigate(-1) : navigate('/'));

  // smartphone (03/12/2026): barra in alto su una riga, ricerca dietro 🔍, Guida e Aspetto nel menu;
  // mentre si scrive in un campo (tastiera a schermo aperta) la barra in alto si nasconde
  const telefono = useTelefono();
  const scrive = useScriveSulTelefono();
  const [cerca, { open: apriCerca, close: chiudiCerca }] = useDisclosure();
  // scelto un risultato della ricerca si cambia pagina: la finestra si chiude da sola
  useEffect(() => {
    chiudiCerca();
  }, [posizione.pathname, posizione.search, chiudiCerca]);

  const voci = VOCI.filter((v) => vedePagina(ruolo, v.percorso));
  // prototipo del menu in aree (05/12/2026): «classico» = menu di prima; A e B = aree (vedi lib/navigazione.ts)
  const [modo] = useModoNavigazione();
  const recenti = useRecenti(posizione.pathname);
  const aree = modo !== 'classico';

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
      header={{ height: telefono ? 52 : { base: 158, sm: 112, lg: 64 }, collapsed: scrive }}
      navbar={{ width: aree ? 270 : 240, breakpoint: 'sm', collapsed: { mobile: !aperto } }}
      footer={{ height: 58, collapsed: !aree || !telefono || scrive }}
      padding={telefono ? 'xs' : 'md'}
    >
      <AppShell.Header px={telefono ? 'xs' : 'md'} py={telefono ? 6 : 8}>
        {telefono ? (
          <Group justify="space-between" wrap="nowrap" gap={6} h="100%">
            <Group gap={6} wrap="nowrap" style={{ minWidth: 0, flex: 1 }}>
              <Burger opened={aperto} onClick={toggle} size="sm" aria-label="Menu" />
              {strutture.length > 0 && (
                <Select
                  aria-label="Struttura"
                  data={strutture.map((s) => ({ value: s.id, label: s.codice ?? s.nome ?? '' }))}
                  value={struttura?.id ?? null}
                  onChange={(v) => v && scegliStruttura(v)}
                  allowDeselect={false}
                  size="sm"
                  style={{ flex: '0 1 110px', minWidth: 72 }}
                  comboboxProps={{ width: 260 }}
                  renderOption={({ option }) => {
                    const s = strutture.find((x) => x.id === option.value);
                    return `${option.label}${s ? ' · ' + s.nome : ''}`;
                  }}
                  data-aiuto="struttura"
                />
              )}
              {(puoTornare || posizione.pathname !== '/') && (
                <ActionIcon variant="default" size="lg" onClick={indietro} aria-label="Indietro" data-aiuto="indietro">
                  ←
                </ActionIcon>
              )}
              <ActionIcon variant="default" size="lg" onClick={apriCerca} aria-label="Cerca nel programma" data-aiuto="ricerca">
                🔍
              </ActionIcon>
              {aree && <TastoNuovo compatto />}
            </Group>
            <span data-aiuto="stato-sync" style={{ flexShrink: 0 }}><StatoSincronizzazione /></span>
          </Group>
        ) : (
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
            {aree && <TastoNuovo />}
            <Guida />
            <Aspetto />
            <span data-aiuto="stato-sync"><StatoSincronizzazione /></span>
          </Group>
        </Group>
        )}
      </AppShell.Header>
      {telefono && (
        <Modal opened={cerca} onClose={chiudiCerca} title="Cerca nel programma" fullScreen closeOnClickOutside>
          <RicercaGlobale autoFocus />
        </Modal>
      )}

      <AppShell.Navbar p="sm">
        {/* le voci scorrono; utente ed «Esci» restano sempre visibili in fondo, anche su schermi bassi */}
        <AppShell.Section grow component={ScrollArea} type="auto" data-testid="menu-voci">
          {aree ? (
            <Stack gap={2}>
              <PreferitiERecenti recenti={recenti} telefono={telefono} onClick={close} />
              <VociAree modo={modo as 'A' | 'B'} telefono={telefono} onClick={close} />
            </Stack>
          ) : (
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
                py={telefono ? 6 : 'md'}
              />
            ))}
          </Stack>
          )}
        </AppShell.Section>
        <AppShell.Section pt="sm">
          <Stack gap={4}>
            <SceltaModo />
            <Text size="sm" fw={600} data-aiuto="utente">
              {profilo?.nome}
            </Text>
            <Text size="sm" c="dimmed">
              {etichettaRuolo(ruolo)}
            </Text>
            {telefono && (
              <Group gap="xs" grow>
                <Guida />
                <Aspetto />
              </Group>
            )}
            <Button variant="default" onClick={uscita} data-aiuto="esci">
              Esci
            </Button>
          </Stack>
        </AppShell.Section>
      </AppShell.Navbar>

      {aree && telefono && (
        <AppShell.Footer>
          <BarraAree modo={modo as 'A' | 'B'} />
        </AppShell.Footer>
      )}

      <AppShell.Main>
        <Outlet />
        <AiutoProlungato />
      </AppShell.Main>
    </AppShell>
  );
}
