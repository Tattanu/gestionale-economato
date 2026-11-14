// Tipi di presenza dinamici (decisioni del 19/10/2026): budget su un tipo nuovo (es. Biberoneria su Infant),
// mai nel costo pasto, fuori dalle presenze totali; giorno senza numero = zero; avviso dei giorni mancanti
// scelto sul budget (ogni giorno, solo con speso, nessuno); colonne in più nell'import da file.
import { describe, expect, it } from 'vitest';
import { budgetTipo, report, type TipoBudget } from '../../src/lib/calcoli/budget';
import { altrePresenzeMancanti } from '../../src/lib/calcoli/promemoria';
import { giorniReport, type RigaStagione } from '../../src/lib/dati/report';
import { Big } from '../../src/lib/decimale';
import { applicaMappatura, campiPresenze, indovinaMappatura, leggiCsv } from '../../src/lib/import/presenze';

const INFANT = 'tp-infant';
const colazione: TipoBudget = { codice: 'colazione', nome: 'Colazione', base: 'colazione', nel_costo_pasto: true };
const pranzo: TipoBudget = { codice: 'pranzo', nome: 'Pranzo', base: 'pranzo', nel_costo_pasto: true };
const cena: TipoBudget = { codice: 'cena', nome: 'Cena', base: 'cena', nel_costo_pasto: true };
// nel_costo_pasto vero per errore: un budget su un tipo nuovo resta comunque fuori dal costo pasto
const biberoneria: TipoBudget = { codice: 'biberoneria', nome: 'Biberoneria', base: 'presenza', nel_costo_pasto: true, tipo_presenza_id: INFANT };

const stagione = { id: 's1', struttura_id: 'A', anno: 2026, apertura: '2026-07-01', chiusura: '2026-07-31' } as RigaStagione;

describe('budget su un tipo di presenza nuovo', () => {
  it('budget del giorno = presenze del tipo × importo unitario; senza numero vale zero', () => {
    const p = { colazione: 400, pranzo: 200, cena: 340, ai: 120, altre: { [INFANT]: 12 } };
    expect(budgetTipo(p, biberoneria, '2.50').toFixed(2)).toBe('30.00');
    expect(budgetTipo({ ...p, altre: {} }, biberoneria, '2.50').toFixed(2)).toBe('0.00');
    expect(budgetTipo({ colazione: 400, pranzo: 200, cena: 340, ai: 120 }, biberoneria, '2.50').toFixed(2)).toBe('0.00');
  });

  it('report: fuori dal costo pasto e dalle presenze totali, media ponderata sul tipo', () => {
    const importi = { colazione: '2.00', pranzo: '3.00', cena: '4.00', biberoneria: '2.50' };
    const giorni = [
      { presenze: { colazione: 100, pranzo: 50, cena: 80, ai: 0, altre: { [INFANT]: 10 } }, importi, speso: { biberoneria: new Big('30') } },
      { presenze: { colazione: 100, pranzo: 50, cena: 80, ai: 0, altre: { [INFANT]: 30 } }, importi, speso: { biberoneria: new Big('50') } },
    ];
    const r = report([colazione, pranzo, cena, biberoneria], giorni);
    const b = r.righe.find((x) => x.codice === 'biberoneria')!;
    expect(b.nelCostoPasto).toBe(false);
    expect(b.presenze).toBe(40);
    expect(b.budget.toFixed(2)).toBe('100.00'); // (10 + 30) × 2,50
    expect(b.perPresenza!.toFixed(2)).toBe('2.00'); // 80 € / 40 infant, mai media delle medie
    // costo pasto = colazione + pranzo + cena soltanto; per presenza sulle presenze totali (colazione)
    expect(r.costoPasto.budget.toFixed(2)).toBe('1340.00');
    expect(r.costoPasto.budgetPerPresenza!.toFixed(2)).toBe('6.70');
  });

  it('dal database locale: i numeri del tipo arrivano nel giorno giusto della struttura giusta', () => {
    const g = giorniReport('A', ['2026-07-01', '2026-07-02'], [], [stagione], [], [], [
      { struttura_id: 'A', data: '2026-07-01', tipo_presenza_id: INFANT, numero: 7 },
      { struttura_id: 'B', data: '2026-07-02', tipo_presenza_id: INFANT, numero: 99 },
    ]);
    expect(g[0].presenze.altre).toEqual({ [INFANT]: 7 });
    expect(g[1].presenze.altre).toEqual({});
  });
});

