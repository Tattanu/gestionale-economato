import { Alert, Anchor, Badge, Button, Group, Modal, Stack, Text, TextInput, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { useApriArticolo } from '../../components/ApriArticolo';
import { TabellaDati, type Colonna } from '../../components/TabellaDati';
import {
  attivaListino, scrivoListino, scriviPrezzi, togliCodice, useListino, usePrezziAttuali, type ListinoRiga, type PrezzoAttualeRiga,
} from '../../lib/dati/listini';
import { leggiInput, perDatabase } from '../../lib/decimale';
import { data as fData, oggiRoma, prezzo } from '../../lib/formato';
import { normalizzaCodice, percentuale, prezzoEffettivo } from '../../lib/listini/riferimento';
import { Big } from '../../lib/decimale';
import { useSessione } from '../../lib/sessione';
import { ImportaListino } from './ImportaListino';
import { ModaleListino, useNomiStrutture } from './Listini';

// Fase 3c — un listino: prezzi attuali, storico di ogni codice, import degli aggiornamenti, prezzi a mano.

const ORIGINI: Record<string, string> = { import: 'da file', mano: 'a mano', fattura: 'dalla fattura' };

const variazione = (r: PrezzoAttualeRiga) => {
  if (!r.prima || new Big(r.prima).eq(0)) return null;
  return new Big(r.prezzo).minus(r.prima).div(r.prima).times(100).round(2, Big.roundHalfUp);
};

export function Listino() {
  const { id = '' } = useParams();
  const [parametri, setParametri] = useSearchParams();
  const { ruolo, strutture: mie, utenteId } = useSessione();
  const { listino, isLoading } = useListino(id);
  const { data: prezzi } = usePrezziAttuali(id);
  const { valePer } = useNomiStrutture();
  const { apri, finestra } = useApriArticolo();
  const [importa, setImporta] = useState(parametri.get('importa') === '1');
  const [modifica, setModifica] = useState(false);
  const [aMano, setAMano] = useState<PrezzoAttualeRiga | 'nuovo' | null>(null);
  const [storico, setStorico] = useState<PrezzoAttualeRiga | null>(null);
  if (!listino) return <Text c="dimmed">{isLoading ? 'Caricamento…' : 'Listino non trovato su questo dispositivo.'}</Text>;
  const scrivo = scrivoListino(listino, ruolo, mie.map((s) => s.id));

  const chiudiImport = () => {
    setImporta(false);
    if (parametri.get('importa')) setParametri({}, { replace: true });
  };

  const colonne: Colonna<PrezzoAttualeRiga>[] = [
    { chiave: 'codice', titolo: 'Codice', valore: (r) => r.codice, filtro: 'testo', nowrap: true, aiuto: 'Codice prodotto del fornitore, come in fattura.' },
    { chiave: 'descrizione', titolo: 'Descrizione', valore: (r) => r.descrizione, filtro: 'testo' },
    { chiave: 'um', titolo: 'U.M.', valore: (r) => r.unita, filtro: 'elenco', aiuto: 'Il prezzo si confronta solo con le righe di fattura nella stessa unità.' },
    { chiave: 'prezzo', titolo: 'Prezzo', tipo: 'euro', valore: (r) => r.prezzo, testo: (r) => prezzo(r.prezzo), aiuto: 'Prezzo attuale senza IVA.' },
    { chiave: 'dal', titolo: 'Valido dal', tipo: 'data', valore: (r) => r.valido_dal,
      mostra: (r) => <>{fData(r.valido_dal)}{r.valido_dal > oggiRoma() && <Badge ml={6} size="xs" color="blue" variant="light">futuro</Badge>}</> },
    { chiave: 'prima', titolo: 'Prezzo di prima', tipo: 'euro', valore: (r) => r.prima, testo: (r) => (r.prima ? prezzo(r.prima) : '') },
    { chiave: 'variazione', titolo: 'Variazione', tipo: 'percentuale', decimali: 2, valore: (r) => variazione(r),
      testo: (r) => { const v = variazione(r); return v ? percentuale(v) : ''; },
      mostra: (r) => { const v = variazione(r); return v ? <Text span c={v.gt(0) ? 'red' : 'green'} size="sm">{percentuale(v)}</Text> : null; } },
    { chiave: 'origine', titolo: 'Origine', valore: (r) => ORIGINI[r.origine] ?? r.origine, filtro: 'elenco' },
    { chiave: 'articolo', titolo: 'Articolo abbinato', valore: (r) => r.articolo,
      mostra: (r) => (r.articolo_id ? <Anchor component="button" size="sm" onClick={(e) => { e.stopPropagation(); apri(r.articolo_id!); }}>{r.articolo}</Anchor> : null),
      aiuto: 'L\'articolo interno a cui il codice del fornitore è stato abbinato al carico delle fatture.' },
    { chiave: 'versioni', titolo: 'Versioni', tipo: 'numero', valore: (r) => r.versioni, nascosta: true },
    { chiave: 'aggiornato', titolo: 'Aggiornato il', tipo: 'dataOra', valore: (r) => r.modificato_il, nascosta: true },
  ];

  return (
    <Stack>
      <Group justify="space-between" wrap="wrap" align="flex-start">
        <Stack gap={2}>
          <Title order={2}>{listino.nome}</Title>
          <Text>{listino.fornitore} · anno {listino.anno} · vale per: <b>{valePer(listino)}</b></Text>
          {listino.note && <Text size="sm" c="dimmed">{listino.note}</Text>}
        </Stack>
        <Group>
          {!listino.attivo && <Badge color="gray" size="lg">Disattivato</Badge>}
          {scrivo && (
            <>
              <Button size="md" onClick={() => setImporta(true)} data-aiuto="listini.importa">⤒ Importa da file</Button>
              <Button size="md" variant="light" color="cyan" onClick={() => setAMano('nuovo')} data-aiuto="listini.a-mano">＋ Prezzo a mano</Button>
              <Button variant="default" onClick={() => setModifica(true)}>Modifica</Button>
              <Button variant="subtle" color={listino.attivo ? 'red' : 'blue'}
                onClick={() => attivaListino(listino.id, !listino.attivo, utenteId!)}>
                {listino.attivo ? 'Disattiva' : 'Riattiva'}
              </Button>
            </>
          )}
        </Group>
      </Group>
      {!scrivo && (
        <Text size="sm" c="dimmed">
          {listino.tutte_le_strutture ? 'I listini di tutte le strutture li aggiorna l\'amministratore.' : 'Questo listino lo aggiornano l\'amministratore e l\'economo delle sue strutture.'}
          {' '}Gli articoli che arrivano in fattura e mancano si aggiungono dal carico della fattura («Non a listino»).
        </Text>
      )}
      <TabellaDati
        titolo={`Prezzi — ${listino.nome}`}
        id="Prezzi del listino"
        colonne={colonne}
        righe={prezzi}
        chiave={(r) => r.codice}
        onRiga={setStorico}
        contesto={[`${listino.fornitore} · anno ${listino.anno} · vale per: ${valePer(listino)}`]}
        gruppo
        minWidth={900}
        limite={200}
        vuoto={scrivo ? 'Nessun prezzo: «⤒ Importa da file» per caricare il listino del fornitore.' : 'Nessun prezzo.'}
        aiuto="Il prezzo attuale di ogni articolo del listino. Tocca una riga per lo storico: tutte le versioni e i prezzi pagati in fattura."
      />
      {finestra}
      {importa && scrivo && <ImportaListino listino={listino} onChiudi={chiudiImport} />}
      {modifica && <ModaleListino listino={listino} onChiudi={() => setModifica(false)} />}
      {aMano && <PrezzoAMano listino={listino} riga={aMano === 'nuovo' ? null : aMano} onChiudi={() => setAMano(null)} />}
      {storico && (
        <StoricoPrezzo listino={listino} riga={storico} scrivo={scrivo} onChiudi={() => setStorico(null)}
          onCambia={() => { setAMano(storico); setStorico(null); }} />
      )}
    </Stack>
  );
}

interface VoceStorico {
  chiave: string;
  data: string;
  tipo: string;
  fonte: string;
  unita: string | null;
  prezzo: string;
  attivo: number;
  creato_il: string;
}

/** Tutte le versioni del prezzo di questo codice (in tutti i listini del fornitore) e i prezzi pagati in fattura. */
function StoricoPrezzo({ listino, riga, scrivo, onChiudi, onCambia }: {
  listino: ListinoRiga; riga: PrezzoAttualeRiga; scrivo: boolean; onChiudi: () => void; onCambia: () => void;
}) {
  const { utenteId } = useSessione();
  const { data: versioni } = useQuery<VoceStorico>(
    `SELECT 'L:' || p.id AS chiave, p.valido_dal AS data, 'listino' AS tipo, l.nome || CASE WHEN p.attivo = 0 THEN ' (tolto)' ELSE '' END AS fonte,
            p.unita, p.prezzo, p.attivo, p.creato_il
       FROM prezzi_listino p JOIN listini l ON l.id = p.listino_id
      WHERE p.fornitore_id = ? AND p.codice = ?`,
    [listino.fornitore_id, riga.codice],
  );
  const { data: pagati } = useQuery<{ id: string; data: string; numero: string; struttura: string; unita_misura: string | null; quantita: string | null; prezzo_unitario: string; prezzo_totale: string; creato_il: string }>(
    `SELECT rf.id, f.data, f.numero, s.codice AS struttura, rf.unita_misura, rf.quantita, rf.prezzo_unitario, rf.prezzo_totale, f.creato_il
       FROM righe_fattura rf JOIN fatture f ON f.id = rf.fattura_id JOIN strutture s ON s.id = f.struttura_id
      WHERE f.fornitore_id = ? AND upper(trim(rf.codice)) = ? AND f.stato <> 'annullata'`,
    [listino.fornitore_id, normalizzaCodice(riga.codice)],
  );
  const voci: VoceStorico[] = [
    ...versioni,
    ...pagati.map((p) => ({
      chiave: `F:${p.id}`, data: p.data, tipo: 'pagato', fonte: `fattura n. ${p.numero} (${p.struttura})`,
      unita: p.unita_misura, prezzo: prezzoEffettivo(p).round(4, Big.roundHalfUp).toFixed(4), attivo: 1, creato_il: p.creato_il,
    })),
  ];
  const togli = async () => {
    await togliCodice(listino.id, riga.codice, utenteId!);
    notifications.show({ color: 'green', message: `${riga.codice} tolto dal listino: le versioni restano nello storico.` });
    onChiudi();
  };
  return (
    <Modal opened onClose={onChiudi} title={`Storico prezzi — ${riga.codice} ${riga.descrizione ?? ''}`} size="xl">
      <Stack>
        <TabellaDati
          titolo={`Storico prezzi — ${listino.fornitore} ${riga.codice}`}
          id="Storico prezzi"
          colonne={[
            { chiave: 'data', titolo: 'Dal / data fattura', tipo: 'data', valore: (v) => v.data, spareggio: (v) => v.creato_il },
            { chiave: 'tipo', titolo: 'Tipo', valore: (v) => (v.tipo === 'listino' ? 'listino' : 'pagato in fattura'), filtro: 'elenco' },
            { chiave: 'fonte', titolo: 'Fonte', valore: (v) => v.fonte },
            { chiave: 'um', titolo: 'U.M.', valore: (v) => v.unita },
            { chiave: 'prezzo', titolo: 'Prezzo', tipo: 'euro', valore: (v) => v.prezzo, testo: (v) => prezzo(v.prezzo),
              aiuto: 'Per le fatture: prezzo effettivo pagato (importo della riga / quantità, sconti compresi).' },
          ] satisfies Colonna<VoceStorico>[]}
          righe={voci}
          chiave={(v) => v.chiave}
          ordine={{ chiave: 'data', verso: 'desc' }}
          gruppo
          minWidth={560}
          aiutoBreve={false}
          vuoto="Nessun prezzo."
        />
        <Text size="xs" c="dimmed">I prezzi pagati sono quelli delle fatture delle strutture che vedi.</Text>
        {scrivo && (
          <Group justify="flex-end">
            <Button variant="subtle" color="red" onClick={togli}>Togli dal listino</Button>
            <Button color="cyan" variant="light" onClick={onCambia}>Cambia prezzo</Button>
          </Group>
        )}
      </Stack>
    </Modal>
  );
}

/** Prezzo inserito a mano: articolo nuovo del listino oppure prezzo nuovo di un articolo, da una data. */
function PrezzoAMano({ listino, riga, onChiudi }: { listino: ListinoRiga; riga: PrezzoAttualeRiga | null; onChiudi: () => void }) {
  const { utenteId } = useSessione();
  const [codice, setCodice] = useState(riga?.codice ?? '');
  const [descrizione, setDescrizione] = useState(riga?.descrizione ?? '');
  const [unita, setUnita] = useState(riga?.unita ?? '');
  const [valore, setValore] = useState('');
  const [dal, setDal] = useState(oggiRoma());
  const [errore, setErrore] = useState<string | null>(null);
  const salva = async () => {
    const p = leggiInput(valore);
    if (!codice.trim()) return setErrore('Scrivi il codice prodotto del fornitore.');
    if (!p || p.lt(0)) return setErrore('Scrivi il prezzo (senza IVA), es. 4,30.');
    await scriviPrezzi(listino, [{
      codice: normalizzaCodice(codice), descrizione: descrizione.trim() || null, unita: unita.trim().toUpperCase() || null, prezzo: perDatabase(p, 4),
    }], dal, 'mano', utenteId!);
    notifications.show({ color: 'green', message: `Prezzo di ${normalizzaCodice(codice)} salvato, valido dal ${fData(dal)}.` });
    onChiudi();
  };
  return (
    <Modal opened onClose={onChiudi} title={riga ? `Prezzo nuovo — ${riga.codice}` : 'Prezzo a mano'}>
      <Stack>
        {riga && <Text size="sm">Prezzo attuale {prezzo(riga.prezzo)} dal {fData(riga.valido_dal)}. Il prezzo di prima resta nello storico.</Text>}
        <TextInput label="Codice prodotto del fornitore" value={codice} onChange={(e) => setCodice(e.currentTarget.value)} disabled={Boolean(riga)} required />
        <TextInput label="Descrizione" value={descrizione} onChange={(e) => setDescrizione(e.currentTarget.value)} />
        <Group grow>
          <TextInput label="U.M." value={unita} onChange={(e) => setUnita(e.currentTarget.value)} placeholder="KG, CT, N." />
          <TextInput label="Prezzo senza IVA" value={valore} onChange={(e) => setValore(e.currentTarget.value)} inputMode="decimal" required data-autofocus />
        </Group>
        <TextInput type="date" label="Valido dal" value={dal} onChange={(e) => e.currentTarget.value && setDal(e.currentTarget.value)} />
        {errore && <Alert color="red">{errore}</Alert>}
        <Group justify="flex-end">
          <Button variant="default" onClick={onChiudi}>Annulla</Button>
          <Button color="green" onClick={salva}>Salva</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
