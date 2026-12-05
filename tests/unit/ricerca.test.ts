// Barra di ricerca in alto (richiesta del 20/10/2026): funzioni e pagine secondo il ruolo, spiegazioni della Guida.
import { describe, expect, it } from 'vitest';
import { cerca, comeSiFa, funzioni, normalizza, type Permessi } from '../../src/lib/ricerca/catalogo';
import { basePagina, vedePagina } from '../../src/lib/menu';

const magazziniere: Permessi = { ruolo: 'magazziniere', gestisceStruttura: false, gestisceAnagrafica: false, lavoraFatture: true, scrivePresenze: true };
const amministratore: Permessi = { ruolo: 'amministratore', gestisceStruttura: true, gestisceAnagrafica: true, lavoraFatture: true, scrivePresenze: true };
const controllore: Permessi = { ruolo: 'controllore', gestisceStruttura: false, gestisceAnagrafica: false, lavoraFatture: false, scrivePresenze: false };

describe('ricerca delle funzioni', () => {
  it('trova per parole e sinonimi, senza accenti e maiuscole', () => {
    expect(cerca('ddt', funzioni(magazziniere))[0].titolo).toBe('Carico da DDT');
    expect(cerca('bolla', funzioni(magazziniere))[0].titolo).toBe('Carico da DDT');
    expect(cerca('SPOST', funzioni(magazziniere))[0].titolo).toBe('Nuovo spostamento');
    expect(cerca('nota credito', funzioni(magazziniere))[0].titolo).toBe('Applicare una nota di credito');
    expect(cerca('costo pasto', funzioni(controllore))[0].titolo).toBe('Report budget');
    expect(normalizza('Città, perché!')).toBe('citta perche');
  });

  it('solo le funzioni del ruolo', () => {
    const titoli = (p: Permessi) => funzioni(p).map((v) => v.titolo);
    expect(titoli(magazziniere)).not.toContain('Carico manuale');
    expect(titoli(magazziniere)).not.toContain('Registro modifiche');
    expect(titoli(amministratore)).toContain('Registro modifiche');
    expect(titoli(controllore)).not.toContain('Nuovo spostamento');
    expect(titoli(controllore)).toContain('Report budget');
    expect(comeSiFa(magazziniere).some((v) => v.link === '/registro')).toBe(false);
    expect(comeSiFa(amministratore).some((v) => v.link === '/registro')).toBe(true);
  });

  it('spiegazioni della Guida: si trovano e portano alla pagina giusta', () => {
    const r = cerca('fefo', comeSiFa(magazziniere));
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((v) => v.link.startsWith('/'))).toBe(true);
    expect(cerca('abbuono', comeSiFa(magazziniere)).some((v) => v.link === '/fatture')).toBe(true);
  });

  it('a parità le funzioni vengono prima delle spiegazioni; ricerca vuota = niente', () => {
    const r = cerca('presenze', [...comeSiFa(magazziniere), ...funzioni(magazziniere)]);
    expect(r[0].gruppo).not.toBe('Come si fa');
    expect(cerca('  ', funzioni(magazziniere))).toEqual([]);
  });
});

describe('manuale', () => {
  it('capitoli e sezioni con identificativi tutti diversi (servono per i collegamenti /manuale#…)', async () => {
    const { CAPITOLI } = await import('../../src/lib/aiuto/manuale');
    const id = CAPITOLI.flatMap((c) => [c.id, ...c.sezioni.map((s) => s.id)]);
    expect(new Set(id).size).toBe(id.length);
    expect(CAPITOLI.length).toBeGreaterThanOrEqual(15);
  });

  it('le sezioni del manuale si trovano per le parole del loro testo', async () => {
    const { sezioniManuale } = await import('../../src/lib/ricerca/catalogo');
    expect(cerca('pane mese', sezioniManuale())[0].link).toBe('/manuale#ddt-fattura');
    expect(cerca('fifo', sezioniManuale()).some((v) => v.link === '/manuale#fifo')).toBe(true);
  });
});

// Fase 3f (27/10/2026)
describe('ricerca: reso e distruzione', () => {
  it('reso, distruzione e scaduto portano alle funzioni nuove', () => {
    expect(cerca('reso', funzioni(magazziniere))[0].titolo).toBe('Reso al fornitore (DDT di reso)');
    expect(cerca('scaduto', funzioni(magazziniere))[0].titolo).toBe('Distruzione merce');
  });
});

