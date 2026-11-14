import { Alert, Button, Code, Group, Spoiler, Stack, Switch, Text, Title } from '@mantine/core';
import { useQuery } from '@powersync/react';
import { useState } from 'react';
import { Link } from 'react-router';
import { TabellaDati, type Colonna } from '../components/TabellaDati';
import { DESTINAZIONI, TIPI_DOCUMENTO, type TipoDocumento } from '../lib/dominio';
import { data as fData } from '../lib/formato';
import { db } from '../lib/powersync/db';

interface Respinto {
  id: string;
  tabella: string;
  record_id: string;
  operazione: string;
  dati: string;
  errore: string;
  avvenuto_il: string;
  visto: number;
}

const COSA: Record<string, string> = {
  documenti: 'Documento di magazzino',
  righe_documento: 'Riga di un documento',
  presenze: 'Presenze del giorno',
  articoli: 'Articolo',
  categorie: 'Categoria',
  reparti: 'Reparto',
  strutture: 'Struttura',
  stagioni: 'Stagione',
  importi_budget: 'Importo di budget',
  tipi_budget: 'Tipo di budget',
  mappature_import: 'Associazione colonne import',
  utenti: 'Utente',
  fornitori: 'Fornitore',
  fatture: 'Fattura importata',
  righe_fattura: 'Riga di una fattura',
  fatture_file: 'File originale di una fattura',
  codici_fornitore: 'Abbinamento codice del fornitore',
  unita_misura: 'Unità di misura',
  tipi_reparto: 'Tipo di reparto',
  preferenze_utente: 'Disposizione delle colonne',
};
const OPERAZIONE: Record<string, string> = { PUT: 'creazione', PATCH: 'modifica', DELETE: 'cancellazione' };

/** Il motivo in parole semplici, dal codice di errore del database. */
export function motivo(errore: string): string {
  const codice = errore.split(':')[0].trim();
  if (codice === '42501') return 'Permesso negato: il tuo ruolo non può fare questa operazione, oppure il dato appartiene a una struttura che non gestisci.';
  if (codice === '23505') return 'Esiste già: un altro dato con lo stesso codice o la stessa chiave (es. articolo con codice doppio, fattura già importata anche in un\'altra struttura, sigla di fornitore già usata, categoria o unità di misura creata nello stesso momento da un altro dispositivo).';
  if (codice === '23503') return 'Manca un riferimento: il dato collegato (articolo, documento, reparto…) non esiste sul server.';
  if (codice === '23502') return 'Manca un dato obbligatorio.';
  if (codice === '23514') return 'Valore non ammesso da un controllo del database (es. quantità non valida).';
  if (codice.startsWith('22')) return 'Dato in formato non valido (numero, data o testo troppo lungo).';
  if (codice.startsWith('23')) return 'Il dato viola una regola del database.';
  return 'Il server non ha accettato l\'operazione.';
}

