import { describe, expect, it } from 'vitest';
import { costruisciStoria, riepiloga, type RigaStoriaDb } from '../../src/lib/calcoli/storiaArticolo';

let n = 0;
function riga(tipo: string, data: string, q: string, extra: Partial<RigaStoriaDb> = {}): RigaStoriaDb {
  n++;
  return {
    riga_id: `r${n}`, documento_id: `d${n}`, tipo, numero: n, anno: 2026, data, documento_annullato: 0, riga_annullata: 0,
    reparto: null, ricevuto_da: null, destinazione: null, quantita: q, unita: 'KG', quantita_uscita: q,
    importo: null, valore_server: null, provvisorio: 0, lotto: null, scadenza: null, creato_il: `2026-10-01T00:00:0${n % 10}Z`,
    ...extra,
  };
}

describe('storia di un articolo', () => {
  const righe = [
    riga('spostamento', '2026-10-05', '4', { reparto: 'Cucina', destinazione: 'pranzo', valore_server: '8.00' }),
    riga('giacenza_iniziale', '2026-10-01', '10', { importo: '20.00' }),
    riga('spostamento', '2026-10-06', '3', { reparto: 'Bar', valore_server: '6.00', documento_annullato: 1 }),
    riga('carico_manuale', '2026-10-07', '5', { importo: '11.00' }),
    riga('spostamento', '2026-10-08', '12', { reparto: 'Cucina', destinazione: 'cena', valore_server: '25.00', provvisorio: 1 }),
    // quantità digitata in cartoni: conta la quantità in unità di uscita
    riga('scarico_consumo', '2026-10-09', '1', { quantita_uscita: '2', unita: 'CT' }),
  ];
  const storia = costruisciStoria(righe);

  it('ordina per data e calcola la giacenza dopo ogni movimento; gli annullati non contano', () => {
    expect(storia.map((m) => m.data)).toEqual(['2026-10-01', '2026-10-05', '2026-10-06', '2026-10-07', '2026-10-08', '2026-10-09']);
    expect(storia.map((m) => m.saldo?.toString() ?? null)).toEqual(['10', '6', null, '11', '-1', '-3']);
    expect(storia.map((m) => m.entrata)).toEqual([true, false, false, true, false, false]);
  });

  it('valore: importo per i carichi, valore del server per le uscite', () => {
    expect(storia[0].valore?.toString()).toBe('20');
    expect(storia[1].valore?.toString()).toBe('8');
    expect(storia[5].valore).toBeNull();
  });

  it('riepiloga le uscite valide per reparto', () => {
    const r = riepiloga(storia.filter((m) => !m.entrata), (m) => m.reparto ?? 'Scarico diretto');
    const cucina = r.find((x) => x.chiave === 'Cucina')!;
    expect(cucina.volte).toBe(2);
    expect(cucina.quantita.toString()).toBe('16');
    expect(cucina.valore.toString()).toBe('33');
    expect(r.find((x) => x.chiave === 'Bar')).toBeUndefined(); // annullato
    expect(r.find((x) => x.chiave === 'Scarico diretto')!.quantita.toString()).toBe('2');
  });
});

describe('periodo predefinito di Report e Magazzino', async () => {
  const { periodoPredefinito } = await import('../../src/lib/dati/report');
  const st = (struttura_id: string, anno: number, apertura: string, chiusura: string) =>
    ({ id: `${struttura_id}${anno}`, struttura_id, anno, apertura, chiusura, preapertura_inizio: null, preapertura_fine: null, forfait_importo: null }) as never;
  const stagioni = [st('A', 2025, '2025-05-01', '2025-10-10'), st('A', 2026, '2026-05-20', '2026-10-31'), st('B', 2026, '2026-06-01', '2026-09-30')];

  it('in stagione: dall\'apertura a oggi', () => {
    expect(periodoPredefinito(stagioni, ['A'], '2026-08-14')).toEqual({ dal: '2026-05-20', al: '2026-08-14' });
  });
  it('a stagione chiusa: fino alla chiusura', () => {
    expect(periodoPredefinito(stagioni, ['B'], '2026-10-14')).toEqual({ dal: '2026-06-01', al: '2026-09-30' });
  });
  it('senza stagione dell\'anno (o non ancora aperta): dal 1° gennaio a oggi', () => {
    expect(periodoPredefinito(stagioni, ['C'], '2026-08-14')).toEqual({ dal: '2026-01-01', al: '2026-08-14' });
    expect(periodoPredefinito(stagioni, ['A'], '2026-03-01')).toEqual({ dal: '2026-01-01', al: '2026-03-01' });
  });
  it('gruppo: apertura più vicina all\'inizio dell\'anno', () => {
    expect(periodoPredefinito(stagioni, ['A', 'B'], '2026-10-14')).toEqual({ dal: '2026-05-20', al: '2026-10-14' });
  });
});
