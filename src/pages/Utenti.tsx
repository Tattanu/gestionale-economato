import { Alert, Badge, Button, Checkbox, Group, Modal, PasswordInput, Select, Stack, Switch, Text, TextInput, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useCallback, useEffect, useState } from 'react';
import { RUOLI, etichettaRuolo, type Ruolo } from '../lib/dominio';
import { useSessione } from '../lib/sessione';
import { supabase } from '../lib/supabase';
import { TabellaDati, type Colonna } from '../components/TabellaDati';

// La gestione utenti richiede la connessione: le utenze si creano sul server.

interface UtenteServer {
  id: string;
  scrive_ricette?: boolean;
  nome: string;
  email: string;
  ruolo: Ruolo;
  tutte_le_strutture: boolean;
  attivo: boolean;
  utenti_strutture: { struttura_id: string; attivo: boolean }[];
}

export function Utenti() {
  const { gestisceAnagrafica, strutture, struttura } = useSessione();
  const [utenti, setUtenti] = useState<UtenteServer[] | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [scheda, setScheda] = useState<UtenteServer | 'nuovo' | null>(null);

  const carica = useCallback(async () => {
    setErrore(null);
    const { data, error } = await supabase
      .from('utenti')
      .select('id, nome, email, ruolo, tutte_le_strutture, attivo, scrive_ricette, utenti_strutture!utenti_strutture_utente_id_fkey(struttura_id, attivo)')
      .order('nome');
    if (error) setErrore(navigator.onLine ? error.message : 'La gestione utenti richiede la connessione internet.');
    else setUtenti(data as unknown as UtenteServer[]);
  }, []);

  useEffect(() => {
    void carica();
  }, [carica]);

  const nomeStruttura = (id: string) => strutture.find((s) => s.id === id)?.codice ?? '…';

  // L'economo vede il personale della sua struttura.
  const visibili = (utenti ?? []).filter(
    (u) => gestisceAnagrafica || u.utenti_strutture.some((us) => us.attivo && us.struttura_id === struttura?.id),
  );

  return (
    <Stack>
      <Group justify="space-between" wrap="wrap">
        <Title order={2}>Utenti</Title>
        <Button size="md" onClick={() => setScheda('nuovo')} disabled={!utenti} data-aiuto="utenti.nuovo">
          ＋ Nuovo utente
        </Button>
      </Group>
      {errore && <Alert color="orange">{errore}</Alert>}
      <TabellaDati
        titolo="Utenti"
        colonne={[
          { chiave: 'nome', titolo: 'Nome', valore: (u) => u.nome, filtro: 'testo' },
          { chiave: 'email', titolo: 'Email', valore: (u) => u.email, filtro: 'testo' },
          { chiave: 'ruolo', titolo: 'Ruolo', valore: (u) => etichettaRuolo(u.ruolo), filtro: 'elenco' },
          {
            chiave: 'strutture', titolo: 'Strutture', filtro: 'testo',
            valore: (u) => (u.tutte_le_strutture ? 'Tutte' : u.utenti_strutture.filter((x) => x.attivo).map((x) => nomeStruttura(x.struttura_id)).join(', ')),
          },
          {
            chiave: 'stato', titolo: 'Stato', valore: (u) => (u.attivo ? 'attivo' : 'disattivato'), filtro: 'elenco',
            mostra: (u) => (u.attivo ? <Badge variant="light">Attivo</Badge> : <Badge color="gray">Disattivato</Badge>),
          },
        ] satisfies Colonna<UtenteServer>[]}
        righe={visibili}
        chiave={(u) => u.id}
        contesto={gestisceAnagrafica ? ['Tutto il gruppo'] : undefined}
        onRiga={setScheda}
        minWidth={700}
        vuoto={utenti ? 'Nessun utente.' : 'Caricamento…'}
      />
      {scheda && (
        <SchedaUtente
          utente={scheda === 'nuovo' ? null : scheda}
          onChiudi={(ricarica) => {
            setScheda(null);
            if (ricarica) void carica();
          }}
        />
      )}
    </Stack>
  );
}

