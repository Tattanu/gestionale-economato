import { describe, expect, it } from 'vitest';
import { leggiAllergeni, scriviAllergeni, unisciAllergeni } from '../../src/lib/calcoli/allergeni';

// Fase 5a: allergeni dei prodotti e degli ingredienti.
describe('allergeni (Fase 5a)', () => {
  it('ordine dell\'Allegato II, codici sconosciuti scartati, nessuno = testo vuoto', () => {
    expect(leggiAllergeni('latte,glutine,boh, uova')).toEqual(['glutine', 'uova', 'latte']);
    expect(scriviAllergeni(['sedano', 'glutine'])).toBe('glutine,sedano');
    expect(scriviAllergeni([])).toBe('');
    expect(leggiAllergeni(null)).toEqual([]);
  });

  it('ingrediente: unione dei prodotti verificati; un prodotto non verificato rende tutto da verificare', () => {
    const panna = { allergeni: 'latte', allergeni_verificati_il: '2026-12-03T10:00:00Z' };
    const pannaSoia = { allergeni: 'soia,latte', allergeni_verificati_il: '2026-12-03T10:00:00Z' };
    const nuova = { allergeni: null, allergeni_verificati_il: null };
    expect(unisciAllergeni([panna, pannaSoia])).toEqual({ allergeni: ['soia', 'latte'], daVerificare: 0, prodotti: 2 });
    expect(unisciAllergeni([panna, nuova])).toEqual({ allergeni: ['latte'], daVerificare: 1, prodotti: 2 });
    // verificato senza allergeni: vale «nessuno», non «da verificare»
    expect(unisciAllergeni([{ allergeni: '', allergeni_verificati_il: '2026-12-03T10:00:00Z' }])).toEqual({ allergeni: [], daVerificare: 0, prodotti: 1 });
  });
});
