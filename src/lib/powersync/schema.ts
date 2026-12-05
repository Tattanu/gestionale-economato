import { column, Schema, Table } from '@powersync/web';

// Copia locale (SQLite nel browser) delle tabelle Supabase.
// Tipi SQLite: booleani = integer (1/0), numeric = text (precisione esatta),
// date e ore = text ISO.

const traccia = {
  creato_il: column.text,
  creato_da: column.text,
  modificato_il: column.text,
  modificato_da: column.text,
  ricevuto_il: column.text,
};

const strutture = new Table({
  codice: column.text,
  nome: column.text,
  scarico_materiale_consumo: column.text,
  soglia_prezzo_percento: column.text,
  // dati societari per l'intestazione dei documenti stampati
  societa_ragione_sociale: column.text,
  societa_sede: column.text,
  societa_partita_iva: column.text,
  societa_codice_fiscale: column.text,
  telefono: column.text,
  email: column.text,
  pec: column.text,
  codice_sdi: column.text,
  indirizzo: column.text,
  attivo: column.integer,
  ...traccia,
});

const utenti = new Table({
  nome: column.text,
  email: column.text,
  ruolo: column.text,
  tutte_le_strutture: column.integer,
  // Fase 5b: permesso «Può scrivere le ricette» per il ricevimento
  scrive_ricette: column.integer,
  attivo: column.integer,
  ...traccia,
});

const utenti_strutture = new Table(
  {
    utente_id: column.text,
    struttura_id: column.text,
    attivo: column.integer,
    ...traccia,
  },
  { indexes: { utente: ['utente_id'] } },
);

const categorie = new Table({
  nome: column.text,
  attivo: column.integer,
  ...traccia,
});

// Colleghi delle proprie strutture, in sola lettura (16/10/2026): solo nome, ruolo, attivo
const colleghi = new Table({
  nome: column.text,
  ruolo: column.text,
  attivo: column.integer,
});

// Fase 5b-3: avvisi di cambio degli allergeni dei piatti (scritti dal server, sola lettura)
const avvisi_allergeni = new Table(
  {
    ricetta_id: column.text,
    struttura_id: column.text,
    prima: column.text,
    dopo: column.text,
    aggiunti: column.text,
    tolti: column.text,
    motivo: column.text,
    annullato: column.integer,
    creato_il: column.text,
    modificato_il: column.text,
  },
  { indexes: { struttura: ['struttura_id'] } },
);

// Fase 5b-2: codice e nome di tutte le strutture, per il ricettario comune (sola lettura)
const strutture_comune = new Table({
  codice: column.text,
  nome: column.text,
  attivo: column.integer,
});

// Disposizione delle colonne scelta dall'utente (16/10/2026); id = utente_id + ':' + tabella
const preferenze_utente = new Table({
  utente_id: column.text,
  tabella: column.text,
  valore: column.text,
  ...traccia,
});

// Voci dei menu a tendina create al volo (16/10/2026)
const unita_misura = new Table({
  sigla: column.text,
  attivo: column.integer,
  ...traccia,
});

// Motivi della distruzione (Fase 3f, 27/10/2026): voci create al volo
const motivi_distruzione = new Table({
  nome: column.text,
  attivo: column.integer,
  ...traccia,
});

const tipi_reparto = new Table({
  valore: column.text,
  etichetta: column.text,
  attivo: column.integer,
  ...traccia,
});

const articoli = new Table(
  {
    codice: column.text,
    descrizione: column.text,
    categoria_id: column.text,
    um_acquisto: column.text,
    um_uscita: column.text,
    fattore_conversione: column.text,
    materiale_consumo: column.integer,
    fefo: column.integer,
    // Fase 3d: creato da un DDT, da completare con i dati della fattura
    da_ddt: column.integer,
    attivo: column.integer,
    // Fase 5a: codici degli allergeni separati da virgola ('' = nessuno); verificati_il null = da verificare
    allergeni: column.text,
    allergeni_verificati_il: column.text,
    allergeni_verificati_da: column.text,
    ...traccia,
  },
  { indexes: { codice: ['codice'], descrizione: ['descrizione'] } },
);

