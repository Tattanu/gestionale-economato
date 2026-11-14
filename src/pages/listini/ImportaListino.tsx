import { Alert, Badge, Button, FileInput, Group, Modal, Select, SimpleGrid, Stack, Table, Text, TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useMemo, useState } from 'react';
import { PromptIA } from '../../components/PromptIA';
import { IstruzioniFile, PROMPT_LISTINO } from './istruzioni';
import { salvaMappaturaListino, scriviPrezzi, usePrezziAttuali, type ListinoRiga } from '../../lib/dati/listini';
import { leggiFile } from '../../lib/import/presenze';
import {
  CAMPI_LISTINO, applicaMappaturaListino, confrontaConAttuali, indovinaMappaturaListino, type MappaturaListino,
} from '../../lib/listini/importa';
import { percentuale } from '../../lib/listini/riferimento';
import { data as fData, oggiRoma, prezzo } from '../../lib/formato';
import { useSessione } from '../../lib/sessione';

// Fase 3c — import del listino (o di un suo aggiornamento, anche parziale) da file Excel/CSV del fornitore.
// La prima volta si associano le colonne; l'associazione si ricorda per il fornitore.
// Si scrivono solo i prezzi nuovi o cambiati, validi dalla data scelta; gli altri restano com'erano.
// (Anteprima dentro la finestra di import: qui la tabella semplice è ammessa.)


