import { Alert, Badge, Button, Chip, Group, Menu, Modal, SegmentedControl, Select, Stack, Text, TextInput, Title, Tooltip } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { RiquadroAvvisiAllergeni } from '../components/AvvisiRicette';
import { CopiaPiatti, ScegliPiatti, TUTTO_IL_GIORNO, type RigaGiorno } from '../components/PiattiDelGiorno';
import { SelectConNuovo } from '../components/SelectConNuovo';
import { StampaCartellini } from '../components/StampaCartellini';
import { TabellaDati, type Colonna } from '../components/TabellaDati';
import { libroAllergeni, unisciPerServizio, type Libro, type PiattoLibro } from '../lib/calcoli/libro';
import { giornoSettimana, ricetteScelte } from '../lib/calcoli/piattiGiorno';
import { creaServizio, useServizi } from '../lib/dati/elenchi';
import { SQL_RICETTE, useDatiPiatti, useRicettari, type RicettaRiga } from '../lib/dati/ricette';
import { ALLERGENI, nomeAllergene } from '../lib/dominio';
import { data as formatoData, dataOra, oggiRoma } from '../lib/formato';
import { usePreferenza } from '../lib/preferenze';
import { useSessione } from '../lib/sessione';
import { esportaCartelliniCsv, esportaCartelliniExcel } from '../lib/stampa/cartelliniElettronici';
import { esportaLibroExcel, stampaLibroPdf } from '../lib/stampa/libroAllergeni';

// Fase 5c — libro allergeni (decisioni del 03/12/2026, docs/piano-fase-5.md punto 4-ter).
// - Completo (5c-1): tutti i piatti del ricettario dell'anno, tranne i «solo semilavorato».
// - Del giorno (5c-2): i piatti scelti per un giorno e un servizio (colazione, pranzo, cena…), con «Copia da…».
// Griglia piatti × 14 allergeni, PDF ed Excel; lingue in più scelte da chi stampa e ricordate per utente.

/** libro (PDF, Excel) o file per i cartellini elettronici (CSV, Excel) */
type Formato = 'pdf' | 'excel' | 'csv' | 'cartellini';

/** Lingue del libro scelte dall'utente (di base l'inglese), nell'ordine dell'elenco delle lingue. */
function useLingueLibro() {
  const { data: lingueDb } = useQuery<{ codice: string; nome: string }>('SELECT codice, nome FROM lingue WHERE attivo = 1 ORDER BY ordine, nome');
  const [preferenza, salva] = usePreferenza('Libro allergeni lingue');
  const lingue = useMemo(() => {
    let scelte: string[] = ['en'];
    try {
      const p = JSON.parse(preferenza ?? 'null');
      if (Array.isArray(p)) scelte = p.filter((x): x is string => typeof x === 'string');
    } catch {
      // preferenza rovinata: di base l'inglese
    }
    return lingueDb.map((l) => l.codice).filter((c) => scelte.includes(c));
  }, [preferenza, lingueDb]);
  return { lingueDb, lingue, salva: (v: string[]) => salva(JSON.stringify(v)) };
}

/** Ore dei cambi di righe e avvisi per le ricette di un ricettario (per «aggiornato al»). */
function useCambi(ricettarioId: string) {
  const { data: cambiRighe } = useQuery<{ ricetta_id: string; quando: string }>(
    `SELECT rr.ricetta_id, max(rr.modificato_il) AS quando FROM righe_ricetta rr JOIN ricette r ON r.id = rr.ricetta_id
      WHERE r.ricettario_id = ? GROUP BY rr.ricetta_id`, [ricettarioId],
  );
  const { data: cambiAvvisi } = useQuery<{ ricetta_id: string; quando: string }>(
    `SELECT a.ricetta_id, max(a.modificato_il) AS quando FROM avvisi_allergeni a JOIN ricette r ON r.id = a.ricetta_id
      WHERE r.ricettario_id = ? AND a.annullato = 0 GROUP BY a.ricetta_id`, [ricettarioId],
  );
  return useMemo(() => {
    const cambi = new Map<string, string[]>();
    for (const c of [...cambiRighe, ...cambiAvvisi]) cambi.set(c.ricetta_id, [...(cambi.get(c.ricetta_id) ?? []), c.quando]);
    return cambi;
  }, [cambiRighe, cambiAvvisi]);
}

