import { Button, Code, Group, Paper, Stack, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useState } from 'react';

// Prompt pronto da copiare per l'assistente di intelligenza artificiale personale dell'operatore
// (richiesta del 19/10/2026): quando un file del fornitore o del gestionale alberghiero non è nel
// formato giusto, l'assistente lo trasforma; il programma poi lo legge senza intoppi. Riusabile ovunque serva.

export function PromptIA({ titolo, spiegazione, prompt, dopo, aperto = false }: {
  titolo: string;
  spiegazione: string;
  prompt: string;
  /** cosa fare con il risultato dell'assistente */
  dopo?: string;
  /** testo del prompt già visibile (es. nella finestra dedicata) */
  aperto?: boolean;
}) {
  const [mostra, setMostra] = useState(aperto);
  const copia = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      notifications.show({ color: 'green', message: 'Prompt copiato: incollalo nel tuo assistente IA insieme al file.' });
    } catch {
      setMostra(true);
      notifications.show({ color: 'orange', message: 'Copia automatica non riuscita: seleziona il testo qui sotto e copialo.' });
    }
  };
  return (
    <Paper withBorder p="sm" data-testid="prompt-ia" data-aiuto="prompt-ia">
      <Stack gap="xs">
        <Group justify="space-between" wrap="wrap">
          <Text fw={700}>🤖 {titolo}</Text>
          <Group gap="xs">
            <Button size="xs" color="violet" variant="light" onClick={copia}>Copia il prompt</Button>
            <Button size="xs" variant="subtle" onClick={() => setMostra(!mostra)}>{mostra ? 'Nascondi' : 'Leggi il prompt'}</Button>
          </Group>
        </Group>
        <Text size="sm">{spiegazione}</Text>
        {mostra && <Code block style={{ whiteSpace: 'pre-wrap' }}>{prompt}</Code>}
        {dopo && <Text size="sm">{dopo}</Text>}
        <Text size="xs" c="dimmed">Usa l'assistente solo se le regole della tua azienda permettono di condividere quel file. Controlla sempre l'anteprima prima di importare.</Text>
      </Stack>
    </Paper>
  );
}
