import { describe, expect, it } from 'vitest';
import { istante, libroAllergeni, piuRecente, SENZA_CATEGORIA, unisciPerServizio, type RicettaLibro } from '../../src/lib/calcoli/libro';
import type { DatiPiatti, Marca } from '../../src/lib/calcoli/ricette';
import { nomeAllergeneIn } from '../../src/lib/dominio';
import { tabellaCartellini, testoCsv } from '../../src/lib/stampa/cartelliniElettronici';

// Fase 5c-1 — libro allergeni (decisioni del 03/12/2026).

const marca = (id: string, allergeni: string | null, verificata = true): Marca => ({
  id, descrizione: id, allergeni, allergeni_verificati_il: verificata ? '2026-12-01T10:00:00Z' : null, in_casa: true, ultimo_carico_il: null,
});

const ricetta = (id: string, nome: string, categoria: string | null, ordine: number | null, extra: Partial<RicettaLibro> = {}): RicettaLibro => ({
  id, nome, nomi: null, categoria, ordine_categoria: ordine, solo_semilavorato: 0, modificato_il: '2026-12-01 10:00:00', ...extra,
});

function dati(): DatiPiatti {
  return {
    righe: new Map([
      ['rag', [{ ingrediente_id: 'sedano', semilavorato_id: null }]],
      ['bes', [{ ingrediente_id: 'latte', semilavorato_id: null }]],
      ['las', [{ ingrediente_id: 'pasta', semilavorato_id: null }, { ingrediente_id: null, semilavorato_id: 'rag' }, { ingrediente_id: null, semilavorato_id: 'bes' }]],
      ['tir', [{ ingrediente_id: 'mascarpone', semilavorato_id: null }]],
      ['ins', [{ ingrediente_id: 'lattuga', semilavorato_id: null }]],
    ]),
    aggiunti: new Map([['ins', 'sesamo']]),
    nomi: new Map([['sedano', 'Sedano'], ['latte', 'Latte'], ['pasta', 'Pasta'], ['mascarpone', 'Mascarpone'], ['lattuga', 'Lattuga']]),
    marche: new Map([
      ['sedano', [marca('Sedano A', 'sedano')]],
      ['latte', [marca('Latte A', 'latte')]],
      ['pasta', [marca('Pasta A', 'glutine,uova')]],
      ['mascarpone', [marca('Mascarpone A', null, false)]],
      ['lattuga', [marca('Lattuga A', '')]],
    ]),
  };
}

const ricette = [
  ricetta('rag', 'Ragù', 'Sughi', 50),
  ricetta('bes', 'Besciamella', 'Sughi', 50, { solo_semilavorato: 1, modificato_il: '2026-12-02 09:00:00' }),
  ricetta('las', 'Lasagne', 'Primi', 20, { nomi: '{"en":"Lasagna"}' }),
  ricetta('tir', 'Tiramisù', 'Dolci', 90),
  ricetta('ins', 'Insalata', null, null),
];