export function LibroAllergeni() {
  const { struttura, compilaMenu, utenteId } = useSessione();
  const [parametri, setParametri] = useSearchParams();
  const cambia = (k: string, v: string) => {
    const p = new URLSearchParams(parametri);
    p.set(k, v);
    setParametri(p, { replace: true });
  };
  const vista = parametri.get('vista') === 'giorno' ? 'giorno' : 'completo';
  const oggi = oggiRoma();
  const giorno = /^\d{4}-\d{2}-\d{2}$/.test(parametri.get('data') ?? '') ? parametri.get('data')! : oggi;
  const servizi = useServizi();
  // «Tutto il giorno» (richiesta dell'utente del 04/12/2026): tutti i servizi insieme, libro diviso per servizio
  const tuttoIlGiorno = parametri.get('servizio') === TUTTO_IL_GIORNO;
  const servizioId = tuttoIlGiorno ? TUTTO_IL_GIORNO : (servizi.find((s) => s.value === parametri.get('servizio'))?.value ?? servizi[0]?.value ?? '');
  const nomeServizio = tuttoIlGiorno ? 'Tutto il giorno' : (servizi.find((s) => s.value === servizioId)?.label ?? '');
  const serviziScelti = useMemo(() => (tuttoIlGiorno ? servizi : servizi.filter((s) => s.value === servizioId)), [tuttoIlGiorno, servizi, servizioId]);

  const ricettari = useRicettari(struttura?.id ?? null);
  const annoOggi = Number(oggi.slice(0, 4));
  const annoScelto = vista === 'giorno'
    ? Number(giorno.slice(0, 4))
    : Number(parametri.get('anno')) || (ricettari.find((r) => r.anno === annoOggi)?.anno ?? ricettari[0]?.anno ?? annoOggi);
  const ricettario = ricettari.find((r) => r.anno === annoScelto) ?? null;
  const anni = [...new Set(ricettari.map((r) => r.anno))].sort((a, b) => b - a);

  const { data: ricette } = useQuery<RicettaRiga>(SQL_RICETTE, [ricettario?.id ?? '']);
  const dati = useDatiPiatti(ricettario?.id ?? null, struttura?.id ?? null);
  const cambi = useCambi(ricettario?.id ?? '');
  const { data: righeGiorno } = useQuery<RigaGiorno>(
    'SELECT id, ricetta_id, attivo, servizio_id FROM piatti_del_giorno WHERE struttura_id = ? AND data = ?',
    [struttura?.id ?? '', giorno],
  );
  const scelte = useMemo(
    () => ricetteScelte(righeGiorno.filter((r) => serviziScelti.some((s) => s.value === r.servizio_id))),
    [righeGiorno, serviziScelti],
  );
  // piatti scelti che non sono più nel ricettario (ricetta tolta dopo la scelta)
  const fuori = [...scelte].filter((id) => !ricette.some((r) => r.id === id)).length;
  const libro = useMemo(() => {
    if (vista !== 'giorno') return libroAllergeni(ricette, dati, cambi);
    if (!tuttoIlGiorno) return libroAllergeni(ricette, dati, cambi, scelte);
    return unisciPerServizio(servizi.map((s) => ({
      servizio: s.label,
      libro: libroAllergeni(ricette, dati, cambi, ricetteScelte(righeGiorno.filter((r) => r.servizio_id === s.value))),
    })));
  }, [ricette, dati, cambi, vista, scelte, tuttoIlGiorno, servizi, righeGiorno]);

  const [scegli, setScegli] = useState(false);
  const [copia, setCopia] = useState(false);

  if (!struttura) return <Text>Nessuna struttura disponibile.</Text>;
  const titolo = vista === 'giorno' ? 'Libro allergeni del giorno' : 'Libro allergeni';
  const sottotitolo = vista === 'giorno'
    ? (tuttoIlGiorno
      ? `${struttura.nome} · ${giornoSettimana(giorno)} ${formatoData(giorno)} · tutto il giorno`
      : `${struttura.nome} · ${nomeServizio} di ${giornoSettimana(giorno)} ${formatoData(giorno)}`)
    : `${struttura.nome} ${annoScelto}`;

  return (
    <Stack>
      <Group justify="space-between" wrap="wrap">
        <Group gap="sm">
          <Title order={2}>Libro allergeni</Title>
          <SegmentedControl
            data-aiuto="libro.vista"
            value={vista}
            onChange={(v) => cambia('vista', v)}
            data={[{ value: 'completo', label: 'Completo' }, { value: 'giorno', label: 'Del giorno' }]}
          />
        </Group>
      </Group>
      {/* avvisi di cambio degli allergeni dei piatti (spostati qui da «Oggi» il 06/12/2026) */}
      <RiquadroAvvisiAllergeni />

      {vista === 'completo' ? (
        anni.length > 0 && (
          <Select
            aria-label="Anno del ricettario"
            data-aiuto="libro.anno"
            data={anni.map((a) => ({ value: String(a), label: `${struttura.nome} ${a}` }))}
            value={String(annoScelto)}
            onChange={(v) => v && cambia('anno', v)}
            allowDeselect={false}
            w={240}
          />
        )
      ) : (
        <Group align="flex-end" wrap="wrap" data-aiuto="libro.giorno">
          <TextInput type="date" label="Giorno" value={giorno} onChange={(e) => e.currentTarget.value && cambia('data', e.currentTarget.value)} w={170} />
          <Button variant="default" onClick={() => cambia('data', oggi)}>Oggi</Button>
          <SelectConNuovo
            label="Servizio"
            data={[{ value: TUTTO_IL_GIORNO, label: 'Tutto il giorno' }, ...servizi]}
            value={servizioId || null}
            onChange={(v) => v && cambia('servizio', v)}
            allowDeselect={false}
            w={200}
            data-aiuto="libro.servizio"
            nuovaVoce={compilaMenu && utenteId ? { titolo: 'Nuovo servizio', crea: (t) => creaServizio(t, utenteId) } : undefined}
          />
          {compilaMenu && ricettario && servizioId && (
            <>
              <Button onClick={() => setScegli(true)} data-aiuto="libro.scegli">Scegli i piatti</Button>
              <Button variant="light" onClick={() => setCopia(true)} data-aiuto="libro.copia">Copia da…</Button>
            </>
          )}
        </Group>
      )}

      {!ricettario ? (
        <Alert color="blue" title={`Nessun ricettario ${annoScelto}`}>
          Il libro allergeni si fa dal ricettario della stagione: aprilo dalla pagina Ricettario (economo e chef).
        </Alert>
      ) : vista === 'giorno' && !scelte.size ? (
        <Alert color="blue" title={`Nessun piatto per ${nomeServizio.toLowerCase()} di ${giornoSettimana(giorno)} ${formatoData(giorno)}`}>
          {compilaMenu
            ? '«Scegli i piatti» per spuntarli dal ricettario, oppure «Copia da…» per riprendere quelli di un altro giorno (es. lo stesso giorno della settimana scorsa) e poi ritoccarli.'
            : 'I piatti del giorno li scelgono economo, chef e ricevimento.'}
        </Alert>
      ) : (
        <VistaLibro libro={libro} titolo={titolo} sottotitolo={sottotitolo} idTabella={vista === 'giorno' ? 'libro-allergeni-giorno' : 'libro-allergeni'} fuori={fuori} />
      )}

      {scegli && ricettario && (
        <ScegliPiatti ricette={ricette} righe={righeGiorno} struttura={struttura.id} data={giorno} servizi={serviziScelti}
          titolo={`${nomeServizio} di ${giornoSettimana(giorno)} ${formatoData(giorno)}`} onChiudi={() => setScegli(false)} />
      )}
      {copia && ricettario && (
        <CopiaPiatti ricette={ricette} righe={righeGiorno} struttura={struttura.id} data={giorno} servizi={serviziScelti}
          tuttoIlGiorno={tuttoIlGiorno} tuttiIServizi={servizi} titolo={`${nomeServizio} di ${giornoSettimana(giorno)} ${formatoData(giorno)}`} onChiudi={() => setCopia(false)} />
      )}
    </Stack>
  );
}

