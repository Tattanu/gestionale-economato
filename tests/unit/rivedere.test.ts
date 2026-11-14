import { describe, expect, it } from 'vitest';
import { descriviVoce, sommaImporti, type RigaRivedere } from '../../src/lib/calcoli/rivedere';

const riga = (r: Partial<RigaRivedere>): RigaRivedere => ({
  chiave: 'x', struttura_id: 'A', tipo: '', id: 'id1', quando: '2026-10-19T08:00:00Z', autore: 'Magazziniere Alfa',
  a: null, b: null, c: null, d: null, e: null, f: null, ...r,
});

describe('«da rivedere»: presenze dei tipi nuovi (19/10/2026)', () => {
  it('giorno, tipo e numero; apre il mese con il giorno evidenziato', () => {
    const v = descriviVoce({
      chiave: 'pra:x', struttura_id: 'A', tipo: 'presenze_altre', id: 'x', quando: '2026-07-16T10:00:00Z', autore: 'Mario',
      a: '2026-07-15', b: 'Infant', c: '12', d: null, e: null, f: 'corrette',
    });
    expect(v.cosa).toBe('Presenze Infant corrette');
    expect(v.descrizione).toBe('mer 15/07/2026: Infant 12');
    expect(v.link).toBe('/presenze?mese=2026-07&evidenzia=2026-07-15');
  });
});

describe('«da rivedere»: nota di credito (Fase 3e)', () => {
  it('fornitore, numero, abbuono e fatture', () => {
    const v = descriviVoce(riga({ tipo: 'nota_credito', id: 'n1', a: 'Mare Alimentari S.p.A.', b: '26/NC00417', c: '2026-10-09', d: '8.70', e: '26/045227' }));
    expect(v.cosa).toBe('Nota di credito applicata');
    expect(v.descrizione).toBe('Mare Alimentari S.p.A. n. 26/NC00417 del 09/10/2026 · abbuono 8,70 € sulle fatture 26/045227');
    expect(v.link).toBe('/fatture/n1');
  });
});

describe('«da rivedere»: DDT e fattura (Fase 3d)', () => {
  it('quantità diversa: DDT e fattura, vale la fattura; apre la fattura sulla riga', () => {
    const v = descriviVoce(riga({ chiave: 'qta:rf1', tipo: 'quantita_ddt', id: 'f1', a: 'PANE01 Pane comune', b: '38.000', c: '40.00', d: 'KG', e: 'KG', f: 'Panificio Rossi n. 12' }));
    expect(v.cosa).toBe('Quantità diversa tra DDT e fattura');
    expect(v.descrizione).toBe('PANE01 Pane comune: DDT 38 KG, fattura 40 KG (vale la fattura) · Panificio Rossi n. 12');
    expect(v.link).toBe('/fatture/f1?evidenzia=rf1');
  });
  it('merce del DDT non in fattura: resta provvisoria, apre il DDT', () => {
    const v = descriviVoce(riga({ tipo: 'ddt_non_fatturato', id: 'd1', a: 'GRI01 Grissini', b: '2.000', c: 'KG', d: '45', e: '2026-10-03', f: 'Panificio Rossi n. 12' }));
    expect(v.descrizione).toBe('GRI01 Grissini: 2 KG del DDT n. 45 del 03/10/2026, non riportata nella fattura Panificio Rossi n. 12 (valore provvisorio)');
    expect(v.link).toBe('/magazzino/d1');
  });
});

