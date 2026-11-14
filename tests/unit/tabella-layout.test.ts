import { describe, expect, it } from 'vitest';
import {
  colonneVisibili, disponiColonne, leggiLayout, limitaLarghezza, mostraColonna, ordina, spostaColonna, type Colonna,
} from '../../src/lib/tabella';

interface D { id: string; data: string; creato: string; numero: string }

const docs: D[] = [
  { id: 'a', data: '2026-10-16', creato: '2026-10-16T08:10:00Z', numero: '1' },
  { id: 'b', data: '2026-10-15', creato: '2026-10-16T09:00:00Z', numero: '2' },
  { id: 'c', data: '2026-10-16', creato: '2026-10-16T11:45:30Z', numero: '3' },
  { id: 'd', data: '2026-10-16', creato: '2026-10-16T09:30:00Z', numero: '4' },
];

const colonne: Colonna<D>[] = [
  { chiave: 'numero', titolo: 'Numero', valore: (r) => r.numero },
  { chiave: 'data', titolo: 'Data', tipo: 'data', valore: (r) => r.data, spareggio: (r) => r.creato },
  { chiave: 'creato', titolo: 'Creato il', tipo: 'dataOra', valore: (r) => r.creato, nascosta: true },
];
const chiavi = (cs: Colonna<D>[]) => cs.map((c) => c.chiave).join(',');

describe('ordinamento per data con l\'ora di creazione', () => {
  it('a parità di giorno va sopra l\'ultimo creato (decrescente)', () => {
    expect(ordina(docs, colonne, { chiave: 'data', verso: 'desc' }).map((d) => d.id).join(',')).toBe('c,d,a,b');
  });
  it('crescente: prima il giorno più vecchio, poi in ordine di creazione', () => {
    expect(ordina(docs, colonne, { chiave: 'data', verso: 'asc' }).map((d) => d.id).join(',')).toBe('b,a,d,c');
  });
});

describe('disposizione personale delle colonne', () => {
  it('senza layout: ordine standard e colonne nascoste di partenza fuori', () => {
    expect(chiavi(colonneVisibili(colonne, null))).toBe('numero,data');
  });

  it('ordine e visibilità dal layout; le colonne nuove vanno in fondo; chiavi sconosciute ignorate', () => {
    const layout = { colonne: [{ chiave: 'creato', visibile: true }, { chiave: 'vecchia', visibile: true }, { chiave: 'numero', visibile: false }] };
    expect(chiavi(colonneVisibili(colonne, layout))).toBe('creato,data');
    expect(disponiColonne(colonne, layout).map((x) => x.colonna.chiave).join(',')).toBe('creato,numero,data');
  });

  it('sposta a sinistra e a destra, senza uscire dai bordi', () => {
    let l = spostaColonna(colonne, null, 'data', -1);
    expect(disponiColonne(colonne, l).map((x) => x.colonna.chiave).join(',')).toBe('data,numero,creato');
    l = spostaColonna(colonne, l, 'data', -1);
    expect(disponiColonne(colonne, l).map((x) => x.colonna.chiave).join(',')).toBe('data,numero,creato');
  });

  it('mostra e nasconde, ma l\'ultima colonna visibile resta', () => {
    let l = mostraColonna(colonne, null, 'creato', true);
    expect(chiavi(colonneVisibili(colonne, l))).toBe('numero,data,creato');
    l = mostraColonna(colonne, l, 'numero', false);
    l = mostraColonna(colonne, l, 'data', false);
    l = mostraColonna(colonne, l, 'creato', false);
    expect(chiavi(colonneVisibili(colonne, l))).toBe('creato');
  });

  it('se un layout salvato nasconde tutto, la prima colonna torna visibile', () => {
    const l = { colonne: colonne.map((c) => ({ chiave: c.chiave, visibile: false })) };
    expect(chiavi(colonneVisibili(colonne, l))).toBe('numero');
  });

  it('larghezze entro i limiti e layout rovinato ignorato', () => {
    expect(limitaLarghezza(10)).toBe(50);
    expect(limitaLarghezza(123.6)).toBe(124);
    expect(limitaLarghezza(5000)).toBe(800);
    expect(leggiLayout('{non json')).toBeNull();
    expect(leggiLayout(null)).toBeNull();
    expect(leggiLayout('{"ordine":{"chiave":"data","verso":"desc"}}')?.ordine?.verso).toBe('desc');
  });
});