// Fase 5a: ingredienti = gruppi di prodotti equivalenti (anagrafica di gruppo)
const ingredienti = new Table({
  nome: column.text,
  note: column.text,
  attivo: column.integer,
  ...traccia,
});

const ingredienti_articoli = new Table(
  {
    ingrediente_id: column.text,
    articolo_id: column.text,
    attivo: column.integer,
    ...traccia,
  },
  { indexes: { ingrediente: ['ingrediente_id'] } },
);

// Fase 5b: categorie dei piatti e lingue dei nomi (anagrafica di gruppo)
const categorie_piatti = new Table({
  nome: column.text,
  ordine: column.integer,
  attivo: column.integer,
  ...traccia,
});

// Fase 5c-2: servizi (elenco di gruppo) e piatti del giorno per struttura, giorno e servizio
const servizi = new Table({
  nome: column.text,
  ordine: column.integer,
  attivo: column.integer,
  ...traccia,
});

const piatti_del_giorno = new Table(
  {
    struttura_id: column.text,
    data: column.text,
    servizio_id: column.text,
    ricetta_id: column.text,
    ordine: column.integer,
    attivo: column.integer,
    ...traccia,
  },
  { indexes: { giorno: ['struttura_id', 'data', 'servizio_id'] } },
);

// Fase 5d: modelli dei cartellini stampati e impostazioni di gruppo (logo), dell'amministratore
const modelli_cartellino = new Table({
  nome: column.text,
  impostazioni: column.text,
  ordine: column.integer,
  attivo: column.integer,
  ...traccia,
});

const impostazioni_gruppo = new Table({
  chiave: column.text,
  valore: column.text,
  attivo: column.integer,
  ...traccia,
});

const lingue = new Table({
  codice: column.text,
  nome: column.text,
  ordine: column.integer,
  attivo: column.integer,
  ...traccia,
});

// Fase 5b: ricettario di struttura e stagione, ricette e loro righe
const ricettari = new Table(
  {
    struttura_id: column.text,
    anno: column.integer,
    stato: column.text,
    chiuso_il: column.text,
    chiuso_da: column.text,
    note: column.text,
    // Fase 5b-3: «Tienilo aperto» alla domanda di fine stagione
    rimanda_chiusura_al: column.text,
    ...traccia,
  },
  { indexes: { struttura: ['struttura_id'] } },
);

const ricette = new Table(
  {
    ricettario_id: column.text,
    struttura_id: column.text,
    nome: column.text,
    nomi: column.text,
    categoria_id: column.text,
    porzioni: column.text,
    procedimento: column.text,
    allergeni_aggiunti: column.text,
    nota_aggiunti: column.text,
    origine_id: column.text,
    // Fase 5c-1: non entra nel libro allergeni né tra i piatti del giorno
    solo_semilavorato: column.integer,
    // Fase 5c-3: codice fisso del piatto (lo mette il server; le copie importate hanno quello della ricetta di partenza)
    codice: column.text,
    attivo: column.integer,
    ...traccia,
  },
  { indexes: { ricettario: ['ricettario_id'], origine: ['origine_id'] } },
);

const righe_ricetta = new Table(
  {
    ricetta_id: column.text,
    struttura_id: column.text,
    ingrediente_id: column.text,
    semilavorato_id: column.text,
    quantita: column.text,
    unita: column.text,
    note: column.text,
    ordine: column.integer,
    attivo: column.integer,
    ...traccia,
  },
  { indexes: { ricetta: ['ricetta_id'] } },
);

// Fase 5b: prodotti presenti nel magazzino della struttura e data dell'ultimo carico (senza importi, dal server)
const marche_in_casa = new Table(
  {
    struttura_id: column.text,
    articolo_id: column.text,
    in_casa: column.integer,
    ultimo_carico_il: column.text,
    aggiornato_il: column.text,
  },
  { indexes: { struttura: ['struttura_id'] } },
);

const reparti = new Table(
  {
    struttura_id: column.text,
    nome: column.text,
    tipo: column.text,
    destinazioni_ammesse: column.text,
    attivo: column.integer,
    ...traccia,
  },
  { indexes: { struttura: ['struttura_id'] } },
);

