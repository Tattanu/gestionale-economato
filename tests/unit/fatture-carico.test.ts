// Fase 3b — logica del carico di una fattura (decisioni del 14 e 15/10/2026).
import { describe, expect, it } from 'vitest';
import { Big } from '../../src/lib/decimale';
import {
  abbina,
  chiaveRiga,
  codiceArticoloNuovo,
  dataCarico,
  fattoreDaUnita,
  pianoCarico,
  propostaTipoRiga,
  ripartisciAlCentesimo,
  type ArticoloBase,
  type RigaDecisa,
} from '../../src/lib/fatture/carico';

const ART: ArticoloBase = { id: 'a1', codice: '633028-MAR', descrizione: 'Mozzarella', um_acquisto: 'CT', um_uscita: 'KG', fattore_conversione: '6' };

describe('proposta merce / non di magazzino', () => {
  it('merce: con codice, anche a prezzo zero (omaggio)', () => {
    expect(propostaTipoRiga({ codice: 'POM-01', tipo_cessione: null, prezzo_totale: '30' })).toBe('merce');
    expect(propostaTipoRiga({ codice: 'LIM-03', tipo_cessione: null, prezzo_totale: '0' })).toBe('merce');
  });
  it('non di magazzino: senza codice, sconto/premio/abbuono/spesa accessoria, importo negativo', () => {
    expect(propostaTipoRiga({ codice: null, tipo_cessione: null, prezzo_totale: '12' })).toBe('non_magazzino');
    expect(propostaTipoRiga({ codice: '  ', tipo_cessione: null, prezzo_totale: '0' })).toBe('non_magazzino');
    for (const tc of ['SC', 'PR', 'AB', 'AC']) expect(propostaTipoRiga({ codice: 'X', tipo_cessione: tc, prezzo_totale: '1' })).toBe('non_magazzino');
    expect(propostaTipoRiga({ codice: 'X', tipo_cessione: null, prezzo_totale: '-3' })).toBe('non_magazzino');
  });
});

describe('abbinamento', () => {
  it('chiave: codice del fornitore, oppure la descrizione (senza accenti e spazi doppi) se il codice manca', () => {
    expect(chiaveRiga({ codice: ' pom-01 ', descrizione: 'x' })).toBe('C:POM-01');
    expect(chiaveRiga({ codice: null, descrizione: 'Caffè  in grani' })).toBe('D:CAFFE IN GRANI');
  });

  it('codice dell\'articolo nuovo: codice prodotto + «-» + sigla', () => {
    expect(codiceArticoloNuovo('633028', 'mar')).toBe('633028-MAR');
  });

  it('fattore dall\'unità della fattura: uscita = 1, acquisto = fattore dell\'articolo, altra unità = da chiedere', () => {
    expect(fattoreDaUnita(ART, 'kg')).toBe('1');
    expect(fattoreDaUnita(ART, 'CT')).toBe('6');
    expect(fattoreDaUnita(ART, 'PZ')).toBeNull();
    expect(fattoreDaUnita(ART, null)).toBeNull();
  });

  it('prima l\'abbinamento ricordato, poi l\'articolo codice-sigla, altrimenti da approvare', () => {
    const ricordati = new Map([['C:111', { articolo_id: 'a9', unita_fornitore: 'CT', fattore: '12' }]]);
    const perCodice = new Map([['633028-MAR', ART]]);
    expect(abbina({ codice: '111', descrizione: '', unita_misura: 'CT' }, 'MAR', ricordati, perCodice))
      .toEqual({ stato: 'abbinata', articoloId: 'a9', fattore: '12', origine: 'ricordato' });
    expect(abbina({ codice: '633028', descrizione: '', unita_misura: 'CT' }, 'MAR', ricordati, perCodice))
      .toEqual({ stato: 'abbinata', articoloId: 'a1', fattore: '6', origine: 'codice' });
    expect(abbina({ codice: '999', descrizione: '', unita_misura: 'KG' }, 'MAR', ricordati, perCodice))
      .toEqual({ stato: 'da_approvare', motivo: 'articolo nuovo' });
  });

  it('unità cambiata rispetto all\'ultima volta, o non dell\'articolo: da riconfermare', () => {
    const ricordati = new Map([['C:111', { articolo_id: 'a9', unita_fornitore: 'CT', fattore: '12' }]]);
    expect(abbina({ codice: '111', descrizione: '', unita_misura: 'KG' }, 'MAR', ricordati, new Map()).stato).toBe('da_approvare');
    const r = abbina({ codice: '633028', descrizione: '', unita_misura: 'PZ' }, 'MAR', new Map(), new Map([['633028-MAR', ART]]));
    expect(r).toEqual({ stato: 'da_approvare', motivo: 'l\'articolo 633028-MAR esiste ma l\'unità PZ non è la sua: indica la conversione' });
  });

  it('riga senza codice: si ritrova per descrizione se già abbinata, altrimenti da approvare', () => {
    const ricordati = new Map([['D:CASSETTA LEGNO', { articolo_id: 'a5', unita_fornitore: null, fattore: '1' }]]);
    expect(abbina({ codice: null, descrizione: 'cassetta  legno', unita_misura: null }, 'X', ricordati, new Map()).stato).toBe('abbinata');
    expect(abbina({ codice: null, descrizione: 'altro', unita_misura: null }, 'X', ricordati, new Map()).stato).toBe('da_approvare');
  });
});

