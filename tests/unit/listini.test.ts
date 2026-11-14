import { describe, expect, it } from 'vitest';
import { Big } from '../../src/lib/decimale';
import { applicaMappaturaListino, confrontaConAttuali, indovinaMappaturaListino, interpretaPrezzo } from '../../src/lib/listini/importa';
import {
  confronta, percentuale, prezzoDiListino, prezzoEffettivo, ultimoPrezzoPagato,
  type ListinoValido, type PrezzoListino, type PrezzoPagato,
} from '../../src/lib/listini/riferimento';

const nazionale: ListinoValido = { id: 'N', nome: 'Mare Alimentari 2026', anno: 2026, nStrutture: null };
const locale: ListinoValido = { id: 'L', nome: 'Mare Alimentari Isole 2026', anno: 2026, nStrutture: 2 };
const p = (listino_id: string, codice: string, prezzo: string, valido_dal: string, unita: string | null = 'KG'): PrezzoListino =>
  ({ listino_id, codice, descrizione: null, unita, prezzo, valido_dal });

describe('prezzo di listino valido alla data della fattura', () => {
  const prezzi = [p('N', '633028', '4.0000', '2026-01-01'), p('N', '633028', '4.2000', '2026-07-01'), p('L', '700', '1.0000', '2026-01-01'), p('N', '700', '1.5000', '2026-01-01')];

  it('vale la versione più recente non oltre la data', () => {
    expect(prezzoDiListino('633028', '2026-06-30', [nazionale], prezzi)?.prezzo.toString()).toBe('4');
    expect(prezzoDiListino(' 633028 ', '2026-07-01', [nazionale], prezzi)?.prezzo.toString()).toBe('4.2');
    expect(prezzoDiListino('633028', '2025-12-31', [nazionale], prezzi)).toBeNull();
  });

  it('il listino più specifico prevale, articolo per articolo', () => {
    expect(prezzoDiListino('700', '2026-08-01', [nazionale, locale], prezzi)?.listinoId).toBe('L');
    expect(prezzoDiListino('633028', '2026-08-01', [nazionale, locale], prezzi)?.listinoId).toBe('N');
  });

  it('il listino vale per il suo anno', () => {
    expect(prezzoDiListino('633028', '2027-02-01', [nazionale], prezzi)).toBeNull();
  });
});

describe('confronto con la fattura (T8)', () => {
  const riga = { quantita: '10', prezzo_unitario: '4.30', prezzo_totale: '43.00', unita_misura: 'KG' };
  const rif = prezzoDiListino('633028', '2026-03-01', [nazionale], [p('N', '633028', '4.00', '2026-01-01')]);

  it('listino 4,00 €, fattura 4,30 €, soglia ±2% → +7,5% fuori soglia', () => {
    const c = confronta(riga, rif, '2.00');
    expect(c.stato).toBe('confrontato');
    if (c.stato !== 'confrontato') return;
    expect(c.scostamento.toString()).toBe('7.5');
    expect(c.fuoriSoglia).toBe(true);
    expect(percentuale(c.scostamento)).toBe('+7,5%');
  });

  it('dentro la soglia non è anomalia; il prezzo effettivo conta gli sconti', () => {
    const c = confronta({ ...riga, prezzo_unitario: '4.50', prezzo_totale: '40.40' }, rif, '2.00');
    expect(c.stato === 'confrontato' && c.fuoriSoglia).toBe(false);
    expect(prezzoEffettivo({ quantita: '3', prezzo_unitario: '1', prezzo_totale: '1' }).round(4).toString()).toBe('0.3333');
  });

  it('unità diversa: non si confronta; senza riferimento: niente', () => {
    expect(confronta({ ...riga, unita_misura: 'CT' }, rif, '2').stato).toBe('unita_diversa');
    expect(confronta({ ...riga, unita_misura: 'kg.' }, rif, '2').stato).toBe('confrontato');
    expect(confronta(riga, null, '2').stato).toBe('senza_riferimento');
  });

  it('senza listino: ultimo prezzo pagato a quel fornitore, in un\'altra fattura non successiva', () => {
    const pagati: PrezzoPagato[] = [
      { fattura_id: 'f1', numero: '10', data: '2026-02-01', creato_il: '2026-02-02', codice: '633028', unita_misura: 'KG', quantita: '2', prezzo_unitario: '4', prezzo_totale: '8' },
      { fattura_id: 'f2', numero: '20', data: '2026-03-01', creato_il: '2026-03-02', codice: '633028', unita_misura: 'KG', quantita: '1', prezzo_unitario: '4.1', prezzo_totale: '4.1' },
      { fattura_id: 'f9', numero: '90', data: '2026-09-01', creato_il: '2026-09-02', codice: '633028', unita_misura: 'KG', quantita: '1', prezzo_unitario: '9', prezzo_totale: '9' },
    ];
    const r = ultimoPrezzoPagato('633028', '2026-04-01', 'f3', pagati);
    expect(r?.prezzo.toString()).toBe('4.1');
    expect(r?.fonte).toBe('fattura n. 20');
    expect(ultimoPrezzoPagato('633028', '2026-03-01', 'f2', pagati)?.fonte).toBe('fattura n. 10');
  });

  it('percentuali in italiano', () => {
    expect(percentuale(new Big('-3.25'))).toBe('−3,25%');
    expect(percentuale(new Big('0'))).toBe('0%');
  });
});

