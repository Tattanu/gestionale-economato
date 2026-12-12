// Casi di prova obbligatori del prompt (sezione 6): T1–T7, T9, T10.
import { describe, expect, it } from 'vitest';
import {
  budgetTipo,
  forfait,
  mediaPonderata,
  presenzeDaArrangiamenti,
  report,
  type TipoBudget,
} from '../../src/lib/calcoli/budget';
import { valorizza } from '../../src/lib/calcoli/fifo';
import { Big } from '../../src/lib/decimale';

const TIPI: TipoBudget[] = [
  { codice: 'colazione', nome: 'Colazione', base: 'colazione', nel_costo_pasto: true },
  { codice: 'pranzo', nome: 'Pranzo', base: 'pranzo', nel_costo_pasto: true },
  { codice: 'cena', nome: 'Cena', base: 'cena', nel_costo_pasto: true },
  { codice: 'ai_bar', nome: 'AI bar', base: 'ai', nel_costo_pasto: false },
  { codice: 'frigobar', nome: 'Frigobar', base: 'totali', nel_costo_pasto: false },
  { codice: 'animazione', nome: 'Animazione', base: 'totali', nel_costo_pasto: false },
  { codice: 'materiale_consumo', nome: 'Materiale di consumo', base: 'totali', nel_costo_pasto: false },
  { codice: 'pre_apertura', nome: 'Pre-apertura', base: 'forfait', nel_costo_pasto: false },
];
const tipo = (c: string) => TIPI.find((t) => t.codice === c)!;
const IMPORTI = {
  colazione: '2.00',
  pranzo: '3.00',
  cena: '4.00',
  ai_bar: '3.00',
  frigobar: '0.15',
  animazione: '0.05',
  materiale_consumo: '0.10',
};
const PRESENZE_T1 = presenzeDaArrangiamenti({ bb: 60, hb: 140, fb: 80, ai: 120 });
const e = (b: Big | null) => (b === null ? null : b.toFixed(2));

describe('T1 — budget costo pasto da arrangiamenti', () => {
  it('presenze per pasto: colazione 400, pranzo 200, cena 340', () => {
    expect(PRESENZE_T1).toEqual({ colazione: 400, pranzo: 200, cena: 340, ai: 120 });
  });
  it('budget 800 + 600 + 1.360 = 2.760,00 €, mai 3.600,00 €', () => {
    expect(budgetTipo(PRESENZE_T1, tipo('colazione'), '2.00').toFixed(2)).toBe('800.00');
    expect(budgetTipo(PRESENZE_T1, tipo('pranzo'), '3.00').toFixed(2)).toBe('600.00');
    expect(budgetTipo(PRESENZE_T1, tipo('cena'), '4.00').toFixed(2)).toBe('1360.00');
    const r = report(TIPI, [{ presenze: PRESENZE_T1, importi: IMPORTI, speso: {} }]);
    expect(r.costoPasto.budget.toFixed(2)).toBe('2760.00');
    expect(r.costoPasto.budget.toFixed(2)).not.toBe('3600.00');
  });
});

describe('T2 — budget AI bar', () => {
  it('120 presenze AI × 3,00 € = 360,00 €', () => {
    expect(budgetTipo(PRESENZE_T1, tipo('ai_bar'), '3.00').toFixed(2)).toBe('360.00');
  });
});

describe('T3 — budget dei servizi su presenze totali', () => {
  it('400 presenze: frigobar 60,00, animazione 20,00, materiale di consumo 40,00', () => {
    expect(budgetTipo(PRESENZE_T1, tipo('frigobar'), '0.15').toFixed(2)).toBe('60.00');
    expect(budgetTipo(PRESENZE_T1, tipo('animazione'), '0.05').toFixed(2)).toBe('20.00');
    expect(budgetTipo(PRESENZE_T1, tipo('materiale_consumo'), '0.10').toFixed(2)).toBe('40.00');
  });
  it('1.000 presenze × 0,10 € = 100,00 €', () => {
    const p = { colazione: 1000, pranzo: 0, cena: 0, ai: 0 };
    expect(budgetTipo(p, tipo('materiale_consumo'), '0.10').toFixed(2)).toBe('100.00');
  });
});

