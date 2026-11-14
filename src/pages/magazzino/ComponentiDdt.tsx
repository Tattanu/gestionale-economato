import { Alert, Button, Group, Modal, Stack, Switch, Text, TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useState } from 'react';
import type { ArticoloScelto } from '../../components/CercaArticolo';
import { SelectConNuovo } from '../../components/SelectConNuovo';
import { creaCategoria, creaUnita, useCategorie, useUnita } from '../../lib/dati/elenchi';
import { leggiInput, perDatabase } from '../../lib/decimale';
import { chiaveRiga, codiceArticoloNuovo } from '../../lib/fatture/carico';
import { controllaSigla, idFornitore, proponiSigla } from '../../lib/fatture/fornitori';
import { approvaArticolo } from '../../lib/fatture/salvaCarico';
import { db } from '../../lib/powersync/db';
import { inserisci } from '../../lib/scrittura';
import { useSessione } from '../../lib/sessione';

// Fase 3d — carico da DDT (decisioni del 20/10/2026): fornitore del DDT (anche nuovo, con P.IVA e sigla)
// e articolo nuovo creato dal DDT, da completare poi con i dati della fattura.

export interface FornitoreDdt {
  id: string;
  ragione_sociale: string;
  sigla: string;
}

/** Fornitore del DDT: si sceglie tra quelli noti o si crea (ragione sociale, partita IVA, sigla). */
export function CampoFornitore({ value, onChange, disabled, descrizione = 'Chi ha consegnato la merce' }: {
  value: string | null; onChange: (id: string | null) => void; disabled?: boolean; descrizione?: string;
}) {
  const { utenteId, lavoraFatture } = useSessione();
  const { data: fornitori } = useQuery<FornitoreDdt>('SELECT id, ragione_sociale, sigla FROM fornitori WHERE attivo = 1 ORDER BY ragione_sociale');
  const [piva, setPiva] = useState('');
  const [sigla, setSigla] = useState('');

  const crea = async (nome: string) => {
    const p = piva.replace(/\s+/g, '').toUpperCase();
    const idFiscale = /^\d{11}$/.test(p) ? `IT${p}` : p;
    if (!/^[A-Z]{2}[0-9A-Z]{2,28}$/.test(idFiscale)) throw new Error('Scrivi la partita IVA del fornitore (11 cifre, come sul DDT).');
    const usate = fornitori.map((f) => f.sigla);
    const s = (sigla.trim() || proponiSigla(nome, usate).proposta).toUpperCase();
    const errore = controllaSigla(s, usate);
    if (errore) throw new Error(errore);
    const id = await idFornitore(idFiscale);
    if (await db.getOptional('SELECT id FROM fornitori WHERE id = ?', [id])) return id; // già noto con quella P.IVA
    await inserisci('fornitori', utenteId!, { id, id_fiscale: idFiscale, codice_fiscale: null, ragione_sociale: nome, sigla: s, attivo: 1 });
    setPiva('');
    setSigla('');
    return id;
  };

  return (
    <SelectConNuovo
      label="Fornitore"
      data-aiuto="ddt.fornitore"
      data-invio="testa"
      description={descrizione}
      searchable
      selectFirstOptionOnChange
      data={fornitori.map((f) => ({ value: f.id, label: f.ragione_sociale }))}
      value={value}
      onChange={onChange}
      disabled={disabled}
      size="md"
      nuovaVoce={lavoraFatture ? {
        titolo: 'Nuovo fornitore',
        crea,
        campi: (
          <>
            <TextInput label="Partita IVA" description="Si legge sul DDT: serve a riconoscere il fornitore quando arriva la sua fattura" value={piva} onChange={(e) => setPiva(e.currentTarget.value)} inputMode="numeric" />
            <TextInput label="Sigla (facoltativa)" description="3 lettere nei codici dei suoi articoli; vuota = proposta dal nome" value={sigla} onChange={(e) => setSigla(e.currentTarget.value.toUpperCase())} maxLength={6} />
          </>
        ),
      } : undefined}
    />
  );
}

/**
 * Articolo nuovo dal DDT: codice del fornitore + sigla, categoria e unità. Si ricorda l'abbinamento per quel
 * fornitore e l'articolo resta segnato «da completare con la fattura» (codice e descrizione definitivi).
 */
