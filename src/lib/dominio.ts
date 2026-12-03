// Costanti del dominio di economato (vedi CLAUDE.md, regole di business).

export type Ruolo = 'amministratore' | 'direzione' | 'controllore' | 'economo' | 'magazziniere';

export const RUOLI: { valore: Ruolo; etichetta: string; descrizione: string }[] = [
  { valore: 'amministratore', etichetta: 'Amministratore di gruppo', descrizione: 'Anagrafica unica, strutture, utenti' },
  { valore: 'direzione', etichetta: 'Direzione', descrizione: 'Consulta tutte le strutture' },
  { valore: 'controllore', etichetta: 'Controllore / manager', descrizione: 'Consulta le strutture assegnate' },
  { valore: 'economo', etichetta: 'Economo', descrizione: 'Tutto sulla propria struttura' },
  { valore: 'magazziniere', etichetta: 'Magazziniere', descrizione: 'Movimenti di magazzino' },
];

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
    descrizione: 'Rimanenze a inizio stagione, con il loro costo.',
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
