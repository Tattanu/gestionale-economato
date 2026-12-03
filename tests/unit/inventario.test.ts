import { describe, expect, it } from 'vitest';
import { calcolaRiga, leggiAmbito, riepiloga, type RigaInventario } from '../../src/lib/calcoli/inventario';

const riga = (extra: Partial<RigaInventario> = {}): RigaInventario => ({
  giacenza: '8', correzione: null, ultimo_costo: '6', conteggi: [], ...extra,
});
const conta = (quantita: string, extra: Partial<RigaInventario['conteggi'][number]> = {}) => ({
  id: crypto.randomUUID(), quantita, annullata: 0, vq: null, vimp: null, ...extra,
});

describe('inventario (Fase 4b)', () => {
  it('aperto: teorica = giacenza + correzione; differenza e valore stimati all\'ultimo costo', () => {
    const c = calcolaRiga(riga({ correzione: '2', conteggi: [conta('6.5')] }), false);
    expect(c.teorica.toString()).toBe('10');
    expect(c.differenza!.toString()).toBe('-3.5');
    expect(c.valore!.toString()).toBe('-21');
    expect(c.stima).toBe(true);
  });

  it('non contato: niente differenza', () => {
    const c = calcolaRiga(riga(), false);
    expect(c.contata).toBeNull();
    expect(c.differenza).toBeNull();
    expect(c.teorica.toString()).toBe('8');
  });

  it('più conteggi dello stesso articolo si sommano; le righe annullate no', () => {
    const c = calcolaRiga(riga({ conteggi: [conta('3'), conta('2'), conta('9', { annullata: 1 })] }), false);
    expect(c.contata!.toString()).toBe('5');
  });

  it('chiuso: fa fede la rettifica del server (ammanco ed eccedenza)', () => {
    const ammanco = calcolaRiga(riga({ conteggi: [conta('6.5', { vq: '1.5', vimp: '9' })] }), true);
    expect([ammanco.teorica.toString(), ammanco.differenza!.toString(), ammanco.valore!.toString(), ammanco.stima]).toEqual(['8', '-1.5', '-9', false]);
    const eccedenza = calcolaRiga(riga({ conteggi: [conta('9', { vq: '-1', vimp: '-6' })] }), true);
    expect([eccedenza.teorica.toString(), eccedenza.differenza!.toString(), eccedenza.valore!.toString()]).toEqual(['8', '1', '6']);
  });

  it('riepilogo: contati, da contare, ammanchi, eccedenze e perdita netta', () => {
    const r = riepiloga([
      calcolaRiga(riga({ conteggi: [conta('6.5', { vq: '1.5', vimp: '9' })] }), true),
      calcolaRiga(riga({ conteggi: [conta('9', { vq: '-1', vimp: '-6' })] }), true),
      calcolaRiga(riga(), true),
    ]);
    expect([r.articoli, r.contati, r.daContare, r.ammanchi.toString(), r.eccedenze.toString(), r.netto.toString(), r.stima])
      .toEqual([3, 2, 1, '9', '6', '3', false]);
  });

  it('ambito: tutto se vuoto o non valido', () => {
    expect(leggiAmbito(null)).toEqual({ tipo: 'tutto' });
    expect(leggiAmbito('{')).toEqual({ tipo: 'tutto' });
    expect(leggiAmbito('{"tipo":"categorie","ids":["x"]}')).toEqual({ tipo: 'categorie', ids: ['x'] });
  });
});
