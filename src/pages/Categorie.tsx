import { Badge, Button, Group, Stack, Text, TextInput, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { db } from '../lib/powersync/db';
import type { Categoria } from '../lib/powersync/schema';
import { aggiorna, inserisci } from '../lib/scrittura';
import { useSessione } from '../lib/sessione';
import { TabellaDati, type Colonna } from '../components/TabellaDati';

type CategoriaRiga = Categoria & { id: string; articoli: number };

export function Categorie() {
  const { gestisceAnagrafica, utenteId } = useSessione();
  const navigate = useNavigate();
  const [nome, setNome] = useState('');
  const { data: categorie } = useQuery<CategoriaRiga>(
    `SELECT c.*, (SELECT count(*) FROM articoli a WHERE a.categoria_id = c.id) AS articoli
     FROM categorie c ORDER BY c.attivo DESC, c.nome`,
  );

  const aggiungi = async () => {
    const n = nome.trim();
    if (!n) return;
    if (await db.getOptional('SELECT id FROM categorie WHERE lower(nome) = lower(?)', [n])) {
      notifications.show({ color: 'red', message: `La categoria «${n}» esiste già.` });
      return;
    }
    await inserisci('categorie', utenteId!, { nome: n, attivo: 1 });
    setNome('');
  };

  return (
    <Stack>
      <Title order={2}>Categorie merceologiche</Title>
      <Text c="dimmed">Uguali per tutto il gruppo.</Text>
      {gestisceAnagrafica && (
        <Group wrap="wrap" align="end">
          <TextInput
            label="Nuova categoria"
            data-aiuto="categorie.nuova"
            value={nome}
            onChange={(e) => setNome(e.currentTarget.value)}
            onKeyDown={(e) => e.key === 'Enter' && void aggiungi()}
            size="md"
            style={{ flex: '1 1 240px' }}
          />
          <Button size="md" onClick={aggiungi}>
            Aggiungi
          </Button>
        </Group>
      )}
      <TabellaDati
        titolo="Categorie merceologiche"
        colonne={[
          { chiave: 'nome', titolo: 'Categoria', valore: (c) => c.nome, filtro: 'testo' },
          { chiave: 'articoli', titolo: 'Articoli', tipo: 'numero', valore: (c) => c.articoli },
          {
            chiave: 'stato', titolo: 'Stato', valore: (c) => (c.attivo ? 'attiva' : 'disattivata'),
            mostra: (c) => (
              <Group gap="xs">
                {c.attivo ? <Badge variant="light">Attiva</Badge> : <Badge color="gray">Disattivata</Badge>}
                {gestisceAnagrafica && (
                  <Button size="xs" variant="subtle" onClick={(e) => { e.stopPropagation(); void aggiorna('categorie', c.id, utenteId!, { attivo: c.attivo ? 0 : 1 }); }}>
                    {c.attivo ? 'Disattiva' : 'Riattiva'}
                  </Button>
                )}
              </Group>
            ),
          },
        ] satisfies Colonna<CategoriaRiga>[]}
        righe={categorie}
        chiave={(c) => c.id}
        onRiga={(c) => navigate(`/categorie/${c.id}`)}
        aiuto="Tocca una categoria per vedere tutti i suoi articoli."
        gruppo
        minWidth={400}
        vuoto="Nessuna categoria."
      />
    </Stack>
  );
}
