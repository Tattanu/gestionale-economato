// Costanti del dominio di economato (vedi CLAUDE.md, regole di business).

export type Ruolo = 'amministratore' | 'direzione' | 'controllore' | 'economo' | 'magazziniere' | 'chef' | 'ricevimento';

export const RUOLI: { valore: Ruolo; etichetta: string; descrizione: string }[] = [
  { valore: 'amministratore', etichetta: 'Amministratore di gruppo', descrizione: 'Anagrafica unica, strutture, utenti' },
  { valore: 'direzione', etichetta: 'Direzione', descrizione: 'Consulta tutte le strutture' },
  { valore: 'controllore', etichetta: 'Controllore / manager', descrizione: 'Consulta le strutture assegnate' },
  { valore: 'economo', etichetta: 'Economo', descrizione: 'Tutto sulla propria struttura' },
  { valore: 'magazziniere', etichetta: 'Magazziniere', descrizione: 'Movimenti di magazzino' },
  // Fase 5a: senza costi, fatture, listini, budget e magazzino
  { valore: 'chef', etichetta: 'Chef', descrizione: 'Ricette, ingredienti, libro allergeni e cartellini' },
  { valore: 'ricevimento', etichetta: 'Ricevimento', descrizione: 'Libro allergeni e cartellini' },
];

/** Fase 5a: ruoli che non vedono costi, fatture, listini, budget e magazzino */
export const RUOLI_SENZA_COSTI: Ruolo[] = ['chef', 'ricevimento'];

/**
 * I 14 allergeni dell'Allegato II del Regolamento (UE) n. 1169/2011, nell'ordine dell'Allegato.
 * «Può contenere tracce» vale come «contiene» (decisione del 03/12/2026).
 */
export const ALLERGENI = [
  { codice: 'glutine', nome: 'Glutine', descrizione: 'Cereali contenenti glutine (grano, segale, orzo, avena, farro, kamut)' },
  { codice: 'crostacei', nome: 'Crostacei', descrizione: 'Crostacei e prodotti a base di crostacei' },
  { codice: 'uova', nome: 'Uova', descrizione: 'Uova e prodotti a base di uova' },
  { codice: 'pesce', nome: 'Pesce', descrizione: 'Pesce e prodotti a base di pesce' },
  { codice: 'arachidi', nome: 'Arachidi', descrizione: 'Arachidi e prodotti a base di arachidi' },
  { codice: 'soia', nome: 'Soia', descrizione: 'Soia e prodotti a base di soia' },
  { codice: 'latte', nome: 'Latte', descrizione: 'Latte e prodotti a base di latte (incluso il lattosio)' },
  { codice: 'frutta_guscio', nome: 'Frutta a guscio', descrizione: 'Mandorle, nocciole, noci, anacardi, noci pecan, noci del Brasile, pistacchi, noci macadamia' },
  { codice: 'sedano', nome: 'Sedano', descrizione: 'Sedano e prodotti a base di sedano' },
  { codice: 'senape', nome: 'Senape', descrizione: 'Senape e prodotti a base di senape' },
  { codice: 'sesamo', nome: 'Sesamo', descrizione: 'Semi di sesamo e prodotti a base di semi di sesamo' },
  { codice: 'solfiti', nome: 'Solfiti', descrizione: 'Anidride solforosa e solfiti oltre 10 mg/kg o 10 mg/litro' },
  { codice: 'lupini', nome: 'Lupini', descrizione: 'Lupini e prodotti a base di lupini' },
  { codice: 'molluschi', nome: 'Molluschi', descrizione: 'Molluschi e prodotti a base di molluschi' },
] as const;

export type CodiceAllergene = (typeof ALLERGENI)[number]['codice'];

export function nomeAllergene(codice: string): string {
  return ALLERGENI.find((a) => a.codice === codice)?.nome ?? codice;
}

/**
 * Nomi brevi dei 14 allergeni in altre lingue, per il libro allergeni e i cartellini (Fase 5c). Per le lingue senza
 * traduzione qui si mostra solo l'italiano.
 */
