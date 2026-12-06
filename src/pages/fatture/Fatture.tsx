import { Alert, Badge, Button, FileInput, Group, Loader, Modal, Stack, Table, Text, TextInput, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { TabellaDati, type Colonna } from '../../components/TabellaDati';
import { STATI_FATTURA } from '../../lib/dominio';
import { nomeTipoDocumento } from '../../lib/fatture/fatturapa';
import { controllaSigla } from '../../lib/fatture/fornitori';
import { preparaImport, salvaImport, type Preparazione } from '../../lib/fatture/importa';
import { data as fData, euro } from '../../lib/formato';
import { useSessione } from '../../lib/sessione';

interface FatturaRiga {
  id: string;
  tipo_documento: string;
  numero: string;
  data: string;
  fornitore: string | null;
  sigla: string | null;
  imponibile: string;
  imposta: string;
  totale: string;
  stato: string;
  avvisi: string;
  righe: number;
  creato_il: string;
}

const nAvvisi = (f: { avvisi: string }) => {
  try {
    return (JSON.parse(f.avvisi) as unknown[]).length;
  } catch {
    return 0;
  }
};

const COLONNE: Colonna<FatturaRiga>[] = [
  { chiave: 'data', titolo: 'Data', tipo: 'data', valore: (f) => f.data, spareggio: (f) => f.creato_il, nowrap: true,
    aiuto: 'Data della fattura. A parità di data, ordinando, l\'ultima importata va sopra.' },
  { chiave: 'numero', titolo: 'Numero', valore: (f) => f.numero, nowrap: true },
  { chiave: 'tipo', titolo: 'Tipo', valore: (f) => nomeTipoDocumento(f.tipo_documento), filtro: 'elenco',
    aiuto: 'Fattura, Nota di credito, Fattura differita (riepiloga uno o più DDT), come scritto nel file (TipoDocumento).' },
  { chiave: 'fornitore', titolo: 'Fornitore', valore: (f) => f.fornitore, filtro: 'elenco' },
  { chiave: 'imponibile', titolo: 'Imponibile', tipo: 'euro', valore: (f) => f.imponibile, aiuto: 'Totale senza IVA: è il costo che entrerà in magazzino e nei budget.' },
  { chiave: 'imposta', titolo: 'IVA', tipo: 'euro', valore: (f) => f.imposta },
  { chiave: 'totale', titolo: 'Totale', tipo: 'euro', valore: (f) => f.totale },
  { chiave: 'righe', titolo: 'Righe', tipo: 'numero', valore: (f) => f.righe },
  { chiave: 'stato', titolo: 'Stato', valore: (f) => STATI_FATTURA[f.stato]?.etichetta ?? f.stato, filtro: 'elenco',
    aiuto: '«Da caricare»: letta e archiviata, la merce non è ancora in magazzino (si carica dalla pagina della fattura). «Caricata»: la merce è entrata in magazzino. «Annullata»: importata per errore, resta nello storico.',
    mostra: (f) => <Badge color={STATI_FATTURA[f.stato]?.colore ?? 'gray'} variant="light">{STATI_FATTURA[f.stato]?.etichetta ?? f.stato}</Badge> },
  { chiave: 'avvisi', titolo: 'Controlli', valore: (f) => (nAvvisi(f) ? `${nAvvisi(f)} da guardare` : 'conti ok'), filtro: 'elenco',
    aiuto: 'Controlli dei conti fatti alla lettura, come lo SdI: importo di ogni riga, riepiloghi IVA, totale. «Da guardare»: qualcosa non torna, apri la fattura per i dettagli.',
    mostra: (f) => (nAvvisi(f) ? <Badge color="orange" variant="light">{nAvvisi(f)} da guardare</Badge> : <Text size="sm" c="dimmed">conti ok</Text>) },
  { chiave: 'importata', titolo: 'Importata il', tipo: 'dataOra', valore: (f) => f.creato_il, nowrap: true },
];

export function Fatture() {
  const { struttura, lavoraFatture } = useSessione();
  const navigate = useNavigate();
  const [importa, setImporta] = useState(false);
  const { data: fatture } = useQuery<FatturaRiga>(
    `SELECT f.id, f.tipo_documento, f.numero, f.data, fo.ragione_sociale AS fornitore, fo.sigla, f.imponibile, f.imposta,
            f.totale, f.stato, f.avvisi, f.creato_il, (SELECT count(*) FROM righe_fattura r WHERE r.fattura_id = f.id) AS righe
       FROM fatture f LEFT JOIN fornitori fo ON fo.id = f.fornitore_id
      WHERE f.struttura_id = ?
      ORDER BY f.data DESC, f.creato_il DESC`,
    [struttura?.id ?? ''],
  );

  return (
    <Stack>
      <Group justify="space-between" wrap="wrap">
        <Title order={2}>Fatture</Title>
        {lavoraFatture && (
          <Button size="md" onClick={() => setImporta(true)} data-aiuto="fatture.importa">
            ＋ Importa fatture
          </Button>
        )}
      </Group>
      <Text c="dimmed">
        Fatture elettroniche dei fornitori (.xml, .p7m o .zip), lette e archiviate. Apri una fattura «da caricare» per abbinare le righe agli articoli e caricarla in magazzino.
      </Text>
      <TabellaDati
        titolo="Fatture"
        colonne={COLONNE}
        righe={fatture}
        chiave={(f) => f.id}
        onRiga={(f) => navigate(`/fatture/${f.id}`)}
        evidenzia={(f) => f.stato === 'da_caricare'}
        minWidth={900}
        ordine={{ chiave: 'data', verso: 'desc' }}
        vuoto={lavoraFatture ? 'Nessuna fattura: usa «Importa fatture».' : 'Nessuna fattura importata.'}
        aiuto="Una riga per fattura o nota di credito importata nella struttura. Tocca una riga per vederla per intero."
      />
      {importa && <ImportaFatture onChiudi={() => setImporta(false)} />}
    </Stack>
  );
}

function ImportaFatture({ onChiudi }: { onChiudi: () => void }) {
  const { struttura, utenteId } = useSessione();
  const [file, setFile] = useState<File[]>([]);
  const [prep, setPrep] = useState<Preparazione | null>(null);
  const [sigle, setSigle] = useState<Record<string, string>>({});
  const [lettura, setLettura] = useState(false);
  const [salvataggio, setSalvataggio] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);

  const scegli = async (scelti: File[]) => {
    setFile(scelti);
    setPrep(null);
    setErrore(null);
    if (!scelti.length) return;
    setLettura(true);
    try {
      const p = await preparaImport(await Promise.all(scelti.map(async (f) => ({ nome: f.name, contenuto: new Uint8Array(await f.arrayBuffer()) }))));
      setPrep(p);
      setSigle(Object.fromEntries(p.fornitoriNuovi.map((f) => [f.id, f.siglaProposta])));
    } catch (e) {
      setErrore((e as Error).message);
    } finally {
      setLettura(false);
    }
  };

  const daImportare = prep?.elementi.filter((e) => !e.doppione) ?? [];
  const bloccate = prep?.elementi.filter((e) => e.doppione) ?? [];
  // controllo delle sigle: libere in anagrafica e diverse tra i fornitori nuovi
  const erroriSigla = useMemo(() => {
    const out: Record<string, string> = {};
    for (const f of prep?.fornitoriNuovi ?? []) {
      const altre = [...(prep?.sigleUsate ?? []), ...(prep?.fornitoriNuovi ?? []).filter((x) => x.id !== f.id).map((x) => sigle[x.id] ?? '')];
      const e = controllaSigla(sigle[f.id] ?? '', altre);
      if (e) out[f.id] = e;
    }
    return out;
  }, [prep, sigle]);

  const conferma = async () => {
    if (!prep) return;
    setSalvataggio(true);
    try {
      const ids = await salvaImport(
        struttura!.id,
        utenteId!,
        daImportare,
        prep.fornitoriNuovi.map((f) => ({ ...f, sigla: sigle[f.id] })),
      );
      notifications.show({ color: 'green', message: `Importate ${ids.length} fatture in ${struttura!.nome}.` });
      onChiudi();
    } catch (e) {
      setErrore((e as Error).message);
    } finally {
      setSalvataggio(false);
    }
  };

  return (
    <Modal opened onClose={onChiudi} title={`Importa fatture in ${struttura?.nome ?? ''}`} size="80rem">
      <Stack>
        <FileInput
          label="File delle fatture elettroniche"
          description="Anche molti insieme: .xml, .p7m (firmati) o archivi .zip. La lettura avviene sul dispositivo, anche senza rete."
          placeholder="Scegli i file…"
          accept=".xml,.p7m,.zip,application/xml,text/xml,application/zip,application/pkcs7-mime"
          multiple
          value={file}
          onChange={scegli}
          clearable
          size="md"
          data-aiuto="fatture.file"
        />
        {lettura && <Group><Loader size="sm" /><Text>Lettura dei file…</Text></Group>}
        {errore && <Alert color="red">{errore}</Alert>}

        {prep && (
          <>
            <Text fw={600} data-testid="riepilogo-import">
              {daImportare.length} {daImportare.length === 1 ? 'fattura da importare' : 'fatture da importare'}
              {bloccate.length > 0 && ` · ${bloccate.length} bloccate perché doppie`}
              {prep.scartati.length > 0 && ` · ${prep.scartati.length} file non letti`}
            </Text>

            {prep.fornitoriNuovi.length > 0 && (
              <Alert color="blue" title="Fornitori nuovi: conferma la sigla" data-aiuto="fatture.sigla">
                <Stack gap="xs">
                  <Text size="sm">
                    La sigla entra nel codice degli articoli di questo fornitore (es. 633028-{sigla(prep.fornitoriNuovi[0], sigle)}) e poi non
                    cambia più. È proposta dalle prime 3 lettere del nome, saltando forme come S.r.l. o F.lli; deve essere diversa per ogni fornitore.
                  </Text>
                  {prep.fornitoriNuovi.map((f) => (
                    <Group key={f.id} align="flex-start" wrap="wrap">
                      <TextInput
                        label={`${f.ragioneSociale} · ${f.idFiscale}`}
                        aria-label={`Sigla di ${f.ragioneSociale}`}
                        value={sigle[f.id] ?? ''}
                        onChange={(e) => setSigle({ ...sigle, [f.id]: e.currentTarget.value.toUpperCase() })}
                        error={erroriSigla[f.id]}
                        description={f.siglaBaseUsata ? `${f.siglaBaseUsata} è già di un altro fornitore: proposta un'alternativa.` : undefined}
                        maxLength={6}
                        w={320}
                      />
                    </Group>
                  ))}
                </Stack>
              </Alert>
            )}

            {prep.elementi.length > 0 && (
              <Table.ScrollContainer minWidth={620}>
                <Table striped data-testid="anteprima-import">
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Fattura</Table.Th><Table.Th>Esito</Table.Th><Table.Th ta="right">Righe</Table.Th>
                      <Table.Th ta="right">Imponibile</Table.Th><Table.Th ta="right">Totale</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {prep.elementi.map((e) => (
                      <Table.Tr key={e.chiave}>
                        <Table.Td>
                          <Text size="sm" fw={600}>{e.fattura.fornitore.ragioneSociale}</Text>
                          <Text size="sm">
                            {nomeTipoDocumento(e.fattura.tipoDocumento)} <span style={{ whiteSpace: 'nowrap' }}>n. {e.fattura.numero}</span>{' '}
                            <span style={{ whiteSpace: 'nowrap' }}>del {fData(e.fattura.data)}</span>
                          </Text>
                          <Text size="xs" c="dimmed" style={{ overflowWrap: 'anywhere' }}>{e.file.nome}</Text>
                        </Table.Td>
                        <Table.Td>
                          {e.doppione ? (
                            <Badge color="red" variant="light">Bloccata</Badge>
                          ) : e.fattura.avvisi.length ? (
                            <Badge color="orange" variant="light">Da importare · {e.fattura.avvisi.length} da guardare</Badge>
                          ) : (
                            <Badge color="green" variant="light">Da importare</Badge>
                          )}
                          {e.doppione && <Text size="xs" c="red">{e.doppione}</Text>}
                          {!e.doppione && e.fattura.avvisi.map((a) => <Text key={a} size="xs" c="orange">{a}</Text>)}
                        </Table.Td>
                        <Table.Td ta="right">{e.fattura.righe.length}</Table.Td>
                        <Table.Td ta="right" style={{ whiteSpace: 'nowrap' }}>{euro(e.fattura.imponibile)}</Table.Td>
                        <Table.Td ta="right" style={{ whiteSpace: 'nowrap' }}>{euro(e.fattura.totale)}</Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Table.ScrollContainer>
            )}

            {prep.scartati.length > 0 && (
              <Alert color="orange" title="File non letti">
                {prep.scartati.map((s) => <Text key={s.nome} size="sm">{s.nome}: {s.motivo}</Text>)}
              </Alert>
            )}
            {bloccate.length > 0 && (
              <Text size="sm" c="dimmed">
                Le fatture bloccate sono già state importate (anche in un'altra struttura che vedi). Se una è stata importata per errore,
                annullala dalla sua pagina e poi reimportala.
              </Text>
            )}
          </>
        )}

        <Group justify="flex-end">
          <Button variant="default" onClick={onChiudi} size="md">Annulla</Button>
          <Button
            color="green"
            size="md"
            onClick={conferma}
            loading={salvataggio}
            disabled={!daImportare.length || Object.keys(erroriSigla).length > 0}
            data-aiuto="fatture.conferma"
          >
            Importa {daImportare.length} {daImportare.length === 1 ? 'fattura' : 'fatture'}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

const sigla = (f: { id: string; siglaProposta: string }, sigle: Record<string, string>) => sigle[f.id] || f.siglaProposta;