const tipi_budget = new Table({
  codice: column.text,
  nome: column.text,
  base: column.text,
  // base = 'presenza': il tipo di presenza nuovo e l'avviso dei giorni mancanti (19/10/2026)
  tipo_presenza_id: column.text,
  avviso_presenze: column.text,
  nel_costo_pasto: column.integer,
  ordine: column.integer,
  attivo: column.integer,
  ...traccia,
});

// Tipi di presenza nuovi, di gruppo (19/10/2026): colazione, pranzo, cena e AI restano colonne di «presenze»
const tipi_presenza = new Table({
  codice: column.text,
  nome: column.text,
  ordine: column.integer,
  attivo: column.integer,
  ...traccia,
});

const stagioni = new Table(
  {
    struttura_id: column.text,
    anno: column.integer,
    preapertura_inizio: column.text,
    preapertura_fine: column.text,
    forfait_importo: column.text,
    apertura: column.text,
    chiusura: column.text,
    // Fase 3f: 'budget' (perdite con il loro budget) o 'costo_pasto' (perdite divise tra i pasti)
    regola_perdite: column.text,
    attivo: column.integer,
    ...traccia,
  },
  { indexes: { struttura: ['struttura_id', 'anno'] } },
);

const importi_budget = new Table(
  {
    struttura_id: column.text,
    stagione_id: column.text,
    tipo_budget_id: column.text,
    importo_unitario: column.text,
    attivo: column.integer,
    ...traccia,
  },
  { indexes: { stagione: ['stagione_id'] } },
);

const presenze = new Table(
  {
    struttura_id: column.text,
    data: column.text,
    colazione: column.integer,
    pranzo: column.integer,
    cena: column.integer,
    ai: column.integer,
    bb: column.integer,
    hb: column.integer,
    fb: column.integer,
    origine: column.text,
    attivo: column.integer,
    ...traccia,
  },
  { indexes: { data: ['struttura_id', 'data'] } },
);

// Numeri del giorno per i tipi nuovi; id = struttura + ':' + data + ':' + tipo
const presenze_altre = new Table(
  {
    struttura_id: column.text,
    data: column.text,
    tipo_presenza_id: column.text,
    numero: column.integer,
    origine: column.text,
    attivo: column.integer,
    ...traccia,
  },
  { indexes: { data: ['struttura_id', 'data'] } },
);

const mappature_import = new Table({
  struttura_id: column.text,
  nome: column.text,
  colonne: column.text,
  attivo: column.integer,
  ...traccia,
});

const documenti = new Table(
  {
    struttura_id: column.text,
    tipo: column.text,
    anno: column.integer,
    numero: column.integer,
    data: column.text,
    reparto_id: column.text,
    consegnato_da: column.text,
    ricevuto_da: column.text,
    note: column.text,
    annullato: column.integer,
    motivo_annullo: column.text,
    fattura_id: column.text, // «carico da fattura» (Fase 3b); «carico da DDT» quando è abbinato (Fase 3d)
    // Fase 3d: carico da DDT
    fornitore_id: column.text,
    numero_ddt: column.text,
    // Fase 3f: reso al fornitore (nota di credito abbinata, dati di trasporto) e distruzione (motivo)
    nota_id: column.text,
    motivo_id: column.text,
    indirizzo_destinatario: column.text,
    causale_trasporto: column.text,
    trasportatore: column.text,
    ritiro_il: column.text,
    colli: column.integer,
    peso: column.text,
    aspetto_beni: column.text,
    porto: column.text,
    // Fase 4b: inventario (ora di riferimento, aperto/chiuso, cosa si conta in JSON)
    ora_riferimento: column.text,
    stato: column.text,
    ambito: column.text,
    ...traccia,
  },
  { indexes: { data: ['struttura_id', 'data'], fattura: ['fattura_id'], fornitore: ['fornitore_id'] } },
);

const righe_documento = new Table(
  {
    documento_id: column.text,
    struttura_id: column.text,
    articolo_id: column.text,
    quantita: column.text,
    unita: column.text,
    quantita_uscita: column.text,
    importo: column.text,
    riga_fattura_id: column.text, // Fase 3d: riga della fattura abbinata (righe dei DDT)
    valore_nota: column.text, // Fase 3f: reso, valore riconosciuto dalla nota di credito
    riga_origine_id: column.text, // Fase 4a: reso dal reparto, riga dello spostamento d'origine
    destinazione: column.text,
    scadenza: column.text,
    lotto: column.text,
    annullata: column.integer,
    ...traccia,
  },
  { indexes: { documento: ['documento_id'], articolo: ['struttura_id', 'articolo_id'] } },
);

