import { describe, expect, it } from 'vitest';
import {
  applicaMappatura,
  indovinaMappatura,
  interpretaData,
  interpretaIntero,
  leggiCsv,
} from '../../src/lib/import/presenze';

describe('import presenze', () => {
  it('CSV con punto e virgola, virgolette e righe vuote', () => {
    const r = leggiCsv('﻿Data;Colazione;Pranzo;Cena;All Inclusive\r\n13/10/2026;400;"200";340;120\r\n\r\n');
    expect(r).toEqual([
      ['Data', 'Colazione', 'Pranzo', 'Cena', 'All Inclusive'],
      ['13/10/2026', '400', '200', '340', '120'],
    ]);
  });

  it('date italiane e ISO; date impossibili rifiutate', () => {
    expect(interpretaData('13/10/2026')).toBe('2026-10-13');
    expect(interpretaData('1.6.26')).toBe('2026-06-01');
    expect(interpretaData('2026-10-13')).toBe('2026-10-13');
    expect(interpretaData('31/02/2026')).toBeNull();
    expect(interpretaData('totale')).toBeNull();
  });

  it('numeri di ospiti', () => {
    expect(interpretaIntero('1.234')).toBe(1234);
    expect(interpretaIntero('12,0')).toBe(12);
    expect(interpretaIntero('')).toBe(0);
    expect(interpretaIntero('abc')).toBeNull();
    expect(interpretaIntero('12,5')).toBeNull();
  });

  it('riconosce le colonne e segnala errori e giorni doppi', () => {
    const [testa, ...righe] = leggiCsv(
      'Giorno;Prima colazione;Pranzi;Cene;Presenze AI\n01/07/2026;400;200;340;120\n02/07/2026;410;x;350;125\n01/07/2026;1;1;1;1\nTotale;;;;\n',
    );
    const m = indovinaMappatura(testa);
    expect(m).toMatchObject({ data: 0, colazione: 1, pranzo: 2, cena: 3, ai: 4 });
    const { validi, errori } = applicaMappatura(righe, m);
    expect(validi).toEqual([
      { data: '2026-07-01', colazione: 400, pranzo: 200, cena: 340, ai: 120, bb: null, hb: null, fb: null, altre: {} },
    ]);
    expect(errori.map((e) => e.riga)).toEqual([3, 4, 5]);
  });
});
