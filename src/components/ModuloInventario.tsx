import { Alert, Button, FileInput, Group, List, Modal, Stack, Text, TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useState } from 'react';
import { perCampoDataOra } from '../lib/calcoli/inventario';
import { type Conteggio } from '../lib/dati/conteggi';
import { nomeFile, scarica } from '../lib/esporta';
import { creaModulo, leggiModulo, riassumiLettura, type DatiModulo, type Letto, type RigaModulo } from '../lib/excel/moduloInventario';
import { db } from '../lib/powersync/db';
import { useSessione } from '../lib/sessione';

// Rettifica inventariale da Excel (scelte dell'utente del 06/12/2026): «Scarica modulo Excel» e «Carica Excel compilato».
// Il file si compila solo nella colonna gialla delle quantità; al caricamento si controlla, si mostra il riassunto e, se
// serve, si chiede l'ora del conteggio (proposta quella dello scarico).

export interface Modulo {
  dati: DatiModulo;
  colonneInfo: string[];
  righe: RigaModulo[];
}

interface Props {
  /** Prepara il modulo da scaricare. */
  prepara: () => Promise<Modulo> | Modulo;
  /** Usa le quantità lette; `ora` c'è solo se `chiediOra`. */
  usa: (conteggi: Conteggio[], ora: string | null) => Promise<void>;
  /** Chiedere l'ora del conteggio al caricamento (Giacenze, nuovo inventario di reparto). */
  chiediOra?: boolean;
  /** Inventario già aperto: avvisa se il file è di un altro. */
  documentoId?: string | null;
  disabled?: boolean;
  /** Testo del tasto per scaricare. */
  etichetta?: string;
  testId?: string;
}

interface Risolto extends Conteggio {
  codice: string;
}

