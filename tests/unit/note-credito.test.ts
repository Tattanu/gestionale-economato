// Fase 3e — note di credito (decisioni del 20/10/2026).
import { describe, expect, it } from 'vitest';
import { Big } from '../../src/lib/decimale';
import { fattureCitate, numeriCitatiDallaNota, pianoNota, pianoReso, propostaTipoNota, resiCitati, type LottoNota, type RigaNota } from '../../src/lib/fatture/note';

const riga = (id: string, importo: string, codice: string | null = null, tipo: RigaNota['tipo'] = 'abbuono'): RigaNota => ({
  id, numero_linea: Number(id.replace(/\D/g, '')) || 1, codice, descrizione: `riga ${id}`, importo: new Big(importo), tipo,
});
const lotto = (id: string, articoloId: string, valore: string, fatturaId = 'F1'): LottoNota => ({ id, fatturaId, articoloId, valore: new Big(valore) });

describe('tipo della nota di credito', () => {
  it('reso o restituzione = merce resa; sconto, abbuono, differenza di prezzo = prezzo', () => {
    expect(propostaTipoNota('ABBUONO DIFFERENZA PREZZO RISPETTO AL LISTINO', [{ descrizione: 'DIFFERENZA PREZZO MAZZ.' }])).toBe('prezzo');
    expect(propostaTipoNota(null, [{ descrizione: 'RESO MERCE AVARIATA' }])).toBe('merce_resa');
    expect(propostaTipoNota('Restituzione cartoni', [])).toBe('merce_resa');
    expect(propostaTipoNota('Premio di fine anno', [{ descrizione: 'PREMIO' }])).toBe('prezzo');
    expect(propostaTipoNota('Sconto presente', [])).toBe('prezzo'); // «presente» non è «reso»
  });

  it('fatture citate tra quelle del fornitore', () => {
    const fatture = [{ id: 'a', numero: '26/045227', data: '2026-09-26' }, { id: 'b', numero: '26/045388', data: '2026-09-30' }];
    expect(fattureCitate([{ numero: '26/045227', data: '2026-09-26' }], fatture).map((f) => f.id)).toEqual(['a']);
    expect(fattureCitate([{ numero: '26-045388', data: null }], fatture).map((f) => f.id)).toEqual(['b']);
    expect(fattureCitate([{ numero: '999', data: null }], fatture)).toEqual([]);
  });
});

describe('ripartizione dell\'abbuono sui lotti', () => {
  const lotti = [lotto('L1', 'MAZZ', '100.00'), lotto('L2', 'POLPO', '50.00'), lotto('L3', 'MAZZ', '50.00', 'F2')];

  it('riga con il codice di un articolo: solo sui suoi lotti, in proporzione', () => {
    const p = pianoNota([riga('r1', '9.00', '67833')], lotti, new Map([['67833', new Set(['MAZZ'])]]), '9.00');
    expect(p.quote.map((q) => [q.rigaDocumentoId, q.importo])).toEqual([['L1', '6.00'], ['L3', '3.00']]);
    expect(p.destinazione.get('r1')).toBe('articolo');
    expect(p.differenza.toFixed(2)).toBe('0.00');
  });

  it('riga generica (sconto di fine mese): su tutta la merce, al centesimo', () => {
    const p = pianoNota([riga('r1', '10.00')], lotti, new Map(), '10.00');
    expect(p.quote.map((q) => q.importo)).toEqual(['5.00', '2.50', '2.50']);
    const strano = pianoNota([riga('r1', '10.00')], [lotto('A', 'X', '1.00'), lotto('B', 'X', '1.00'), lotto('C', 'X', '1.00')], new Map(), '10.00');
    expect(strano.quote.reduce((s, q) => s.plus(q.importo), new Big(0)).toFixed(2)).toBe('10.00');
    expect(strano.errori).toHaveLength(1); // 10 € su 3 € di merce: il lotto scenderebbe sotto zero
  });

  it('codice che non c\'è nelle fatture collegate: va su tutta la merce; costo a parte fuori dai lotti', () => {
    const p = pianoNota([riga('r1', '4.00', 'ZZZ'), riga('r2', '1.00', null, 'costo_a_parte')], lotti, new Map(), '5.00');
    expect(p.destinazione.get('r1')).toBe('tutta');
    expect(p.costoAParte.toFixed(2)).toBe('1.00');
    expect(p.differenza.toFixed(2)).toBe('0.00');
  });

  it('senza fatture collegate (o senza merce): errore che spiega cosa manca', () => {
    expect(pianoNota([riga('r1', '4.00')], [], new Map(), '4.00').errori[0]).toMatch(/nessuna merce/);
  });
});

// Fase 3f (27/10/2026): la nota per merce resa si abbina al DDT di reso e ne fissa il valore
describe('nota di credito per merce resa e DDT di reso', () => {
  const resi = [
    { id: 'R12', numero: 12, anno: 2026, data: '2026-10-05' },
    { id: 'R13', numero: 13, anno: 2026, data: '2026-10-06' },
  ];

  it('reso citato dal file della nota o dalla causale, in ogni forma del numero', () => {
    expect(resiCitati(numeriCitatiDallaNota([{ numero: '2026/0012', data: '2026-10-05' }], null), resi).map((r) => r.id)).toEqual(['R12']);
    expect(resiCitati(numeriCitatiDallaNota([], 'Storno per reso merce DDT n. 13 del 06/10'), resi).map((r) => r.id)).toEqual(['R13']);
    expect(resiCitati(numeriCitatiDallaNota([], 'Abbuono di 13 euro'), resi)).toEqual([]); // numero non preceduto da DDT/reso
    expect(resiCitati(numeriCitatiDallaNota([{ numero: '99', data: null }], null), resi)).toEqual([]);
  });

  it('valore della nota diviso sulle righe del reso in proporzione, al centesimo, con la differenza', () => {
    const p = pianoReso([{ id: 'a', valore: new Big('20.00') }, { id: 'b', valore: new Big('10.00') }], '-25.00');
    expect(p.quote).toEqual([{ id: 'a', valore: '16.67' }, { id: 'b', valore: '8.33' }]);
    expect(p.differenza.toFixed(2)).toBe('-5.00'); // il fornitore riconosce 5,00 € in meno: vanno sulle perdite
    const zero = pianoReso([{ id: 'a', valore: new Big(0) }, { id: 'b', valore: new Big(0) }, { id: 'c', valore: new Big(0) }], '10.00');
    expect(zero.quote.map((q) => q.valore)).toEqual(['3.34', '3.33', '3.33']);
  });
});
