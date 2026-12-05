// Fase 5d — cartellini stampati del buffet (decisioni del 05/12/2026): impostazioni, griglia sul foglio A4, fronte e
// retro a specchio, tenda capovolta, allergeni con numero e nome, testi che stanno nel cartellino, PDF.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { jsPDF } from 'jspdf';
import { describe, expect, it } from 'vitest';
import { aCapo, disegnaLato, disegnaPezzo, numeroAllergene, PIATTO_ESEMPIO, segniTaglio, type Elemento } from '../../src/lib/cartellini/disegno';
import {
  COLORI_BASE, griglia, impagina, IMPOSTAZIONI_BASE, leggiColori, leggiImpostazioni, leggiLogo, PREIMPOSTAZIONI,
  type ImpostazioniCartellino,
} from '../../src/lib/cartellini/impostazioni';
import { creaPdfCartellini, espandi, misuraDa } from '../../src/lib/stampa/cartellini';

const misura = misuraDa(new jsPDF({ unit: 'mm', format: 'a4' }));
const imp = (p: Partial<ImpostazioniCartellino> = {}): ImpostazioniCartellino => ({ ...IMPOSTAZIONI_BASE, ...p });
const testi = (el: Elemento[]) => el.filter((e): e is Extract<Elemento, { tipo: 'testo' }> => e.tipo === 'testo');

describe('impostazioni dei modelli', () => {
  it('valori mancanti o sbagliati tornano a quelli di base, misure entro i limiti', () => {
    expect(leggiImpostazioni(null)).toEqual(IMPOSTAZIONI_BASE);
    expect(leggiImpostazioni('non json')).toEqual(IMPOSTAZIONI_BASE);
    const l = leggiImpostazioni(JSON.stringify({ larghezza: 500, altezza: 3, lati: 'tre', logo: 'sinistra', lingue: ['it', 'de', 4], bordo: 'sì' }));
    expect(l.larghezza).toBe(200);
    expect(l.altezza).toBe(20);
    expect(l.lati).toBe('uno');
    expect(l.logo).toBe('sinistra');
    expect(l.lingue).toEqual(['de']);
    expect(l.bordo).toBe(false);
  });
  it('colori solo esadecimali, logo solo immagini con misure', () => {
    expect(leggiColori('{"sfondo":"#FFEEDD","testo":"rosso"}')).toEqual({ ...COLORI_BASE, sfondo: '#FFEEDD' });
    expect(leggiLogo('{"immagine":"data:image/png;base64,AAA","larghezza":300,"altezza":100}')).toEqual({ immagine: 'data:image/png;base64,AAA', larghezza: 300, altezza: 100 });
    expect(leggiLogo('{"immagine":"javascript:x","larghezza":1,"altezza":1}')).toBeNull();
    expect(leggiLogo(null)).toBeNull();
  });
});

describe('griglia sul foglio A4', () => {
  it('10×5 cm: 10 per foglio (2 colonne × 5 righe), al centro', () => {
    const g = griglia(imp());
    expect([g.colonne, g.righe, g.perFoglio]).toEqual([2, 5, 10]);
    expect(g.x0).toBeCloseTo(5);
    expect(g.y0).toBeCloseTo(23.5);
  });
  it('a tenda il pezzo è alto il doppio: 4 per foglio; 15×10 cm: 2 per foglio', () => {
    expect(griglia(imp({ lati: 'tenda' })).perFoglio).toBe(4);
    expect(griglia(PREIMPOSTAZIONI[3].impostazioni).perFoglio).toBe(2);
  });
  it('fronte e retro: ogni foglio ha il retro con le colonne a specchio', () => {
    const p = impagina(13, imp({ lati: 'fronte_retro' }));
    expect(p.map((x) => [x.retro, x.posti.length])).toEqual([[false, 10], [true, 10], [false, 3], [true, 3]]);
    const davanti = p[0].posti.find((x) => x.indice === 0)!;
    const dietro = p[1].posti.find((x) => x.indice === 0)!;
    expect(davanti.y).toBe(dietro.y);
    expect(davanti.x + dietro.x + 100).toBeCloseTo(210);
  });
  it('copie: ogni piatto ripetuto per le sue copie', () => {
    const a = { ...PIATTO_ESEMPIO, nome: 'A' };
    const b = { ...PIATTO_ESEMPIO, nome: 'B' };
    expect(espandi([{ piatto: a, copie: 2 }, { piatto: b, copie: 0 }, { piatto: b, copie: 1 }]).map((p) => p.nome)).toEqual(['A', 'A', 'B']);
  });
});

