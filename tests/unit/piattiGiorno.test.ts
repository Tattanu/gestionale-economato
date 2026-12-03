import { describe, expect, it } from 'vitest';
import { cambiScelta, giornoSettimana, pianoCopia, ricetteScelte } from '../../src/lib/calcoli/piattiGiorno';

// Fase 5c-2 — piatti del giorno (decisioni del 03/12/2026).

describe('piatti del giorno', () => {
  const righe = [
    { id: 'r1', ricetta_id: 'lasagne', attivo: 1 },
    { id: 'r2', ricetta_id: 'insalata', attivo: 1 },
    { id: 'r3', ricetta_id: 'tiramisu', attivo: 0 },
    // doppione scritto da un altro dispositivo
    { id: 'r4', ricetta_id: 'lasagne', attivo: 1 },
  ];

  it('spuntate una volta sola, le tolte non contano', () => {
    expect([...ricetteScelte(righe)].sort()).toEqual(['insalata', 'lasagne']);
  });

  it('togliere disattiva, rimettere riattiva la riga di prima, una nuova si inserisce', () => {
    const c = cambiScelta(righe, ['insalata', 'tiramisu', 'gnocchi']);
    expect(c.daDisattivare.sort()).toEqual(['r1', 'r4']);
    expect(c.daRiattivare).toEqual(['r3']);
    expect(c.daInserire).toEqual(['gnocchi']);
  });

  it('nessun cambio se la scelta è la stessa', () => {
    expect(cambiScelta(righe, ['lasagne', 'insalata'])).toEqual({ daRiattivare: [], daInserire: [], daDisattivare: [] });
  });

  it('copia: per id nello stesso ricettario, per nome da un altro anno; già scelti e mancanti a parte', () => {
    const destinazione = [{ id: 'las27', nome: 'Lasagne' }, { id: 'ins27', nome: 'Insalata mista' }, { id: 'tir27', nome: 'Tiramisù' }];
    const origine = [
      { ricetta_id: 'las26', nome: ' lasagne ' },
      { ricetta_id: 'ins27', nome: 'Insalata mista' },
      { ricetta_id: 'tir26', nome: 'Tiramisù' },
      { ricetta_id: 'zup26', nome: 'Zuppa di pesce' },
    ];
    const p = pianoCopia(origine, destinazione, new Set(['tir27']));
    expect(p.aggiungi).toEqual(['las27', 'ins27']);
    expect(p.giaPresenti).toBe(1);
    expect(p.mancanti).toEqual(['Zuppa di pesce']);
  });

  it('giorno della settimana', () => {
    expect(giornoSettimana('2027-06-05')).toBe('sabato');
    expect(giornoSettimana('2026-12-04')).toBe('venerdì');
  });
});