describe('import del listino da file', () => {
  it('riconosce le colonne del file di un grossista', () => {
    expect(indovinaMappaturaListino(['CODICE', 'DESCRIZIONE', 'U.M.', 'ORDINE', 'PREZZO'])).toEqual({ codice: 0, descrizione: 1, unita: 2, prezzo: 4 });
    expect(indovinaMappaturaListino(['Descrizione articolo', 'Unità', 'Cod. articolo', 'Prezzo €'])).toEqual({ codice: 2, descrizione: 0, unita: 1, prezzo: 3 });
  });

  it('prezzi da Excel (punto) e da CSV italiano (virgola)', () => {
    expect(interpretaPrezzo('2.29')?.toString()).toBe('2.29');
    expect(interpretaPrezzo('1.234,56')?.toString()).toBe('1234.56');
    expect(interpretaPrezzo('€ 0,95')?.toString()).toBe('0.95');
    expect(interpretaPrezzo('-1')).toBeNull();
    expect(interpretaPrezzo('n.d.')).toBeNull();
  });

  it('righe valide, righe vuote saltate, doppioni e prezzi illeggibili scartati', () => {
    const m = { codice: 0, descrizione: 1, unita: 2, prezzo: 3 };
    const { validi, errori } = applicaMappaturaListino(
      [['641802', 'ACETO', 'n.', '2.29'], ['', '', '', ''], ['641802', 'ACETO bis', 'N.', '2.30'], ['45768', 'X', 'N.', 'su richiesta']],
      m,
    );
    expect(validi).toEqual([{ codice: '641802', descrizione: 'ACETO', unita: 'N.', prezzo: '2.2900' }]);
    expect(errori.map((e) => e.riga)).toEqual([4, 5]);
  });

  it('aggiornamento parziale: solo nuovi e cambiati', () => {
    const attuali = new Map([['A', { prezzo: '2.0000', unita: 'KG', descrizione: 'a' }], ['B', { prezzo: '1.0000', unita: 'KG', descrizione: 'b' }]]);
    const esito = confrontaConAttuali(
      [{ codice: 'A', descrizione: 'a', unita: 'KG', prezzo: '2.2000' }, { codice: 'B', descrizione: 'b', unita: 'kg', prezzo: '1.0000' }, { codice: 'C', descrizione: 'c', unita: null, prezzo: '3.0000' }],
      attuali,
    );
    expect(esito.cambiati.map((c) => [c.codice, c.variazione.toString()])).toEqual([['A', '10']]);
    expect(esito.uguali.map((c) => c.codice)).toEqual(['B']);
    expect(esito.nuovi.map((c) => c.codice)).toEqual(['C']);
  });
});
