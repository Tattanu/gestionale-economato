import { describe, expect, it } from 'vitest';
import { versoSupabase } from '../../src/lib/powersync/conversioni';
import { Big, alCentesimo, daDatabase, leggiInput } from '../../src/lib/decimale';
import { data, dataOra, euro, numero, oggiRoma, quantita } from '../../src/lib/formato';

describe('importi senza virgola mobile', () => {
  it('0,1 + 0,2 fa esattamente 0,30', () => {
    expect(new Big('0.1').plus('0.2').toString()).toBe('0.3');
    expect(euro(new Big('0.1').plus('0.2'))).toBe('0,30 €');
  });

  it('arrotondamento commerciale al centesimo', () => {
    expect(alCentesimo(new Big('2.675')).toFixed(2)).toBe('2.68');
    expect(alCentesimo(new Big('122.2222')).toFixed(2)).toBe('122.22');
  });

  it('formato italiano', () => {
    expect(euro('1234.56')).toBe('1.234,56 €');
    expect(euro('2760')).toBe('2.760,00 €');
    expect(euro('-40')).toBe('−40,00 €');
    expect(euro('0')).toBe('0,00 €');
    expect(numero('1234567.891', 3)).toBe('1.234.567,891');
    expect(quantita('2.500')).toBe('2,5');
    expect(quantita('12')).toBe('12');
  });

  it('lettura di numeri scritti dall\'utente all\'italiana', () => {
    expect(leggiInput('1.234,56')?.toString()).toBe('1234.56');
    expect(leggiInput('5,5')?.toString()).toBe('5.5');
    expect(leggiInput('1.000')?.toString()).toBe('1000');
    expect(leggiInput('12,00 €')?.toString()).toBe('12');
    expect(leggiInput('abc')).toBeNull();
    expect(leggiInput('')).toBeNull();
  });

  it('i valori del database hanno sempre il punto decimale', () => {
    expect(daDatabase('2.500')?.toString()).toBe('2.5');
    expect(daDatabase('1.000')?.toString()).toBe('1');
    expect(daDatabase('24.0000')?.toString()).toBe('24');
    expect(daDatabase('1.234,56')).toBeNull();
    expect(quantita('1.000')).toBe('1');
  });
});

describe('date in Europe/Rome', () => {
  it('GG/MM/AAAA', () => {
    expect(data('2026-10-13')).toBe('13/10/2026');
  });

  it('ora legale/solare: mezzanotte UTC è già il giorno dopo a Roma', () => {
    expect(dataOra('2026-07-31 22:30:00.000Z')).toBe('01/08/2026 00:30');
    expect(oggiRoma(new Date('2026-07-31T22:30:00Z'))).toBe('2026-08-01');
    expect(oggiRoma(new Date('2026-12-31T22:59:00Z'))).toBe('2026-12-31');
  });
});

describe('invio a Supabase', () => {
  it('i booleani locali 1/0 diventano true/false, il resto non cambia', () => {
    expect(
      versoSupabase('articoli', { attivo: 1, fefo: 0, materiale_consumo: '1', codice: 'A1', fattore_conversione: '24' }),
    ).toEqual({ attivo: true, fefo: false, materiale_consumo: true, codice: 'A1', fattore_conversione: '24' });
  });

  it('numero, anno e quantità in unità di uscita li calcola il server: non si inviano per documenti e righe', () => {
    expect(versoSupabase('documenti', { numero: 5, anno: 2026, data: '2026-10-15' })).toEqual({ data: '2026-10-15' });
    expect(versoSupabase('righe_documento', { quantita: '2', quantita_uscita: '24' })).toEqual({ quantita: '2' });
  });

  it('l\'anno di una stagione si invia (prima veniva tolto e la stagione creata dall\'app era respinta)', () => {
    expect(versoSupabase('stagioni', { anno: 2027, apertura: '2027-05-01' })).toEqual({ anno: 2027, apertura: '2027-05-01' });
  });

  it('il numero di una fattura viene dal file: si invia', () => {
    expect(versoSupabase('fatture', { numero: 'A/123', data: '2026-09-21' })).toEqual({ numero: 'A/123', data: '2026-09-21' });
    expect(versoSupabase('righe_fattura', { quantita: '12.5', numero_linea: 1 })).toEqual({ quantita: '12.5', numero_linea: 1 });
  });
});
