import '@mantine/core/styles.css';
import '@mantine/dates/styles.css';
import '@mantine/notifications/styles.css';
import './index.css';

import { MantineProvider, Modal, createTheme } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import dayjs from 'dayjs';
import 'dayjs/locale/it';
import { useMediaQuery } from '@mantine/hooks';
import { StrictMode, useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { AvvisoAggiornamento } from './components/AvvisoAggiornamento';
import { QUERY_TELEFONO } from './lib/schermo';
import { ProviderSessione } from './lib/sessione';

dayjs.locale('it');

const creaTema = (telefono: boolean) =>
  createTheme({
    primaryColor: 'teal',
    defaultRadius: 'md',
    components: {
      // Un clic fuori dalla finestra non la chiude: si perderebbe quello che si sta scrivendo o importando
      // (segnalato il 19/10/2026). Si chiude con la X, «Annulla» o il tasto Esc.
      // Sullo smartphone (03/12/2026) le finestre occupano tutto lo schermo: niente bordi sprecati né campi tagliati.
      Modal: Modal.extend({ defaultProps: { closeOnClickOutside: false, fullScreen: telefono } }),
    },
  });

function Radice() {
  const telefono = useMediaQuery(QUERY_TELEFONO, window.matchMedia(QUERY_TELEFONO).matches, { getInitialValueInEffect: false });
  const tema = useMemo(() => creaTema(telefono), [telefono]);
  return (
    <MantineProvider theme={tema} defaultColorScheme="auto">
      <Notifications position="top-center" />
      <AvvisoAggiornamento />
      <ProviderSessione>
        <App />
      </ProviderSessione>
    </MantineProvider>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Radice />
  </StrictMode>,
);
