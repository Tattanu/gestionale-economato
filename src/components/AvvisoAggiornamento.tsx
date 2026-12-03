import { Button, Group, Paper, Stack, Text } from '@mantine/core';
import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

// Avviso «aggiornamento disponibile» (richiesta dell'utente del 03/12/2026): prima la versione nuova arrivava solo
// chiudendo e riaprendo l'app (anche due volte). Ora il programma controlla da solo all'apertura, ogni 30 minuti e
// quando si torna sull'app; se c'è una versione nuova lo dice e si aggiorna con un tocco. Mai da solo: un
// aggiornamento improvviso farebbe perdere un documento che si sta scrivendo e non è ancora salvato.

const OGNI = 30 * 60 * 1000;

export function AvvisoAggiornamento() {
  const [rimandato, setRimandato] = useState(false);
  const {
    needRefresh: [nuova],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registrazione) {
      if (!registrazione) return;
      const controlla = () => {
        // senza rete il controllo fallirebbe: si riprova al giro dopo
        if (navigator.onLine) registrazione.update().catch(() => undefined);
      };
      setInterval(controlla, OGNI);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') controlla();
      });
    },
  });

  // «Più tardi» vale fino al prossimo controllo che trova di nuovo la versione nuova (al massimo 30 minuti)
  useEffect(() => {
    if (!rimandato) return;
    const t = setTimeout(() => setRimandato(false), OGNI);
    return () => clearTimeout(t);
  }, [rimandato]);

  if (!nuova || rimandato) return null;
  return (
    <Paper
      withBorder
      shadow="lg"
      p="sm"
      role="alert"
      data-aiuto="aggiornamento"
      data-testid="avviso-aggiornamento"
      style={{ position: 'fixed', left: 8, right: 8, bottom: 8, zIndex: 1000, maxWidth: 520, margin: '0 auto' }}
    >
      <Stack gap={6}>
        <Text fw={600}>È disponibile una versione nuova del programma</Text>
        <Text size="sm" c="dimmed">Salva prima il lavoro in corso: l'app si ricarica in pochi secondi. I dati già salvati restano.</Text>
        <Group gap="xs" justify="flex-end">
          <Button variant="default" onClick={() => setRimandato(true)}>Più tardi</Button>
          <Button onClick={() => updateServiceWorker(true)}>Aggiorna ora</Button>
        </Group>
      </Stack>
    </Paper>
  );
}
