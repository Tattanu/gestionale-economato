import { Button, Modal, Stack, Text } from '@mantine/core';
import { useQuery } from '@powersync/react';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { SchedaArticolo, type ArticoloScheda } from './SchedaArticolo';

// Toccando un articolo (Articoli, Categorie, Giacenze, Listini…) si sceglie cosa aprire (richiesta del
// 19/10/2026): la storia dei movimenti oppure la scheda con i dati che lo definiscono, da correggere al volo
// (economo e amministratore) da qualsiasi postazione.

const TESTO_A_CAPO = { label: { whiteSpace: 'normal' as const, textAlign: 'center' as const, lineHeight: 1.3 } };

export function useApriArticolo(): { apri: (articoloId: string) => void; finestra: ReactNode } {
  const navigate = useNavigate();
  const [id, setId] = useState<string | null>(null);
  const [scheda, setScheda] = useState(false);
  const { data } = useQuery<ArticoloScheda>('SELECT * FROM articoli WHERE id = ?', [id ?? '']);
  const articolo = data[0] ?? null;
  const chiudi = () => {
    setId(null);
    setScheda(false);
  };
  const storia = () => {
    const a = id;
    chiudi();
    navigate(`/storia/${a}`);
  };

  let finestra: ReactNode = null;
  if (id && articolo && scheda) {
    finestra = <SchedaArticolo articolo={articolo} onChiudi={chiudi} onStoria={storia} />;
  } else if (id && articolo) {
    finestra = (
      <Modal opened onClose={chiudi} title={`${articolo.codice} · ${articolo.descrizione}`} size="md">
        <Stack>
          <Text size="sm">Cosa vuoi aprire?</Text>
          {/* uno sotto l'altro, a tutta larghezza: il testo non si taglia (segnalato il 19/10/2026) */}
          <Button size="lg" variant="light" color="indigo" onClick={storia} data-aiuto="articolo.storia" fullWidth h="auto" py="sm" styles={TESTO_A_CAPO}>
            📈 Storia dei movimenti
          </Button>
          <Button size="lg" variant="light" onClick={() => setScheda(true)} data-aiuto="articolo.scheda" fullWidth h="auto" py="sm" styles={TESTO_A_CAPO}>
            🗂 Scheda articolo (dati da vedere o correggere)
          </Button>
        </Stack>
      </Modal>
    );
  }
  return { apri: setId, finestra };
}
