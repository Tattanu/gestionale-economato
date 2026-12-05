import { Alert, Badge, Button, Group, Modal, Paper, SimpleGrid, Stack, Text, Textarea, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { StampaDocumento } from '../../components/StampaDocumento';
import { CaricoFattura } from './CaricoFattura';
import { NotaCredito } from './NotaCredito';
import { TabellaDati, type Colonna } from '../../components/TabellaDati';
import { nomeTipoDocumento, type DdtLetto, type RiepilogoIva, type Sconto } from '../../lib/fatture/fatturapa';
import { data as fData, dataOra, euro, numero, prezzo, quantita } from '../../lib/formato';
import { aggiorna } from '../../lib/scrittura';
import { useSessione } from '../../lib/sessione';
import { STATI_FATTURA } from '../../lib/dominio';
import { Big } from '../../lib/decimale';
import { percentuale } from '../../lib/listini/riferimento';
import { supabase } from '../../lib/supabase';

interface FatturaDettaglio {
  id: string;
  tipo_documento: string;
  numero: string;
  data: string;
  imponibile: string;
  imposta: string;
  totale: string;
  riepilogo_iva: string;
  ddt: string;
  fatture_collegate: string;
  causale: string | null;
  nome_file: string;
  file_id: string;
  avvisi: string;
  stato: string;
  motivo_annullo: string | null;
  creato_il: string;
  fornitore: string | null;
  id_fiscale: string | null;
  sigla: string | null;
  autore: string | null;
  struttura_id: string;
  tipo_nota: string | null;
  fornitore_id: string;
}

interface RigaF {
  id: string;
  numero_linea: number;
  tipo_cessione: string | null;
  codice: string | null;
  descrizione: string;
  quantita: string | null;
  unita_misura: string | null;
  prezzo_unitario: string;
  sconti: string;
  prezzo_totale: string;
  aliquota_iva: string;
  natura: string | null;
  ddt_numero: string | null;
  ddt_data: string | null;
  tipo_riga: string | null;
  articolo: string | null;
  prezzo_riferimento: string | null;
  riferimento_origine: string | null;
  scostamento_percento: string | null;
  fuori_soglia: number | null;
  anomalia_vista: number | null;
  nota_anomalia: string | null;
}

function json<T>(t: string | null | undefined, vuoto: T): T {
  try {
    return (JSON.parse(t ?? '') as T) ?? vuoto;
  } catch {
    return vuoto;
  }
}

const TIPI_CESSIONE: Record<string, string> = { SC: 'sconto', PR: 'premio', AB: 'abbuono', AC: 'spesa accessoria' };

const testoSconti = (r: RigaF) =>
  json<Sconto[]>(r.sconti, [])
    .map((s) => `${s.tipo === 'MG' ? '+' : '−'}${s.percentuale !== null ? `${numero(s.percentuale, 2).replace(/,00$/, '')}%` : euro(s.importo)}`)
    .join(' ');

const COLONNE_RIGHE: Colonna<RigaF>[] = [
  { chiave: 'n', titolo: 'N.', tipo: 'numero', valore: (r) => r.numero_linea },
  { chiave: 'codice', titolo: 'Codice', valore: (r) => r.codice, nowrap: true,
    aiuto: 'Codice prodotto del fornitore (tra i codici della riga si scarta l\'EAN, cioè il codice a barre). Vuoto: riga senza codice, es. trasporto.' },
  { chiave: 'descrizione', titolo: 'Descrizione', valore: (r) => r.descrizione,
    mostra: (r) => <>{r.descrizione}{r.tipo_cessione && <Badge ml={6} size="xs" variant="outline">{TIPI_CESSIONE[r.tipo_cessione] ?? r.tipo_cessione}</Badge>}</> },
  { chiave: 'quantita', titolo: 'Quantità', tipo: 'quantita', valore: (r) => r.quantita, testo: (r) => (r.quantita ? quantita(r.quantita) : '') },
  { chiave: 'um', titolo: 'U.M.', valore: (r) => r.unita_misura, filtro: 'elenco' },
  { chiave: 'prezzo', titolo: 'Prezzo unitario', tipo: 'euro', valore: (r) => r.prezzo_unitario, testo: (r) => prezzo(r.prezzo_unitario),
    aiuto: 'Come scritto in fattura, fino a 8 decimali.' },
  { chiave: 'sconti', titolo: 'Sconti', valore: (r) => testoSconti(r), aiuto: 'Sconti (−) e maggiorazioni (+) della riga, applicati uno dopo l\'altro sul prezzo unitario.' },
  { chiave: 'importo', titolo: 'Importo', tipo: 'euro', valore: (r) => r.prezzo_totale, aiuto: 'Importo della riga senza IVA.' },
  { chiave: 'iva', titolo: 'IVA %', tipo: 'numero', valore: (r) => r.aliquota_iva, testo: (r) => `${numero(r.aliquota_iva, 2).replace(/,00$/, '')}%${r.natura ? ` ${r.natura}` : ''}` },
  { chiave: 'ddt', titolo: 'DDT', valore: (r) => (r.ddt_numero ? `${r.ddt_numero} del ${fData(r.ddt_data)}` : ''), nowrap: true,
    aiuto: 'Documento di trasporto con cui è arrivata la merce di questa riga.' },
  { chiave: 'carico', titolo: 'Carico', valore: (r) => (r.tipo_riga === 'merce' ? 'merce' : r.tipo_riga === 'non_magazzino' ? 'costo a parte' : ''), filtro: 'elenco',
    aiuto: 'Dopo il carico: «merce» è entrata in magazzino; «costo a parte» è un costo della fattura fuori da giacenze e budget (trasporto, contributi, sconti).' },
  { chiave: 'articolo', titolo: 'Articolo', valore: (r) => r.articolo, aiuto: 'L\'articolo interno a cui è stata abbinata la riga al carico.' },
  { chiave: 'riferimento', titolo: 'Prezzo di riferimento', tipo: 'euro', valore: (r) => r.prezzo_riferimento,
    testo: (r) => (r.prezzo_riferimento ? `${prezzo(r.prezzo_riferimento)} (${r.riferimento_origine === 'listino' ? 'listino' : 'ultimo pagato'})` : ''),
    aiuto: 'Al carico: il prezzo di listino valido alla data della fattura, oppure (se il codice non è a listino) l\'ultimo prezzo pagato a questo fornitore.' },
  { chiave: 'scostamento', titolo: 'Scostamento', tipo: 'percentuale', decimali: 2, valore: (r) => r.scostamento_percento,
    testo: (r) => (r.scostamento_percento ? `${percentuale(new Big(r.scostamento_percento))}${r.fuori_soglia ? ' fuori soglia' : ''}${r.nota_anomalia ? ` — ${r.nota_anomalia}` : ''}` : ''),
    mostra: (r) => (r.scostamento_percento ? (
      <Text span size="sm" c={r.fuori_soglia ? 'orange.8' : undefined} fw={r.fuori_soglia ? 700 : undefined}>
        {percentuale(new Big(r.scostamento_percento))}{r.fuori_soglia ? ' ⚠' : ''}{r.nota_anomalia ? ` — ${r.nota_anomalia}` : ''}
      </Text>
    ) : null),
    aiuto: 'Differenza del prezzo pagato (importo / quantità, sconti compresi) dal riferimento. ⚠ = oltre la soglia della struttura: chi ha caricato l\'ha vista, con l\'eventuale nota.' },
];

const COLONNE_IVA: Colonna<RiepilogoIva>[] = [
  { chiave: 'aliquota', titolo: 'Aliquota', tipo: 'numero', valore: (r) => r.aliquota, testo: (r) => `${numero(r.aliquota, 2).replace(/,00$/, '')}%${r.natura ? ` (${r.natura})` : ''}` },
  { chiave: 'imponibile', titolo: 'Imponibile', tipo: 'euro', valore: (r) => r.imponibile },
  { chiave: 'imposta', titolo: 'Imposta', tipo: 'euro', valore: (r) => r.imposta },
];

export function Fattura() {
  const { id } = useParams();
  const { lavoraFatture, utenteId } = useSessione();
  const [annulla, setAnnulla] = useState(false);
  const [scarico, setScarico] = useState(false);
  const { data: fatture } = useQuery<FatturaDettaglio>(
    `SELECT f.*, fo.ragione_sociale AS fornitore, fo.id_fiscale, fo.sigla, u.nome AS autore
       FROM fatture f LEFT JOIN fornitori fo ON fo.id = f.fornitore_id LEFT JOIN utenti u ON u.id = f.creato_da
      WHERE f.id = ?`,
    [id ?? ''],
  );
  const { data: righe } = useQuery<RigaF>(
    `SELECT rf.*, a.codice || ' ' || a.descrizione AS articolo
       FROM righe_fattura rf LEFT JOIN articoli a ON a.id = rf.articolo_id
      WHERE rf.fattura_id = ? ORDER BY rf.numero_linea`,
    [id ?? ''],
  );
  const { data: carichi } = useQuery<{ id: string; tipo: string; numero: number | null; anno: number | null; data: string; numero_ddt: string | null }>(
    'SELECT id, tipo, numero, anno, data, numero_ddt FROM documenti WHERE fattura_id = ? AND annullato = 0 ORDER BY data',
    [id ?? ''],
  );
  const f = fatture[0];
  if (!f) return <Text c="dimmed">Fattura non trovata su questo dispositivo.</Text>;

  const avvisi = json<string[]>(f.avvisi, []);
  const ddt = json<DdtLetto[]>(f.ddt, []);
  const collegate = json<{ numero: string; data: string | null }[]>(f.fatture_collegate, []);
  const riepilogo = json<RiepilogoIva[]>(f.riepilogo_iva, []);
  const stato = STATI_FATTURA[f.stato] ?? { etichetta: f.stato, colore: 'gray' };
  const titolo = `${nomeTipoDocumento(f.tipo_documento)} ${f.numero} del ${fData(f.data)}`;

  const scaricaOriginale = async () => {
    setScarico(true);
    try {
      const { data, error } = await supabase.from('fatture_file').select('nome_file, formato, contenuto_base64').eq('id', f.file_id).maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('il file non è ancora arrivato nel cloud (aspetta «Sincronizzato»).');
      const bin = atob(data.contenuto_base64);
      const b = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([b], { type: data.formato === 'p7m' ? 'application/pkcs7-mime' : 'application/xml' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = (data.nome_file as string).split(' › ').pop()!;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      notifications.show({ color: 'red', title: 'File non scaricato', message: `Serve la connessione internet: ${(e as Error).message}` });
    } finally {
      setScarico(false);
    }
  };

  return (
    <Stack>
      <Group justify="space-between" wrap="wrap" align="flex-start">
        <Stack gap={2}>
          <Title order={2}>{titolo}</Title>
          {/* div e non p: dentro c'è l'etichetta della sigla (un div non può stare in un paragrafo) */}
          <Text component="div">
            {f.fornitore} · {f.id_fiscale}
            {f.sigla && <Badge ml="xs" variant="outline" data-aiuto="fattura.sigla">sigla {f.sigla}</Badge>}
          </Text>
        </Stack>
        <Group>
          <Badge size="lg" color={stato.colore} variant="light">{stato.etichetta}</Badge>
          <StampaDocumento tipo="fattura" id={f.id} />
          <Button variant="default" onClick={scaricaOriginale} loading={scarico} data-aiuto="fattura.originale">
            Scarica il file originale
          </Button>
          {lavoraFatture && f.stato === 'da_caricare' && (
            <Button color="red" variant="light" onClick={() => setAnnulla(true)} data-aiuto="fattura.annulla">
              Annulla fattura
            </Button>
          )}
        </Group>
      </Group>

      {f.stato === 'annullata' && <Alert color="gray" title="Fattura annullata">Motivo: {f.motivo_annullo}</Alert>}
      {avvisi.length > 0 && (
        <Alert color="orange" title="Controlli dei conti da guardare" data-testid="avvisi-fattura">
          {avvisi.map((a) => <Text key={a} size="sm">{a}</Text>)}
          <Text size="sm" mt="xs">I dati sono quelli scritti nel file del fornitore; confrontali con la copia di cortesia e, se serve, chiedi al fornitore una nota di credito o di debito.</Text>
        </Alert>
      )}

      <SimpleGrid cols={{ base: 1, xs: 3 }}>
        <Riquadro titolo="Imponibile" valore={euro(f.imponibile)} nota="senza IVA: il costo per il magazzino" />
        <Riquadro titolo="IVA" valore={euro(f.imposta)} />
        <Riquadro titolo="Totale documento" valore={euro(f.totale)} />
      </SimpleGrid>

      <Paper withBorder p="sm">
        <Stack gap={4}>
          {ddt.length > 0 && <Text size="sm">DDT: {ddt.map((d) => `${d.numero} del ${fData(d.data)}`).join(' · ')}</Text>}
          {collegate.length > 0 && <Text size="sm">Fattura collegata: {collegate.map((c) => `${c.numero}${c.data ? ` del ${fData(c.data)}` : ''}`).join(' · ')}</Text>}
          {f.causale && <Text size="sm">Causale: {f.causale}</Text>}
          <Text size="sm" c="dimmed">File: {f.nome_file} · importata il {dataOra(f.creato_il)}{f.autore ? ` da ${f.autore}` : ''}</Text>
          {carichi.length > 0 && (
            <Text size="sm" data-testid="documenti-carico">
              Caricata in magazzino con:{' '}
              {carichi.map((c, i) => (
                <span key={c.id}>
                  {i > 0 && ' · '}
                  <Link to={`/magazzino/${c.id}`}>
                    {/* Fase 3d: anche i DDT abbinati (merce già entrata, valori dalla fattura) */}
                    {c.tipo === 'carico_ddt'
                      ? `DDT n. ${c.numero_ddt} del ${fData(c.data)}`
                      : `carico ${c.numero ? `${c.anno}/${String(c.numero).padStart(4, '0')}` : '(numero in arrivo)'} del ${fData(c.data)}`}
                  </Link>
                </span>
              ))}
            </Text>
          )}
        </Stack>
      </Paper>

      {f.tipo_documento === 'TD04' && f.stato !== 'annullata' && (
        <NotaCredito
          nota={{
            id: f.id, struttura_id: f.struttura_id, fornitore_id: f.fornitore_id, numero: f.numero, data: f.data, imponibile: f.imponibile,
            causale: f.causale, fatture_collegate: f.fatture_collegate, stato: f.stato, tipo_nota: f.tipo_nota, fornitore: f.fornitore ?? '',
            ddt: f.ddt,
          }}
        />
      )}
      {f.stato === 'da_caricare' && f.tipo_documento !== 'TD04' && lavoraFatture && f.sigla && (
        <CaricoFattura
          fattura={{
            id: f.id, struttura_id: f.struttura_id, fornitore_id: f.fornitore_id, numero: f.numero, data: f.data,
            imponibile: f.imponibile, fornitore: f.fornitore ?? '', sigla: f.sigla,
          }}
        />
      )}

      <TabellaDati
        id="Righe della fattura"
        titolo={`Righe — ${titolo}`}
        titoloVisibile
        colonne={COLONNE_RIGHE}
        righe={righe}
        chiave={(r) => r.id}
        contesto={[`${f.fornitore ?? ''} · ${titolo}`]}
        minWidth={980}
        limite={500}
        aiuto="Le righe come scritte nella fattura del fornitore. Dopo il carico: se sono merce o costo a parte, e l'articolo abbinato."
      />
      <TabellaDati
        id="Riepilogo IVA della fattura"
        titolo={`Riepilogo IVA — ${titolo}`}
        titoloVisibile
        colonne={COLONNE_IVA}
        righe={riepilogo}
        chiave={(r) => `${r.aliquota}|${r.natura ?? ''}`}
        contesto={[`${f.fornitore ?? ''} · ${titolo}`]}
        minWidth={360}
        aiutoBreve={false}
      />

      {annulla && (
        <AnnullaFattura
          onChiudi={() => setAnnulla(false)}
          onConferma={async (motivo) => {
            await aggiorna('fatture', f.id, utenteId!, { stato: 'annullata', motivo_annullo: motivo });
            notifications.show({ color: 'green', message: 'Fattura annullata: resta nello storico e si può reimportare.' });
            setAnnulla(false);
          }}
        />
      )}
    </Stack>
  );
}

function Riquadro({ titolo, valore, nota }: { titolo: string; valore: string; nota?: string }) {
  return (
    <Paper withBorder p="sm">
      <Text size="sm" c="dimmed">{titolo}</Text>
      <Text fw={700} size="xl">{valore}</Text>
      {nota && <Text size="xs" c="dimmed">{nota}</Text>}
    </Paper>
  );
}

function AnnullaFattura({ onChiudi, onConferma }: { onChiudi: () => void; onConferma: (motivo: string) => Promise<void> }) {
  const [motivo, setMotivo] = useState('');
  const [attesa, setAttesa] = useState(false);
  return (
    <Modal opened onClose={onChiudi} title="Annulla fattura">
      <Stack>
        <Text size="sm">
          Usalo per una fattura importata per errore (es. nella struttura sbagliata). La fattura non si cancella: resta nello storico come
          «annullata» e il file si può reimportare dove serve.
        </Text>
        <Textarea label="Motivo" value={motivo} onChange={(e) => setMotivo(e.currentTarget.value)} required autosize minRows={2} />
        <Group justify="flex-end">
          <Button variant="default" onClick={onChiudi}>Indietro</Button>
          <Button
            color="red"
            disabled={!motivo.trim()}
            loading={attesa}
            onClick={async () => {
              setAttesa(true);
              await onConferma(motivo.trim());
            }}
          >
            Annulla fattura
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
