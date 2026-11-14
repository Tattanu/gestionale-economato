import { describe, expect, it } from 'vitest';
import { Big } from '../../src/lib/decimale';
import { report, type TipoBudget } from '../../src/lib/calcoli/budget';
import { giorniReport, perditeTraIPasti, type RigaStagione } from '../../src/lib/dati/report';
import { destinazioneRiga, valoreReport } from '../../src/lib/dati/filtriDocumenti';

// Fase 3f (decisioni del 27/10/2026): regola delle perdite per stagione, scelta dall'amministratore.
const tipi: TipoBudget[] = [
  { codice: 'colazione', nome: 'Colazione', base: 'colazione', nel_costo_pasto: true },
  { codice: 'pranzo', nome: 'Pranzo', base: 'pranzo', nel_costo_pasto: true },
  { codice: 'cena', nome: 'Cena', base: 'cena', nel_costo_pasto: true },
  { codice: 'perdite', nome: 'Perdite e distruzioni', base: 'totali', nel_costo_pasto: false },
];
const stagione = (regola: string): RigaStagione => ({
  id: 'S', struttura_id: 'A', anno: 2026, apertura: '2026-06-01', chiusura: '2026-09-30',
  preapertura_inizio: null, preapertura_fine: null, forfait_importo: null, regola_perdite: regola,
});
const presenze = [{ struttura_id: 'A', data: '2026-07-01', colazione: 100, pranzo: 50, cena: 80, ai: 0 }];
const importi = ['colazione', 'pranzo', 'cena', 'perdite'].map((codice) => ({ stagione_id: 'S', codice, importo_unitario: codice === 'perdite' ? '0.10' : '5' }));
const speso = [
  { struttura_id: 'A', data: '2026-07-01', destinazione: 'cena', importo: '300.00', provvisorio: 0, reparto_id: null, articolo_id: 'x', categoria_id: null },
  { struttura_id: 'A', data: '2026-07-01', destinazione: 'perdite', importo: '10.00', provvisorio: 0, reparto_id: null, articolo_id: 'y', categoria_id: null },
];

describe('perdite e distruzioni', () => {
  it('in parti uguali tra i pasti al centesimo: l\'ultimo pasto prende il resto (anche in negativo)', () => {
    const p = perditeTraIPasti(new Big('10.00'));
    expect([p.colazione, p.pranzo, p.cena].map((x) => x.toFixed(2))).toEqual(['3.33', '3.33', '3.34']);
    const n = perditeTraIPasti(new Big('-1.00')); // un reso che il fornitore paga più del costo
    expect([n.colazione, n.pranzo, n.cena].map((x) => x.toFixed(2))).toEqual(['-0.33', '-0.33', '-0.34']);
  });

  it('regola «budget»: le perdite hanno il loro budget (importo × presenze totali) e restano fuori dal costo pasto', () => {
    const g = giorniReport('A', ['2026-07-01'], presenze, [stagione('budget')], importi, speso);
    const r = report(tipi, g);
    expect(r.costoPasto.speso.toFixed(2)).toBe('300.00');
    const perdite = r.righe.find((x) => x.codice === 'perdite')!;
    expect(perdite.budget.toFixed(2)).toBe('10.00'); // 0,10 × 100 presenze totali
    expect(perdite.speso.toFixed(2)).toBe('10.00');
    expect(g[0].perditeNelPasto.toFixed(2)).toBe('0.00');
  });

  it('regola «costo_pasto»: le perdite entrano nello speso dei tre pasti in parti uguali, senza budget a parte', () => {
    const g = giorniReport('A', ['2026-07-01'], presenze, [stagione('costo_pasto')], importi, speso);
    const r = report(tipi, g);
    expect(r.costoPasto.speso.toFixed(2)).toBe('310.00');
    expect(r.righe.find((x) => x.codice === 'colazione')!.speso.toFixed(2)).toBe('3.33');
    expect(r.righe.find((x) => x.codice === 'cena')!.speso.toFixed(2)).toBe('303.34');
    const perdite = r.righe.find((x) => x.codice === 'perdite')!;
    expect(perdite.budget.toFixed(2)).toBe('0.00'); // nessun budget delle perdite in questa stagione
    expect(perdite.speso.toFixed(2)).toBe('10.00'); // ma restano visibili
    expect(g[0].perditeNelPasto.toFixed(2)).toBe('10.00');
  });

  it('il reso conta sulle perdite solo per la differenza con il valore riconosciuto', () => {
    const reso = { tipo: 'reso_fornitore', articolo_id: 'a', categoria_id: null, destinazione: null, importo: '20.00', vimporto: '24.00', provvisorio: 0, perdita: '4.00' };
    expect(destinazioneRiga(reso)).toBe('perdite');
    expect(valoreReport(reso)).toBe('4.00');
    expect(destinazioneRiga({ ...reso, perdita: '0' })).toBeNull();
  });
});
