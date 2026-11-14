import '@mantine/core/styles.css';
import '@mantine/dates/styles.css';
import '@mantine/notifications/styles.css';
import './index.css';

import { MantineProvider, Modal, createTheme } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import dayjs from 'dayjs';
import 'dayjs/locale/it';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ProviderSessione } from './lib/sessione';

dayjs.locale('it');

const tema = createTheme({
  primaryColor: 'teal',
  defaultRadius: 'md',
  components: {
    // Un clic fuori dalla finestra non la chiude: si perderebbe quello che si sta scrivendo o importando
    // (segnalato il 19/10/2026). Si chiude con la X, «Annulla» o il tasto Esc.
    Modal: Modal.extend({ defaultProps: { closeOnClickOutside: false } }),
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MantineProvider theme={tema} defaultColorScheme="auto">
      <Notifications position="top-center" />
      <ProviderSessione>
        <App />
      </ProviderSessione>
    </MantineProvider>
  </StrictMode>,
);
