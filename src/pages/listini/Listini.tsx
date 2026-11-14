import { Alert, Badge, Button, Group, Modal, MultiSelect, NumberInput, SegmentedControl, Select, Stack, Text, TextInput, Textarea, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { PromptIA } from '../../components/PromptIA';
import { TabellaDati, type Colonna } from '../../components/TabellaDati';
import { IstruzioniFile, PROMPT_LISTINO } from './istruzioni';
import { salvaListino, struttureDi, useListini, type ListinoRiga } from '../../lib/dati/listini';
import { controllaSigla, idFornitore, proponiSigla } from '../../lib/fatture/fornitori';
import { oggiRoma } from '../../lib/formato';
import { db } from '../../lib/powersync/db';
import { salvaConId } from '../../lib/scrittura';
import { useSessione } from '../../lib/sessione';

// Fase 3c — elenco dei listini dei fornitori (decisioni del 19/10/2026).

export function useNomiStrutture() {
  const { data } = useQuery<{ id: string; codice: string; nome: string }>('SELECT id, codice, nome FROM strutture ORDER BY codice');
  const perId = new Map(data.map((s) => [s.id, s]));
  return {
    strutture: data,
    valePer: (l: Pick<ListinoRiga, 'tutte_le_strutture' | 'strutture'>) => {
      if (l.tutte_le_strutture) return 'Tutte le strutture';
      const ids = struttureDi(l);
      if (!ids.length) return 'Nessuna struttura';
      const note = ids.map((s) => perId.get(s)?.codice).filter(Boolean);
      const altre = ids.length - note.length;
      return [...note, ...(altre ? [`${altre === 1 ? '1 altra' : `${altre} altre`}`] : [])].join(', ');
    },
  };
}

export function Listini() {
  const { ruolo } = useSessione();
  const navigate = useNavigate();
  const [parametri] = useSearchParams();
  const { data: listini } = useListini();
  const { valePer } = useNomiStrutture();
  // ?nuovo=<fornitore>: dal carico della fattura («crea il listino di questo fornitore»)
  const [nuovo, setNuovo] = useState<string | null>(parametri.get('nuovo') !== null ? parametri.get('nuovo') ?? '' : null);
  const creaListini = ruolo === 'amministratore' || ruolo === 'economo';
  const [info, setInfo] = useState<'file' | 'ia' | null>(null);

  const colonne: Colonna<ListinoRiga>[] = [
    { chiave: 'fornitore', titolo: 'Fornitore', valore: (l) => l.fornitore, filtro: 'elenco' },
    { chiave: 'nome', titolo: 'Listino', valore: (l) => l.nome, filtro: 'testo' },
    { chiave: 'anno', titolo: 'Anno', tipo: 'numero', valore: (l) => l.anno, testo: (l) => String(l.anno), filtro: 'elenco' },
    { chiave: 'vale', titolo: 'Vale per', valore: (l) => valePer(l), filtro: 'elenco',
      aiuto: 'Le strutture a cui si applicano i prezzi. Se per una struttura valgono due listini dello stesso fornitore, vale il più specifico (meno strutture).' },
    { chiave: 'articoli', titolo: 'Articoli', tipo: 'numero', valore: (l) => l.articoli },
    { chiave: 'aggiornato', titolo: 'Ultimo aggiornamento', tipo: 'dataOra', valore: (l) => l.aggiornato },
    { chiave: 'stato', titolo: 'Stato', valore: (l) => (l.attivo ? 'attivo' : 'disattivato'), filtro: 'elenco',
      mostra: (l) => (l.attivo ? <Badge variant="light">Attivo</Badge> : <Badge color="gray">Disattivato</Badge>) },
    { chiave: 'creato', titolo: 'Creato il', tipo: 'dataOra', valore: (l) => l.creato_il, nascosta: true },
  ];

  return (
    <Stack>
      <Group justify="space-between" wrap="wrap">
        <Title order={2}>Listini dei fornitori</Title>
        <Group>
          <Button size="md" variant="default" onClick={() => setInfo('file')} data-aiuto="listini.info-file">📄 Come preparare il file</Button>
          <Button size="md" variant="light" color="violet" onClick={() => setInfo('ia')} data-aiuto="prompt-ia">🤖 Prompt per l'assistente IA</Button>
          {creaListini && (
            <Button size="md" onClick={() => setNuovo('')} data-aiuto="listini.nuovo">＋ Nuovo listino</Button>
          )}
        </Group>
      </Group>
      <Text c="dimmed" size="sm">
        I prezzi concordati con i fornitori, senza IVA. Servono a controllare le fatture: al carico ogni riga si confronta con il prezzo
        di listino valido alla data della fattura (se manca, con l'ultimo prezzo pagato). Un listino mancante non blocca nulla.
      </Text>
      <TabellaDati
        titolo="Listini dei fornitori"
        id="Listini"
        colonne={colonne}
        righe={listini}
        chiave={(l) => l.id}
        onRiga={(l) => navigate(`/listini/${l.id}`)}
        ordine={{ chiave: 'fornitore', verso: 'asc' }}
        gruppo
        minWidth={760}
        vuoto="Nessun listino. Con «＋ Nuovo listino» si sceglie il fornitore e poi si importa il suo file Excel o CSV."
        aiuto="Tocca un listino per vedere i prezzi, il loro storico e per importare gli aggiornamenti."
      />
      {info === 'file' && (
        <Modal opened onClose={() => setInfo(null)} title="Come preparare il file del listino" size="xl">
          <IstruzioniFile aperte />
        </Modal>
      )}
      {info === 'ia' && (
        <Modal opened onClose={() => setInfo(null)} title="Prompt per l'assistente IA" size="xl">
          <PromptIA
            titolo="Fai sistemare il file del fornitore dal tuo assistente IA"
            spiegazione="Quando il listino arriva in PDF, foto o un Excel disordinato: copia il prompt, incollalo nel tuo assistente (ChatGPT, Claude, Gemini, Copilot…) e allega il file del fornitore."
            prompt={PROMPT_LISTINO}
            dopo="Salva la risposta come file .csv (es. con Blocco note: «Salva con nome», nome listino.csv, codifica UTF-8) oppure scarica il .csv che ti dà l'assistente; poi apri il listino e «⤒ Importa da file»."
            aperto
          />
        </Modal>
      )}
      {nuovo !== null && <ModaleListino fornitoreIniziale={nuovo || null} onChiudi={() => setNuovo(null)} />}
    </Stack>
  );
}

/** Creazione o modifica del listino: fornitore (anche nuovo), nome, anno, strutture a cui vale. */
export function ModaleListino({ listino, fornitoreIniziale, onChiudi }: {
  listino?: ListinoRiga; fornitoreIniziale?: string | null; onChiudi: () => void;
}) {
  const { ruolo, strutture: mie, utenteId } = useSessione();
  const navigate = useNavigate();
  const { strutture } = useNomiStrutture();
  const { data: fornitori } = useQuery<{ id: string; ragione_sociale: string; sigla: string }>(
    'SELECT id, ragione_sociale, sigla FROM fornitori WHERE attivo = 1 ORDER BY ragione_sociale',
  );
  const amministratore = ruolo === 'amministratore';
  const anno0 = Number(oggiRoma().slice(0, 4));
  const [fornitore, setFornitore] = useState<string | null>(listino?.fornitore_id ?? fornitoreIniziale ?? null);
  const [nuovoFornitore, setNuovoFornitore] = useState(false);
  const [ragione, setRagione] = useState('');
  const [piva, setPiva] = useState('');
  const [sigla, setSigla] = useState('');
  const [anno, setAnno] = useState<number>(listino?.anno ?? anno0);
  const [nome, setNome] = useState(listino?.nome ?? '');
  const [tutte, setTutte] = useState(listino ? Boolean(listino.tutte_le_strutture) : amministratore);
  const [scelte, setScelte] = useState<string[]>(listino ? struttureDi(listino) : mie.length === 1 ? [mie[0].id] : []);
  const [note, setNote] = useState(listino?.note ?? '');
  const [errore, setErrore] = useState<string | null>(null);
  const [attesa, setAttesa] = useState(false);

  // l'economo sceglie solo tra le sue strutture
  const possibili = amministratore ? strutture : strutture.filter((s) => mie.some((m) => m.id === s.id));
  const nomeFornitore = nuovoFornitore ? ragione.trim() : fornitori.find((f) => f.id === fornitore)?.ragione_sociale ?? '';
  const nomeProposto = nomeFornitore ? `${nomeFornitore} ${anno}` : '';

  const salva = async () => {
    setErrore(null);
    try {
      let fornitoreId = fornitore;
      if (!listino && nuovoFornitore) {
        const p = piva.replace(/\s/g, '').toUpperCase().replace(/^IT/, '');
        if (!ragione.trim()) return setErrore('Scrivi la ragione sociale del fornitore.');
        if (!/^\d{11}$/.test(p)) return setErrore('La partita IVA italiana ha 11 cifre.');
        const usate = (await db.getAll<{ sigla: string }>('SELECT sigla FROM fornitori')).map((x) => x.sigla);
        const s = (sigla || proponiSigla(ragione, usate).proposta).trim().toUpperCase();
        const problema = controllaSigla(s, usate);
        if (problema) return setErrore(problema);
        fornitoreId = await idFornitore(`IT${p}`);
        if (await db.getOptional('SELECT id FROM fornitori WHERE id = ?', [fornitoreId])) {
          return setErrore('Questo fornitore esiste già: sceglilo dall\'elenco.');
        }
        await salvaConId('fornitori', fornitoreId, utenteId!, { id_fiscale: `IT${p}`, ragione_sociale: ragione.trim(), sigla: s, attivo: 1 });
      }
      if (!fornitoreId) return setErrore('Scegli il fornitore.');
      if (!tutte && scelte.length === 0) return setErrore('Scegli almeno una struttura.');
      if (!anno || anno < 2000 || anno > 2100) return setErrore('Anno non valido.');
      setAttesa(true);
      const id = await salvaListino(listino?.id ?? null, {
        fornitoreId, nome: nome.trim() || nomeProposto, anno, tutte, strutture: tutte ? [] : scelte, note,
      }, utenteId!);
      notifications.show({ color: 'green', message: listino ? 'Listino aggiornato.' : 'Listino creato: ora importa il file dei prezzi.' });
      onChiudi();
      if (!listino) navigate(`/listini/${id}?importa=1`);
    } catch (e) {
      setErrore((e as Error).message);
    } finally {
      setAttesa(false);
    }
  };

  return (
    <Modal opened onClose={onChiudi} title={listino ? 'Modifica listino' : 'Nuovo listino'} size="lg">
      <Stack>
        {listino ? (
          <Text size="sm">Fornitore: <b>{listino.fornitore}</b></Text>
        ) : (
          <>
            <SegmentedControl
              value={nuovoFornitore ? 'nuovo' : 'esistente'}
              onChange={(v) => setNuovoFornitore(v === 'nuovo')}
              data={[{ value: 'esistente', label: 'Fornitore già presente' }, { value: 'nuovo', label: 'Fornitore nuovo' }]}
            />
            {nuovoFornitore ? (
              <Group grow wrap="wrap" align="flex-start">
                <TextInput label="Ragione sociale" value={ragione} onChange={(e) => setRagione(e.currentTarget.value)} required />
                <TextInput label="Partita IVA" value={piva} onChange={(e) => setPiva(e.currentTarget.value)} required inputMode="numeric" />
                <TextInput label="Sigla" description="3 lettere nei codici articolo" value={sigla}
                  placeholder={ragione ? proponiSigla(ragione, []).proposta : ''} onChange={(e) => setSigla(e.currentTarget.value.toUpperCase())} />
              </Group>
            ) : (
              <Select label="Fornitore" data={fornitori.map((f) => ({ value: f.id, label: `${f.ragione_sociale} (${f.sigla})` }))}
                value={fornitore} onChange={setFornitore} searchable required data-aiuto="listini.fornitore" />
            )}
          </>
        )}
        <Group grow wrap="wrap" align="flex-start">
          <NumberInput label="Anno" value={anno} onChange={(v) => setAnno(Number(v))} min={2000} max={2100} required
            description="Il listino vale per le fatture di quest'anno" />
          <TextInput label="Nome del listino" value={nome} placeholder={nomeProposto} onChange={(e) => setNome(e.currentTarget.value)}
            description="Se vuoto: fornitore e anno" />
        </Group>
        {amministratore && (
          <SegmentedControl
            value={tutte ? 'tutte' : 'alcune'}
            onChange={(v) => setTutte(v === 'tutte')}
            data={[{ value: 'tutte', label: 'Vale per tutte le strutture' }, { value: 'alcune', label: 'Solo alcune strutture' }]}
            data-aiuto="listini.vale"
          />
        )}
        {!tutte && (
          <MultiSelect label="Strutture a cui vale" data={possibili.map((s) => ({ value: s.id, label: `${s.codice} · ${s.nome}` }))}
            value={scelte} onChange={setScelte} required
            description={amministratore ? 'Fornitori locali o di una regione' : 'Le tue strutture. I listini di tutte le strutture li carica l\'amministratore.'} />
        )}
        <Textarea label="Note" value={note} onChange={(e) => setNote(e.currentTarget.value)} autosize minRows={1}
          placeholder="es. aggiornato ogni lunedì; prezzi franco destino" />
        {errore && <Alert color="red">{errore}</Alert>}
        <Group justify="flex-end">
          <Button variant="default" onClick={onChiudi}>Annulla</Button>
          <Button color="green" onClick={salva} loading={attesa}>{listino ? 'Salva' : 'Crea listino'}</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