describe('elenco «da rivedere»: cosa è cambiato, a parole', () => {
  it('presenze: giorno e numeri per pasto, collegamento al giorno evidenziato', () => {
    const v = descriviVoce(riga({ tipo: 'presenze', a: '2026-10-15', b: '120', c: '40', d: '95', e: '0', f: 'nuove' }));
    expect(v.cosa).toBe('Presenze inserite');
    expect(v.descrizione).toBe('gio 15/10/2026: colazione 120 · pranzo 40 · cena 95 · AI 0');
    expect(v.link).toBe('/presenze?mese=2026-10&evidenzia=2026-10-15');
    expect(descriviVoce(riga({ tipo: 'presenze', a: '2026-10-15', f: 'corrette' })).cosa).toBe('Presenze corrette');
    expect(descriviVoce(riga({ tipo: 'presenze', a: '2026-10-15', f: 'tolte' })).descrizione).toBe('gio 15/10/2026');
  });

  it('giacenza iniziale: numero, data, articoli e valore al centesimo', () => {
    const v = descriviVoce(riga({ tipo: 'giacenza_iniziale', a: '3', b: '2026', c: '2026-05-01', d: '2', e: '10.10;0.20' }));
    expect(v.descrizione).toBe('n. 2026/0003 del 01/05/2026 · 2 articoli · valore 10,30 €');
    expect(v.link).toBe('/magazzino/id1');
    expect(descriviVoce(riga({ tipo: 'giacenza_iniziale', c: '2026-05-01', d: '1' })).descrizione).toMatch(/^numero provvisorio .* 1 articolo · valore 0,00 €$/);
  });

  it('fattura, articolo, categoria, unità', () => {
    expect(descriviVoce(riga({ tipo: 'fattura', a: 'Mare Alimentari S.p.A.', b: '123', c: '2026-10-10', d: '1234.5', e: '2026-10-11,2026-10-09' })).descrizione)
      .toBe('Mare Alimentari S.p.A. n. 123 del 10/10/2026 · imponibile 1.234,50 € · arrivo merce 09/10/2026, 11/10/2026');
    const art = descriviVoce(riga({ tipo: 'articolo', a: '633028-MAR', b: 'Latte UHT', c: 'Latticini', d: 'CT', e: 'PZ', f: '12.000' }));
    expect(art.descrizione).toBe('633028-MAR · Latte UHT · Latticini · CT da 12 PZ');
    expect(art.link).toBe('/articoli?evidenzia=id1');
    expect(descriviVoce(riga({ tipo: 'categoria', a: 'Surgelati' })).link).toBe('/categorie?evidenzia=id1');
    expect(descriviVoce(riga({ tipo: 'unita', a: 'BRC' })).link).toBeNull();
  });

  it('listini: prezzo fuori listino caricato e articolo aggiunto al listino dal magazziniere', () => {
    const a = descriviVoce(riga({ chiave: 'ano:r1', tipo: 'anomalia', id: 'f1', a: '633028 LATTE', b: '43.00', c: '10', d: '4.00000000', e: '7.50', f: 'Mare Alimentari n. 12 — nota: aumento' }));
    expect(a.descrizione).toBe('633028 LATTE: pagato 4,30 € invece di 4,00 € (+7,5%) · Mare Alimentari n. 12 — nota: aumento');
    expect(a.link).toBe('/fatture/f1?evidenzia=r1');
    const p = descriviVoce(riga({ tipo: 'prezzo_fattura', id: 'l1', a: '700 A', b: 'Pane', c: '1.2345', d: 'KG', e: 'Mare Alimentari 2026' }));
    expect(p.descrizione).toBe('700 A · Pane · 1,2345 € / KG · Mare Alimentari 2026');
    expect(p.link).toBe('/listini/l1?evidenzia=700%20A');
  });

  it('somma degli importi senza errori di virgola mobile', () => {
    expect(sommaImporti('0.1;0.2').toString()).toBe('0.3');
    expect(sommaImporti(null).toString()).toBe('0');
  });
});

// Fase 3f (27/10/2026): resi, distruzioni e note di merce resa fatti dal magazziniere
describe('da rivedere: reso, distruzione, nota per merce resa', () => {
  it('reso e distruzione con numero, fornitore o motivo, articoli e costo', () => {
    const r = descriviVoce(riga({ tipo: 'reso_fornitore', id: 'd1', a: '3', b: '2026', c: '2026-10-20', d: '2', e: 'Mare Alimentari S.p.A.', f: '24.00;6.50' }));
    expect(r).toMatchObject({ cosa: 'Reso al fornitore', link: '/magazzino/d1' });
    expect(r.descrizione).toBe('n. 2026/0003 del 20/10/2026 · a Mare Alimentari S.p.A. · 2 articoli · costo 30,50 €');
    const d = descriviVoce(riga({ tipo: 'distruzione', id: 'd2', a: null, b: null, c: '2026-10-21', d: '1', e: 'Scaduto', f: '5.00' }));
    expect(d.descrizione).toBe('numero provvisorio del 21/10/2026 · motivo: Scaduto · 1 articolo · costo 5,00 €');
  });

  it('nota di credito per merce resa: abbinata al reso, con il valore riconosciuto', () => {
    const v = descriviVoce(riga({ tipo: 'nota_credito', id: 'n2', a: 'Mare Alimentari S.p.A.', b: '26/NC00512', c: '2026-10-22', d: '-100.00', f: 'merce_resa' }));
    expect(v.cosa).toBe('Nota di credito abbinata al reso');
    expect(v.descrizione).toBe('Mare Alimentari S.p.A. n. 26/NC00512 del 22/10/2026 · valore riconosciuto 100,00 €');
  });
});