export function ModuloInventario({ prepara, usa, chiediOra = false, documentoId = null, disabled, etichetta = 'Scarica modulo Excel', testId = 'modulo-inventario' }: Props) {
  const { struttura, profilo } = useSessione();
  const [aperto, setAperto] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [letto, setLetto] = useState<Letto | null>(null);
  const [risolti, setRisolti] = useState<Risolto[]>([]);
  const [nonTrovati, setNonTrovati] = useState<string[]>([]);
  const [ora, setOra] = useState('');
  // ora lasciata com'è proposta: vale l'istante esatto dello scarico (con i secondi), non il minuto mostrato
  const [oraEsatta, setOraEsatta] = useState<string | null>(null);
  const [lavoro, setLavoro] = useState(false);

  const scaricaModulo = async () => {
    try {
      const m = await prepara();
      const blob = await creaModulo(m.dati, m.colonneInfo, m.righe, profilo?.nome ?? '');
      scarica(blob, nomeFile(m.dati.titolo, 'xlsx'));
    } catch (e) {
      notifications.show({ color: 'red', title: 'Modulo non creato', message: (e as Error).message });
    }
  };

  const chiudi = () => {
    setAperto(false);
    setFile(null);
    setLetto(null);
    setRisolti([]);
    setNonTrovati([]);
  };

  const leggi = async (f: File | null) => {
    setFile(f);
    setLetto(null);
    setRisolti([]);
    setNonTrovati([]);
    if (!f) return;
    const l = await leggiModulo(f);
    setLetto(l);
    const proposta = l.meta.ora && !Number.isNaN(new Date(l.meta.ora).getTime()) ? new Date(l.meta.ora) : new Date();
    setOra(perCampoDataOra(proposta));
    setOraEsatta(proposta.toISOString());
    if (l.errore) return;
    // l'articolo si riconosce dall'ID del modulo o, se manca, dal codice
    const { contate } = riassumiLettura(l.righe);
    const articoli = await db.getAll<{ id: string; codice: string; um_uscita: string }>(
      `SELECT id, codice, um_uscita FROM articoli
        WHERE id IN (SELECT value FROM json_each(?1)) OR codice IN (SELECT value FROM json_each(?2))`,
      [JSON.stringify(contate.map((r) => r.articoloId).filter(Boolean)), JSON.stringify(contate.filter((r) => !r.articoloId).map((r) => r.codice))],
    );
    const perId = new Map(articoli.map((a) => [a.id, a]));
    const perCodice = new Map(articoli.map((a) => [a.codice.toLowerCase(), a]));
    const ok: Risolto[] = [];
    const mancano: string[] = [];
    for (const r of contate) {
      const a = (r.articoloId && perId.get(r.articoloId)) || perCodice.get(r.codice.toLowerCase());
      if (a) ok.push({ articoloId: a.id, um: a.um_uscita, quantita: r.quantita!, codice: a.codice });
      else mancano.push(`riga ${r.riga}: ${r.codice || r.articoloId}`);
    }
    setRisolti(ok);
    setNonTrovati(mancano);
  };

  const riassunto = letto && !letto.errore ? riassumiLettura(letto.righe) : null;
  const altraStruttura = Boolean(letto?.meta.strutturaId && struttura && letto.meta.strutturaId !== struttura.id);
  const altroDocumento = Boolean(documentoId && letto?.meta.documentoId && letto.meta.documentoId !== documentoId);
  const doppi = riassunto?.doppie.length ?? 0;
  const blocca = !riassunto || riassunto.errori.length > 0 || doppi > 0 || altraStruttura || nonTrovati.length > 0 || risolti.length === 0
    || (chiediOra && (!ora || Number.isNaN(new Date(ora).getTime()) || new Date(ora).getTime() > Date.now() + 5 * 60_000));

  const conferma = async () => {
    setLavoro(true);
    try {
      await usa(risolti.map(({ articoloId, um, quantita }) => ({ articoloId, um, quantita })), chiediOra ? (oraEsatta ?? new Date(ora).toISOString()) : null);
      chiudi();
    } catch (e) {
      notifications.show({ color: 'red', title: 'Quantità non registrate', message: (e as Error).message });
    } finally {
      setLavoro(false);
    }
  };

  return (
    <>
      <Group gap="xs" wrap="wrap" data-aiuto="inventario.excel">
        <Button variant="light" color="green" onClick={scaricaModulo} disabled={disabled} data-testid={`${testId}-scarica`}>{etichetta}</Button>
        <Button variant="light" color="blue" onClick={() => setAperto(true)} disabled={disabled} data-testid={`${testId}-carica`}>Carica Excel compilato</Button>
      </Group>
      <Modal opened={aperto} onClose={chiudi} title="Carica il modulo d'inventario compilato" size="lg">
        <Stack>
          <Text size="sm">
            Usa il file scaricato con «{etichetta}». Scrivi le quantità contate <b>solo nella colonna gialla «Quantità contata»</b>,
            in unità di uscita: una cella vuota vuol dire «non contato» (l'articolo resta com'è), 0 vuol dire «finito». Le altre colonne
            non cambiano nulla. Puoi usare la virgola o il punto per i decimali (al massimo 3).
          </Text>
          <FileInput label="File Excel (.xlsx)" placeholder="Scegli il file" accept=".xlsx" value={file} onChange={(f) => void leggi(f)} clearable data-testid={`${testId}-file`} />
          {letto?.errore && <Alert color="red">{letto.errore}</Alert>}
          {altraStruttura && <Alert color="red">Il file è di un'altra struttura: scarica il modulo da questa.</Alert>}
          {altroDocumento && <Alert color="orange">Il file è stato scaricato da un altro inventario: le quantità andranno comunque in questo.</Alert>}
          {riassunto && (
            <Alert color={blocca ? 'orange' : 'green'} variant="light" title="Cosa ho letto" data-testid={`${testId}-riassunto`}>
              <List size="sm">
                <List.Item>{riassunto.contate.length} {riassunto.contate.length === 1 ? 'articolo contato' : 'articoli contati'}</List.Item>
                <List.Item>{riassunto.vuote} {riassunto.vuote === 1 ? 'riga vuota (non contata)' : 'righe vuote (non contate)'}</List.Item>
                {riassunto.errori.length > 0 && (
                  <List.Item>
                    <Text span c="red" size="sm" fw={700}>{riassunto.errori.length} da correggere nel file: </Text>
                    {riassunto.errori.slice(0, 10).map((r) => `riga ${r.riga} (${r.codice}): ${r.errore}`).join(' · ')}
                    {riassunto.errori.length > 10 ? ' …' : ''}
                  </List.Item>
                )}
                {doppi > 0 && <List.Item><Text span c="red" size="sm">{doppi} articoli compaiono due volte: lasciane una riga sola.</Text></List.Item>}
                {nonTrovati.length > 0 && (
                  <List.Item><Text span c="red" size="sm">Articoli non trovati: {nonTrovati.slice(0, 10).join(' · ')}{nonTrovati.length > 10 ? ' …' : ''}</Text></List.Item>
                )}
              </List>
            </Alert>
          )}
          {chiediOra && riassunto && (
            <TextInput
              type="datetime-local"
              label="Data e ora del conteggio"
              description="Proposta quella in cui hai scaricato il modulo: i movimenti registrati dopo non toccano il conteggio"
              value={ora}
              onChange={(e) => { setOra(e.currentTarget.value); setOraEsatta(null); }}
              data-testid={`${testId}-ora`}
            />
          )}
          <Group justify="flex-end">
            <Button variant="default" onClick={chiudi}>Annulla</Button>
            <Button onClick={conferma} disabled={blocca} loading={lavoro} data-testid={`${testId}-conferma`}>
              Usa le quantità ({risolti.length})
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  );
}
