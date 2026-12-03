// Fase 5b-2 — ricettario comune e piano di import (calcoli/comune.ts).
import { describe, expect, it } from 'vitest';
import { creaFirme, pianoImport, raggruppaComune, type RicettaContenuto, type RigaContenuto } from '../../src/lib/calcoli/comune';

let n = 0;
const ricetta = (id: string, nome: string, struttura: string, anno: number, extra: Partial<RicettaContenuto> = {}): RicettaContenuto => ({
  id, nome, ricettario_id: `${struttura}${anno}`, struttura_id: struttura, struttura, anno, categoria: null,
  procedimento: null, allergeni_aggiunti: null, origine_id: null, creato_il: `2026-01-01T00:00:${String(n++).padStart(2, '0')}Z`, ...extra,
});
const riga = (ricetta_id: string, cosa: { i?: string; s?: string }, quantita: string | null = null, unita: string | null = null): RigaContenuto => ({
  ricetta_id, ingrediente_id: cosa.i ?? null, semilavorato_id: cosa.s ?? null, quantita, unita,
});

describe('ricettario comune', () => {
  it('una copia non cambiata è la stessa ricetta: una voce, usata in due ricettari', () => {
    const ricette = [ricetta('a', 'Ragù', 'Alfa', 2026), ricetta('b', 'Ragù', 'Beta', 2027, { origine_id: 'a' })];
    const righe = [riga('a', { i: 'carne' }, '0.500', 'kg'), riga('b', { i: 'carne' }, '0.5', 'KG')];
    const voci = raggruppaComune(ricette, creaFirme(ricette, righe));
    expect(voci).toHaveLength(1);
    expect(voci[0]).toMatchObject({ nome: 'Ragù', cambiata: false, usataIn: ['Alfa 2026', 'Beta 2027'] });
    expect(voci[0].rappresentante.id).toBe('a');
  });

  it('una copia cambiata compare con struttura e anno; la più vecchia tiene il nome', () => {
    const ricette = [ricetta('a', 'Ragù', 'Alfa', 2026), ricetta('b', 'Ragù', 'Beta', 2027, { origine_id: 'a' })];
    const righe = [riga('a', { i: 'carne' }), riga('b', { i: 'carne' }), riga('b', { i: 'sedano' })];
    const voci = raggruppaComune(ricette, creaFirme(ricette, righe));
    expect(voci.map((v) => v.nome)).toEqual(['Ragù', 'Ragù · Beta 2027']);
    expect(voci[1]).toMatchObject({ nomeRicetta: 'Ragù', cambiata: true });
  });

  it('quantità, procedimento e allergeni aggiunti cambiano la ricetta; ordine, categoria e motivo no', () => {
    const base = ricetta('a', 'Sugo', 'Alfa', 2026, { procedimento: 'Cuocere  piano', allergeni_aggiunti: 'sesamo,latte' });
    const uguale = ricetta('b', 'sugo ', 'Beta', 2026, { procedimento: 'Cuocere piano', allergeni_aggiunti: 'latte,sesamo', categoria: 'Primi' });
    const altroProc = ricetta('c', 'Sugo', 'Gamma', 2026, { procedimento: 'Cuocere forte', allergeni_aggiunti: 'latte,sesamo' });
    const altriAllergeni = ricetta('d', 'Sugo', 'Delta', 2026, { procedimento: 'Cuocere piano', allergeni_aggiunti: 'latte' });
    const altraQuantita = ricetta('e', 'Sugo', 'Epsilon', 2026, { procedimento: 'Cuocere piano', allergeni_aggiunti: 'latte,sesamo' });
    const ricette = [base, uguale, altroProc, altriAllergeni, altraQuantita];
    const righe = [
      riga('a', { i: 'pomodoro' }, '1'), riga('a', { i: 'olio' }),
      riga('b', { i: 'olio' }), riga('b', { i: 'pomodoro' }, '1.000'),
      riga('c', { i: 'pomodoro' }, '1'), riga('c', { i: 'olio' }),
      riga('d', { i: 'pomodoro' }, '1'), riga('d', { i: 'olio' }),
      riga('e', { i: 'pomodoro' }, '2'), riga('e', { i: 'olio' }),
    ];
    const voci = raggruppaComune(ricette, creaFirme(ricette, righe));
    expect(voci).toHaveLength(4);
    expect(voci.find((v) => v.nome === 'Sugo')?.usataIn).toEqual(['Alfa 2026', 'Beta 2026']);
  });

  it('un semilavorato cambiato cambia anche il piatto che lo usa', () => {
    const ricette = [
      ricetta('r1', 'Ragù', 'Alfa', 2026), ricetta('l1', 'Lasagne', 'Alfa', 2026),
      ricetta('r2', 'Ragù', 'Beta', 2027), ricetta('l2', 'Lasagne', 'Beta', 2027),
    ];
    const righe = [
      riga('r1', { i: 'carne' }), riga('l1', { i: 'pasta' }), riga('l1', { s: 'r1' }),
      riga('r2', { i: 'carne' }), riga('r2', { i: 'sedano' }), riga('l2', { i: 'pasta' }), riga('l2', { s: 'r2' }),
    ];
    const nomi = raggruppaComune(ricette, creaFirme(ricette, righe)).map((v) => v.nome);
    expect(nomi).toEqual(['Lasagne', 'Lasagne · Beta 2027', 'Ragù', 'Ragù · Beta 2027']);
  });

  it('semilavorati copiati con ricette diverse ma uguali: le lasagne restano la stessa ricetta', () => {
    const ricette = [
      ricetta('r1', 'Ragù', 'Alfa', 2026), ricetta('l1', 'Lasagne', 'Alfa', 2026),
      ricetta('r2', 'Ragù', 'Beta', 2027), ricetta('l2', 'Lasagne', 'Beta', 2027),
    ];
    const righe = [
      riga('r1', { i: 'carne' }), riga('l1', { s: 'r1' }),
      riga('r2', { i: 'carne' }), riga('l2', { s: 'r2' }),
    ];
    expect(raggruppaComune(ricette, creaFirme(ricette, righe))).toHaveLength(2);
  });
});

