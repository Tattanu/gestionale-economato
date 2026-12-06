import { describe, expect, it } from 'vitest';
import { Big } from '../../src/lib/decimale';
import { COLONNA_CONTATA, COLONNA_ID, interpretaRighe, leggiQuantita, riassumiLettura } from '../../src/lib/excel/moduloInventario';
import { istantePrima, nellIntervallo, togliEccedenza } from '../../src/lib/calcoli/sistemazione';

// Rettifica inventariale da Excel e sistemazione delle differenze (scelte dell'utente del 06/12/2026).

describe('modulo Excel: quantità', () => {
  it('vuoto = non contato, zero = finito', () => {
    expect(leggiQuantita(null)).toEqual({ q: null, errore: null });
    expect(leggiQuantita('  ')).toEqual({ q: null, errore: null });
    expect(leggiQuantita(0)!.q!.eq(0)).toBe(true);
  });
  it('numeri di Excel e testi in formato italiano', () => {
    expect(leggiQuantita(2.2999999999999998).q!.toString()).toBe('2.3');
    expect(leggiQuantita('1,250').q!.toString()).toBe('1.25');
    expect(leggiQuantita('1.234').q!.toString()).toBe('1234');
    expect(leggiQuantita({ result: 4 }).q!.toString()).toBe('4');
  });
  it('rifiuta negativi, testi e più di 3 decimali', () => {
    expect(leggiQuantita(-1).errore).toMatch(/negativa/);
    expect(leggiQuantita('tre').errore).toMatch(/non è una quantità/);
    expect(leggiQuantita(1.2345).errore).toMatch(/3 decimali/);
    expect(leggiQuantita('1,2345').errore).toMatch(/3 decimali/);
  });
});

describe('modulo Excel: righe', () => {
  const testa = ['Codice', 'Descrizione', 'Categoria', 'Unità', 'Giacenza teorica', COLONNA_CONTATA, COLONNA_ID];
  const celle = [
    ['Inventario magazzino'], [], [], [], [],
    testa,
    ['PAS010', 'Pasta', 'Secco', 'kg', 10, 8, 'id-1'],
    ['OLI001', 'Olio', 'Secco', 'l', 3, null, 'id-2'],
    ['ZUC001', 'Zucchero', 'Secco', 'kg', 1, 'x', 'id-3'],
    ['SAL001', 'Sale', 'Secco', 'kg', 0, 0, ''],
    [],
  ];
  it('legge per ID o, se manca, per codice; salta le righe vuote', () => {
    const { righe, errore } = interpretaRighe(celle);
    expect(errore).toBeNull();
    expect(righe).toHaveLength(4);
    expect(righe[0]).toMatchObject({ riga: 7, articoloId: 'id-1', codice: 'PAS010' });
    expect(righe[0].quantita!.eq(8)).toBe(true);
    expect(righe[1].quantita).toBeNull();
    expect(righe[2].errore).toBeTruthy();
    expect(righe[3]).toMatchObject({ articoloId: null, codice: 'SAL001' });
    const r = riassumiLettura(righe);
    expect(r.contate.map((x) => x.codice)).toEqual(['PAS010', 'SAL001']);
    expect(r.vuote).toBe(1);
    expect(r.errori).toHaveLength(1);
    expect(r.doppie).toEqual([]);
  });
  it('segnala i doppioni e il file senza la colonna delle quantità', () => {
    const doppio = [testa, ['A', 'a', '', 'kg', 1, 1, 'id-1'], ['A', 'a', '', 'kg', 1, 2, 'id-1']];
    expect(riassumiLettura(interpretaRighe(doppio).righe).doppie).toEqual(['id-1']);
    expect(interpretaRighe([['Codice', 'Quantità']]).errore).toMatch(/Quantità contata/);
  });
});

describe('sistemazione delle differenze', () => {
  const r = (id: string, q: string) => ({ id, quantita_uscita: new Big(q) });
  it('eccedenza: cala l\'ultimo spostamento, poi i precedenti; a zero la riga si annulla', () => {
    const { riduzioni, resto } = togliEccedenza(new Big('7'), [r('ultimo', '5'), r('prima', '4'), r('ancora', '9')]);
    expect(riduzioni.map((x) => [x.id, x.nuova?.toString() ?? null, x.tolta.toString()])).toEqual([['ultimo', null, '5'], ['prima', '2', '2']]);
    expect(resto.eq(0)).toBe(true);
  });
  it('eccedenza più grande degli spostamenti: il resto entra all\'ultimo costo', () => {
    const { riduzioni, resto } = togliEccedenza(new Big('3.5'), [r('a', '1.25')]);
    expect(riduzioni).toHaveLength(1);
    expect(resto.toString()).toBe('2.25');
    expect(togliEccedenza(new Big(2), []).resto.toString()).toBe('2');
  });
  it('scarico nuovo un attimo prima dell\'inventario', () => {
    expect(istantePrima('2026-12-06T09:00:00.000Z')).toBe('2026-12-06T08:59:59.999Z');
  });
  it('spostamenti tra l\'inventario precedente (escluso) e questo (incluso)', () => {
    const inv = { data: '2026-12-06', ora: '2026-12-06T09:00:00Z' };
    const prec = { data: '2026-11-30', ora: '2026-11-30T18:00:00Z' };
    expect(nellIntervallo({ data: '2026-12-06', ora: '2026-12-06T08:00:00Z' }, inv, prec)).toBe(true);
    expect(nellIntervallo({ data: '2026-12-06', ora: '2026-12-06T10:00:00Z' }, inv, prec)).toBe(false);
    expect(nellIntervallo({ data: '2026-11-30', ora: '2026-11-30T17:00:00Z' }, inv, prec)).toBe(false);
    expect(nellIntervallo({ data: '2026-11-30', ora: '2026-11-30T19:00:00Z' }, inv, prec)).toBe(true);
    expect(nellIntervallo({ data: '2026-01-01', ora: '2026-01-01T10:00:00Z' }, inv, null)).toBe(true);
  });
});