// Fase 5a: chef e ricevimento trovano solo le loro pagine (regola «semplificare», 03/12/2026)
describe('ricerca per chef e ricevimento', () => {
  const chef: Permessi = { ruolo: 'chef', gestisceStruttura: false, gestisceAnagrafica: false, lavoraFatture: false, scrivePresenze: false, vedeCosti: false, scriveRicette: true, vedeComune: true };
  const ricevimento: Permessi = { ...chef, ruolo: 'ricevimento', scriveRicette: false, vedeComune: false };
  it('lo chef trova ingredienti e allergeni, mai fatture, report o magazzino', () => {
    const link = new Set([...funzioni(chef), ...comeSiFa(chef)].map((v) => v.link.split(/[?#]/)[0]));
    expect(link.has('/ingredienti') && link.has('/allergeni')).toBe(true);
    for (const l of link) expect(['/', '/manuale', '/respinti', '/ingredienti', '/allergeni', '/ricette', '/ricette/comune', '/libro-allergeni']).toContain(l);
    expect(link.has('/libro-allergeni')).toBe(true);
    expect(link.has('/ricette/comune')).toBe(true);
  });
  it('il ricevimento trova ingredienti e allergeni (sola lettura), niente di costi', () => {
    const link = new Set(funzioni(ricevimento).map((v) => v.link.split('#')[0]));
    expect([...link].sort()).toEqual(['/', '/allergeni', '/ingredienti', '/libro-allergeni', '/manuale', '/respinti', '/ricette']);
  });
});

// Revisione dei menu per ruolo (decisione dell'utente del 03/12/2026)
describe('menu per ruolo', () => {
  const vede = (ruolo: string) => ['/', '/report', '/consumo-reparti', '/magazzino', '/fatture', '/listini', '/giacenze', '/storia',
    '/presenze', '/budget', '/articoli', '/ricette', '/ingredienti', '/allergeni', '/categorie', '/reparti', '/strutture', '/utenti', '/registro',
    '/respinti', '/manuale'].filter((p) => vedePagina(ruolo, p));
  it('magazziniere: solo il lavoro quotidiano', () => {
    expect(vede('magazziniere')).toEqual(['/', '/consumo-reparti', '/magazzino', '/fatture', '/giacenze', '/storia', '/presenze', '/articoli', '/respinti', '/manuale']);
  });
  it('direzione e controllore: report, giacenze, ingredienti e allergeni', () => {
    const attese = ['/', '/report', '/consumo-reparti', '/giacenze', '/ricette', '/ingredienti', '/allergeni', '/respinti', '/manuale'];
    expect(vede('direzione')).toEqual(attese);
    expect(vede('controllore')).toEqual(attese);
  });
  it('economo tutto tranne il registro; amministratore tutto; nessun ruolo = niente', () => {
    expect(vede('economo')).not.toContain('/registro');
    expect(vede('economo').length).toBe(20);
    expect(vede('amministratore').length).toBe(21);
    expect(vede('chef')).toEqual(['/', '/ricette', '/ingredienti', '/allergeni', '/respinti', '/manuale']);
    expect(vedePagina(null, '/')).toBe(false);
  });
  it('indirizzi con sottopagine, domande e ancore', () => {
    expect(basePagina('/magazzino/nuovo/spostamento')).toBe('/magazzino');
    expect(basePagina('/fatture?x=1')).toBe('/fatture');
    expect(basePagina('/manuale#fifo')).toBe('/manuale');
  });
  it('la ricerca segue il menu: il magazziniere non trova listini né budget, il controllore trova gli ingredienti da rivedere', () => {
    const link = (p: Permessi) => new Set([...funzioni(p), ...comeSiFa(p)].map((v) => basePagina(v.link)));
    for (const l of ['/listini', '/budget', '/report', '/categorie', '/strutture']) expect(link(magazziniere).has(l), l).toBe(false);
    expect(funzioni(controllore).map((v) => v.titolo)).toContain('Ingredienti da rivedere');
    expect(funzioni(magazziniere).map((v) => v.titolo)).toContain('Esportare una tabella in Excel o PDF');
  });
});
