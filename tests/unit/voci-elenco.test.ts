import { describe, expect, it } from 'vitest';
import { confrontaVoce, normalizzaVoce, pulisciVoce, valoreDaEtichetta } from '../../src/lib/vociElenco';

describe('voci nuove dei menu a tendina', () => {
  it('normalizza senza maiuscole, accenti, spazi e punteggiatura', () => {
    expect(normalizzaVoce('  Caffè  e Tè ')).toBe('caffeete');
    expect(normalizzaVoce('N.')).toBe('n');
  });

  it('pulisce il testo da salvare; le unità in maiuscolo', () => {
    expect(pulisciVoce('  surgelati   di  mare ')).toBe('surgelati di mare');
    expect(pulisciVoce(' kg ', true)).toBe('KG');
  });

  it('blocca la voce uguale a una esistente', () => {
    expect(confrontaVoce('LATTICINI ', ['Carne', 'Latticini']).uguale).toBe('Latticini');
    expect(confrontaVoce('kg', ['PZ', 'KG']).uguale).toBe('KG');
    expect(confrontaVoce('Latticini', ['Carne']).uguale).toBeNull();
  });

  it('avvisa delle voci simili ma non le blocca', () => {
    expect(confrontaVoce('Latticino', ['Latticini', 'Carne']).simili).toEqual(['Latticini']);
    expect(confrontaVoce('Surgelati pesce', ['Surgelati', 'Pesce fresco']).simili).toEqual(['Surgelati']);
    expect(confrontaVoce('Bevande analcoliche', ['Bevande analcolice']).simili).toEqual(['Bevande analcolice']);
    expect(confrontaVoce('Pane', ['Pasta', 'Carne']).simili).toEqual([]);
  });

  it('non segnala come simili sigle corte diverse', () => {
    expect(confrontaVoce('BT', ['CT', 'PZ', 'G']).simili).toEqual([]);
    expect(confrontaVoce('KG', ['G']).simili).toEqual([]);
  });

  it('ricava il valore interno del tipo di reparto senza doppioni', () => {
    expect(valoreDaEtichetta('Bar piscina', ['bar'])).toBe('bar_piscina');
    expect(valoreDaEtichetta('Ristorante à la carte', [])).toBe('ristorante_a_la_carte');
    expect(valoreDaEtichetta('Bar', ['bar', 'bar_2'])).toBe('bar_3');
  });
});