// Calcolati dal server: sul dispositivo solo lettura.
const valorizzazioni = new Table(
  {
    struttura_id: column.text,
    articolo_id: column.text,
    documento_id: column.text,
    reparto_id: column.text,
    data: column.text,
    destinazione: column.text,
    effetto: column.text,
    quantita_uscita: column.text,
    importo: column.text,
    provvisorio: column.integer,
    // Fase 3f: reso, costo uscito − valore riconosciuto (va sulle perdite)
    perdita: column.text,
    aggiornato_il: column.text,
  },
  { indexes: { data: ['struttura_id', 'data'] } },
);

const giacenze = new Table(
  {
    struttura_id: column.text,
    articolo_id: column.text,
    quantita: column.text,
    valore: column.text,
    ultimo_costo: column.text,
    aggiornato_il: column.text,
  },
  { indexes: { struttura: ['struttura_id'] } },
);

// Fase 3: fornitori (gruppo), fatture importate e loro righe (struttura).
const fornitori = new Table(
  {
    id_fiscale: column.text,
    codice_fiscale: column.text,
    ragione_sociale: column.text,
    sigla: column.text,
    mappatura_listino: column.text,
    attivo: column.integer,
    ...traccia,
  },
  { indexes: { id_fiscale: ['id_fiscale'], sigla: ['sigla'] } },
);

const fatture = new Table(
  {
    struttura_id: column.text,
    fornitore_id: column.text,
    tipo_documento: column.text,
    numero: column.text,
    data: column.text,
    divisa: column.text,
    imponibile: column.text,
    imposta: column.text,
    totale: column.text,
    riepilogo_iva: column.text,
    ddt: column.text,
    fatture_collegate: column.text,
    causale: column.text,
    impronta: column.text,
    nome_file: column.text,
    file_id: column.text,
    avvisi: column.text,
    stato: column.text,
    motivo_annullo: column.text,
    documento_id: column.text,
    note: column.text,
    tipo_nota: column.text, // Fase 3e: note di credito, 'prezzo' o 'merce_resa'
    ...traccia,
  },
  { indexes: { data: ['struttura_id', 'data'], impronta: ['impronta'], doppie: ['fornitore_id', 'numero'] } },
);

const righe_fattura = new Table(
  {
    fattura_id: column.text,
    struttura_id: column.text,
    numero_linea: column.integer,
    tipo_cessione: column.text,
    codice: column.text,
    codici: column.text,
    descrizione: column.text,
    quantita: column.text,
    unita_misura: column.text,
    prezzo_unitario: column.text,
    sconti: column.text,
    prezzo_totale: column.text,
    aliquota_iva: column.text,
    natura: column.text,
    ddt_numero: column.text,
    ddt_data: column.text,
    tipo_riga: column.text,
    articolo_id: column.text,
    // Fase 3c: confronto con il prezzo di riferimento fatto al carico
    prezzo_riferimento: column.text,
    riferimento_origine: column.text,
    riferimento_listino_id: column.text,
    scostamento_percento: column.text,
    fuori_soglia: column.integer,
    anomalia_vista: column.integer,
    nota_anomalia: column.text,
    // Fase 3d: quantità dei DDT abbinati (unità di uscita) e anomalia «quantità diversa»
    quantita_ddt: column.text,
    anomalia_quantita: column.integer,
    ...traccia,
  },
  { indexes: { fattura: ['fattura_id'], articolo: ['articolo_id'], codice: ['codice'] } },
);

// Corrispondenze codice del fornitore → articolo interno (gruppo, Fase 3b).
// Fase 3e: quote delle note di credito di prezzo sui lotti (righe di carico) delle fatture collegate
const abbuoni = new Table(
  {
    struttura_id: column.text,
    nota_id: column.text,
    fattura_id: column.text,
    riga_documento_id: column.text,
    riga_nota_id: column.text,
    importo: column.text,
    annullato: column.integer,
    ...traccia,
  },
  { indexes: { riga: ['riga_documento_id'], nota: ['nota_id'] } },
);

