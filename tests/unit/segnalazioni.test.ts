import { describe, expect, it } from 'vitest';
import { calcolaSegnalazioni, diArea, diPagina, riassumi, type Segnalazione } from '../../src/lib/calcoli/segnalazioni';
import { inChiusura, meseDaChiudere, nomeMese, passiChiusura, passiFineMese, passiGiornata, prossimoPasso } from '../../src/lib/calcoli/promemoria';
import type { QuadroStruttura } from '../../src/lib/dati/principale';
import type { RigaStagione } from '../../src/lib/dati/report';
import { Big } from '../../src/lib/decimale';

// Segnalazioni con i pallini e percorsi per momento della stagione (scelte dell'utente del 06/12/2026).

const quadro = (x: Partial<QuadroStruttura> = {}): QuadroStruttura => ({
  strutturaId: 'A', stagione: null, dal: '2026-05-01', al: '2026-06-09', presenzeMancanti: [], altreMancanti: [], fatture: [],
  ddtInRitardo: [], resiInRitardo: [], noteResoDaAbbinare: [], nonAttribuite: 0, nonAttribuitoValore: new Big(0), provvisori: 0,
  importiBudget: 0, reparti: 0, giacenzeIniziali: 0, merceAnniPassati: false, spostamenti: 0, ieri: null, stagioneFinoAIeri: null, forfait: null,
  ddtAperti: [], resiAperti: [], dateSenzaDestinazione: [], dateProvvisori: [], spostamentiOggi: 0, ultimoInventario: null,
  ultimoInventarioReparto: null, ricettarioAperto: null, ...x,
});

const base = {
  q: quadro(), oggi: '2026-06-10', scrive: true, scrivePresenze: true, gestisceStruttura: true,
  respinti: 0, avvisiAllergeni: 0, daVerificare: 0, daRivedere: 0, inventarioAperto: null,
};

describe('segnalazioni', () => {
  it('niente da fare → nessuna segnalazione', () => {
    expect(calcolaSegnalazioni(base)).toEqual([]);
  });

  it('livelli: rosso solo per le cose molto importanti, poi arancio e giallo', () => {
    const s = calcolaSegnalazioni({
      ...base,
      respinti: 2, avvisiAllergeni: 1, daVerificare: 40, daRivedere: 3, inventarioAperto: 'inv1',
      q: quadro({
        presenzeMancanti: ['2026-06-08', '2026-06-09'],
        altreMancanti: [{ tipo_presenza_id: 't', nome: 'Personale', giorni: ['2026-06-09'] }],
        fatture: [{ id: 'f', struttura_id: 'A', numero: '1', data: '2026-06-01', fornitore: 'Alfa srl', stato: { daAbbinare: 0 } as never }],
        ddtInRitardo: [{ id: 'd', numero_ddt: '7', data: '2026-04-02', fornitore: 'Beta' }],
        resiInRitardo: [{ id: 'r', numero: 1, anno: 2026, data: '2026-04-03', fornitore: 'Gamma' }],
        noteResoDaAbbinare: [{ id: 'n', numero: '9', data: '2026-06-01', fornitore: 'Gamma' }],
        nonAttribuite: 4, nonAttribuitoValore: new Big('12.5'), provvisori: 1,
      }),
    });
    const livello = Object.fromEntries(s.map((x) => [x.chiave, x.livello]));
    expect(livello).toEqual({
      respinti: 'rosso', 'allergeni-piatti': 'rosso', ddt: 'rosso', resi: 'rosso',
      presenze: 'arancio', fatture: 'arancio', 'note-reso': 'arancio', 'non-attribuito': 'arancio',
      provvisori: 'giallo', inventario: 'giallo', 'allergeni-prodotti': 'giallo', rivedere: 'giallo',
    });
    // presenze: giorni distinti, anche dei tipi nuovi; il tasto apre il mese del primo giorno
    const presenze = s.find((x) => x.chiave === 'presenze')!;
    expect(presenze.n).toBe(2);
    expect(presenze.link).toBe('/presenze?mese=2026-06');
    expect(presenze.dettaglio).toContain('Personale');
    // una sola nota da abbinare: il tasto apre la nota
    expect(s.find((x) => x.chiave === 'note-reso')!.link).toBe('/fatture/n');
    expect(s.find((x) => x.chiave === 'inventario')!.link).toBe('/magazzino/inv1');
  });

  it('chi non lavora in magazzino non riceve gli avvisi del magazzino', () => {
    const s = calcolaSegnalazioni({ ...base, scrive: false, q: quadro({ fatture: [{ id: 'f' } as never], provvisori: 3 }), respinti: 1 });
    expect(s.map((x) => x.chiave)).toEqual(['respinti']);
  });

  it('pallino: somma dei numeri e colore della più importante', () => {
    const s = [
      { chiave: 'a', livello: 'giallo', n: 3, pagina: '/magazzino' },
      { chiave: 'b', livello: 'arancio', n: 2, pagina: '/presenze' },
      { chiave: 'c', livello: 'giallo', n: 1, pagina: '/magazzino' },
    ] as Segnalazione[];
    expect(riassumi(s)).toEqual({ n: 6, livello: 'arancio' });
    expect(riassumi([])).toBeNull();
    expect(diPagina(s, '/magazzino').map((x) => x.chiave)).toEqual(['a', 'c']);
    // l'area conta solo le pagine che il ruolo vede in quell'area
    expect(diArea(s, { pagine: [{ link: '/presenze' }] }).map((x) => x.chiave)).toEqual(['b']);
    expect(diArea(s, undefined)).toEqual([]);
  });
});