describe('libro allergeni', () => {
  it('esclude i «solo semilavorato» ma i piatti che li usano ne prendono gli allergeni', () => {
    const l = libroAllergeni(ricette, dati(), new Map());
    expect(l.piatti.map((p) => p.id)).not.toContain('bes');
    expect(l.piatti.find((p) => p.id === 'las')!.allergeni).toEqual(['glutine', 'uova', 'latte', 'sedano']);
  });

  it('raggruppa per ordine della categoria, poi nome; senza categoria in fondo', () => {
    const l = libroAllergeni(ricette, dati(), new Map());
    expect(l.gruppi.map((g) => g.categoria)).toEqual(['Primi', 'Sughi', 'Dolci', SENZA_CATEGORIA]);
    expect(l.gruppi[0].piatti[0].nomi).toEqual({ en: 'Lasagna' });
  });

  it('i piatti da verificare restano, contati, con il motivo', () => {
    const l = libroAllergeni(ricette, dati(), new Map());
    const t = l.piatti.find((p) => p.id === 'tir')!;
    expect(t.daVerificare).toBe(true);
    expect(t.motivi[0]).toContain('Mascarpone A da verificare');
    expect(l.daVerificare).toBe(1);
  });

  it('allergeni aggiunti a mano compresi', () => {
    const l = libroAllergeni(ricette, dati(), new Map());
    expect(l.piatti.find((p) => p.id === 'ins')!.allergeni).toEqual(['sesamo']);
  });

  it('ultimo cambio: anche righe, avvisi e semilavorati (pure se «solo semilavorato»)', () => {
    const cambi = new Map<string, string[]>([['rag', ['2026-12-03T08:00:00.000Z']], ['tir', ['2026-12-01 12:00:00']]]);
    const l = libroAllergeni(ricette, dati(), cambi);
    const p = (id: string) => l.piatti.find((x) => x.id === id)!;
    expect(p('rag').ultimoCambio).toBe('2026-12-03T08:00:00.000Z');
    // le lasagne usano ragù (03/12) e besciamella (02/12)
    expect(p('las').ultimoCambio).toBe('2026-12-03T08:00:00.000Z');
    expect(p('tir').ultimoCambio).toBe('2026-12-01 12:00:00');
    expect(l.aggiornatoAl).toBe('2026-12-03T08:00:00.000Z');
  });

  it('un giro chiuso tra semilavorati non blocca il calcolo delle date', () => {
    const d = dati();
    d.righe.set('rag', [{ ingrediente_id: null, semilavorato_id: 'las' }]);
    expect(() => libroAllergeni(ricette, d, new Map())).not.toThrow();
  });

  it('ore scritte in modi diversi', () => {
    expect(istante('2026-12-03 22:30:54')).toBe(Date.parse('2026-12-03T22:30:54Z'));
    expect(istante('2026-12-03T22:30:54.162775Z')).toBe(Date.parse('2026-12-03T22:30:54.162Z'));
    expect(istante('2026-12-03T23:30:00+01:00')).toBe(Date.parse('2026-12-03T22:30:00Z'));
    expect(istante('')).toBeNull();
    expect(piuRecente([null, '2026-12-01', '2026-12-01 10:00:00'])).toBe('2026-12-01 10:00:00');
  });

  it('nomi degli allergeni tradotti', () => {
    expect(nomeAllergeneIn('frutta_guscio', 'it')).toBe('Frutta a guscio');
    expect(nomeAllergeneIn('frutta_guscio', 'en')).toBe('Nuts');
    expect(nomeAllergeneIn('sedano', 'de')).toBe('Sellerie');
    expect(nomeAllergeneIn('sedano', 'ru')).toBeNull();
  });

  it('tutto il giorno: diviso per servizio, piatto ripetuto nei suoi servizi, da verificare contati una volta', () => {
    const d = dati();
    const pranzo = libroAllergeni(ricette, d, new Map(), new Set(['las', 'tir']));
    const cena = libroAllergeni(ricette, d, new Map(), new Set(['las', 'tir', 'ins']));
    const vuoto = libroAllergeni(ricette, d, new Map(), new Set());
    const g = unisciPerServizio([{ servizio: 'Colazione', libro: vuoto }, { servizio: 'Pranzo', libro: pranzo }, { servizio: 'Cena', libro: cena }]);
    expect(g.perServizio).toBe(true);
    expect([...new Set(g.gruppi.map((x) => x.sezione))]).toEqual(['Pranzo', 'Cena']);
    expect(g.piatti.filter((p) => p.id === 'las').map((p) => p.servizio)).toEqual(['Pranzo', 'Cena']);
    expect(g.piatti.length).toBe(5);
    expect(g.daVerificare).toBe(1);
  });
});

describe('esportazione per i cartellini elettronici', () => {
  it('colonne complete, Sì/No per allergene, codice fisso o provvisorio', () => {
    const l = libroAllergeni([...ricette.slice(0, 3).map((r) => (r.id === 'las' ? { ...r, codice: 'PABCDEF12' } : r))], dati(), new Map());
    const t = tabellaCartellini(l, [{ codice: 'en', nome: 'Inglese' }, { codice: 'de', nome: 'Tedesco' }]);
    expect(t.intestazioni.slice(0, 7)).toEqual(['Codice', 'Categoria', 'Nome', 'Nome (inglese)', 'Nome (tedesco)', 'Allergeni', 'Allergeni (inglese)']);
    expect(t.intestazioni).toHaveLength(7 + 14 + 2);
    const las = t.righe.find((r) => r[2] === 'Lasagne')!;
    expect(las.slice(0, 7)).toEqual(['PABCDEF12', 'Primi', 'Lasagne', 'Lasagna', '', 'Glutine, Uova, Latte, Sedano', 'Gluten, Eggs, Milk, Celery']);
    expect(las[7]).toBe('Sì'); // glutine
    expect(las[8]).toBe('No'); // crostacei
    expect(las[21]).toBe('No'); // da verificare
    const rag = t.righe.find((r) => r[2] === 'Ragù')!;
    expect(rag[0]).toBe('PRAG');
  });

  it('CSV con punto e virgola e virgolette dove servono', () => {
    expect(testoCsv({ intestazioni: ['A', 'B'], righe: [['x;y', 'di "casa"'], ['1', '2']] })).toBe('A;B\r\n"x;y";"di ""casa"""\r\n1;2\r\n');
  });
});
