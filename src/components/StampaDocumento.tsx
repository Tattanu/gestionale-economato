import { Button, Menu } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useState } from 'react';
import { useSessione } from '../lib/sessione';

// «Stampa documento»: PDF completo (testata, righe, totali, riepiloghi, firme) della versione salvata.
// Per spostamenti e scarichi si sceglie se stampare i valori (copia per l'ufficio) o no (copia per il reparto).

interface Props {
  tipo: 'magazzino' | 'fattura';
  id: string;
  /** spostamenti e scarichi: scelta con / senza valori */
  sceltaValori?: boolean;
  /** motivo per cui non si può stampare (es. modifiche non salvate) */
  bloccato?: string | null;
}

export function StampaDocumento({ tipo, id, sceltaValori = false, bloccato = null }: Props) {
  const { profilo } = useSessione();
  const [attesa, setAttesa] = useState(false);

  const stampa = async (conValori: boolean) => {
    if (bloccato) {
      notifications.show({ color: 'orange', message: bloccato });
      return;
    }
    setAttesa(true);
    try {
      const [{ modelloDocumentoMagazzino, modelloFatturaDaId }, { scaricaPdf }] = await Promise.all([
        import('../lib/stampa/carica'),
        import('../lib/stampa/pdf'),
      ]);
      const m = tipo === 'fattura' ? await modelloFatturaDaId(id) : await modelloDocumentoMagazzino(id, { conValori });
      scaricaPdf(m, profilo?.nome ?? '');
    } catch (e) {
      notifications.show({ color: 'red', title: 'Stampa non riuscita', message: (e as Error).message });
    } finally {
      setAttesa(false);
    }
  };

  if (!sceltaValori) {
    return (
      <Button color="red" variant="light" loading={attesa} onClick={() => stampa(true)} data-aiuto="documento.stampa">
        Stampa documento (PDF)
      </Button>
    );
  }
  return (
    <Menu position="bottom-end" withinPortal>
      <Menu.Target>
        <Button color="red" variant="light" loading={attesa} data-aiuto="documento.stampa">
          Stampa documento (PDF) ▾
        </Button>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item onClick={() => stampa(true)}>Con valori (copia per l'ufficio)</Menu.Item>
        <Menu.Item onClick={() => stampa(false)}>Senza valori (copia per il reparto)</Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}