export const ALLERGENI_TRADOTTI: Record<string, Record<CodiceAllergene, string>> = {
  en: {
    glutine: 'Gluten', crostacei: 'Crustaceans', uova: 'Eggs', pesce: 'Fish', arachidi: 'Peanuts', soia: 'Soybeans',
    latte: 'Milk', frutta_guscio: 'Nuts', sedano: 'Celery', senape: 'Mustard', sesamo: 'Sesame', solfiti: 'Sulphites',
    lupini: 'Lupin', molluschi: 'Molluscs',
  },
  de: {
    glutine: 'Gluten', crostacei: 'Krebstiere', uova: 'Eier', pesce: 'Fisch', arachidi: 'Erdnüsse', soia: 'Soja',
    latte: 'Milch', frutta_guscio: 'Schalenfrüchte', sedano: 'Sellerie', senape: 'Senf', sesamo: 'Sesam', solfiti: 'Sulfite',
    lupini: 'Lupinen', molluschi: 'Weichtiere',
  },
  fr: {
    glutine: 'Gluten', crostacei: 'Crustacés', uova: 'Œufs', pesce: 'Poissons', arachidi: 'Arachides', soia: 'Soja',
    latte: 'Lait', frutta_guscio: 'Fruits à coque', sedano: 'Céleri', senape: 'Moutarde', sesamo: 'Sésame', solfiti: 'Sulfites',
    lupini: 'Lupin', molluschi: 'Mollusques',
  },
  es: {
    glutine: 'Gluten', crostacei: 'Crustáceos', uova: 'Huevos', pesce: 'Pescado', arachidi: 'Cacahuetes', soia: 'Soja',
    latte: 'Leche', frutta_guscio: 'Frutos de cáscara', sedano: 'Apio', senape: 'Mostaza', sesamo: 'Sésamo', solfiti: 'Sulfitos',
    lupini: 'Altramuces', molluschi: 'Moluscos',
  },
};

/** Nome dell'allergene nella lingua indicata ('it' o un codice di ALLERGENI_TRADOTTI); null se manca la traduzione. */
export function nomeAllergeneIn(codice: string, lingua: string): string | null {
  if (lingua === 'it') return nomeAllergene(codice);
  return ALLERGENI_TRADOTTI[lingua]?.[codice as CodiceAllergene] ?? null;
}

export function etichettaRuolo(r: string | null | undefined): string {
  return RUOLI.find((x) => x.valore === r)?.etichetta ?? r ?? '';
}

// Destinazioni delle righe di spostamento. La destinazione è facoltativa:
// una riga senza destinazione è «speso non attribuito» (conta nel reparto,
// in nessun budget, e viene segnalata).
export const DESTINAZIONI = [
  { valore: 'colazione', etichetta: 'Colazione' },
  { valore: 'pranzo', etichetta: 'Pranzo' },
  { valore: 'cena', etichetta: 'Cena' },
  { valore: 'ai_bar', etichetta: 'AI bar' },
  { valore: 'frigobar', etichetta: 'Frigobar' },
  { valore: 'animazione', etichetta: 'Animazione' },
  { valore: 'vendita_diretta_bar', etichetta: 'Vendita diretta bar (fuori budget)' },
  { valore: 'pre_apertura', etichetta: 'Pre-apertura' },
  { valore: 'materiale_consumo', etichetta: 'Materiale di consumo' },
] as const;

// Tipi di reparto e unità di misura: dal 16/10/2026 sono tabelle (tipi_reparto,
// unita_misura) con voci create al volo, vedi src/lib/dati/elenchi.ts.

export type TipoDocumento =
  | 'spostamento' | 'scarico_consumo' | 'carico_manuale' | 'giacenza_iniziale' | 'carico_fattura' | 'carico_ddt'
  | 'reso_fornitore' | 'distruzione' | 'reso_reparto' | 'inventario' | 'inventario_reparto';