export function Respinti() {
  const [ancheVisti, setAncheVisti] = useState(false);
  const { data } = useQuery<Respinto>('SELECT * FROM invii_respinti WHERE ? = 1 OR visto = 0 ORDER BY avvenuto_il DESC', [ancheVisti ? 1 : 0]);
  const { data: articoli } = useQuery<{ id: string; codice: string; descrizione: string }>('SELECT id, codice, descrizione FROM articoli');
  const { data: documenti } = useQuery<{ id: string; tipo: TipoDocumento; numero: number | null; anno: number | null; data: string }>(
    'SELECT id, tipo, numero, anno, data FROM documenti',
  );
  const { data: reparti } = useQuery<{ id: string; nome: string }>('SELECT id, nome FROM reparti');
  const { data: tipiBudget } = useQuery<{ codice: string; nome: string }>('SELECT codice, nome FROM tipi_budget');
  const nomiBudget = new Map(tipiBudget.map((t) => [t.codice, t.nome]));
  // per le modifiche di una riga il dato inviato non contiene il documento: lo si cerca tra le righe del dispositivo
  const { data: righe } = useQuery<{ id: string; documento_id: string; articolo_id: string }>(
    "SELECT rd.id, rd.documento_id, rd.articolo_id FROM righe_documento rd JOIN invii_respinti ir ON ir.record_id = rd.id WHERE ir.tabella = 'righe_documento'",
  );

  const datiDi = (r: Respinto): Record<string, unknown> => {
    try {
      return JSON.parse(r.dati) ?? {};
    } catch {
      return {};
    }
  };
  // a quale documento si riferisce (per aprirlo): il documento stesso o quello della riga
  const documentoDi = (r: Respinto) => {
    const id =
      r.tabella === 'documenti' ? r.record_id
      : r.tabella === 'righe_documento' ? ((datiDi(r).documento_id as string | undefined) ?? righe.find((x) => x.id === r.record_id)?.documento_id)
      : undefined;
    return id ? (documenti.find((d) => d.id === id) ?? { id, tipo: null, numero: null, anno: null, data: '' }) : null;
  };
  const nomeDoc = (d: NonNullable<ReturnType<typeof documentoDi>>) =>
    d.tipo
      ? `${TIPI_DOCUMENTO[d.tipo as TipoDocumento]?.breve ?? d.tipo} ${d.numero ? `${d.anno}/${String(d.numero).padStart(4, '0')}` : 'provvisorio'} del ${fData(d.data)}`
      : 'documento non presente sul dispositivo';

  /** Descrizione a parole del dato respinto. */
  const descrivi = (r: Respinto): string => {
    const x = datiDi(r);
    const parti: string[] = [];
    const articoloId = x.articolo_id ?? (r.tabella === 'righe_documento' ? righe.find((y) => y.id === r.record_id)?.articolo_id : undefined);
    if (articoloId) {
      const a = articoli.find((y) => y.id === articoloId);
      parti.push(a ? `${a.codice} · ${a.descrizione}` : 'articolo non presente sul dispositivo');
    }
    if (x.quantita) parti.push(`quantità ${String(x.quantita).replace('.', ',')} ${x.unita ?? ''}`.trim());
    if ('destinazione' in x) parti.push(`destinazione ${x.destinazione ? (nomiBudget.get(String(x.destinazione)) ?? DESTINAZIONI.find((d) => d.valore === x.destinazione)?.etichetta ?? x.destinazione) : 'nessuna'}`);
    if (r.tabella === 'documenti' && x.reparto_id) parti.push(`reparto ${reparti.find((y) => y.id === x.reparto_id)?.nome ?? '…'}`);
    if (r.tabella !== 'righe_documento' && x.data) parti.push(`data ${fData(String(x.data))}`);
    if (x.codice) parti.push(`codice ${x.codice}`);
    if (x.nome) parti.push(String(x.nome));
    if (x.sigla) parti.push(String(x.sigla));
    if (x.etichetta) parti.push(String(x.etichetta));
    if (x.descrizione && !articoloId) parti.push(String(x.descrizione));
    if (x.annullato === 1 || x.annullata === 1) parti.push('annullamento');
    const doc = documentoDi(r);
    if (doc && r.tabella === 'righe_documento') parti.push(`nel ${nomeDoc(doc)}`);
    return parti.join(' · ') || 'nessun dettaglio';
  };

  const colonne: Colonna<Respinto>[] = [
    { chiave: 'quando', titolo: 'Quando', tipo: 'dataOra', valore: (r) => r.avvenuto_il },
    {
      chiave: 'cosa', titolo: 'Cosa', filtro: 'elenco',
      valore: (r) => `${COSA[r.tabella] ?? r.tabella} (${OPERAZIONE[r.operazione] ?? r.operazione})`,
      aiuto: 'Il tipo di dato e l\'operazione che il server non ha accettato.',
    },
    { chiave: 'dettaglio', titolo: 'Dettaglio', filtro: 'testo', valore: descrivi, aiuto: 'Il dato respinto descritto a parole: articolo, quantità, documento, data…' },
    {
      chiave: 'motivo', titolo: 'Motivo', filtro: 'testo', valore: (r) => motivo(r.errore),
      mostra: (r) => (
        <Stack gap={2}>
          <Text fz="sm">{motivo(r.errore)}</Text>
          <Spoiler maxHeight={0} showLabel="dettaglio tecnico" hideLabel="nascondi" fz="xs">
            <Code block>{r.errore}{'\n'}{r.dati}</Code>
          </Spoiler>
        </Stack>
      ),
    },
    {
      chiave: 'azioni', titolo: '', soloVideo: true, valore: () => null,
      mostra: (r) => {
        const doc = documentoDi(r);
        return (
          <Group gap="xs" wrap="nowrap">
            {doc?.tipo && (
              <Button component={Link} to={`/magazzino/${doc.id}`} size="xs" variant="light" color="violet">
                Apri documento
              </Button>
            )}
            {r.visto ? (
              <Text size="xs" c="dimmed">visto</Text>
            ) : (
              <Button size="xs" variant="light" onClick={() => db.execute('UPDATE invii_respinti SET visto = 1 WHERE id = ?', [r.id])}>
                Segna come visto
              </Button>
            )}
          </Group>
        );
      },
    },
  ];

  return (
    <Stack>
      <Title order={2}>Operazioni respinte</Title>
      <Text c="dimmed">
        Operazioni salvate su questo dispositivo che il server non ha accettato. Non sono perse: qui vedi cosa era, perché è
        stata respinta e puoi aprire il documento per rifarla nel modo corretto. Poi «Segna come visto».
      </Text>
      <Switch label="Mostra anche quelle già viste" checked={ancheVisti} onChange={(e) => setAncheVisti(e.currentTarget.checked)} />
      {data.length === 0 ? (
        <Alert color="green" variant="light">{ancheVisti ? 'Nessuna operazione respinta su questo dispositivo.' : 'Nessuna operazione respinta da controllare.'}</Alert>
      ) : (
        <TabellaDati titolo="Operazioni respinte" colonne={colonne} righe={data} chiave={(r) => r.id} contesto={['Questo dispositivo']} minWidth={900} />
      )}
    </Stack>
  );
}