function VistaLibro({ libro, titolo, sottotitolo, idTabella, fuori }: { libro: Libro; titolo: string; sottotitolo: string; idTabella: string; fuori: number }) {
  const { profilo } = useSessione();
  const navigate = useNavigate();
  const { lingueDb, lingue, salva } = useLingueLibro();
  const [chiedi, setChiedi] = useState<Formato | null>(null);
  const [lavoro, setLavoro] = useState(false);
  const [cartellini, setCartellini] = useState(false);

  const esegui = async (f: Formato) => {
    setChiedi(null);
    setLavoro(true);
    try {
      const o = { titolo, sottotitolo, lingue, utente: profilo?.nome ?? '' };
      if (f === 'pdf') await stampaLibroPdf(libro, o);
      else if (f === 'excel') await esportaLibroExcel(libro, o);
      else if (f === 'csv') esportaCartelliniCsv(libro, lingueDb, sottotitolo);
      else await esportaCartelliniExcel(libro, lingueDb, sottotitolo, o.utente);
    } catch (e) {
      notifications.show({ color: 'red', message: `Non è stato possibile preparare il file: ${(e as Error).message}` });
    } finally {
      setLavoro(false);
    }
  };
  // prima di stampare o esportare: quanti piatti sono da verificare (decisione del 03/12/2026)
  const prepara = (f: Formato) => (libro.daVerificare ? setChiedi(f) : esegui(f));

  const colonne: Colonna<PiattoLibro>[] = [
    ...(libro.perServizio ? [{ chiave: 'servizio', titolo: 'Servizio', valore: (p: PiattoLibro) => p.servizio ?? '', filtro: 'elenco' as const }] : []),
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
    { chiave: 'codice', titolo: 'Codice', valore: (p) => p.codice, filtro: 'testo', nascosta: true },
  ];

  return (
    <>
      <Group justify="space-between" wrap="wrap">
        <Group gap="xs" data-aiuto="libro.lingue">
          <Text size="sm">Lingue del libro:</Text>
          <Chip checked disabled size="sm">Italiano</Chip>
          <Chip.Group multiple value={lingue} onChange={salva}>
            <Group gap="xs">
              {lingueDb.map((l) => <Chip key={l.codice} value={l.codice} size="sm">{l.nome}</Chip>)}
            </Group>
          </Chip.Group>
        </Group>
        {libro.piatti.length > 0 && (
          <Group gap="xs">
            <Button size="md" onClick={() => prepara('pdf')} loading={lavoro} data-aiuto="libro.pdf">Stampa il libro (PDF)</Button>
            <Button size="md" variant="light" onClick={() => prepara('excel')} loading={lavoro} data-aiuto="libro.excel">Libro in Excel</Button>
            <Button size="md" variant="light" onClick={() => setCartellini(true)} data-aiuto="libro.cartellini-stampati">Stampa i cartellini</Button>
            <Menu position="bottom-end">
              <Menu.Target>
                <Button size="md" variant="light" loading={lavoro} data-aiuto="libro.cartellini">Per i cartellini elettronici</Button>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Label>Un piatto per riga, con il codice fisso</Menu.Label>
                <Menu.Item onClick={() => prepara('csv')}>File CSV</Menu.Item>
                <Menu.Item onClick={() => prepara('cartellini')}>File Excel</Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>
        )}
      </Group>
      <Text size="sm" c="dimmed" data-aiuto="libro.aggiornato">
        {libro.piatti.length} piatti · aggiornato al {libro.aggiornatoAl ? dataOra(libro.aggiornatoAl) : '—'}. Gli allergeni si calcolano
        dalle ricette con le marche presenti in magazzino: il libro è sempre quello di adesso.
      </Text>
      {fuori > 0 && (
        <Alert color="orange" variant="light">
          {fuori === 1 ? '1 piatto scelto non è più' : `${fuori} piatti scelti non sono più`} nel ricettario: non compare nel libro.
        </Alert>
      )}
      {libro.daVerificare > 0 && (
        <Alert color="red" variant="light" title={`${libro.daVerificare === 1 ? '1 piatto ha' : `${libro.daVerificare} piatti hanno`} allergeni da verificare`} data-testid="libro-da-verificare">
          Compaiono in rosso con gli allergeni noti finora. Tocca il piatto per vedere il perché: di solito un prodotto con la
          scheda allergeni da confermare (lo conferma l'economo in «Allergeni dei prodotti») o un ingrediente senza prodotti.
        </Alert>
      )}
      <TabellaDati
        id={idTabella}
        titolo={`${titolo} ${sottotitolo}`}
        colonne={colonne}
        righe={libro.piatti}
        chiave={(p) => `${p.servizio ?? ''}:${p.id}`}
        onRiga={(p) => navigate(`/ricette/${p.id}`)}
        minWidth={1100}
        limite={500}
        vuoto="Nessun piatto."
      />
      {cartellini && <StampaCartellini libro={libro} titolo={sottotitolo} onChiudi={() => setCartellini(false)} />}
      <Modal opened={!!chiedi} onClose={() => setChiedi(null)} title="Ci sono piatti da verificare" centered>
        <Stack>
          <Text size="sm">
            {libro.daVerificare === 1 ? '1 piatto ha' : `${libro.daVerificare} piatti hanno`} allergeni da verificare:{' '}
            {chiedi === 'csv' || chiedi === 'cartellini'
              ? 'nel file hanno «Da verificare: Sì» e gli allergeni noti finora. Meglio controllarli prima di caricare i cartellini.'
              : 'nel libro compaiono in rosso, con la scritta «da verificare» e gli allergeni noti finora.'}
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setChiedi(null)}>Annulla</Button>
            <Button onClick={() => chiedi && esegui(chiedi)}>{chiedi === 'pdf' ? 'Stampa lo stesso' : 'Esporta lo stesso'}</Button>
          </Group>
        </Stack>
      </Modal>
    </>
  );
}
