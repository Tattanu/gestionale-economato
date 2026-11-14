// Fase 3d — carico da DDT e abbinamento alla fattura (decisioni del 20/10/2026).
import { describe, expect, it } from 'vitest';
import { Big } from '../../src/lib/decimale';
import {
  abbinaDdt, ddtCitati, ddtInRitardo, normalizzaNumeroDdt, scadenzaFatturaDdt, type RigaDdt, type RigaFatturaDdt,
} from '../../src/lib/fatture/ddt';

const rf = (id: string, articoloId: string, q: string, importo: string, ddt: string | null = null): RigaFatturaDdt => ({
  id, numero_linea: Number(id.replace(/\D/g, '')) || 1, articoloId, quantita: new Big(q), importo: new Big(importo), ddt_numero: ddt,
});
const rd = (id: string, numero: string, data: string, articoloId: string, q: string): RigaDdt => ({
  id, documentoId: `doc-${numero}`, numero_ddt: numero, data, articoloId, quantita: new Big(q),
});

describe('numero del DDT', () => {
  it('stesso DDT scritto in modi diversi', () => {
    expect(normalizzaNumeroDdt('DDT 00123')).toBe('123');
    expect(normalizzaNumeroDdt('n. 123')).toBe('123');
    expect(normalizzaNumeroDdt('123/A')).toBe('123A');
    expect(normalizzaNumeroDdt('NA45')).toBe('NA45'); // «N» seguito da lettere fa parte del numero
    expect(normalizzaNumeroDdt('0')).toBe('0');
  });

  it('DDT citati dalla fattura tra quelli aperti del fornitore; a parità di numero decide la data', () => {
    const aperti = [
      { id: 'a', numero_ddt: '123', data: '2026-10-02' },
      { id: 'b', numero_ddt: '124', data: '2026-10-03' },
      { id: 'c', numero_ddt: '7', data: '2025-10-03' },
      { id: 'd', numero_ddt: '7', data: '2026-10-05' },
    ];
    expect(ddtCitati([{ numero: 'DDT 0123', data: '2026-10-02' }, { numero: '999', data: '' }], aperti)).toEqual(['a']);
    expect(ddtCitati([{ numero: '7', data: '2026-10-05' }], aperti)).toEqual(['d']);
    expect(ddtCitati([{ numero: '7', data: '2026-10-09' }], aperti)).toEqual([]); // ambiguo: si sceglie a mano
  });
});

describe('abbinamento delle righe dei DDT alla fattura', () => {
  it('fattura riepilogativa del mese (il pane): tutte le consegne sotto una riga, prezzo della fattura al centesimo', () => {
    const ddt = [rd('d1', '1', '2026-10-01', 'PANE', '20'), rd('d2', '2', '2026-10-02', 'PANE', '18'), rd('d3', '3', '2026-10-03', 'PANE', '22')];
    const { coperte, nonFatturate } = abbinaDdt([rf('r1', 'PANE', '60', '100.00')], ddt);
    const c = coperte.get('r1')!;
    expect(c.anomalia).toBe(false);
    expect(c.righe.map((x) => [x.id, x.quantita, x.importo])).toEqual([['d1', '20', '33.33'], ['d2', '18', '30.00'], ['d3', '22', '36.67']]);
    expect(c.righe.reduce((s, x) => s.plus(x.importo), new Big(0)).toFixed(2)).toBe('100.00');
    expect(nonFatturate).toEqual([]);
  });

  it('una riga per DDT, indicato sulla riga', () => {
    const ddt = [rd('d1', '10', '2026-10-01', 'PANE', '20'), rd('d2', '11', '2026-10-02', 'PANE', '18')];
    const { coperte } = abbinaDdt([rf('r1', 'PANE', '18', '36', '11'), rf('r2', 'PANE', '20', '40', '10')], ddt);
    expect(coperte.get('r1')!.righe.map((x) => x.id)).toEqual(['d2']);
    expect(coperte.get('r2')!.righe.map((x) => x.id)).toEqual(['d1']);
  });

  it('una riga per DDT senza riferimento: le consegne si prendono per data, quante ne servono', () => {
    const ddt = [rd('d1', '1', '2026-10-01', 'PANE', '20'), rd('d2', '2', '2026-10-02', 'PANE', '18')];
    const { coperte } = abbinaDdt([rf('r1', 'PANE', '20', '40'), rf('r2', 'PANE', '18', '36')], ddt);
    expect(coperte.get('r1')!.righe.map((x) => x.id)).toEqual(['d1']);
    expect(coperte.get('r2')!.righe.map((x) => x.id)).toEqual(['d2']);
  });

  it('quantità diversa: vale la fattura, la differenza va sull\'ultima consegna, anomalia per l\'economo', () => {
    const ddt = [rd('d1', '1', '2026-10-01', 'PANE', '20'), rd('d2', '2', '2026-10-02', 'PANE', '18')];
    const piu = abbinaDdt([rf('r1', 'PANE', '40', '80')], ddt).coperte.get('r1')!;
    expect(piu.anomalia).toBe(true);
    expect(piu.quantitaDdt.toFixed()).toBe('38');
    expect(piu.righe.map((x) => x.quantita)).toEqual(['20', '20']);
    // meno di quanto consegnato: si toglie all'indietro, anche oltre l'ultima consegna (la riga a zero si annulla)
    const meno = abbinaDdt([rf('r1', 'PANE', '15', '30')], ddt).coperte.get('r1')!;
    expect(meno.righe.map((x) => [x.quantita, x.importo])).toEqual([['15', '30.00'], ['0', '0.00']]);
  });

  it('articoli diversi, righe del DDT non fatturate, righe della fattura senza DDT', () => {
    const ddt = [rd('d1', '1', '2026-10-01', 'PANE', '20'), rd('d2', '1', '2026-10-01', 'GRISSINI', '2')];
    const { coperte, nonFatturate } = abbinaDdt([rf('r1', 'PANE', '20', '40'), rf('r2', 'FOCACCIA', '5', '15')], ddt);
    expect([...coperte.keys()]).toEqual(['r1']); // la focaccia non era nel DDT: entra come merce nuova
    expect(nonFatturate.map((x) => x.id)).toEqual(['d2']);
  });
});

describe('DDT senza fattura', () => {
  it('avviso dopo la fine del mese successivo alla data del DDT', () => {
    expect(scadenzaFatturaDdt('2026-10-05')).toBe('2026-11-30');
    expect(scadenzaFatturaDdt('2026-12-31')).toBe('2027-01-31');
    const aperti = [{ data: '2026-09-15' }, { data: '2026-10-01' }];
    expect(ddtInRitardo(aperti, '2026-10-31')).toEqual([]);
    expect(ddtInRitardo(aperti, '2026-11-01')).toEqual([{ data: '2026-09-15' }]);
  });
});