const stagione = { id: 's1', struttura_id: 'A', anno: 2026, apertura: '2026-04-20', chiusura: '2026-10-15' } as RigaStagione;

describe('percorsi per momento della stagione', () => {
  it('ogni giorno: presenze di ieri, fatture, uscite di oggi, destinazioni', () => {
    const p = passiGiornata({ ieriMancante: true, fatture: 0, spostamentiOggi: 2, senzaDestinazione: 1, linkSenzaDestinazione: '/x' });
    expect(p.map((x) => [x.chiave, x.fatto])).toEqual([['presenze-ieri', false], ['fatture', true], ['uscite', true], ['destinazioni', false]]);
    expect(prossimoPasso(p)?.chiave).toBe('presenze-ieri');
  });

  it('fine mese: dal 25 il mese in corso, fino al 10 il mese prima, negli altri giorni niente', () => {
    expect(meseDaChiudere('2026-06-25')).toEqual({ mese: '2026-06', dal: '2026-06-01', al: '2026-06-30' });
    expect(meseDaChiudere('2026-07-10')).toEqual({ mese: '2026-06', dal: '2026-06-01', al: '2026-06-30' });
    expect(meseDaChiudere('2026-07-11')).toBeNull();
    expect(meseDaChiudere('2026-07-24')).toBeNull();
    expect(meseDaChiudere('2027-01-05')).toEqual({ mese: '2026-12', dal: '2026-12-01', al: '2026-12-31' });
    expect(meseDaChiudere('2028-02-26')?.al).toBe('2028-02-29');
    expect(nomeMese('2026-06')).toBe('giugno 2026');
    const p = passiFineMese({
      presenze: 0, fatture: 1, ddt: 0, resi: 0, senzaDestinazione: 0, provvisori: 2,
      link: { presenze: '', ddt: '', resi: '', senzaDestinazione: '', provvisori: '' },
    });
    expect(p.filter((x) => !x.fatto).map((x) => x.chiave)).toEqual(['fatture', 'provvisori']);
  });

  it('chiusura: da 14 giorni prima a 30 dopo; inventari validi se recenti; inventari di reparto facoltativi', () => {
    expect(inChiusura(stagione, '2026-09-30')).toBe(false);
    expect(inChiusura(stagione, '2026-10-01')).toBe(true);
    expect(inChiusura(stagione, '2026-11-14')).toBe(true);
    expect(inChiusura(stagione, '2026-11-15')).toBe(false);
    expect(inChiusura(null, '2026-10-10')).toBe(false);
    const dati = {
      stagione, fatture: 0, ddt: 0, resi: 0, ultimoInventario: '2026-06-30', ultimoInventarioReparto: null,
      ricettarioAperto: true, link: { ddt: '', resi: '' },
    };
    const p = passiChiusura(dati);
    expect(p.map((x) => x.chiave)).toEqual(['fatture', 'ddt', 'resi', 'inventari-reparto', 'inventario', 'ricettario']);
    // l'inventario di giugno non è quello finale; il facoltativo non è mai il «prossimo passo»
    expect(prossimoPasso(p)?.chiave).toBe('inventario');
    const fatto = passiChiusura({ ...dati, ultimoInventario: '2026-10-14', ricettarioAperto: false });
    expect(prossimoPasso(fatto)).toBeNull();
    // senza ricettario della stagione il passo non c'è
    expect(passiChiusura({ ...dati, ricettarioAperto: null }).some((x) => x.chiave === 'ricettario')).toBe(false);
  });
});