export function ArticoloNuovoDdt({ fornitore, onCreato, onChiudi }: {
  fornitore: FornitoreDdt; onCreato: (a: ArticoloScelto) => void; onChiudi: () => void;
}) {
  const { utenteId, lavoraFatture } = useSessione();
  const categorie = useCategorie();
  const [codiceProdotto, setCodiceProdotto] = useState('');
  const [descrizione, setDescrizione] = useState('');
  const [categoria, setCategoria] = useState<string | null>(null);
  const [umAcquisto, setUmAcquisto] = useState<string | null>('KG');
  const [umUscita, setUmUscita] = useState<string | null>('KG');
  const [fattore, setFattore] = useState('1');
  const [consumo, setConsumo] = useState(false);
  const [fefo, setFefo] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [attesa, setAttesa] = useState(false);
  const unita = useUnita([umAcquisto, umUscita]);
  const nuovaUnita = lavoraFatture ? { titolo: 'Nuova unità di misura', maiuscolo: true, crea: (t: string) => creaUnita(t, utenteId!) } : undefined;
  const codice = codiceProdotto.trim() ? codiceArticoloNuovo(codiceProdotto, fornitore.sigla) : '';

  const conferma = async () => {
    setErrore(null);
    const f = leggiInput(fattore);
    if (!codiceProdotto.trim()) return setErrore('Scrivi il codice del prodotto come sul DDT (se non c\'è, inventane uno breve).');
    if (!descrizione.trim()) return setErrore('Scrivi la descrizione.');
    if (!categoria) return setErrore('Scegli la categoria merceologica.');
    if (!umAcquisto || !umUscita) return setErrore('Indica le unità di misura.');
    if (!f || f.lte(0)) return setErrore('Il fattore di conversione deve essere maggiore di zero.');
    if (umAcquisto === umUscita && !f.eq(1)) return setErrore('Con la stessa unità di acquisto e di uscita il fattore è 1.');
    setAttesa(true);
    try {
      const nuovo = {
        codice, descrizione: descrizione.trim(), categoria_id: categoria, um_acquisto: umAcquisto, um_uscita: umUscita,
        fattore_conversione: perDatabase(f), materiale_consumo: consumo, fefo, daDdt: true,
      };
      const id = await approvaArticolo({
        fornitoreId: fornitore.id, chiave: chiaveRiga({ codice: codiceProdotto, descrizione }), codice: codiceProdotto.trim(),
        descrizione: descrizione.trim(), unitaFornitore: umAcquisto, articoloId: null, nuovo, fattore: perDatabase(f),
      }, utenteId!);
      notifications.show({ color: 'green', message: `Articolo ${codice} creato: quando arriva la fattura potrai completarlo con i suoi dati.` });
      onCreato({ id, codice, descrizione: nuovo.descrizione, um_acquisto: umAcquisto, um_uscita: umUscita, fattore_conversione: nuovo.fattore_conversione, materiale_consumo: consumo ? 1 : 0 });
    } catch (e) {
      setErrore((e as Error).message);
    } finally {
      setAttesa(false);
    }
  };

  return (
    <Modal opened onClose={onChiudi} title={`Articolo nuovo dal DDT · ${fornitore.ragione_sociale}`} size="lg">
      <Stack>
        <Text size="sm" c="dimmed">
          Per la merce che non c'è ancora in anagrafica. Quando arriva la fattura il programma propone di aggiornare codice e
          descrizione con quelli della fattura: resta lo stesso articolo.
        </Text>
        <Group grow wrap="wrap" align="flex-start">
          <TextInput label="Codice prodotto del fornitore" value={codiceProdotto} onChange={(e) => setCodiceProdotto(e.currentTarget.value)}
            description={codice ? `Codice dell'articolo: ${codice}` : 'Come sul DDT'} data-autofocus />
          <SelectConNuovo label="Categoria merceologica" data-aiuto="voce.categoria" data={categorie} value={categoria} onChange={setCategoria} required
            nuovaVoce={lavoraFatture ? { titolo: 'Nuova categoria merceologica', crea: (t) => creaCategoria(t, utenteId!) } : undefined} />
        </Group>
        <TextInput label="Descrizione" value={descrizione} onChange={(e) => setDescrizione(e.currentTarget.value)} required />
        <Group grow wrap="wrap" align="flex-start">
          <SelectConNuovo label="Unità di acquisto" description="Come sul DDT" data-aiuto="voce.unita" data={unita} value={umAcquisto} onChange={setUmAcquisto} nuovaVoce={nuovaUnita} />
          <TextInput label={`1 ${umAcquisto ?? '…'} = … ${umUscita ?? ''}`} value={fattore} onChange={(e) => setFattore(e.currentTarget.value)} inputMode="decimal" />
          <SelectConNuovo label="Unità di uscita" data-aiuto="voce.unita" data={unita} value={umUscita} onChange={setUmUscita} nuovaVoce={nuovaUnita} />
        </Group>
        <Switch label="Materiale di consumo (si scarica direttamente sul suo budget)" checked={consumo} onChange={(e) => setConsumo(e.currentTarget.checked)} />
        <Switch label="FEFO: esce prima la merce che scade prima (altrimenti FIFO)" checked={fefo} onChange={(e) => setFefo(e.currentTarget.checked)} />
        {errore && <Alert color="red">{errore}</Alert>}
        <Group justify="flex-end">
          <Button variant="default" onClick={onChiudi}>Annulla</Button>
          <Button color="green" onClick={conferma} loading={attesa}>Crea articolo e aggiungi</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
