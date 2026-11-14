import { Alert, Button, Center, Paper, PasswordInput, Stack, Text, TextInput, Title } from '@mantine/core';
import { useState, type FormEvent } from 'react';
import { useSessione } from '../lib/sessione';

export function Accesso() {
  const { accedi } = useSessione();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errore, setErrore] = useState<string | null>(null);
  const [attesa, setAttesa] = useState(false);

  const invia = async (e: FormEvent) => {
    e.preventDefault();
    setErrore(null);
    setAttesa(true);
    try {
      await accedi(email.trim(), password);
      // dopo l'accesso il programma si apre sempre sulla pagina principale (decisione del 15/10/2026)
      window.history.replaceState(null, '', '/');
    } catch (err) {
      const msg = (err as Error).message;
      setErrore(
        !navigator.onLine
          ? 'Per il primo accesso serve la connessione internet.'
          : msg.includes('Invalid login')
            ? 'Email o password non corretti.'
            : msg,
      );
    } finally {
      setAttesa(false);
    }
  };

  return (
    <Center mih="100vh" p="md">
      <Paper withBorder shadow="sm" p="xl" w="100%" maw={420}>
        <form onSubmit={invia}>
          <Stack>
            <Title order={2}>Economato</Title>
            <Text c="dimmed">Accedi con il tuo utente personale.</Text>
            <TextInput
              label="Email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.currentTarget.value)}
              required
              size="md"
            />
            <PasswordInput
              label="Password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.currentTarget.value)}
              required
              size="md"
            />
            {errore && <Alert color="red">{errore}</Alert>}
            <Button type="submit" size="md" loading={attesa}>
              Accedi
            </Button>
          </Stack>
        </form>
      </Paper>
    </Center>
  );
}