describe('avviso dei giorni senza presenze del tipo nuovo', () => {
  const inserite = [
    { tipo_presenza_id: INFANT, data: '2026-07-01', numero: 5 },
    { tipo_presenza_id: INFANT, data: '2026-07-02', numero: 0 }, // zero inserito: il giorno c'è
  ];
  const speso = [
    { destinazione: 'biberoneria', data: '2026-07-02' },
    { destinazione: 'biberoneria', data: '2026-07-03' },
    { destinazione: 'colazione', data: '2026-07-04' },
  ];
  const conAvviso = (avviso: string) => [{ codice: 'biberoneria', tipo_presenza_id: INFANT, avviso_presenze: avviso }];

  it('ogni giorno: tutti i giorni fino a ieri senza numero (lo zero inserito va bene)', () => {
    expect(altrePresenzeMancanti(stagione, conAvviso('ogni_giorno'), inserite, speso, '2026-07-05')).toEqual([
      { tipo_presenza_id: INFANT, giorni: ['2026-07-03', '2026-07-04'] },
    ]);
  });

  it('solo se c\'è speso: giorni con speso sul budget e numero mancante o zero', () => {
    expect(altrePresenzeMancanti(stagione, conAvviso('se_speso'), inserite, speso, '2026-07-05')).toEqual([
      { tipo_presenza_id: INFANT, giorni: ['2026-07-02', '2026-07-03'] },
    ]);
  });

  it('nessun avviso, nessuna stagione, primo giorno: niente da chiedere', () => {
    expect(altrePresenzeMancanti(stagione, conAvviso('nessuno'), [], speso, '2026-07-05')).toEqual([]);
    expect(altrePresenzeMancanti(null, conAvviso('ogni_giorno'), [], speso, '2026-07-05')).toEqual([]);
    expect(altrePresenzeMancanti(stagione, conAvviso('ogni_giorno'), [], speso, '2026-07-01')).toEqual([]);
  });

  it('più budget sullo stesso tipo: vale l\'avviso più severo', () => {
    const due = [...conAvviso('nessuno'), { codice: 'nursery', tipo_presenza_id: INFANT, avviso_presenze: 'se_speso' }];
    expect(altrePresenzeMancanti(stagione, due, inserite, [{ destinazione: 'nursery', data: '2026-07-04' }], '2026-07-05')).toEqual([
      { tipo_presenza_id: INFANT, giorni: ['2026-07-04'] },
    ]);
  });
});

describe('import con le colonne dei tipi nuovi', () => {
  const altri = [{ id: INFANT, nome: 'Infant' }];

  it('la colonna si riconosce dal nome ed è facoltativa', () => {
    expect(campiPresenze(altri).at(-1)).toMatchObject({ campo: `altra:${INFANT}`, obbligatorio: false });
    const [testa, ...righe] = leggiCsv('DATA;COLAZIONE;PRANZO;CENA;AI;INFANT\n01/07/2026;400;200;340;120;12\n02/07/2026;410;205;350;125;\n');
    const m = indovinaMappatura(testa, altri);
    expect(m[`altra:${INFANT}`]).toBe(5);
    const { validi, errori } = applicaMappatura(righe, m, altri);
    expect(errori).toEqual([]);
    expect(validi.map((g) => g.altre)).toEqual([{ [INFANT]: 12 }, { [INFANT]: 0 }]);
  });

  it('due tipi con nomi simili: il titolo identico vince («Infant dei test» non va a «Infant»)', () => {
    const due = [{ id: 'a', nome: 'Infant' }, { id: 'b', nome: 'Infant dei test' }];
    const m = indovinaMappatura(['DATA', 'COLAZIONE', 'PRANZO', 'CENA', 'AI', 'Infant dei test', 'Infant'], due);
    expect(m['altra:a']).toBe(6);
    expect(m['altra:b']).toBe(5);
  });

  it('file senza la colonna: nessun numero del tipo (quelli già inseriti restano)', () => {
    const [testa, ...righe] = leggiCsv('DATA;COLAZIONE;PRANZO;CENA;AI\n01/07/2026;400;200;340;120\n');
    const m = indovinaMappatura(testa, altri);
    expect(m[`altra:${INFANT}`]).toBeNull();
    expect(applicaMappatura(righe, m, altri).validi[0].altre).toEqual({});
  });

  it('valore non valido nella colonna del tipo: riga scartata con il nome del tipo', () => {
    const [testa, ...righe] = leggiCsv('DATA;COLAZIONE;PRANZO;CENA;AI;INFANT\n01/07/2026;400;200;340;120;tanti\n');
    const { validi, errori } = applicaMappatura(righe, indovinaMappatura(testa, altri), altri);
    expect(validi).toEqual([]);
    expect(errori[0].messaggio).toContain('Infant');
  });
});
