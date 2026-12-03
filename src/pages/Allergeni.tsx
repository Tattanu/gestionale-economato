import { Alert, Badge, Button, Chip, Group, Modal, SegmentedControl, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useMemo, useState } from 'react';
import { TabellaDati, type Colonna } from '../components/TabellaDati';
import { leggiAllergeni, scriviAllergeni, verificato } from '../lib/calcoli/allergeni';
import { ALLERGENI, nomeAllergene } from '../lib/dominio';
import { dataOra } from '../lib/formato';
import { aggiorna } from '../lib/scrittura';
import { useSessione } from '../lib/sessione';

// Fase 5a — allergeni dei prodotti (i 14 dell'Allegato II del Reg. UE 1169/2011). Li segnano economo e amministratore
// dalla scheda tecnica; chef e ricevimento li leggono. «Può contenere tracce» vale come «contiene».

interface Prodotto {
  id: string;
  codice: string;
  descrizione: string;
  categoria: string | null;
  allergeni: string | null;
  allergeni_verificati_il: string | null;
  verificatore: string | null;
}

const SQL = `SELECT a.id, a.codice, a.descrizione, c.nome AS categoria, a.allergeni, a.allergeni_verificati_il,
                    co.nome AS verificatore
               FROM articoli a
               LEFT JOIN categorie c ON c.id = a.categoria_id
               LEFT JOIN colleghi co ON co.id = a.allergeni_verificati_da
              WHERE a.attivo = 1 AND a.materiale_consumo = 0
              ORDER BY a.descrizione`;

export function Allergeni() {
  const { scriveAllergeni } = useSessione();
  const { data: prodotti } = useQuery<Prodotto>(SQL);
  const [vista, setVista] = useState<'da' | 'ok' | 'tutti'>('da');
  const [scheda, setScheda] = useState<Prodotto | null>(null);
  const daVerificare = prodotti.filter((p) => !verificato(p)).length;
  const righe = useMemo(
    () => prodotti.filter((p) => vista === 'tutti' || (vista === 'da') === !verificato(p)),
    [prodotti, vista],
  );

  return (
    <Stack>
      <Title order={2}>Allergeni dei prodotti</Title>
      <Text c="dimmed">
        I 14 allergeni di legge per ogni prodotto alimentare, presi dalla scheda tecnica del fornitore. «Può contenere
        tracce» vale come «contiene». Un prodotto non ancora controllato è <b>da verificare</b>: non vuol dire «senza
        allergeni».
      </Text>
      <SegmentedControl
        data-aiuto="allergeni.vista"
        value={vista}
        onChange={(v) => setVista(v as typeof vista)}
        data={[
          { value: 'da', label: `Da verificare (${daVerificare})` },
          { value: 'ok', label: `Verificati (${prodotti.length - daVerificare})` },
          { value: 'tutti', label: 'Tutti' },
        ]}
        size="md"
      />
      <TabellaDati
        id="allergeni-prodotti"
        titolo="Allergeni dei prodotti"
        colonne={[
          { chiave: 'descrizione', titolo: 'Prodotto', valore: (p) => p.descrizione, filtro: 'testo' },
          { chiave: 'codice', titolo: 'Codice', valore: (p) => p.codice, filtro: 'testo' },
          { chiave: 'categoria', titolo: 'Categoria', valore: (p) => p.categoria ?? '', filtro: 'elenco' },
          {
            chiave: 'allergeni', titolo: 'Allergeni', filtro: 'testo', sempre: true,
            valore: (p) => (!verificato(p) ? 'da verificare' : leggiAllergeni(p.allergeni).map(nomeAllergene).join(', ') || 'nessuno'),
            mostra: (p) => <ElencoAllergeni p={p} />,
          },
          { chiave: 'verificato', titolo: 'Verificato', valore: (p) => (p.allergeni_verificati_il ? `${dataOra(p.allergeni_verificati_il)}${p.verificatore ? ` · ${p.verificatore}` : ''}` : ''), nascosta: true },
        ] satisfies Colonna<Prodotto>[]}
        righe={righe}
        chiave={(p) => p.id}
        onRiga={scriveAllergeni ? setScheda : undefined}
        minWidth={560}
        vuoto={vista === 'da' ? 'Nessun prodotto da verificare.' : 'Nessun prodotto.'}
      />
      {scheda && <SchedaAllergeni p={scheda} onChiudi={() => setScheda(null)} />}
    </Stack>
  );
}

export function ElencoAllergeni({ p }: { p: { allergeni: string | null; allergeni_verificati_il: string | null } }) {
  if (!verificato(p)) return <Badge color="orange" variant="light">da verificare</Badge>;
  const codici = leggiAllergeni(p.allergeni);
  if (!codici.length) return <Badge color="green" variant="light">nessun allergene</Badge>;
  return (
    <Group gap={4}>
      {codici.map((c) => <Badge key={c} variant="light">{nomeAllergene(c)}</Badge>)}
    </Group>
  );
}

function SchedaAllergeni({ p, onChiudi }: { p: Prodotto; onChiudi: () => void }) {
  const { utenteId } = useSessione();
  const [scelti, setScelti] = useState<string[]>(leggiAllergeni(p.allergeni));

  const salva = async () => {
    await aggiorna('articoli', p.id, utenteId!, {
      allergeni: scriviAllergeni(scelti),
      allergeni_verificati_il: new Date().toISOString(),
      allergeni_verificati_da: utenteId!,
    });
    notifications.show({ color: 'green', message: `Allergeni di ${p.descrizione} salvati e verificati.` });
    onChiudi();
  };

  return (
    <Modal opened onClose={onChiudi} title={p.descrizione} size="lg">
      <Stack>
        <Text size="sm" c="dimmed">
          Tocca gli allergeni presenti secondo la scheda tecnica, comprese le tracce. Se non ce n'è nessuno, salva senza
          toccare nulla.
        </Text>
        <Chip.Group multiple value={scelti} onChange={setScelti}>
          <SimpleGrid cols={{ base: 2, sm: 3 }} data-aiuto="allergeni.scelta">
            {ALLERGENI.map((a) => (
              <Chip key={a.codice} value={a.codice} size="md" title={a.descrizione} data-testid={`allergene-${a.codice}`}>
                {a.nome}
              </Chip>
            ))}
          </SimpleGrid>
        </Chip.Group>
        {p.allergeni_verificati_il && (
          <Text size="xs" c="dimmed">Ultima verifica: {dataOra(p.allergeni_verificati_il)}{p.verificatore ? ` · ${p.verificatore}` : ''}</Text>
        )}
        <Alert color="blue" variant="light" p="xs">
          Salvando confermi di aver controllato la scheda tecnica: il prodotto diventa «verificato».
          {scelti.length === 0 && ' Nessun allergene segnato: il prodotto risulterà senza allergeni.'}
        </Alert>
        <Group justify="flex-end">
          <Button variant="default" onClick={onChiudi} size="md">Annulla</Button>
          <Button color="green" onClick={salva} size="md" data-aiuto="allergeni.salva">Salva e conferma</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
