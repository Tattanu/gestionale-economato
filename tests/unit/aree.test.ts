// Prototipo del menu in aree (richiesta dell'utente del 05/12/2026): ogni pagina in una sola area, solo ciò che il ruolo
// può fare, usati di recente.
import { describe, expect, it } from 'vitest';
import { AREE, areaDiIndirizzo, areeDelRuolo, titoloIndirizzo } from '../../src/lib/aree';
import { PAGINE_PER_RUOLO } from '../../src/lib/menu';
import { aggiungiRecente } from '../../src/lib/navigazione';
import { funzioni, type Permessi } from '../../src/lib/ricerca/catalogo';

const tutto = { gestisceStruttura: true, gestisceAnagrafica: true, lavoraFatture: true, scrivePresenze: true, vedeCosti: true, scriveRicette: true, vedeComune: true, compilaMenu: true };
const amministratore: Permessi = { ruolo: 'amministratore', ...tutto };
const economo: Permessi = { ruolo: 'economo', ...tutto, gestisceAnagrafica: false };
const magazziniere: Permessi = { ruolo: 'magazziniere', gestisceStruttura: false, gestisceAnagrafica: false, lavoraFatture: true, scrivePresenze: true };
const chef: Permessi = { ruolo: 'chef', gestisceStruttura: false, gestisceAnagrafica: false, lavoraFatture: false, scrivePresenze: false, vedeCosti: false, scriveRicette: true, vedeComune: true, compilaMenu: true };
const direzione: Permessi = { ruolo: 'direzione', gestisceStruttura: false, gestisceAnagrafica: false, lavoraFatture: false, scrivePresenze: false };

const ids = (p: Permessi) => areeDelRuolo(p).map((a) => a.id);

describe('aree del menu', () => {
  it('ogni pagina del menu sta in una sola area (tranne Oggi, aree e Manuale)', () => {
    for (const link of Object.keys(PAGINE_PER_RUOLO)) {
      if (['/', '/area', '/manuale'].includes(link)) continue;
      const dove = AREE.filter((a) => a.pagine.some((p) => p.link === link));
      expect(dove.length, link).toBe(1);
    }
  });

  it('le azioni esistono nel catalogo della ricerca e non si ripetono', () => {
    const chiavi = new Set(funzioni(amministratore).map((f) => f.chiave));
    const tutte = AREE.flatMap((a) => a.azioni);
    expect(new Set(tutte).size).toBe(tutte.length);
    for (const k of tutte) expect(chiavi.has(k) || ['f-carico-manuale'].includes(k), k).toBe(true);
  });

  it('ogni ruolo vede solo le sue aree', () => {
    expect(ids(amministratore)).toEqual(['entrata', 'magazzino', 'costi', 'cucina', 'impostazioni']);
    expect(ids(economo)).toEqual(['entrata', 'magazzino', 'costi', 'cucina', 'impostazioni']);
    expect(ids(chef)).toEqual(['cucina']);
    expect(ids(direzione)).toEqual(['magazzino', 'costi', 'cucina']);
    expect(ids(magazziniere)).toEqual(['entrata', 'magazzino', 'costi', 'impostazioni']);
  });

  it('dentro l\'area solo pagine e azioni del ruolo', () => {
    const area = (p: Permessi, id: string) => areeDelRuolo(p).find((a) => a.id === id)!;
    expect(area(direzione, 'magazzino').azioni).toEqual([]);
    expect(area(direzione, 'magazzino').pagine.map((p) => p.link)).toEqual(['/giacenze']);
    expect(area(magazziniere, 'entrata').pagine.map((p) => p.link)).toEqual(['/fatture']);
    expect(area(magazziniere, 'entrata').azioni.map((f) => f.chiave)).not.toContain('f-carico-manuale');
    expect(area(economo, 'entrata').azioni.map((f) => f.chiave)).toContain('f-carico-manuale');
    expect(area(magazziniere, 'costi').pagine.map((p) => p.link)).toEqual(['/consumo-reparti', '/presenze']);
    expect(area(chef, 'cucina').pagine.map((p) => p.link)).toEqual(['/ricette', '/libro-allergeni', '/ingredienti', '/allergeni']);
  });

  it('area e titolo di un indirizzo', () => {
    expect(areaDiIndirizzo('/magazzino/nuovo/spostamento')?.id).toBe('magazzino');
    expect(areaDiIndirizzo('/fatture/123')?.id).toBe('entrata');
    expect(areaDiIndirizzo('/area/cucina')?.id).toBe('cucina');
    expect(areaDiIndirizzo('/')).toBeUndefined();
    expect(titoloIndirizzo('/giacenze')).toBe('Giacenze');
    expect(titoloIndirizzo('/area/costi')).toBe('Costi e budget');
  });

  it('usati di recente: in cima, senza doppioni, al massimo 5, solo pagine con un nome', () => {
    let r: string[] = [];
    for (const l of ['/giacenze', '/fatture', '/', '/area/costi', '/magazzino/abc', '/giacenze']) r = aggiungiRecente(r, l);
    expect(r).toEqual(['/giacenze', '/fatture']);
    for (const l of ['/report', '/presenze', '/listini', '/ricette']) r = aggiungiRecente(r, l);
    expect(r).toEqual(['/ricette', '/listini', '/presenze', '/report', '/giacenze']);
  });
});
