import { describe, expect, it } from 'vitest';
import { passiAvvioStagione, presenzeMancanti, prossimoPasso, stagioneAttuale, statoFattura } from '../../src/lib/calcoli/promemoria';
import type { RigaStagione } from '../../src/lib/dati/report';

const stagione = { id: 's1', struttura_id: 'A', anno: 2026, apertura: '2026-10-10', chiusura: '2026-10-20' } as RigaStagione;

describe('promemoria della pagina principale', () => {
  it('stagione attuale: quella in corso, altrimenti l\'ultima iniziata quest\'anno', () => {
    expect(stagioneAttuale([stagione], 'A', '2026-10-16')?.id).toBe('s1');
    expect(stagioneAttuale([stagione], 'A', '2026-11-30')?.id).toBe('s1');
    expect(stagioneAttuale([stagione], 'A', '2026-09-01')).toBeNull();
    expect(stagioneAttuale([stagione], 'B', '2026-10-16')).toBeNull();
  });

  it('presenze mancanti: dall\'apertura a ieri, senza oggi', () => {
    expect(presenzeMancanti(stagione, ['2026-10-10', '2026-10-12', '2026-10-15'], '2026-10-16')).toEqual([
      '2026-10-11', '2026-10-13', '2026-10-14',
    ]);
    expect(presenzeMancanti(stagione, [], '2026-10-10')).toEqual([]); // primo giorno: ancora niente da chiedere
    expect(presenzeMancanti(null, [], '2026-10-16')).toEqual([]);
  });

  it('presenze mancanti a stagione chiusa: fino alla chiusura', () => {
    const tutte = ['10', '11', '12', '13', '14', '15', '16', '17', '18', '19'].map((g) => `2026-10-${g}`);
    expect(presenzeMancanti(stagione, tutte, '2026-12-01')).toEqual(['2026-10-20']);
  });

  it('fattura da caricare: conta le righe di merce non ancora abbinate', () => {
    const art = { id: 'a1', codice: '633028-MAR', descrizione: 'Pasta', um_acquisto: 'CT', um_uscita: 'KG', fattore_conversione: '10' };
    const righe = [
      { codice: '633028', descrizione: 'Pasta', unita_misura: 'CT', tipo_cessione: null, prezzo_totale: '20.00' }, // abbinata dal codice-sigla
      { codice: '999', descrizione: 'Nuovo', unita_misura: 'PZ', tipo_cessione: null, prezzo_totale: '5.00' }, // da abbinare
      { codice: null, descrizione: 'Trasporto', unita_misura: null, tipo_cessione: null, prezzo_totale: '8.00' }, // non di magazzino
    ];
    expect(statoFattura(righe, 'MAR', new Map(), new Map([[art.codice, art]]))).toEqual({ merce: 2, daAbbinare: 1 });
  });

  const nuova = { merceAnniPassati: false, inventarioAnno: false };
  it('avvio stagione: i passi si spuntano dai dati e si riparte dal primo mancante', () => {
    const passi = passiAvvioStagione({ stagione, importiBudget: 7, reparti: 3, giacenzeIniziali: 0, presenzeMancanti: 2, spostamenti: 0, ...nuova });
    expect(passi.map((p) => p.fatto)).toEqual([true, true, false, false, false]);
    expect(prossimoPasso(passi)?.chiave).toBe('giacenza');
    const senza = passiAvvioStagione({ stagione: null, importiBudget: 0, reparti: 0, giacenzeIniziali: 0, presenzeMancanti: 0, spostamenti: 0, ...nuova });
    expect(senza[0].dettaglio).toContain('amministratore');
    expect(senza[3].fatto).toBe(false);
    const tutto = passiAvvioStagione({ stagione, importiBudget: 7, reparti: 3, giacenzeIniziali: 1, presenzeMancanti: 0, spostamenti: 5, ...nuova });
    expect(prossimoPasso(tutto)).toBeNull();
  });

  it('seconda stagione: al posto della giacenza iniziale si propone l\'inventario di apertura, facoltativo', () => {
    const dati = { stagione, importiBudget: 7, reparti: 3, giacenzeIniziali: 0, presenzeMancanti: 0, spostamenti: 5, merceAnniPassati: true };
    const p = passiAvvioStagione({ ...dati, inventarioAnno: false });
    expect(p[2]).toMatchObject({ titolo: 'Inventario di apertura', fatto: false, facoltativo: true, link: '/magazzino/nuovo/inventario' });
    expect(prossimoPasso(p)).toBeNull();
    expect(passiAvvioStagione({ ...dati, inventarioAnno: true })[2].fatto).toBe(true);
  });
});
