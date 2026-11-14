import { describe, expect, it } from 'vitest';
import { giacenzePerRiga } from '../../src/lib/calcoli/giacenzaDocumento';
import { Big } from '../../src/lib/decimale';
import { perPdf } from '../../src/lib/esporta';
import { descriviFiltri, filtra, ordina, testoCella, tipoFiltro, type Colonna } from '../../src/lib/tabella';

interface R {
  id: string;
  nome: string;
  importo: string | null; // dal database: punto decimale
  data: string;
  reparto: string | null;
}

const righe: R[] = [
  { id: '1', nome: 'Pasta penne', importo: '1200.50', data: '2026-10-02', reparto: 'Cucina' },
  { id: '2', nome: 'Caffè in grani', importo: '99.9', data: '2026-10-10', reparto: 'Bar' },
  { id: '3', nome: 'Acqua 1,5 l', importo: null, data: '2026-09-30', reparto: null },
  { id: '4', nome: 'pasta fusilli', importo: '-5', data: '2026-10-05', reparto: 'Cucina' },
];

const colonne: Colonna<R>[] = [
  { chiave: 'nome', titolo: 'Nome', valore: (r) => r.nome, filtro: 'testo' },
  { chiave: 'importo', titolo: 'Importo', tipo: 'euro', valore: (r) => r.importo },
  { chiave: 'data', titolo: 'Data', tipo: 'data', valore: (r) => r.data },
  { chiave: 'reparto', titolo: 'Reparto', valore: (r) => r.reparto },
];
const col = (k: string) => colonne.find((c) => c.chiave === k)!;
const ids = (xs: R[]) => xs.map((r) => r.id).join(',');

describe('tabelle: formato, filtri, ordinamento', () => {
  it('formatta le celle all\'italiana', () => {
    expect(testoCella(col('importo'), righe[0])).toBe('1.200,50 €');
    expect(testoCella(col('importo'), righe[3])).toBe('−5,00 €');
    expect(testoCella(col('importo'), righe[2])).toBe('');
    expect(testoCella(col('data'), righe[0])).toBe('02/10/2026');
  });

  it('ordina i numeri come numeri (non come testo), i vuoti sempre in fondo', () => {
    expect(ids(ordina(righe, colonne, { chiave: 'importo', verso: 'asc' }))).toBe('4,2,1,3');
    expect(ids(ordina(righe, colonne, { chiave: 'importo', verso: 'desc' }))).toBe('1,2,4,3');
  });

  it('ordina testi senza badare a maiuscole e date in ordine di calendario', () => {
    expect(ids(ordina(righe, colonne, { chiave: 'nome', verso: 'asc' }))).toBe('3,2,4,1');
    expect(ids(ordina(righe, colonne, { chiave: 'data', verso: 'asc' }))).toBe('3,1,4,2');
    expect(ids(ordina(righe, colonne, null))).toBe('1,2,3,4');
  });

  it('filtra per testo, elenco, intervallo di importi (formato italiano) e di date', () => {
    expect(ids(filtra(righe, colonne, { nome: { tipo: 'testo', testo: 'PASTA' } }))).toBe('1,4');
    expect(ids(filtra(righe, colonne, { nome: { tipo: 'testo', testo: 'caffe' } }))).toBe('2'); // senza accento
    expect(ids(filtra(righe, colonne, { reparto: { tipo: 'elenco', valori: ['Cucina', ''] } }))).toBe('1,3,4');
    expect(ids(filtra(righe, colonne, { importo: { tipo: 'intervallo', da: '99,90', a: '1.200,5' } }))).toBe('1,2');
    expect(ids(filtra(righe, colonne, { data: { tipo: 'intervallo', da: '2026-10-01', a: '2026-10-05' } }))).toBe('1,4');
  });

  it('la ricerca libera cerca tutte le parole in tutte le colonne', () => {
    expect(ids(filtra(righe, colonne, {}, 'cucina pasta'))).toBe('1,4');
    expect(ids(filtra(righe, colonne, {}, '1.200,50'))).toBe('1');
  });

  it('sceglie il filtro adatto e descrive filtri e ordinamento per le esportazioni', () => {
    expect(tipoFiltro(col('reparto'), righe)).toBe('elenco');
    expect(tipoFiltro(col('importo'), righe)).toBe('intervallo');
    const d = descriviFiltri(colonne, { reparto: { tipo: 'elenco', valori: ['Bar'] }, data: { tipo: 'intervallo', da: '2026-10-01', a: '' } }, 'caffè', { chiave: 'importo', verso: 'desc' });
    expect(d).toEqual(['Filtri: ricerca «caffè»; Data da 01/10/2026; Reparto: Bar', 'Ordinato per Importo (decrescente)']);
  });

  it('nel PDF sostituisce i caratteri che i font standard non hanno', () => {
    expect(perPdf('−5,00 € · «ok» → fine…')).toBe('-5,00 € · «ok» -> fine...');
  });
});

describe('giacenza sulle righe dei documenti', () => {
  const server = new Map([['A', new Big('8')], ['B', new Big('0')]]);
  const riga = (id: string, articolo: string, q: string | null, extra = {}) => ({
    id, articolo_id: articolo, quantitaUscita: q === null ? null : new Big(q), annullata: false, ...extra,
  });

  it('documento nuovo: dopo = attuale − quantità; oltre la giacenza va in negativo', () => {
    const g = giacenzePerRiga([riga('1', 'A', '12'), riga('2', 'B', '1')], server, false, false);
    expect(g.get('1')!.attuale.toString()).toBe('8');
    expect(g.get('1')!.dopo.toString()).toBe('-4');
    expect(g.get('2')!.dopo.toString()).toBe('-1');
  });

  it('più righe dello stesso articolo si sommano; le righe annullate non contano', () => {
    const g = giacenzePerRiga([riga('1', 'A', '3'), riga('2', 'A', '2', { annullata: true }), riga('3', 'A', '4')], server, false, false);
    expect(g.get('1')!.dopo.toString()).toBe('5');
    expect(g.get('3')!.dopo.toString()).toBe('1');
  });

  it('documento già contato dal server: la giacenza "senza documento" restituisce le quantità salvate', () => {
    // il server ha già tolto 3: giacenza 8 → senza il documento era 11
    const g = giacenzePerRiga([riga('1', 'A', '5', { qSalvata: '3' })], server, false, true);
    expect(g.get('1')!.attuale.toString()).toBe('11');
    expect(g.get('1')!.dopo.toString()).toBe('6');
  });

  it('carichi: la merce entra', () => {
    const g = giacenzePerRiga([riga('1', 'B', '2.5'), riga('2', 'C', null)], server, true, false);
    expect(g.get('1')!.dopo.toString()).toBe('2.5');
    expect(g.get('2')!.dopo.toString()).toBe('0');
  });
});