export function ImportaListino({ listino, onChiudi }: { listino: ListinoRiga; onChiudi: () => void }) {
  const { utenteId } = useSessione();
  const { data: attualiRighe } = usePrezziAttuali(listino.id);
  const { data: forn } = useQuery<{ mappatura_listino: string | null }>('SELECT mappatura_listino FROM fornitori WHERE id = ?', [listino.fornitore_id]);
  const [file, setFile] = useState<File | null>(null);
  const [intestazioni, setIntestazioni] = useState<string[]>([]);
  const [righe, setRighe] = useState<string[][]>([]);
  const [mappa, setMappa] = useState<MappaturaListino>({});
  // primo import: dal 1° gennaio dell'anno del listino; aggiornamenti: da oggi
  const [validoDal, setValidoDal] = useState(attualiRighe.length ? oggiRoma() : `${listino.anno}-01-01`);
  const [errore, setErrore] = useState<string | null>(null);
  const [attesa, setAttesa] = useState(false);

  const scegli = async (f: File | null) => {
    setFile(f);
    setErrore(null);
    if (!f) return;
    try {
      const tutte = await leggiFile(f);
      // la riga delle intestazioni è la prima che ha almeno due celle scritte (alcuni file hanno un titolo sopra)
      const i = Math.max(0, tutte.findIndex((r) => r.filter((x) => x.trim()).length >= 2));
      const testa = tutte[i] ?? [];
      setIntestazioni(testa);
      setRighe(tutte.slice(i + 1));
      let m: MappaturaListino | null = null;
      try {
        const s = JSON.parse(forn[0]?.mappatura_listino ?? 'null');
        if (s && JSON.stringify(s.intestazioni) === JSON.stringify(testa)) m = s.mappa;
      } catch {
        /* nessuna associazione salvata valida */
      }
      setMappa(m ?? indovinaMappaturaListino(testa));
      if (!attualiRighe.length) setValidoDal(`${listino.anno}-01-01`);
    } catch (e) {
      setErrore((e as Error).message);
    }
  };

  const attuali = useMemo(() => new Map(attualiRighe.map((r) => [r.codice, r])), [attualiRighe]);
  const letto = righe.length ? applicaMappaturaListino(righe, mappa) : { validi: [], errori: [] };
  const esito = confrontaConAttuali(letto.validi, attuali);
  const daScrivere = [...esito.nuovi, ...esito.cambiati];
  const mancanti = CAMPI_LISTINO.filter((c) => c.obbligatorio && mappa[c.campo] == null).map((c) => c.etichetta);
  const fuoriAnno = validoDal.slice(0, 4) !== String(listino.anno);

  const importa = async () => {
    setAttesa(true);
    try {
      await scriviPrezzi(listino, daScrivere, validoDal, 'import', utenteId!);
      await salvaMappaturaListino(listino.fornitore_id, JSON.stringify({ intestazioni, mappa }), utenteId!);
      notifications.show({
        color: 'green',
        message: `Listino aggiornato: ${esito.nuovi.length} articoli nuovi, ${esito.cambiati.length} prezzi cambiati, validi dal ${fData(validoDal)}.`,
      });
      onChiudi();
    } catch (e) {
      setErrore((e as Error).message);
    } finally {
      setAttesa(false);
    }
  };

  const opzioni = intestazioni.map((h, i) => ({ value: String(i), label: `${String.fromCharCode(65 + (i % 26))} · ${h || '(senza nome)'}` }));
  return (
    <Modal opened onClose={onChiudi} title={`Importa prezzi — ${listino.nome}`} size="xl">
      <Stack>
        <Text size="sm" c="dimmed">
          Va bene sia il listino completo sia un aggiornamento con poche righe: cambiano solo i codici presenti nel file.
          I prezzi di prima restano nello storico.
        </Text>
        <IstruzioniFile aperte={!file} />
        <PromptIA
          titolo="Il file del fornitore è in un altro formato? Fallo sistemare dal tuo assistente IA"
          spiegazione="PDF, foto, Excel con tante tabelle o colonne strane: copia il prompt, incollalo nel tuo assistente (ChatGPT, Claude, Gemini, Copilot…) e allega il file del fornitore."
          prompt={PROMPT_LISTINO}
          dopo="Salva la risposta come file .csv (es. con Blocco note: «Salva con nome», nome listino.csv, codifica UTF-8) oppure scarica il file .csv che ti dà l'assistente, e caricalo qui sotto."
        />
        <FileInput label="File del fornitore (.xlsx o .csv)" accept=".csv,.txt,.xlsx" value={file} onChange={scegli} size="md" clearable
          data-aiuto="listini.file" />
        {intestazioni.length > 0 && (
          <>
            <Text size="sm">Associa le colonne del file (la scelta si ricorda per i prossimi file di questo fornitore):</Text>
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              {CAMPI_LISTINO.map((c) => (
                <Select
                  key={c.campo}
                  label={c.etichetta}
                  data={opzioni}
                  value={mappa[c.campo] != null ? String(mappa[c.campo]) : null}
                  onChange={(x) => setMappa({ ...mappa, [c.campo]: x === null ? null : Number(x) })}
                  clearable={!c.obbligatorio}
                  required={c.obbligatorio}
                />
              ))}
            </SimpleGrid>
            <TextInput type="date" label="Prezzi validi dal" value={validoDal} onChange={(e) => e.currentTarget.value && setValidoDal(e.currentTarget.value)}
              w={220} data-aiuto="listini.valido-dal"
              description="Le fatture con data da questo giorno in poi si confrontano con questi prezzi" />
            {fuoriAnno && <Alert color="orange">La data non è nell'anno del listino ({listino.anno}): i prezzi non varranno per le fatture di quest'anno.</Alert>}
            {mancanti.length > 0 && <Alert color="orange">Mancano: {mancanti.join(', ')}.</Alert>}
            <Group gap="xs">
              <Badge color="blue" variant="light" size="lg">{esito.nuovi.length} nuovi</Badge>
              <Badge color="orange" variant="light" size="lg">{esito.cambiati.length} prezzi cambiati</Badge>
              <Badge color="gray" variant="light" size="lg">{esito.uguali.length} invariati</Badge>
              {letto.errori.length > 0 && <Badge color="red" variant="light" size="lg">{letto.errori.length === 1 ? '1 riga scartata' : `${letto.errori.length} righe scartate`}</Badge>}
            </Group>
            {esito.cambiati.length > 0 && (
              <Table.ScrollContainer minWidth={520}>
                <Table striped>
                  <Table.Thead>
                    <Table.Tr><Table.Th>Codice</Table.Th><Table.Th>Descrizione</Table.Th><Table.Th ta="right">Prima</Table.Th><Table.Th ta="right">Ora</Table.Th><Table.Th ta="right">Variazione</Table.Th></Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {esito.cambiati.slice(0, 8).map((r) => (
                      <Table.Tr key={r.codice}>
                        <Table.Td>{r.codice}</Table.Td><Table.Td>{r.descrizione}</Table.Td>
                        <Table.Td ta="right">{prezzo(r.prima)}</Table.Td><Table.Td ta="right">{prezzo(r.prezzo)}</Table.Td>
                        <Table.Td ta="right" c={r.variazione.gt(0) ? 'red' : 'green'}>{percentuale(r.variazione)}</Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Table.ScrollContainer>
            )}
            {esito.nuovi.length > 0 && (
              <Table.ScrollContainer minWidth={520}>
                <Table striped>
                  <Table.Thead>
                    <Table.Tr><Table.Th>Codice nuovo</Table.Th><Table.Th>Descrizione</Table.Th><Table.Th>U.M.</Table.Th><Table.Th ta="right">Prezzo</Table.Th></Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {esito.nuovi.slice(0, 8).map((r) => (
                      <Table.Tr key={r.codice}>
                        <Table.Td>{r.codice}</Table.Td><Table.Td>{r.descrizione}</Table.Td><Table.Td>{r.unita}</Table.Td>
                        <Table.Td ta="right">{prezzo(r.prezzo)}</Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Table.ScrollContainer>
            )}
            {(esito.nuovi.length > 8 || esito.cambiati.length > 8) && <Text size="sm" c="dimmed">Anteprima delle prime righe: si importano tutte.</Text>}
            {letto.errori.length > 0 && (
              <Stack gap={2}>
                {letto.errori.slice(0, 8).map((e) => <Text key={e.riga} size="sm" c="orange">Riga {e.riga}: {e.messaggio}</Text>)}
                {letto.errori.length > 8 && <Text size="sm" c="dimmed">… e altre {letto.errori.length - 8}</Text>}
              </Stack>
            )}
          </>
        )}
        {errore && <Alert color="red">{errore}</Alert>}
        <Group justify="flex-end">
          <Button variant="default" onClick={onChiudi}>Annulla</Button>
          <Button color="green" onClick={importa} loading={attesa} disabled={daScrivere.length === 0 || mancanti.length > 0}>
            Importa {daScrivere.length} prezzi
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
