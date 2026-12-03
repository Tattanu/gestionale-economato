import { PowerSyncContext, useQuery } from '@powersync/react';
import { AuthRetryableFetchError, type Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { RUOLI_SENZA_COSTI, type Ruolo } from './dominio';
import { SupabaseConnector } from './powersync/connector';
import { db } from './powersync/db';
import type { Struttura, Utente } from './powersync/schema';
import { supabase } from './supabase';

// Chiavi del browser: l'ultimo utente collegato (per riaprire l'app senza
// rete) e la struttura scelta.
const CHIAVE_UTENTE = 'economato.utente';
const CHIAVE_STRUTTURA = 'economato.struttura';

function leggi(chiave: string): string | null {
  try {
    return localStorage.getItem(chiave);
  } catch {
    return null;
  }
}
function scrivi(chiave: string, valore: string | null) {
  try {
    if (valore === null) localStorage.removeItem(chiave);
    else localStorage.setItem(chiave, valore);
  } catch {
    /* archivio del browser non disponibile: si continua senza */
  }
}

type ProfiloRiga = Utente & { id: string };
type StrutturaRiga = Struttura & { id: string };

interface Sessione {
  pronto: boolean;
  utenteId: string | null;
  sessioneOnline: Session | null;
  profilo: ProfiloRiga | null;
  ruolo: Ruolo | null;
  strutture: StrutturaRiga[];
  struttura: StrutturaRiga | null;
  scegliStruttura: (id: string) => void;
  accedi: (email: string, password: string) => Promise<void>;
  esci: () => Promise<void>;
  /** amministratore: scrive l'anagrafica di gruppo */
  gestisceAnagrafica: boolean;
  /** economo o amministratore: gestisce la struttura scelta */
  gestisceStruttura: boolean;
  /** economo, magazziniere o amministratore: importa fatture e crea fornitori (Fase 3) */
  lavoraFatture: boolean;
  /** presenze (a mano e import): economo e, dal 16/10/2026, magazziniere */
  scrivePresenze: boolean;
  /** Fase 5a: vede costi, fatture, listini, budget e magazzino (tutti tranne chef e ricevimento) */
  vedeCosti: boolean;
  /** Fase 5a: scrive ricette e ingredienti (amministratore, economo, chef; dalla 5b anche il ricevimento con il permesso) */
  scriveRicette: boolean;
  /** revisione dei menu (03/12/2026): legge ingredienti e allergeni (anche ricevimento, direzione, controllori) */
  vedeRicette: boolean;
  /** Fase 5b-2: vede il ricettario comune (tutti tranne magazziniere e ricevimento senza il permesso) */
  vedeComune: boolean;
  /** Fase 5a: segna gli allergeni dei prodotti (amministratore, economo) */
  scriveAllergeni: boolean;
  /** Fase 5c-2: compila i piatti del giorno e aggiunge servizi (amministratore, economo, chef, ricevimento) */
  compilaMenu: boolean;
}

const Ctx = createContext<Sessione | null>(null);

export function useSessione(): Sessione {
  const s = useContext(Ctx);
  if (!s) throw new Error('useSessione fuori da ProviderSessione');
  return s;
}

const connector = new SupabaseConnector();

export function ProviderSessione({ children }: { children: ReactNode }) {
  return (
    <PowerSyncContext.Provider value={db}>
      <ContenutoSessione>{children}</ContenutoSessione>
    </PowerSyncContext.Provider>
  );
}

function ContenutoSessione({ children }: { children: ReactNode }) {
  const [pronto, setPronto] = useState(false);
  const [sessioneOnline, setSessioneOnline] = useState<Session | null>(null);
  const [utenteId, setUtenteId] = useState<string | null>(null);
  const [strutturaId, setStrutturaId] = useState<string | null>(leggi(CHIAVE_STRUTTURA));

  useEffect(() => {
    let attivo = true;
    (async () => {
      await db.init();
      const { data, error } = await supabase.auth.getSession();
      if (!attivo) return;
      if (data.session) {
        setSessioneOnline(data.session);
        setUtenteId(data.session.user.id);
        scrivi(CHIAVE_UTENTE, data.session.user.id);
      } else if (error instanceof AuthRetryableFetchError || !navigator.onLine) {
        // Senza rete il token non si rinnova: si lavora sui dati locali
        // dell'ultimo utente, la sincronizzazione riparte da sola.
        setUtenteId(leggi(CHIAVE_UTENTE));
      }
      setPronto(true);
    })();

    const { data: ascolto } = supabase.auth.onAuthStateChange((evento, session) => {
      if (session) {
        setSessioneOnline(session);
        setUtenteId(session.user.id);
        scrivi(CHIAVE_UTENTE, session.user.id);
      } else if (evento === 'SIGNED_OUT') {
        setSessioneOnline(null);
        setUtenteId(null);
      }
    });
    return () => {
      attivo = false;
      ascolto.subscription.unsubscribe();
    };
  }, []);

  // Con un utente noto ci si collega a PowerSync; se manca la rete,
  // PowerSync riprova da solo.
  useEffect(() => {
    if (utenteId) void db.connect(connector);
  }, [utenteId]);

  const { data: profili } = useQuery<ProfiloRiga>('SELECT * FROM utenti WHERE id = ?', [utenteId ?? '']);
  const { data: strutture } = useQuery<StrutturaRiga>(
    'SELECT * FROM strutture WHERE attivo = 1 ORDER BY nome',
  );

  const profilo = profili[0] ?? null;
  const ruolo = (profilo?.ruolo as Ruolo | undefined) ?? null;
  const struttura = strutture.find((s) => s.id === strutturaId) ?? strutture[0] ?? null;

  const scegliStruttura = useCallback((id: string) => {
    setStrutturaId(id);
    scrivi(CHIAVE_STRUTTURA, id);
  }, []);

  const accedi = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  }, []);

  const esci = useCallback(async () => {
    const coda = await db.getUploadQueueStats();
    if (coda.count > 0) {
      throw new Error(
        `Ci sono ${coda.count} operazioni non ancora inviate al cloud. Collegati a internet e attendi l'invio prima di uscire.`,
      );
    }
    await db.disconnectAndClear();
    await supabase.auth.signOut();
    scrivi(CHIAVE_UTENTE, null);
    scrivi(CHIAVE_STRUTTURA, null);
    setUtenteId(null);
  }, []);

  const valore = useMemo<Sessione>(
    () => ({
      pronto,
      utenteId,
      sessioneOnline,
      profilo,
      ruolo,
      strutture,
      struttura,
      scegliStruttura,
      accedi,
      esci,
      gestisceAnagrafica: ruolo === 'amministratore',
      gestisceStruttura: ruolo === 'amministratore' || ruolo === 'economo',
      lavoraFatture: ruolo === 'amministratore' || ruolo === 'economo' || ruolo === 'magazziniere',
      scrivePresenze: ruolo === 'amministratore' || ruolo === 'economo' || ruolo === 'magazziniere',
      vedeCosti: !!ruolo && !RUOLI_SENZA_COSTI.includes(ruolo),
      // Fase 5b: anche il ricevimento con il permesso «Può scrivere le ricette»
      scriveRicette: ruolo === 'amministratore' || ruolo === 'economo' || ruolo === 'chef'
        || (ruolo === 'ricevimento' && !!Number((profilo as { scrive_ricette?: number | null } | null)?.scrive_ricette)),
      scriveAllergeni: ruolo === 'amministratore' || ruolo === 'economo',
      compilaMenu: ruolo === 'amministratore' || ruolo === 'economo' || ruolo === 'chef' || ruolo === 'ricevimento',
      vedeRicette: !!ruolo && ruolo !== 'magazziniere',
      vedeComune: ruolo === 'amministratore' || ruolo === 'direzione' || ruolo === 'controllore' || ruolo === 'economo' || ruolo === 'chef'
        || (ruolo === 'ricevimento' && !!Number((profilo as { scrive_ricette?: number | null } | null)?.scrive_ricette)),
    }),
    [pronto, utenteId, sessioneOnline, profilo, ruolo, strutture, struttura, scegliStruttura, accedi, esci],
  );

  return <Ctx.Provider value={valore}>{children}</Ctx.Provider>;
}