const codici_fornitore = new Table(
  {
    fornitore_id: column.text,
    chiave: column.text,
    codice: column.text,
    descrizione: column.text,
    articolo_id: column.text,
    unita_fornitore: column.text,
    fattore: column.text,
    attivo: column.integer,
    ...traccia,
  },
  { indexes: { chiave: ['fornitore_id', 'chiave'] } },
);

// Listini dei fornitori (gruppo, Fase 3c): strutture a cui valgono e prezzi con «valido dal».
const listini = new Table(
  {
    fornitore_id: column.text,
    nome: column.text,
    anno: column.integer,
    tutte_le_strutture: column.integer,
    note: column.text,
    attivo: column.integer,
    ...traccia,
  },
  { indexes: { fornitore: ['fornitore_id', 'anno'] } },
);

const listini_strutture = new Table(
  {
    listino_id: column.text,
    struttura_id: column.text,
    attivo: column.integer,
    ...traccia,
  },
  { indexes: { listino: ['listino_id'] } },
);

const prezzi_listino = new Table(
  {
    listino_id: column.text,
    fornitore_id: column.text,
    codice: column.text,
    descrizione: column.text,
    unita: column.text,
    prezzo: column.text,
    valido_dal: column.text,
    origine: column.text,
    riga_fattura_id: column.text,
    attivo: column.integer,
    ...traccia,
  },
  { indexes: { listino: ['listino_id', 'codice'], codice: ['fornitore_id', 'codice'] } },
);

// Archivio del file originale: si invia al cloud ma non resta sul dispositivo
// (insertOnly: niente copia locale, niente download sugli altri dispositivi).
const fatture_file = new Table(
  {
    struttura_id: column.text,
    nome_file: column.text,
    formato: column.text,
    impronta: column.text,
    contenuto_base64: column.text,
    ...traccia,
  },
  { insertOnly: true },
);

// Solo locale: operazioni respinte dal server (es. permesso negato).
// Non si perdono: restano qui finché l'utente non le ha viste.
const invii_respinti = new Table(
  {
    tabella: column.text,
    record_id: column.text,
    operazione: column.text,
    dati: column.text,
    errore: column.text,
    avvenuto_il: column.text,
    visto: column.integer,
  },
  { localOnly: true },
);

export const AppSchema = new Schema({
  strutture,
  utenti,
  utenti_strutture,
  categorie,
  articoli,
  reparti,
  tipi_budget,
  stagioni,
  importi_budget,
  presenze,
  tipi_presenza,
  presenze_altre,
  mappature_import,
  documenti,
  righe_documento,
  valorizzazioni,
  giacenze,
  fornitori,
  fatture,
  righe_fattura,
  fatture_file,
  codici_fornitore,
  abbuoni,
  listini,
  listini_strutture,
  prezzi_listino,
  unita_misura,
  tipi_reparto,
  motivi_distruzione,
  preferenze_utente,
  colleghi,
  strutture_comune,
  avvisi_allergeni,
  invii_respinti,
  ingredienti,
  ingredienti_articoli,
  categorie_piatti,
  lingue,
  servizi,
  piatti_del_giorno,
  modelli_cartellino,
  impostazioni_gruppo,
  ricettari,
  ricette,
  righe_ricetta,
  marche_in_casa,
});

export type Database = (typeof AppSchema)['types'];
export type Struttura = Database['strutture'];
export type Utente = Database['utenti'];
export type Categoria = Database['categorie'];
export type UnitaMisura = Database['unita_misura'];
export type TipoReparto = Database['tipi_reparto'];
export type Articolo = Database['articoli'];
export type Reparto = Database['reparti'];
export type TipoBudgetRiga = Database['tipi_budget'];
export type Stagione = Database['stagioni'];
export type Documento = Database['documenti'];
export type RigaDocumento = Database['righe_documento'];
export type Fornitore = Database['fornitori'];
export type Fattura = Database['fatture'];
export type RigaFattura = Database['righe_fattura'];
