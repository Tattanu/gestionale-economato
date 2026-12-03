import { describe, expect, it } from 'vitest';
import { statoForfait } from '../../src/lib/calcoli/budget';

// Fase 4d: forfait di pre-apertura a una data. Stessi numeri di T6: 4.000,00 € dal 01/04 al 30/04 (30 giorni),
// 1.800,00 € spesi nei primi 12 giorni.
const st = { preapertura_inizio: '2026-04-01', preapertura_fine: '2026-04-30', forfait_importo: '4000' };
const speso = [
  { data: '2026-04-02', destinazione: 'pre_apertura', importo: '1000' },
  { data: '2026-04-12', destinazione: 'pre_apertura', importo: '800' },
  { data: '2026-04-05', destinazione: 'pranzo', importo: '999' }, // altra destinazione: non conta
  { data: '2026-04-20', destinazione: 'pre_apertura', importo: '500' }, // dopo il 12: conta solo più avanti
];

describe('forfait di pre-apertura (Fase 4d)', () => {
  it('al 12/04 come T6: residuo 2.200, disponibile 122,22 al giorno, proiezione 4.500 oltre il forfait', () => {
    const f = statoForfait(st, speso, '2026-04-12')!;
    expect(f.fase).toBe('in_corso');
    expect([f.giorniTotali, f.giorniTrascorsi, f.giorniRestanti]).toEqual([30, 12, 18]);
    expect([f.speso, f.residuo, f.disponibileAlGiorno!, f.proiezione].map((x) => x.toFixed(2))).toEqual(['1800.00', '2200.00', '122.22', '4500.00']);
    expect(f.oltre).toBe(true);
  });

  it('a pre-apertura chiusa: proiezione = speso, niente disponibile al giorno', () => {
    const f = statoForfait(st, [...speso, { data: '2026-05-03', destinazione: 'pre_apertura', importo: '50' }], '2026-05-10')!;
    expect(f.fase).toBe('chiusa');
    expect([f.speso.toFixed(2), f.residuo.toFixed(2), f.proiezione.toFixed(2)]).toEqual(['2300.00', '1700.00', '2300.00']);
    expect(f.disponibileAlGiorno).toBeNull();
    expect(f.oltre).toBe(false);
    // speso sulla pre-apertura dopo la fine del periodo: segnalato a parte
    expect(f.fuoriPeriodo.toFixed(2)).toBe('50.00');
  });

  it('prima dell\'inizio: nulla di speso; senza forfait o date: nessuno stato', () => {
    expect(statoForfait(st, speso, '2026-03-20')!.fase).toBe('prima');
    expect(statoForfait({ ...st, forfait_importo: null }, speso, '2026-04-12')).toBeNull();
    expect(statoForfait({ ...st, preapertura_fine: null }, speso, '2026-04-12')).toBeNull();
  });
});
