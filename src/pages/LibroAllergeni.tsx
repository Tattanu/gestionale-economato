import { Alert, Badge, Button, Chip, Group, Modal, Select, Stack, Text, Title, Tooltip } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { TabellaDati, type Colonna } from '../components/TabellaDati';
import { libroAllergeni, type PiattoLibro } from '../lib/calcoli/libro';
import { SQL_RICETTE, useDatiPiatti, useRicettari, type RicettaRiga } from '../lib/dati/ricette';
import { ALLERGENI, nomeAllergene } from '../lib/dominio';
import { dataOra, oggiRoma } from '../lib/formato';
import { usePreferenza } from '../lib/preferenze';
import { useSessione } from '../lib/sessione';
import { esportaLibroExcel, stampaLibroPdf } from '../lib/stampa/libroAllergeni';

// Fase 5c-1 — libro allergeni completo (decisioni del 03/12/2026, docs/piano-fase-5.md punto 4-ter): tutti i piatti
// del ricettario dell'anno (tranne i «solo semilavorato»), griglia piatti × 14 allergeni, PDF ed Excel. Le lingue in
// più si scelgono qui e restano ricordate per l'utente (di base l'inglese).

type Formato = 'pdf' | 'excel';

export function LibroAllergeni() {
  const { struttura, profilo } = useSessione();
  const navigate = useNavigate();
  const [parametri, setParametri] = useSearchParams();
  const ricettari = useRicettari(struttura?.id ?? null);
  const annoOggi = Number(oggiRoma().slice(0, 4));
  const annoScelto = Number(parametri.get('anno')) || (ricettari.find((r) => r.anno === annoOggi)?.anno ?? ricettari[0]?.anno ?? annoOggi);
  const ricettario = ricettari.find((r) => r.anno === annoScelto) ?? null;

  const { data: lingueDb } = useQuery<{ codice: string; nome: string }>('SELECT codice, nome FROM lingue WHERE attivo = 1 ORDER BY ordine, nome');
  const [preferenza, salvaPreferenza] = usePreferenza('Libro allergeni lingue');
  const lingue = useMemo(() => {
    let scelte: string[] = ['en'];
    try {
      const p = JSON.parse(preferenza ?? 'null');
      if (Array.isArray(p)) scelte = p.filter((x): x is string => typeof x === 'string');
    } catch {
      // preferenza rovinata: di base l'inglese
    }
    // nell'ordine delle lingue dell'elenco, solo quelle attive
    return lingueDb.map((l) => l.codice).filter((c) => scelte.includes(c));
  }, [preferenza, lingueDb]);

  const { data: ricette } = useQuery<RicettaRiga>(SQL_RICETTE, [ricettario?.id ?? '']);
  const dati = useDatiPiatti(ricettario?.id ?? null, struttura?.id ?? null);
  const { data: cambiRighe } = useQuery<{ ricetta_id: string; quando: string }>(
    `SELECT rr.ricetta_id, max(rr.modificato_il) AS quando FROM righe_ricetta rr JOIN ricette r ON r.id = rr.ricetta_id
      WHERE r.ricettario_id = ? GROUP BY rr.ricetta_id`, [ricettario?.id ?? ''],
  );
  const { data: cambiAvvisi } = useQuery<{ ricetta_id: string; quando: string }>(
    `SELECT a.ricetta_id, max(a.modificato_il) AS quando FROM avvisi_allergeni a JOIN ricette r ON r.id = a.ricetta_id
      WHERE r.ricettario_id = ? AND a.annullato = 0 GROUP BY a.ricetta_id`, [ricettario?.id ?? ''],
  );
  const libro = useMemo(() => {
    const cambi = new Map<string, string[]>();
    for (const c of [...cambiRighe, ...cambiAvvisi]) cambi.set(c.ricetta_id, [...(cambi.get(c.ricetta_id) ?? []), c.quando]);
    return libroAllergeni(ricette, dati, cambi);
  }, [ricette, dati, cambiRighe, cambiAvvisi]);

  const [chiedi, setChiedi] = useState<Formato | null>(null);
  const [lavoro, setLavoro] = useState(false);
  const anni = [...new Set(ricettari.map((r) => r.anno))].sort((a, b) => b - a);

  if (!struttura) return <Text>Nessuna struttura disponibile.</Text>;
  const sottotitolo = `${struttura.nome} ${annoScelto}`;

  const esegui = async (f: Formato) => {
    setChiedi(null);
    setLavoro(true);
    try {
      const o = { titolo: 'Libro allergeni', sottotitolo, lingue, utente: profilo?.nome ?? '' };
      if (f === 'pdf') await stampaLibroPdf(libro, o);
      else await esportaLibroExcel(libro, o);
    } catch (e) {
      notifications.show({ color: 'red', message: `Non è stato possibile preparare il file: ${(e as Error).message}` });
    } finally {
      setLavoro(false);
    }
  };
  // prima di stampare o esportare: quanti piatti sono da verificare (decisione del 03/12/2026)
  const prepara = (f: Formato) => (libro.daVerificare ? setChiedi(f) : esegui(f));

  const colonne: Colonna<PiattoLibro>[] = [
    { chiave: 'categoria', titolo: 'Categoria', valore: (p) => p.categoria, filtro: 'elenco' },
    {
      chiave: 'nome', titolo: 'Piatto', valore: (p) => p.nome, filtro: 'testo', sempre: true,
      mostra: (p) => (
        <div>
          <Text size="sm" fw={600} c={p.daVerificare ? 'red' : undefined}>{p.nome}</Text>
          {lingue.map((l) => p.nomi[l] && <Text key={l} size="xs" c="dimmed" fs="italic">{p.nomi[l]}</Text>)}
          {p.daVerificare && (
            <Tooltip label={p.motivi.join(' · ')} multiline w={320}>
              <Badge color="red" variant="light" size="sm">da verificare</Badge>
            </Tooltip>
          )}
        </div>
      ),
    },
    ...ALLERGENI.map((a): Colonna<PiattoLibro> => ({
      chiave: a.codice,
      titolo: a.nome,
      valore: (p) => (p.allergeni.includes(a.codice) ? '●' : ''),
      mostra: (p) => (p.allergeni.includes(a.codice) ? <Text ta="center" c={p.daVerificare ? 'red' : undefined} aria-label={nomeAllergene(a.codice)}>●</Text> : null),
      filtro: 'elenco',
      nowrap: true,
    })),
    { chiave: 'verifica', titolo: 'Da verificare', valore: (p) => (p.daVerificare ? `Sì: ${p.motivi.join('; ')}` : ''), filtro: 'testo', nascosta: true },
    { chiave: 'cambio', titolo: 'Ultimo cambio', tipo: 'dataOra', valore: (p) => p.ultimoCambio ?? '' },
  ];

  return (
    <Stack>
      <Group justify="space-between" wrap="wrap">
        <Group gap="sm">
          <Title order={2}>Libro allergeni</Title>
          {anni.length > 0 && (
            <Select
              aria-label="Anno del ricettario"
              data-aiuto="libro.anno"
              data={anni.map((a) => ({ value: String(a), label: `${struttura.nome} ${a}` }))}
              value={String(annoScelto)}
              onChange={(v) => v && setParametri({ anno: v }, { replace: true })}
              allowDeselect={false}
              w={240}
            />
          )}
        </Group>
        {ricettario && libro.piatti.length > 0 && (
          <Group gap="xs">
            <Button size="md" onClick={() => prepara('pdf')} loading={lavoro} data-aiuto="libro.pdf">Stampa il libro (PDF)</Button>
            <Button size="md" variant="light" onClick={() => prepara('excel')} loading={lavoro} data-aiuto="libro.excel">Libro in Excel</Button>
          </Group>
        )}
      </Group>

      {!ricettario ? (
        <Alert color="blue" title={`Nessun ricettario ${annoScelto}`}>
          Il libro allergeni si fa dal ricettario della stagione: aprilo dalla pagina Ricettario (economo e chef).
        </Alert>
      ) : (
        <>
          <Group gap="lg" data-aiuto="libro.lingue">
            <Text size="sm">Lingue del libro:</Text>
            <Chip checked disabled size="sm">Italiano</Chip>
            <Chip.Group multiple value={lingue} onChange={(v) => salvaPreferenza(JSON.stringify(v))}>
              <Group gap="xs">
                {lingueDb.map((l) => <Chip key={l.codice} value={l.codice} size="sm">{l.nome}</Chip>)}
              </Group>
            </Chip.Group>
          </Group>
          <Text size="sm" c="dimmed" data-aiuto="libro.aggiornato">
            {libro.piatti.length} piatti · aggiornato al {libro.aggiornatoAl ? dataOra(libro.aggiornatoAl) : '—'}. Gli allergeni si calcolano
            dalle ricette con le marche presenti in magazzino: il libro è sempre quello di adesso. Le ricette segnate «solo
            semilavorato» non compaiono.
          </Text>
          {libro.daVerificare > 0 && (
            <Alert color="red" variant="light" title={`${libro.daVerificare === 1 ? '1 piatto ha' : `${libro.daVerificare} piatti hanno`} allergeni da verificare`} data-testid="libro-da-verificare">
              Compaiono in rosso con gli allergeni noti finora. Tocca il piatto per vedere il perché: di solito un prodotto con la
              scheda allergeni da confermare (lo conferma l'economo in «Allergeni dei prodotti») o un ingrediente senza prodotti.
            </Alert>
          )}
          <TabellaDati
            id="libro-allergeni"
            titolo={`Libro allergeni ${sottotitolo}`}
            colonne={colonne}
            righe={libro.piatti}
            chiave={(p) => p.id}
            onRiga={(p) => navigate(`/ricette/${p.id}`)}
            minWidth={1100}
            limite={500}
            vuoto="Nessun piatto nel ricettario."
          />
        </>
      )}

      <Modal opened={!!chiedi} onClose={() => setChiedi(null)} title="Ci sono piatti da verificare" centered>
        <Stack>
          <Text size="sm">
            {libro.daVerificare === 1 ? '1 piatto ha' : `${libro.daVerificare} piatti hanno`} allergeni da verificare: nel libro
            compaiono in rosso, con la scritta «da verificare» e gli allergeni noti finora.
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setChiedi(null)}>Annulla</Button>
            <Button onClick={() => chiedi && esegui(chiedi)}>{chiedi === 'pdf' ? 'Stampa lo stesso' : 'Esporta lo stesso'}</Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  );
}