describe('T4 — report giornaliero', () => {
  const speso = {
    colazione: new Big('760'),
    pranzo: new Big('650'),
    cena: new Big('1428'),
    ai_bar: new Big('342'),
    frigobar: new Big('64'),
    animazione: new Big('16'),
    materiale_consumo: new Big('36'),
  };
  const r = report(TIPI, [{ presenze: PRESENZE_T1, importi: IMPORTI, speso }]);
  const riga = (c: string) => r.righe.find((x) => x.codice === c)!;

  it('€ per presenza 1,90 / 3,25 / 4,20 / 2,85 / 0,16 / 0,04 / 0,09', () => {
    expect(
      ['colazione', 'pranzo', 'cena', 'ai_bar', 'frigobar', 'animazione', 'materiale_consumo'].map((c) =>
        e(riga(c).perPresenza),
      ),
    ).toEqual(['1.90', '3.25', '4.20', '2.85', '0.16', '0.04', '0.09']);
  });
  it('scostamenti −40 / +50 / +68 / −18 / +4 / −4 / −4', () => {
    expect(
      ['colazione', 'pranzo', 'cena', 'ai_bar', 'frigobar', 'animazione', 'materiale_consumo'].map((c) =>
        e(riga(c).scostamento),
      ),
    ).toEqual(['-40.00', '50.00', '68.00', '-18.00', '4.00', '-4.00', '-4.00']);
  });
  it('totale costo pasto: budget 2.760,00, speso 2.838,00, scostamento +78,00', () => {
    expect(e(r.costoPasto.budget)).toBe('2760.00');
    expect(e(r.costoPasto.speso)).toBe('2838.00');
    expect(e(r.costoPasto.scostamento)).toBe('78.00');
  });
  it('il forfait non compare tra i budget a presenza', () => {
    expect(r.righe.find((x) => x.codice === 'pre_apertura')).toBeUndefined();
  });
});

describe('T5 — FIFO', () => {
  const mov = [
    { id: 'A', tipo: 'carico' as const, data: '2026-06-01', ordine: 1, quantita: '10', importo: '50.00' },
    { id: 'B', tipo: 'carico' as const, data: '2026-06-02', ordine: 1, quantita: '10', importo: '55.00' },
    { id: 'S', tipo: 'scarico' as const, data: '2026-06-03', ordine: 1, quantita: '12' },
  ];
  const r = valorizza(mov, { fefo: false, consumoAlCarico: false });
  it('scarico di 12 kg = 61,00 € (10 × 5,00 + 2 × 5,50)', () => {
    expect(r.valori.get('S')!.importo.toFixed(2)).toBe('61.00');
    expect(r.valori.get('S')!.provvisorio).toBe(false);
  });
  it('restano 8 kg del lotto B a 5,50 €/kg', () => {
    expect(r.giacenza.quantita.toString()).toBe('8');
    expect(r.giacenza.valore.toFixed(2)).toBe('44.00');
    expect(r.giacenza.lotti).toHaveLength(1);
    expect(r.giacenza.lotti[0].costo.toFixed(2)).toBe('5.50');
  });
  it('FEFO: esce prima il lotto che scade prima, anche se entrato dopo', () => {
    const f = valorizza(
      [
        { ...mov[0], scadenza: '2026-07-01' },
        { ...mov[1], scadenza: '2026-06-10' },
        mov[2],
      ],
      { fefo: true, consumoAlCarico: false },
    );
    expect(f.valori.get('S')!.importo.toFixed(2)).toBe('65.00'); // 10 × 5,50 + 2 × 5,00
  });
  it('quadratura al centesimo: 3 scarichi da un lotto di 10,00 € per 3 pezzi', () => {
    const q = valorizza(
      [
        { id: 'C', tipo: 'carico', data: '2026-06-01', ordine: 1, quantita: '3', importo: '10.00' },
        { id: 'S1', tipo: 'scarico', data: '2026-06-02', ordine: 1, quantita: '1' },
        { id: 'S2', tipo: 'scarico', data: '2026-06-02', ordine: 2, quantita: '1' },
        { id: 'S3', tipo: 'scarico', data: '2026-06-02', ordine: 3, quantita: '1' },
      ],
      { fefo: false, consumoAlCarico: false },
    );
    const tot = ['S1', 'S2', 'S3'].reduce((s, k) => s.plus(q.valori.get(k)!.importo), new Big(0));
    expect(tot.toFixed(2)).toBe('10.00');
    expect(q.valori.get('S3')!.importo.toFixed(2)).toBe('3.34');
  });
  it('D1: scarico oltre la giacenza è provvisorio e si salda col carico successivo', () => {
    const solo = valorizza(
      [
        { id: 'A', tipo: 'carico', data: '2026-06-01', ordine: 1, quantita: '5', importo: '25.00' },
        { id: 'S', tipo: 'scarico', data: '2026-06-02', ordine: 1, quantita: '8' },
      ],
      { fefo: false, consumoAlCarico: false },
    );
    expect(solo.valori.get('S')!.provvisorio).toBe(true);
    expect(solo.valori.get('S')!.importo.toFixed(2)).toBe('40.00'); // 25 + 3 × 5,00 (ultimo costo)
    const saldato = valorizza(
      [
        { id: 'A', tipo: 'carico', data: '2026-06-01', ordine: 1, quantita: '5', importo: '25.00' },
        { id: 'S', tipo: 'scarico', data: '2026-06-02', ordine: 1, quantita: '8' },
        { id: 'B', tipo: 'carico', data: '2026-06-03', ordine: 1, quantita: '10', importo: '60.00' },
      ],
      { fefo: false, consumoAlCarico: false },
    );
    expect(saldato.valori.get('S')!.provvisorio).toBe(false);
    expect(saldato.valori.get('S')!.importo.toFixed(2)).toBe('43.00'); // 25 + 3 × 6,00
    expect(saldato.giacenza.quantita.toString()).toBe('7');
    expect(saldato.giacenza.valore.toFixed(2)).toBe('42.00');
  });
});

