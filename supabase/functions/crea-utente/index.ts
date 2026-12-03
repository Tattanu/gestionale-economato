// Funzione server "crea-utente": crea un'utenza di login e il suo profilo.
// Serve la chiave segreta di Supabase, che non deve mai stare nel browser.
// - L'amministratore crea qualsiasi ruolo, su qualsiasi struttura.
// - L'economo crea magazzinieri, chef e ricevimento, solo sulla propria struttura (Fase 5a).
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const RUOLI = ['amministratore', 'direzione', 'controllore', 'economo', 'magazziniere', 'chef', 'ricevimento'];

function risposta(stato: number, corpo: Record<string, unknown>) {
  return new Response(JSON.stringify(corpo), {
    status: stato,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

function chiaveSegreta(): string {
  const nuove = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (nuove) return JSON.parse(nuove)['default'];
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return risposta(405, { errore: 'Metodo non ammesso' });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, chiaveSegreta(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1. Chi chiama? (il token viene verificato dal server di autenticazione)
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: chiamante, error: eAuth } = await admin.auth.getUser(token);
  if (eAuth || !chiamante.user) return risposta(401, { errore: 'Accesso non valido' });

  const { data: profilo } = await admin
    .from('utenti')
    .select('id, ruolo, attivo, utenti_strutture!utenti_strutture_utente_id_fkey(struttura_id, attivo)')
    .eq('id', chiamante.user.id)
    .single();
  if (!profilo?.attivo || !['amministratore', 'economo'].includes(profilo.ruolo)) {
    return risposta(403, { errore: 'Non hai i permessi per creare utenti' });
  }

  // 2. Controllo dei dati
  let corpo: {
    nome?: string;
    email?: string;
    password?: string;
    ruolo?: string;
    tutte_le_strutture?: boolean;
    strutture?: string[];
  };
  try {
    corpo = await req.json();
  } catch {
    return risposta(400, { errore: 'Richiesta non leggibile' });
  }
  const nome = (corpo.nome ?? '').trim();
  const email = (corpo.email ?? '').trim().toLowerCase();
  const password = corpo.password ?? '';
  const ruolo = corpo.ruolo ?? '';
  const strutture = Array.from(new Set(corpo.strutture ?? []));
  const tutte = ['amministratore', 'direzione'].includes(ruolo) || (ruolo === 'controllore' && !!corpo.tutte_le_strutture);

  if (!nome || !email.includes('@')) return risposta(400, { errore: 'Nome o email non validi' });
  if (password.length < 10) return risposta(400, { errore: 'Password iniziale troppo corta (minimo 10 caratteri)' });
  if (!RUOLI.includes(ruolo)) return risposta(400, { errore: 'Ruolo non valido' });
  if (!tutte && strutture.length === 0) return risposta(400, { errore: 'Assegna almeno una struttura' });
  if (['economo', 'magazziniere', 'chef', 'ricevimento'].includes(ruolo) && strutture.length !== 1) {
    return risposta(400, { errore: 'Economo, magazziniere, chef e ricevimento hanno una sola struttura' });
  }

  if (profilo.ruolo === 'economo') {
    const mie = (profilo.utenti_strutture ?? []).filter((x) => x.attivo).map((x) => x.struttura_id);
    // Fase 5a: anche chef e ricevimento della propria struttura
    if (!['magazziniere', 'chef', 'ricevimento'].includes(ruolo)) {
      return risposta(403, { errore: "L'economo può creare solo magazzinieri, chef e ricevimento" });
    }
    if (!strutture.every((s) => mie.includes(s))) {
      return risposta(403, { errore: 'Puoi creare utenti solo per la tua struttura' });
    }
  }

  // 3. Creazione utenza di login + profilo + strutture
  const { data: nuovo, error: eCrea } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { nome },
  });
  if (eCrea || !nuovo.user) {
    const msg = eCrea?.message ?? '';
    return risposta(400, {
      errore: /already|registered|exists/i.test(msg) ? `Esiste già un utente con email ${email}` : `Creazione non riuscita: ${msg}`,
    });
  }

  const adesso = new Date().toISOString();
  const traccia = { creato_da: profilo.id, modificato_da: profilo.id, modificato_il: adesso };
  const { error: eProfilo } = await admin
    .from('utenti')
    .insert({ id: nuovo.user.id, nome, email, ruolo, tutte_le_strutture: tutte, attivo: true, ...traccia });
  if (eProfilo) {
    // Senza profilo l'utenza non serve: la si blocca (non si cancella, resta traccia).
    await admin.auth.admin.updateUserById(nuovo.user.id, { ban_duration: '876000h' });
    return risposta(500, { errore: `Profilo non creato: ${eProfilo.message}` });
  }

  if (!tutte) {
    const { error: eStrutture } = await admin
      .from('utenti_strutture')
      .insert(strutture.map((s) => ({ utente_id: nuovo.user!.id, struttura_id: s, attivo: true, ...traccia })));
    if (eStrutture) return risposta(500, { errore: `Strutture non assegnate: ${eStrutture.message}` });
  }

  return risposta(200, { id: nuovo.user.id });
});
