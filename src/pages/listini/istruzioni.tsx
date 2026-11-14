import { Button, Group, Paper, Stack, Table, Text } from '@mantine/core';
import { useState } from 'react';

// Fase 3c — come preparare il file del listino e prompt per l'assistente IA (richieste del 19/10/2026).
// Usati nella finestra di import e nella pagina Listini.

// Esempio delle istruzioni e del modello da scaricare (codici e prezzi inventati).
const ESEMPIO = [
  ['CODICE', 'DESCRIZIONE', 'U.M.', 'PREZZO'],
  ['641802', 'ACETO BALSAMICO IGP 1 L', 'N.', '2,29'],
  ['633028', 'LATTE UHT INTERO 1 L', 'CT', '14,40'],
  ['512077', 'MOZZARELLA FIOR DI LATTE', 'KG', '7,85'],
];

export const PROMPT_LISTINO = `Ti allego il listino prezzi di un mio fornitore (può essere PDF, Excel, foto o testo). Trasformalo in un file CSV con queste regole precise:

1. Esattamente 4 colonne, in quest'ordine, con questi titoli nella prima riga:
CODICE;DESCRIZIONE;U.M.;PREZZO
2. Separatore punto e virgola (;). Una riga per articolo. Niente righe di titolo, intestazioni di categoria, totali o note.
3. CODICE: il codice articolo del fornitore esattamente come è scritto (è lo stesso che compare nelle sue fatture). Non inventarlo: se un articolo non ha codice, lascialo fuori e dimmelo.
4. DESCRIZIONE: il nome dell'articolo come nel listino.
5. U.M.: l'unità di misura a cui si riferisce il prezzo (es. KG, CT, PZ, N., LT), in maiuscolo.
6. PREZZO: il prezzo unitario SENZA IVA, solo il numero, con la virgola per i decimali, senza simbolo € e senza punto delle migliaia (es. 4,30 oppure 1234,56).
7. Non arrotondare, non ricalcolare e non modificare i prezzi; non aggiungere articoli che non ci sono. Se i prezzi sono IVA inclusa, o ci sono più prezzi per lo stesso articolo (es. per quantità), non decidere tu: chiedimelo.
8. Alla fine dammi il CSV in un unico blocco di testo da copiare (o come file .csv da scaricare) e, separatamente, l'elenco delle righe che hai escluso o di cui non sei sicuro.

Esempio del risultato:
CODICE;DESCRIZIONE;U.M.;PREZZO
641802;ACETO BALSAMICO IGP 1 L;N.;2,29
512077;MOZZARELLA FIOR DI LATTE;KG;7,85`;

/** Scarica il modello .csv (punto e virgola, apribile con Excel). */
function scaricaModello() {
  const testo = '﻿' + ESEMPIO.map((r) => r.join(';')).join('\r\n') + '\r\n';
  const url = URL.createObjectURL(new Blob([testo], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'modello-listino.csv';
  a.click();
  URL.revokeObjectURL(url);
}

/** Come deve essere fatto il file perché si carichi senza intoppi (richiesta del 19/10/2026). */
export function IstruzioniFile({ aperte }: { aperte: boolean }) {
  const [mostra, setMostra] = useState(aperte);
  return (
    <Paper withBorder p="sm" bg="var(--mantine-color-default-hover)" data-testid="istruzioni-listino">
      <Group justify="space-between" wrap="wrap">
        <Text fw={700}>Come preparare il file</Text>
        <Group gap="xs">
          <Button size="xs" variant="light" onClick={scaricaModello} data-aiuto="listini.modello">⤓ Scarica un modello (.csv)</Button>
          <Button size="xs" variant="subtle" onClick={() => setMostra(!mostra)}>{mostra ? 'Nascondi' : 'Mostra'}</Button>
        </Group>
      </Group>
      {mostra && (
        <Stack gap="xs" mt="xs">
          <Text size="sm">
            <b>Formato</b>: Excel <b>.xlsx</b> (si legge il primo foglio) oppure <b>.csv</b> (separatore punto e virgola, virgola o tabulazione).
            Il vecchio Excel <b>.xls</b> non va: aprilo e salvalo come .xlsx.
          </Text>
          <Text size="sm">
            <b>Una riga per articolo</b>. La <b>prima riga</b> contiene i titoli delle colonne (se sopra c'è un titolo del fornitore, viene saltato).
            L'ordine delle colonne è libero e le colonne in più (es. «ORDINE», «IVA») vengono ignorate.
          </Text>
          <Table withTableBorder withColumnBorders fz="sm">
            <Table.Thead>
              <Table.Tr><Table.Th>Colonna</Table.Th><Table.Th>Serve?</Table.Th><Table.Th>Titoli riconosciuti da soli</Table.Th><Table.Th>Cosa scrivere</Table.Th></Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              <Table.Tr><Table.Td>Codice</Table.Td><Table.Td><b>sì</b></Table.Td><Table.Td>CODICE, COD, ARTICOLO, CODE, SKU</Table.Td>
                <Table.Td>il codice prodotto del fornitore, <b>uguale a quello scritto nelle sue fatture</b></Table.Td></Table.Tr>
              <Table.Tr><Table.Td>Prezzo</Table.Td><Table.Td><b>sì</b></Table.Td><Table.Td>PREZZO, PRICE, LISTINO, IMPORTO</Table.Td>
                <Table.Td>senza IVA, per una unità: 4,30 · 1.234,56 · € 4,30 (anche 4.30 se il punto è dei decimali)</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>Unità di misura</Table.Td><Table.Td>consigliata</Table.Td><Table.Td>U.M., UM, UNITÀ, MISURA, CONF</Table.Td>
                <Table.Td>la stessa delle fatture (KG, CT, N.): con un'unità diversa il prezzo non si confronta</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>Descrizione</Table.Td><Table.Td>facoltativa</Table.Td><Table.Td>DESCRIZIONE, PRODOTTO, DENOMINAZIONE, NOME</Table.Td>
                <Table.Td>il nome dell'articolo, per riconoscerlo a video</Table.Td></Table.Tr>
            </Table.Tbody>
          </Table>
          <Text size="sm" fw={600}>Esempio</Text>
          <Table withTableBorder withColumnBorders fz="sm" data-testid="esempio-listino">
            <Table.Thead>
              <Table.Tr>{ESEMPIO[0].map((t) => <Table.Th key={t}>{t}</Table.Th>)}</Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {ESEMPIO.slice(1).map((r) => <Table.Tr key={r[0]}>{r.map((c, i) => <Table.Td key={i} ta={i === 3 ? 'right' : undefined}>{c}</Table.Td>)}</Table.Tr>)}
            </Table.Tbody>
          </Table>
          <Text size="sm">
            <b>Titoli diversi?</b> Nessun problema: dopo aver scelto il file associ tu le colonne una volta sola; per quel fornitore il programma lo ricorda.
          </Text>
          <Text size="sm">
            <b>Aggiornamenti</b>: basta un file con le sole righe nuove o cambiate (es. il listino frutta della settimana). Gli altri prezzi restano com'erano.
          </Text>
          <Text size="sm" c="dimmed">
            Le righe vuote si saltano. Le righe senza codice, con un prezzo non numerico (es. «su richiesta») o con un codice ripetuto
            vengono scartate e mostrate nell'anteprima con il numero di riga, così le correggi nel file.
          </Text>
        </Stack>
      )}
    </Paper>
  );
}