describe('T6 — forfait di pre-apertura', () => {
  const f = forfait('4000', 30, '1800', 12);
  it('media 150,00 €/giorno; residuo 2.200,00 €', () => {
    expect(f.mediaGiornaliera.toFixed(2)).toBe('150.00');
    expect(f.residuo.toFixed(2)).toBe('2200.00');
  });
  it('disponibile 122,22 €/giorno per i 18 giorni restanti', () => {
    expect(f.giorniRestanti).toBe(18);
    expect(f.disponibileAlGiorno!.toFixed(2)).toBe('122.22');
  });
  it('proiezione 4.500,00 € (+500,00 €)', () => {
    expect(f.proiezione.toFixed(2)).toBe('4500.00');
    expect(f.scostamentoProiezione.toFixed(2)).toBe('500.00');
  });
});

describe('T7 — media ponderata', () => {
  it('900 / 400 = 2,25 €, non 2,50 €', () => {
    const m = mediaPonderata([
      { presenze: 100, speso: '300' },
      { presenze: 300, speso: '600' },
    ]);
    expect(m!.toFixed(2)).toBe('2.25');
  });
  it('anche nel report di periodo', () => {
    const p1 = { colazione: 100, pranzo: 0, cena: 0, ai: 0 };
    const p2 = { colazione: 300, pranzo: 0, cena: 0, ai: 0 };
    const r = report(TIPI, [
      { presenze: p1, importi: IMPORTI, speso: { colazione: new Big(300) } },
      { presenze: p2, importi: IMPORTI, speso: { colazione: new Big(600) } },
    ]);
    expect(e(r.righe.find((x) => x.codice === 'colazione')!.perPresenza)).toBe('2.25');
  });
});