describe('piano di import', () => {
  const ricette = new Map([
    ['ragu', { id: 'ragu', nome: 'Ragù' }],
    ['besciamella', { id: 'besciamella', nome: 'Besciamella' }],
    ['lasagne', { id: 'lasagne', nome: 'Lasagne' }],
    ['tiramisu', { id: 'tiramisu', nome: 'Tiramisù' }],
  ]);
  const righe = [riga('lasagne', { i: 'pasta' }), riga('lasagne', { s: 'ragu' }), riga('lasagne', { s: 'besciamella' }), riga('ragu', { i: 'carne' })];

  it('i semilavorati arrivano da soli, prima del piatto che li usa', () => {
    const p = pianoImport(['lasagne'], ricette, righe, new Map());
    expect(p.daCopiare).toEqual(['ragu', 'besciamella', 'lasagne']);
    expect([...p.aggiunti]).toEqual([['ragu', 'Lasagne'], ['besciamella', 'Lasagne']]);
    expect(p.saltate).toEqual([]);
  });

  it('semilavorato già nel ricettario (stesso nome): si usa quello, niente doppioni', () => {
    const p = pianoImport(['lasagne'], ricette, righe, new Map([['ragù', 'ragu-mio']]));
    expect(p.daCopiare).toEqual(['besciamella', 'lasagne']);
    expect(p.giaPresenti.get('ragu')).toBe('ragu-mio');
  });

  it('scelta già nel ricettario o doppia tra le scelte: saltata', () => {
    const conDoppione = new Map([...ricette, ['ragu2', { id: 'ragu2', nome: 'ragù' }]]);
    const p = pianoImport(['tiramisu', 'ragu', 'ragu2'], conDoppione, righe, new Map([['tiramisù', 'x']]));
    expect(p.daCopiare).toEqual(['ragu']);
    expect(p.saltate).toEqual(['tiramisu', 'ragu2']);
  });

  it('semilavorato scelto anche da solo: non risulta «aggiunto»', () => {
    const p = pianoImport(['lasagne', 'ragu'], ricette, righe, new Map());
    expect(p.daCopiare).toEqual(['ragu', 'besciamella', 'lasagne']);
    expect([...p.aggiunti.keys()]).toEqual(['besciamella']);
  });
});
