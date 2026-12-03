import { Badge, Group, Stack, Text, Title } from '@mantine/core';
import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { TabellaDati, type Colonna } from '../components/TabellaDati';
import { creaFirme, raggruppaComune, type VoceComune } from '../lib/calcoli/comune';
import { allergeniPiatto, type AllergeniPiatto } from '../lib/calcoli/ricette';
import { useDatiComune } from '../lib/dati/ricette';
import { useSessione } from '../lib/sessione';
import { AllergeniPiattoBadge, testoAllergeniPiatto } from './Ricette';

// Fase 5b-2 — ricettario comune (decisioni del 03/12/2026): tutte le ricette di tutte le strutture e di tutti gli
// anni, una voce per ogni ricetta diversa. Allergeni calcolati con le marche della struttura della ricetta più vecchia.
// Si importa dal Ricettario della propria struttura («Importa ricette»).

type Riga = VoceComune & { a: AllergeniPiatto };

export function RicettarioComune() {
  const { vedeComune } = useSessione();
  const navigate = useNavigate();
  const dati = useDatiComune();
  const righe = useMemo<Riga[]>(() => {
    const voci = raggruppaComune(dati.ricette, creaFirme(dati.ricette, dati.righe));
    return voci.map((v) => ({ ...v, a: allergeniPiatto(v.rappresentante.id, dati.datiDi(v.rappresentante.struttura_id)) }));
  }, [dati]);

  if (!vedeComune) return <Text>Il ricettario comune lo vedono economi, chef, controllori, direzione e il ricevimento con il permesso di scrivere le ricette.</Text>;

  return (
    <Stack>
      <Title order={2}>Ricettario comune</Title>
      <Text c="dimmed">
        Le ricette di tutte le strutture e di tutti gli anni. Una ricetta importata e non cambiata compare una volta
        sola, con i ricettari in cui è usata; se è stata cambiata compare con struttura e anno. Per prenderne una:
        Ricettario → «Importa ricette».
      </Text>
      <TabellaDati
        id="ricettario-comune"
        titolo="Ricettario comune"
        colonne={[
          {
            chiave: 'nome', titolo: 'Piatto', valore: (r) => r.nome, filtro: 'testo', sempre: true,
            mostra: (r) => <Group gap={6}><Text size="sm">{r.nome}</Text>{r.cambiata && <Badge size="xs" color="orange" variant="light">versione cambiata</Badge>}</Group>,
          },
          { chiave: 'categoria', titolo: 'Categoria', valore: (r) => r.rappresentante.categoria ?? '', filtro: 'testo' },
          { chiave: 'usata', titolo: 'Usata in', valore: (r) => r.usataIn.join(', '), filtro: 'testo' },
          { chiave: 'allergeni', titolo: 'Allergeni', valore: (r) => testoAllergeniPiatto(r.a), mostra: (r) => <AllergeniPiattoBadge a={r.a} />, filtro: 'testo', sempre: true },
        ] satisfies Colonna<Riga>[]}
        righe={righe}
        chiave={(r) => r.chiave}
        onRiga={(r) => navigate(`/ricette/${r.rappresentante.id}`)}
        minWidth={620}
        vuoto={dati.pronto ? 'Nessuna ricetta in nessun ricettario.' : 'Caricamento…'}
      />
    </Stack>
  );
}
