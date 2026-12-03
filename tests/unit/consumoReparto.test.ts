import { describe, expect, it } from 'vitest';
import { consumoReparto, inventariDelPeriodo } from '../../src/lib/calcoli/consumoReparto';

const conta = (articolo_id: string, quantita: string, importo: string | null = null, ultimo_costo: string | null = '2') =>
  ({ articolo_id, quantita, importo, ultimo_costo });
const mov = (articolo_id: string, tipo: string, quantita: string, importo: string | null, ultimo_costo: string | null = '2') =>
  ({ articolo_id, tipo, quantita, importo, ultimo_costo });

describe('consumo reale dei reparti (Fase 4c)', () => {
  it('iniziale + trasferito − resi − finale, in quantità e valore', () => {
    const c = consumoReparto(
      [conta('farina', '3', '6')],
      [mov('farina', 'spostamento', '10', '25'), mov('farina', 'reso_reparto', '2', '-5')],
      [conta('farina', '4', '8')],
    ).get('farina')!;
    expect([c.iniziale.q, c.trasferito.q, c.resi.q, c.finale.q, c.consumo.q].map(String)).toEqual(['3', '10', '2', '4', '7']);
    expect([c.trasferito.v, c.resi.v, c.consumo.v].map(String)).toEqual(['25', '5', '18']);
    expect(c.stima).toBe(false);
  });

  it('senza inventari tutto il trasferito è consumato; articolo non contato alla fine = zero', () => {
    const r = consumoReparto([], [mov('olio', 'spostamento', '5', '40')], [conta('sale', '1', '0.5')]);
    expect(r.get('olio')!.consumo.q.toString()).toBe('5');
    expect(r.get('olio')!.consumo.v.toString()).toBe('40');
    // contato alla fine ma mai arrivato nel periodo: consumo negativo (merce trovata in più)
    expect(r.get('sale')!.consumo.q.toString()).toBe('-1');
  });

  it('valori non ancora calcolati dal server: stima all\'ultimo costo', () => {
    const c = consumoReparto([], [mov('uova', 'spostamento', '30', null, '0.2')], [conta('uova', '6', null, '0.2')]).get('uova')!;
    expect([c.trasferito.v.toString(), c.finale.v.toString(), c.consumo.v.toString(), c.stima]).toEqual(['6', '1.2', '4.8', true]);
  });

  it('inventari del periodo: ultimo prima di «dal» e ultimo fino ad «al»', () => {
    const inv = (id: string, reparto_id: string, data: string) => ({ id, reparto_id, data, ora_riferimento: `${data}T08:00:00Z` });
    const p = inventariDelPeriodo(
      [inv('c3', 'cucina', '2026-06-20'), inv('c1', 'cucina', '2026-05-31'), inv('c2', 'cucina', '2026-06-10'), inv('b1', 'bar', '2026-05-01')],
      '2026-06-01', '2026-06-15',
    );
    expect([p.get('cucina')!.inizio?.id, p.get('cucina')!.fine?.id]).toEqual(['c1', 'c2']);
    // bar: nessun inventario nel periodo, inizio e fine coincidono (tutto il trasferito è consumato)
    expect([p.get('bar')!.inizio?.id, p.get('bar')!.fine?.id]).toEqual(['b1', 'b1']);
  });
});