describe('T9 — materiale di consumo', () => {
  const carico = { id: 'C', tipo: 'carico' as const, data: '2026-06-01', ordine: 1, quantita: '1', importo: '15.00' };
  const uscita = { id: 'U', tipo: 'scarico' as const, data: '2026-06-05', ordine: 1, quantita: '1' };

  it('(a) al carico: 15,00 € sul budget del giorno di carico, giacenza 0', () => {
    const r = valorizza([carico], { fefo: false, consumoAlCarico: true });
    expect(r.valori.get('C')).toEqual({ importo: new Big('15.00'), provvisorio: false, effetto: 'consumo_al_carico' });
    expect(r.giacenza.quantita.toString()).toBe('0');
  });
  it('(b) all\'uscita: resta in giacenza, va sul budget del giorno di uscita', () => {
    const prima = valorizza([carico], { fefo: false, consumoAlCarico: false });
    expect(prima.giacenza.valore.toFixed(2)).toBe('15.00');
    const dopo = valorizza([carico, uscita], { fefo: false, consumoAlCarico: false });
    expect(dopo.valori.get('U')!.importo.toFixed(2)).toBe('15.00');
    expect(dopo.giacenza.quantita.toString()).toBe('0');
  });
  it('in nessun caso entra nel costo pasto', () => {
    const r = report(TIPI, [
      { presenze: PRESENZE_T1, importi: IMPORTI, speso: { materiale_consumo: new Big(15) } },
    ]);
    expect(e(r.costoPasto.speso)).toBe('0.00');
    expect(e(r.righe.find((x) => x.codice === 'materiale_consumo')!.speso)).toBe('15.00');
  });
});

describe('T10 — mensa del personale', () => {
  it('trasferimento alla mensa con destinazione pranzo: sale lo speso del pranzo, non le presenze', () => {
    const senza = report(TIPI, [{ presenze: PRESENZE_T1, importi: IMPORTI, speso: { pranzo: new Big(650) } }]);
    // + 50,00 € trasferiti alla mensa con destinazione "pranzo"
    const con = report(TIPI, [{ presenze: PRESENZE_T1, importi: IMPORTI, speso: { pranzo: new Big(700) } }]);
    const p0 = senza.righe.find((x) => x.codice === 'pranzo')!;
    const p1 = con.righe.find((x) => x.codice === 'pranzo')!;
    expect(p1.speso.minus(p0.speso).toFixed(2)).toBe('50.00');
    expect(p1.presenze).toBe(p0.presenze);
    expect(p1.presenze).toBe(200);
  });
});

describe('valorizzazione: omaggi e costi sotto il centesimo (12/12/2026)', () => {
  const op = { fefo: false, consumoAlCarico: false };
  it('un omaggio non diventa l\'ultimo costo: 1 kg gratis + 3 kg scoperti a 2,00 = 6,00 €', () => {
    const r = valorizza([
      { id: 'C1', tipo: 'carico', data: '2026-06-01', ordine: 1, quantita: '1', importo: '2.00' },
      { id: 'S1', tipo: 'scarico', data: '2026-06-02', ordine: 1, quantita: '1' },
      { id: 'C2', tipo: 'carico', data: '2026-06-03', ordine: 1, quantita: '1', importo: '0' },
      { id: 'S2', tipo: 'scarico', data: '2026-06-04', ordine: 1, quantita: '4' },
    ], op);
    expect(r.valori.get('S2')!.importo.toFixed(2)).toBe('6.00');
    expect(r.valori.get('S2')!.provvisorio).toBe(true);
  });
  it('100 pezzi da 0,60 € in tutto, usciti uno alla volta: mai negativi, totale 0,60 €', () => {
    const r = valorizza([
      { id: 'C', tipo: 'carico', data: '2026-06-01', ordine: 1, quantita: '100', importo: '0.60' },
      ...Array.from({ length: 100 }, (_, i) => ({ id: `S${i}`, tipo: 'scarico' as const, data: '2026-06-02', ordine: i, quantita: '1' })),
    ], op);
    const v = Array.from({ length: 100 }, (_, i) => r.valori.get(`S${i}`)!.importo);
    expect(v.some((x) => x.lt(0))).toBe(false);
    expect(v.reduce((t, x) => t.plus(x), new Big(0)).toFixed(2)).toBe('0.60');
    expect(r.giacenza.valore.toFixed(2)).toBe('0.00');
  });
});