function SchedaUtente({ utente, onChiudi }: { utente: UtenteServer | null; onChiudi: (ricarica: boolean) => void }) {
  const { gestisceAnagrafica, strutture, struttura } = useSessione();
  // Fase 5a: l'economo crea magazzinieri, chef e ricevimento della sua struttura
  const creabiliEconomo = ['magazziniere', 'chef', 'ricevimento'];
  const ruoliAmmessi = gestisceAnagrafica ? RUOLI : RUOLI.filter((r) => creabiliEconomo.includes(r.valore));
  const [nome, setNome] = useState(utente?.nome ?? '');
  const [email, setEmail] = useState(utente?.email ?? '');
  const [password, setPassword] = useState('');
  const [ruolo, setRuolo] = useState<string | null>(utente?.ruolo ?? 'magazziniere');
  const [tutte, setTutte] = useState(utente?.tutte_le_strutture ?? false);
  const [assegnate, setAssegnate] = useState<string[]>(
    utente ? utente.utenti_strutture.filter((x) => x.attivo).map((x) => x.struttura_id) : struttura ? [struttura.id] : [],
  );
  const [attivo, setAttivo] = useState(utente?.attivo ?? true);
  // Fase 5b: il ricevimento scrive le ricette solo con questo permesso (lo danno economo e amministratore)
  const [scriveRicette, setScriveRicette] = useState(utente?.scrive_ricette ?? false);
  const [errore, setErrore] = useState<string | null>(null);
  const [attesa, setAttesa] = useState(false);

  const vedeTutte = ruolo === 'amministratore' || ruolo === 'direzione';
  const unaSola = ruolo === 'economo' || ruolo === 'magazziniere' || ruolo === 'chef' || ruolo === 'ricevimento';
  const modificabile = !utente || gestisceAnagrafica || creabiliEconomo.includes(utente.ruolo);

  const salva = async () => {
    setErrore(null);
    if (!nome.trim() || !email.trim() || !ruolo) return setErrore('Compila nome, email e ruolo.');
    if (!vedeTutte && !tutte && assegnate.length === 0) return setErrore('Assegna almeno una struttura.');
    if (unaSola && assegnate.length > 1) return setErrore('Economo, magazziniere, chef e ricevimento hanno una sola struttura.');
    setAttesa(true);
    try {
      if (!utente) {
        if (password.length < 10) throw new Error('La password iniziale deve avere almeno 10 caratteri.');
        const { data, error } = await supabase.functions.invoke('crea-utente', {
          body: { nome: nome.trim(), email: email.trim().toLowerCase(), password, ruolo, tutte_le_strutture: tutte, strutture: assegnate },
        });
        if (error) throw new Error((await error.context?.json?.())?.errore ?? error.message);
        if (data?.errore) throw new Error(data.errore);
      } else {
        const { error } = await supabase
          .from('utenti')
          .update({ nome: nome.trim(), ruolo, tutte_le_strutture: tutte, attivo, scrive_ricette: ruolo === 'ricevimento' && scriveRicette })
          .eq('id', utente.id);
        if (error) throw error;
        if (gestisceAnagrafica && !vedeTutte && !tutte) {
          // Strutture: si attivano le scelte e si disattivano le altre (mai cancellate).
          const righe = strutture.map((s) => ({ utente_id: utente.id, struttura_id: s.id, attivo: assegnate.includes(s.id) }));
          const { error: e2 } = await supabase.from('utenti_strutture').upsert(righe, { onConflict: 'utente_id,struttura_id' });
          if (e2) throw e2;
        }
      }
      notifications.show({ color: 'green', message: `Utente ${nome.trim()} salvato.` });
      onChiudi(true);
    } catch (e) {
      setErrore((e as Error).message);
    } finally {
      setAttesa(false);
    }
  };

  return (
    <Modal opened onClose={() => onChiudi(false)} title={utente ? utente.nome : 'Nuovo utente'} size="lg">
      <Stack>
        <TextInput label="Nome e cognome" value={nome} onChange={(e) => setNome(e.currentTarget.value)} disabled={!modificabile} size="md" />
        <TextInput label="Email (nome utente)" value={email} onChange={(e) => setEmail(e.currentTarget.value)} disabled={!!utente} size="md" />
        {!utente && (
          <PasswordInput
            label="Password iniziale"
            description="Almeno 10 caratteri. Comunicala di persona."
            value={password}
            onChange={(e) => setPassword(e.currentTarget.value)}
            size="md"
          />
        )}
        <Select
          label="Ruolo"
          data={ruoliAmmessi.map((r) => ({ value: r.valore, label: `${r.etichetta} — ${r.descrizione}` }))}
          value={ruolo}
          onChange={setRuolo}
          disabled={!gestisceAnagrafica && !!utente}
          size="md"
        />
        {gestisceAnagrafica && !vedeTutte && (
          <Stack gap="xs">
            {ruolo === 'controllore' && (
              <Switch label="Tutte le strutture (anche quelle aggiunte in futuro)" checked={tutte} onChange={(e) => setTutte(e.currentTarget.checked)} />
            )}
            {!tutte && (
              <Checkbox.Group label="Strutture assegnate" value={assegnate} onChange={setAssegnate}>
                <Stack gap="xs" mt="xs">
                  {strutture.map((s) => (
                    <Checkbox key={s.id} value={s.id} label={`${s.codice} · ${s.nome}`} />
                  ))}
                </Stack>
              </Checkbox.Group>
            )}
          </Stack>
        )}
        {!gestisceAnagrafica && <Text size="sm" c="dimmed">Struttura: {struttura?.nome}</Text>}
        {utente && modificabile && ruolo === 'ricevimento' && (
          <Switch label="Può scrivere le ricette" description="Per la segreteria che costruisce il ricettario con le ricette dello chef" data-aiuto="utenti.scrive-ricette"
            checked={scriveRicette} onChange={(e) => setScriveRicette(e.currentTarget.checked)} />
        )}
        {utente && modificabile && (
          <Switch label="Attivo (un utente non si cancella: si disattiva)" checked={attivo} onChange={(e) => setAttivo(e.currentTarget.checked)} />
        )}
        {errore && <Alert color="red">{errore}</Alert>}
        <Group justify="flex-end">
          <Button variant="default" onClick={() => onChiudi(false)} size="md">
            Annulla
          </Button>
          {modificabile && (
            <Button onClick={salva} loading={attesa} size="md">
              Salva
            </Button>
          )}
        </Group>
      </Stack>
    </Modal>
  );
}