describe('disegno del cartellino', () => {
  it('allergeni con il numero dell\'Allegato II in un cerchio e il nome in italiano e inglese, in ordine', () => {
    const el = disegnaLato(imp(), COLORI_BASE, null, PIATTO_ESEMPIO, misura);
    expect(el.filter((e) => e.tipo === 'cerchio')).toHaveLength(4);
    const t = testi(el).map((x) => x.testo);
    expect(t).toEqual(expect.arrayContaining(['1', '3', '7', '9', 'Glutine / Gluten', 'Uova / Eggs', 'Latte / Milk', 'Sedano / Celery']));
    expect(t).toContain('Lasagne alla bolognese');
    expect(t).toContain('Bolognese lasagna');
    expect(numeroAllergene('molluschi')).toBe(14);
  });
  it('solo numero, solo nome, nessun allergene', () => {
    const numeri = disegnaLato(imp({ allergeni: 'numero' }), COLORI_BASE, null, PIATTO_ESEMPIO, misura);
    expect(testi(numeri).some((x) => x.testo.startsWith('Glutine'))).toBe(false);
    const nomi = disegnaLato(imp({ allergeni: 'nome', lingue: [] }), COLORI_BASE, null, PIATTO_ESEMPIO, misura);
    expect(nomi.some((e) => e.tipo === 'cerchio')).toBe(false);
    expect(testi(nomi).map((x) => x.testo)).toEqual(expect.arrayContaining(['Glutine ·', 'Sedano']));
    const senza = disegnaLato(imp(), COLORI_BASE, null, { ...PIATTO_ESEMPIO, allergeni: [] }, misura);
    expect(testi(senza).map((x) => x.testo)).toContain('Nessuno dei 14 allergeni / None of the 14 allergens');
  });
  it('ogni testo resta dentro il cartellino, anche con un nome lunghissimo e 14 allergeni in tre lingue', () => {
    const lungo = {
      nome: 'Filetto di branzino in crosta di patate con vellutata di zucca, porri croccanti e riduzione al balsamico',
      nomi: { en: 'Sea bass fillet in potato crust with pumpkin cream, crispy leeks and balsamic reduction' },
      allergeni: ['glutine', 'crostacei', 'uova', 'pesce', 'arachidi', 'soia', 'latte', 'frutta_guscio', 'sedano', 'senape', 'sesamo', 'solfiti', 'lupini', 'molluschi'],
    };
    for (const i of [imp({ lingue: ['en', 'de'], piede: true }), imp({ logo: 'sinistra', bordo: true }), imp({ larghezza: 60, altezza: 40 })]) {
      const el = disegnaLato(i, COLORI_BASE, { immagine: 'data:image/png;base64,AA', larghezza: 300, altezza: 100 }, lungo, misura);
      for (const t of testi(el)) {
        const w = misura(t.testo, t.carattere, t.stile, t.pt);
        expect(t.x).toBeGreaterThanOrEqual(-0.01);
        expect(t.x + w).toBeLessThanOrEqual(i.larghezza + 0.01);
        expect(t.y).toBeLessThanOrEqual(i.altezza);
        expect(t.y).toBeGreaterThan(0);
      }
      expect(el.filter((e) => e.tipo === 'cerchio')).toHaveLength(i.allergeni === 'nome' ? 0 : 14);
    }
  });
  it('a capo tra le parole', () => {
    expect(aCapo('uno due tre', 7, (t) => t.length)).toEqual(['uno due', 'tre']);
  });
  it('a tenda: sopra lo stesso lato capovolto, sotto il lato dritto', () => {
    const el = disegnaPezzo(imp({ lati: 'tenda' }), COLORI_BASE, null, PIATTO_ESEMPIO, misura);
    const nomi = testi(el).filter((x) => x.testo === 'Lasagne alla bolognese');
    expect(nomi).toHaveLength(2);
    const [su, giu] = nomi.sort((a, b) => a.y - b.y);
    expect(su.angolo).toBe(180);
    expect(giu.angolo).toBeUndefined();
    expect(su.y).toBeLessThan(50);
    expect(giu.y).toBeGreaterThan(50);
    expect(su.y + giu.y - 50).toBeCloseTo(50);
  });
  it('segni di taglio sul prolungamento delle linee, fuori dalla griglia', () => {
    const s = segniTaglio(imp(), 2, 5, 5, 23.5);
    // 3 linee verticali sopra e sotto, 6 linee orizzontali a sinistra e a destra
    expect(s).toHaveLength(3 * 2 + 6 * 2);
  });
});

describe('PDF', () => {
  it('pagine giuste per un lato, tenda e fronte e retro', async () => {
    const voci = [{ piatto: PIATTO_ESEMPIO, copie: 11 }];
    expect((await creaPdfCartellini(voci, imp(), COLORI_BASE, null, null)).getNumberOfPages()).toBe(2);
    expect((await creaPdfCartellini(voci, imp({ lati: 'tenda' }), COLORI_BASE, null, null)).getNumberOfPages()).toBe(3);
    expect((await creaPdfCartellini(voci, imp({ lati: 'fronte_retro' }), COLORI_BASE, null, null)).getNumberOfPages()).toBe(4);
  });
  it('esempi da guardare (solo con CARTELLINI_PDF=cartella)', async () => {
    const dir = process.env.CARTELLINI_PDF;
    if (!dir) return;
    const piatti = [
      { piatto: PIATTO_ESEMPIO, copie: 1 },
      { piatto: { nome: 'Insalata di riso', nomi: { en: 'Rice salad' }, allergeni: [] }, copie: 1 },
      { piatto: { nome: 'Filetto di branzino in crosta di patate con vellutata di zucca', nomi: { en: 'Sea bass fillet in potato crust with pumpkin cream' }, allergeni: ['pesce', 'latte', 'solfiti', 'sedano', 'glutine', 'uova'] }, copie: 1 },
      { piatto: { nome: 'Crème brûlée', nomi: { en: 'Crème brûlée' }, allergeni: ['uova', 'latte'] }, copie: 1 },
    ];
    const casi: [string, ImpostazioniCartellino][] = [
      ['un-lato', imp({ piede: true, bordo: true })],
      ['tenda', imp({ lati: 'tenda', carattere: 'times' })],
      ['fronte-retro', imp({ lati: 'fronte_retro', allergeni: 'nome' })],
      ['grande', PREIMPOSTAZIONI[3].impostazioni],
    ];
    for (const [nome, i] of casi) {
      const doc = await creaPdfCartellini(piatti, i, { ...COLORI_BASE, accento: '#2b8a3e' }, null, null);
      writeFileSync(join(dir, `${nome}.pdf`), Buffer.from(doc.output('arraybuffer')));
    }
  });
});