describe('data di carico', () => {
  it('quella del DDT della riga, altrimenti quella della fattura', () => {
    expect(dataCarico({ ddt_data: '2026-10-06' }, '2026-10-10')).toBe('2026-10-06');
    expect(dataCarico({ ddt_data: null }, '2026-10-10')).toBe('2026-10-10');
  });
});

describe('importi al centesimo', () => {
  it('la somma degli importi arrotondati è uguale al totale arrotondato (metodo dei resti)', () => {
    const esatti = ['0.333', '0.333', '0.334', '63.37037034', '10.005'].map((x) => new Big(x));
    const r = ripartisciAlCentesimo(esatti);
    const somma = r.reduce((s, x) => s.plus(x), new Big(0));
    expect(somma.toFixed(2)).toBe(esatti.reduce((s, x) => s.plus(x), new Big(0)).round(2).toFixed(2));
    expect(r.map((x) => x.toFixed(2))).toEqual(['0.33', '0.33', '0.34', '63.37', '10.01']);
  });
  it('tre righe da 1/3: 0,34 + 0,33 + 0,33', () => {
    expect(ripartisciAlCentesimo([new Big('0.3333333'), new Big('0.3333333'), new Big('0.3333334')]).map((x) => x.toFixed(2))).toEqual(['0.33', '0.33', '0.34']);
  });
});

describe('piano di carico', () => {
  const riga = (p: Partial<RigaDecisa>): RigaDecisa => ({
    id: 'r', numero_linea: 1, tipo_cessione: null, codice: 'X', descrizione: 'X', quantita: '1', unita_misura: 'KG', prezzo_totale: '10',
    ddt_data: null, tipo: 'merce', articoloId: 'a1', umUscita: 'KG', fattore: '1', data: '2026-10-01', ...p,
  });

  it('un documento per data, quantità in unità di uscita, merce + non di magazzino = imponibile', () => {
    const p = pianoCarico([
      riga({ id: 'r1', quantita: '2', unita_misura: 'CT', fattore: '6', prezzo_totale: '30', data: '2026-10-01' }),
      riga({ id: 'r2', quantita: '3', prezzo_totale: '63.37037034', data: '2026-10-03' }),
      riga({ id: 'r3', quantita: '2', prezzo_totale: '0', data: '2026-10-01' }), // omaggio a costo zero
      riga({ id: 'r4', tipo: 'non_magazzino', articoloId: null, codice: null, prezzo_totale: '12' }), // trasporto
    ], '105.37');
    expect(p.errori).toEqual([]);
    expect(p.documenti).toEqual([
      { data: '2026-10-01', righe: [
        { rigaFatturaId: 'r1', articoloId: 'a1', quantita: '12', unita: 'KG', importo: '30.00' },
        { rigaFatturaId: 'r3', articoloId: 'a1', quantita: '2', unita: 'KG', importo: '0.00' },
      ] },
      { data: '2026-10-03', righe: [{ rigaFatturaId: 'r2', articoloId: 'a1', quantita: '3', unita: 'KG', importo: '63.37' }] },
    ]);
    expect([p.merce.toFixed(2), p.nonMagazzino.toFixed(2), p.differenza.toFixed(2)]).toEqual(['93.37', '12.00', '0.00']);
  });

  it('segnala righe da abbinare, quantità zero e una differenza con l\'imponibile', () => {
    const p = pianoCarico([
      riga({ id: 'r1', articoloId: null, descrizione: 'POMODORI' }),
      riga({ id: 'r2', numero_linea: 2, quantita: '0', descrizione: 'ZERO' }),
    ], '25.00');
    expect(p.errori).toEqual(['Riga 1 (POMODORI): da abbinare a un articolo.', 'Riga 2 (ZERO): quantità zero, non può entrare in magazzino.']);
    expect(p.differenza.toFixed(2)).toBe('5.00');
  });
});