export const TIPI_DOCUMENTO: Record<TipoDocumento, {
  etichetta: string; breve: string; carico: boolean; soloEconomo: boolean; descrizione: string;
  /** Fase 4a: la merce rientra nel magazzino centrale senza essere un acquisto (reso dal reparto) */
  rientro?: boolean;
}> = {
  spostamento: {
    etichetta: 'Documento di spostamento',
    breve: 'Spostamento',
    carico: false,
    soloEconomo: false,
    descrizione: 'Merce dal magazzino centrale a un reparto: è consumata nel giorno dello spostamento.',
  },
  scarico_consumo: {
    etichetta: 'Scarico materiale di consumo',
    breve: 'Scarico mat. consumo',
    carico: false,
    soloEconomo: false,
    descrizione: 'Materiale di consumo dal magazzino centrale direttamente sul suo budget, senza passare dai reparti.',
  },
  carico_manuale: {
    etichetta: 'Carico manuale',
    breve: 'Carico manuale',
    carico: true,
    soloEconomo: true,
    descrizione: 'Merce entrata senza fattura da importare.',
  },
  carico_fattura: {
    etichetta: 'Carico da fattura',
    breve: 'Carico fattura',
    carico: true,
    soloEconomo: false,
    descrizione: 'Merce entrata con una fattura importata: si crea e si corregge dalla pagina della fattura (uno per data di arrivo).',
  },
  carico_ddt: {
    etichetta: 'Carico da DDT',
    breve: 'Carico DDT',
    carico: true,
    soloEconomo: false,
    descrizione: 'Merce arrivata con il documento di trasporto, prima della fattura. Il prezzo è facoltativo: senza prezzo vale l\'ultimo costo noto (provvisorio). Quando arriva la fattura il DDT si abbina e prende quantità e prezzi della fattura.',
  },
  // Fase 3f (27/10/2026): uscite dal magazzino centrale che non sono consumo dei reparti
  reso_fornitore: {
    etichetta: 'DDT di reso al fornitore',
    breve: 'Reso a fornitore',
    carico: false,
    soloEconomo: false,
    descrizione: 'Merce restituita al fornitore. Escono prima i lotti della fattura indicata (facoltativa), al loro costo. La nota di credito del fornitore si abbina al reso e ne fissa il valore; la differenza con il costo della merce va sulle perdite.',
  },
  distruzione: {
    etichetta: 'Distruzione merce',
    breve: 'Distruzione',
    carico: false,
    soloEconomo: false,
    descrizione: 'Merce eliminata (scaduta, avariata, rotta…) con il suo motivo. Esce al costo FIFO/FEFO sulle «Perdite e distruzioni» o sulla destinazione scelta riga per riga.',
  },
  // Fase 4a (03/12/2026): merce che torna da un reparto al magazzino centrale
  reso_reparto: {
    etichetta: 'Reso dal reparto',
    breve: 'Reso dal reparto',
    carico: false,
    soloEconomo: false,
    rientro: true,
    descrizione: 'Merce che un reparto riporta al magazzino centrale. Rientra al costo con cui era uscita (dallo spostamento d’origine, proposto dal programma; senza origine all’ultimo costo) e lo speso del reparto cala nel giorno del reso.',
  },
  // Fase 4b (03/12/2026): inventario del magazzino centrale (pagina propria: Inventario.tsx)
  inventario: {
    etichetta: 'Inventario del magazzino',
    breve: 'Inventario',
    carico: false,
    soloEconomo: false,
    descrizione: 'Conteggio della merce nel magazzino centrale, completo o parziale, riferito a una data e un’ora (il lavoro non si ferma). Lo contano economo e magazzinieri, lo chiude l’economo: le giacenze si portano alle quantità contate e la differenza va su «Perdite e distruzioni».',
  },
  // Fase 4c (03/12/2026): inventario di reparto, solo informativo (pagina propria: InventarioReparto.tsx)
  inventario_reparto: {
    etichetta: 'Inventario di reparto',
    breve: 'Inv. reparto',
    carico: false,
    soloEconomo: false,
    descrizione: 'Merce contata in un reparto (cucina, bar…), di solito dal suo personale, scritta da economo o magazziniere. Facoltativo e solo informativo: non cambia giacenze né budget, serve al consumo reale (inventario precedente + arrivato − resi − contato). Senza inventario tutto quello che arriva al reparto è consumato.',
  },
  giacenza_iniziale: {
    etichetta: 'Giacenza iniziale',
    breve: 'Giacenza iniziale',
    carico: true,
    soloEconomo: false,
    descrizione: 'Merce già in magazzino quando si comincia a usare il programma, con il suo costo. Nelle stagioni successive la merce rimasta prosegue da sola: si controlla con un inventario.',
  },
};

// Stato di una fattura importata (Fase 3).
export const STATI_FATTURA: Record<string, { etichetta: string; colore: string }> = {
  da_caricare: { etichetta: 'Da caricare', colore: 'blue' },
  caricata: { etichetta: 'Caricata', colore: 'green' },
  annullata: { etichetta: 'Annullata', colore: 'gray' },
};

/** Budget delle distruzioni e delle differenze dei resi (Fase 3f). */
export const PERDITE = 'perdite';

/** Regola delle perdite della stagione (decisione del 27/10/2026, la sceglie l'amministratore). */
export const REGOLE_PERDITE = [
  { value: 'budget', label: 'Con il loro budget (come frigobar e materiale di consumo, fuori dal costo pasto)' },
  { value: 'costo_pasto', label: 'Senza budget: dentro il costo pasto, in parti uguali tra colazione, pranzo e cena' },
] as const;

export const VENDITA_DIRETTA = { valore: 'vendita_diretta_bar', etichetta: 'Vendita diretta bar (fuori budget)' };
