// Fase 5b — allergeni dei piatti (decisioni del 03/12/2026, docs/piano-fase-5.md punto 4-bis)
import { describe, expect, it } from 'vitest';
import { allergeniIngrediente, allergeniPiatto, creaGiro, leggiNomi, marcheUsate, scriviNomi, type DatiPiatti, type Marca } from '../../src/lib/calcoli/ricette';

const VERIFICATO = '2026-12-01T10:00:00Z';
const marca = (id: string, allergeni: string | null, o: Partial<Marca> = {}): Marca => ({
  id, descrizione: `Prodotto ${id}`, allergeni, allergeni_verificati_il: allergeni === null ? null : VERIFICATO,
  in_casa: false, ultimo_carico_il: null, ...o,
});

describe('marche usate per un ingrediente', () => {
  it('prima quelle in casa', () => {
    const r = marcheUsate([marca('a', 'latte', { in_casa: true }), marca('b', 'latte,soia', { ultimo_carico_il: '2026-12-02' })]);
    expect(r.criterio).toBe('in_casa');
    expect(r.marche.map((m) => m.id)).toEqual(['a']);
  });
  it('se nessuna è in casa, quella dell\'ultimo carico', () => {
    const r = marcheUsate([marca('a', 'latte', { ultimo_carico_il: '2026-11-01' }), marca('b', 'soia', { ultimo_carico_il: '2026-12-02' })]);
    expect(r.criterio).toBe('ultimo_carico');
    expect(r.marche.map((m) => m.id)).toEqual(['b']);
  });
  it('se nessuna è mai stata caricata, tutte (scelta prudente)', () => {
    const r = marcheUsate([marca('a', 'latte'), marca('b', 'soia')]);
    expect(r.criterio).toBe('tutte');
    expect(r.marche).toHaveLength(2);
    expect(allergeniIngrediente([marca('a', 'latte'), marca('b', 'soia')]).allergeni).toEqual(['soia', 'latte']);
  });
  it('una marca usata da verificare non porta allergeni ma rende l\'ingrediente da verificare', () => {
    const i = allergeniIngrediente([marca('a', null, { in_casa: true }), marca('b', 'glutine')]);
    expect(i.allergeni).toEqual([]);
    expect(i.daVerificare.map((m) => m.id)).toEqual(['a']);
  });
  it('una marca da verificare NON in casa non conta', () => {
    const i = allergeniIngrediente([marca('a', 'latte', { in_casa: true }), marca('b', null)]);
    expect(i.daVerificare).toEqual([]);
    expect(i.allergeni).toEqual(['latte']);
  });
});

function dati(o: Partial<DatiPiatti>): DatiPiatti {
  return { righe: new Map(), aggiunti: new Map(), nomi: new Map(), marche: new Map(), ...o };
}

describe('allergeni del piatto', () => {
  const marche = new Map<string, Marca[]>([
    ['panna', [marca('p1', 'latte', { in_casa: true })]],
    ['farina', [marca('f1', 'glutine', { in_casa: true })]],
    ['uova', [marca('u1', 'uova', { in_casa: true })]],
    ['sale', []],
  ]);
  const nomi = new Map([['panna', 'Panna'], ['farina', 'Farina'], ['sale', 'Sale'], ['ragu', 'Ragù'], ['lasagne', 'Lasagne']]);

  it('unione degli ingredienti, nell\'ordine dell\'Allegato II', () => {
    const r = allergeniPiatto('besciamella', dati({ marche, nomi, righe: new Map([['besciamella', [
      { ingrediente_id: 'panna', semilavorato_id: null }, { ingrediente_id: 'farina', semilavorato_id: null },
    ]]]) }));
    expect(r.allergeni).toEqual(['glutine', 'latte']);
    expect(r.daVerificare).toBe(false);
  });

  it('i semilavorati portano su i loro allergeni e i loro motivi', () => {
    const righe = new Map([
      ['ragu', [{ ingrediente_id: 'sale', semilavorato_id: null }]],
      ['lasagne', [{ ingrediente_id: 'uova', semilavorato_id: null }, { ingrediente_id: null, semilavorato_id: 'ragu' }]],
    ]);
    const r = allergeniPiatto('lasagne', dati({ marche, nomi, righe }));
    expect(r.allergeni).toEqual(['uova']);
    expect(r.daVerificare).toBe(true);
    expect(r.motivi).toEqual(['Ragù → Sale: nessun prodotto collegato']);
  });

  it('aggiunti a mano: si sommano, non tolgono nulla, e restano distinti dai calcolati', () => {
    const r = allergeniPiatto('torta', dati({ marche, nomi,
      righe: new Map([['torta', [{ ingrediente_id: 'farina', semilavorato_id: null }]]]),
      aggiunti: new Map([['torta', 'sesamo,glutine']]) }));
    expect(r.allergeni).toEqual(['glutine', 'sesamo']);
    expect(r.calcolati).toEqual(['glutine']);
    expect(r.aggiunti).toEqual(['sesamo']);
  });

  it('piatto senza ingredienti = da verificare', () => {
    const r = allergeniPiatto('vuoto', dati({}));
    expect(r.daVerificare).toBe(true);
    expect(r.motivi).toEqual(['nessun ingrediente']);
  });

  it('un giro chiuso tra semilavorati non blocca il calcolo e viene segnalato', () => {
    const righe = new Map([
      ['a', [{ ingrediente_id: null, semilavorato_id: 'b' }]],
      ['b', [{ ingrediente_id: 'panna', semilavorato_id: null }, { ingrediente_id: null, semilavorato_id: 'a' }]],
    ]);
    const r = allergeniPiatto('a', dati({ marche, righe, nomi: new Map([['a', 'A'], ['b', 'B']]) }));
    expect(r.allergeni).toEqual(['latte']);
    expect(r.motivi).toEqual(['B → A: giro chiuso tra semilavorati']);
    expect(creaGiro('a', 'b', righe)).toBe(true);
    expect(creaGiro('c', 'b', righe)).toBe(false);
  });
});

describe('nomi nelle altre lingue', () => {
  it('si leggono e si scrivono puliti', () => {
    expect(leggiNomi('{"en":" Lasagna ","de":""}')).toEqual({ en: 'Lasagna' });
    expect(leggiNomi('rotto')).toEqual({});
    expect(scriviNomi({ en: 'Lasagna', fr: '  ' })).toBe('{"en":"Lasagna"}');
    expect(scriviNomi({})).toBeNull();
  });
});
