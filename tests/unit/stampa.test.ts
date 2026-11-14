// Stampa del documento in PDF (decisioni del 15/10/2026): testata con i dati societari della struttura,
// corpo, totali, riepiloghi, note, firme secondo il documento, A4 verticale con «pag. N di M» e testata ripetuta.
import { describe, expect, it } from 'vitest';
import { bloccoSocieta, modelloFattura, modelloMagazzino, type DatiStruttura, type DocMagazzino, type RigaMagazzino } from '../../src/lib/stampa/modello';
import { creaPdf } from '../../src/lib/stampa/pdf';

const ALFA: DatiStruttura = {
  codice: 'ALFA', nome: 'Villaggio Alfa', societa_ragione_sociale: 'Villaggi di Prova S.r.l.', societa_sede: 'Via Roma 1, 07026 Olbia (SS)',
  societa_partita_iva: '01234567890', societa_codice_fiscale: '01234567890', telefono: '0789 123456', email: 'eco@esempio.it',
  pec: 'villaggi@pec.it', codice_sdi: 'ABC1234', indirizzo: 'Località Sa Prova, Palau (SS)',
};
const VUOTA: DatiStruttura = { ...ALFA, societa_ragione_sociale: null, societa_sede: null, societa_partita_iva: null, societa_codice_fiscale: null, telefono: null, email: null, pec: null, codice_sdi: null, indirizzo: null };

const doc = (p: Partial<DocMagazzino> = {}): DocMagazzino => ({
  tipo: 'spostamento', numero: 261, anno: 2026, data: '2026-10-14', reparto: 'Cucina', consegnato_da: 'Economo Alfa',
  ricevuto_da: 'Mario Rossi', note: null, annullato: false, motivo_annullo: null, ...p,
});
const riga = (p: Partial<RigaMagazzino> = {}): RigaMagazzino => ({
  codice: 'PAS001', descrizione: 'Spaghetti 5 kg', quantita: '2', unita: 'KG', quantita_uscita: '2', um_uscita: 'KG',
  destinazione: 'pranzo', valore: '10.50', provvisorio: false, scadenza: null, lotto: null, annullata: false, ...p,
});

describe('testata con i dati societari della struttura', () => {
  it('tutti i dati disponibili, su righe brevi; C.F. omesso se uguale alla P.IVA', () => {
    expect(bloccoSocieta(ALFA, 'Emittente').righe).toEqual([
      'Villaggi di Prova S.r.l.',
      'Sede legale: Via Roma 1, 07026 Olbia (SS)',
      'P.IVA 01234567890',
      'Tel. 0789 123456 · Email eco@esempio.it',
      'PEC villaggi@pec.it · Codice SDI ABC1234',
      'Struttura: Villaggio Alfa (ALFA) · Località Sa Prova, Palau (SS)',
    ]);
  });
  it('senza dati compilati: il nome della struttura con l\'avviso', () => {
    expect(bloccoSocieta(VUOTA, 'Emittente').righe).toEqual(['Villaggio Alfa (dati societari non compilati)', 'Struttura: Villaggio Alfa (ALFA)']);
  });
});

describe('documento di spostamento', () => {
  const righe = [
    riga(),
    riga({ codice: 'ACE01', descrizione: 'Aceto balsamico', quantita: '1', unita: 'CT', quantita_uscita: '6', um_uscita: 'LT', destinazione: 'cena', valore: '12.00', provvisorio: true }),
    riga({ codice: 'X', descrizione: 'Riga tolta', annullata: true }),
    riga({ codice: 'SAL', descrizione: 'Sale', destinazione: null, valore: null }),
  ];

  it('con valori: colonne, quantità convertita, valori provvisori segnati, totale parziale, riepilogo per destinazione', () => {
    const m = modelloMagazzino(doc(), righe, ALFA, { conValori: true });
    expect(m.titolo).toBe('Documento di spostamento');
    expect(m.estremi).toBe('n. 2026/0261 del 14/10/2026');
    expect(m.corpo.colonne.map((c) => c.titolo)).toEqual(['N.', 'Codice', 'Descrizione', 'Quantità', 'U.M.', 'Destinazione', 'Valore']);
    expect(m.corpo.righe).toEqual([
      ['1', 'PAS001', 'Spaghetti 5 kg', '2', 'KG', 'Pranzo', '10,50 €'],
      ['2', 'ACE01', 'Aceto balsamico', '1 (= 6 LT)', 'CT', 'Cena', '12,00 € *'],
      ['3', 'SAL', 'Sale', '2', 'KG', 'non attribuita', 'da calcolare'],
    ]);
    expect(m.totali).toEqual([{ etichetta: 'Totale (parziale)', valore: '22,50 €', forte: true }]);
    expect(m.riepiloghi[0].righe).toEqual([['Cena', '12,00 €'], ['Pranzo', '10,50 €']]);
    expect(m.campi).toContainEqual({ etichetta: 'Righe', valore: '3 (più 1 annullate, non stampate)' });
    expect(m.note.join(' ')).toMatch(/1 valore provvisorio/);
    expect(m.note.join(' ')).toMatch(/1 riga non ancora valorizzata/);
    expect(m.firme).toEqual(['Consegna: Economo Alfa', 'Riceve: Mario Rossi']);
    expect(m.nomeFile).toBe('Spostamento n. 2026-0261 del 14-10-2026.pdf');
  });

  it('budget creato dall\'amministratore (es. Biberoneria): si stampa il suo nome, non il codice', () => {
    const m = modelloMagazzino(doc(), [riga({ destinazione: 'biberoneria' })], ALFA, { conValori: true, nomiDestinazioni: { biberoneria: 'Biberoneria' } });
    expect(m.corpo.righe[0]).toContain('Biberoneria');
    expect(m.riepiloghi[0].righe).toEqual([['Biberoneria', '10,50 €']]);
  });

  it('carico da DDT: numero e fornitore in testata; righe senza prezzo segnalate, non «da calcolare»', () => {
    const m = modelloMagazzino(
      doc({ tipo: 'carico_ddt', reparto: null, consegnato_da: null, ricevuto_da: null, ddt: { numero: '501', fornitore: 'Panificio Rossi' } }),
      [riga({ destinazione: null, valore: null }), riga({ codice: 'X2', destinazione: null, valore: '4.00' })],
      ALFA,
      { conValori: true },
    );
    expect(m.campi[0]).toEqual({ etichetta: 'DDT', valore: 'n. 501 del 14/10/2026 · Panificio Rossi' });
    expect(m.corpo.righe[0].at(-1)).toBe('senza prezzo');
    expect(m.note.join(' ')).toMatch(/1 riga senza prezzo/);
    expect(m.note.join(' ')).not.toMatch(/non ancora valorizzat/);
  });

  it('senza valori (copia per il reparto): niente colonna valore, totali, riepiloghi', () => {
    const m = modelloMagazzino(doc(), righe, ALFA, { conValori: false });
    expect(m.corpo.colonne.map((c) => c.titolo)).not.toContain('Valore');
    expect(m.totali).toEqual([]);
    expect(m.riepiloghi).toEqual([]);
    expect(m.corpo.righe[0]).toEqual(['1', 'PAS001', 'Spaghetti 5 kg', '2', 'KG', 'Pranzo']);
  });

  it('documento annullato e numero provvisorio', () => {
    const m = modelloMagazzino(doc({ numero: null, annullato: true, motivo_annullo: 'errore' }), [riga()], ALFA, { conValori: false });
    expect(m.annullato).toBe('errore');
    expect(m.estremi).toBe('numero provvisorio del 14/10/2026');
    expect(m.note.join(' ')).toMatch(/Numero provvisorio/);
  });
});

describe('carico manuale', () => {
  it('sempre con valori, prezzo unitario dalla riga, scadenza e lotto, firma di chi riceve', () => {
    const m = modelloMagazzino(
      doc({ tipo: 'carico_manuale', reparto: null, consegnato_da: null, ricevuto_da: null }),
      [riga({ destinazione: null, quantita: '3', valore: '10.00', scadenza: '2026-12-31', lotto: 'L7' })],
      ALFA,
      { conValori: false },
    );
    expect(m.corpo.colonne.map((c) => c.titolo)).toEqual(['N.', 'Codice', 'Descrizione', 'Quantità', 'U.M.', 'Prezzo unit.', 'Scadenza / lotto', 'Valore']);
    expect(m.corpo.righe[0]).toEqual(['1', 'PAS001', 'Spaghetti 5 kg', '3', 'KG', '3,3333', '31/12/2026 / L7', '10,00 €']);
    expect(m.totali[0].valore).toBe('10,00 €');
    expect(m.firme).toEqual(['Merce ricevuta da']);
  });
});

describe('fattura', () => {
  const m = modelloFattura(
    {
      tipo_documento: 'TD01', numero: 'A/123', data: '2026-09-21', imponibile: '125.05', imposta: '12.05', totale: '137.10',
      riepilogo_iva: [{ aliquota: '4', natura: null, imponibile: '43.68', imposta: '1.75' }],
      ddt: [{ numero: '501', data: '2026-09-21', righe: [] }], collegate: [], causale: null, nome_file: 'f.xml',
      stato: 'da_caricare', motivo_annullo: null, avvisi: [],
      fornitore: { ragione_sociale: 'Ortofrutta di Prova S.r.l.', id_fiscale: 'IT01234567897', codice_fiscale: null, sigla: 'ORT' },
    },
    [{ numero_linea: 1, codice: 'ZUC-02', descrizione: 'ZUCCHINE', quantita: '8', unita_misura: 'KG', prezzo_unitario: '2',
      sconti: [{ tipo: 'SC', percentuale: '10', importo: null }, { tipo: 'SC', percentuale: '5', importo: null }],
      prezzo_totale: '13.68', aliquota_iva: '4', natura: null, ddt_numero: '501' }],
    ALFA,
  );

  it('fornitore come emittente, società della struttura come cliente, righe, totali e riepilogo IVA, nessuna firma', () => {
    expect(m.titolo).toBe('Fattura');
    expect(m.emittente.righe).toEqual(['Ortofrutta di Prova S.r.l.', 'P.IVA 01234567897', 'Sigla nei codici articolo: ORT']);
    expect(m.destinatario?.titolo).toBe('Cliente');
    expect(m.destinatario?.righe[0]).toBe('Villaggi di Prova S.r.l.');
    expect(m.corpo.righe[0]).toEqual(['1', 'ZUC-02', 'ZUCCHINE', '8', 'KG', '2,00', '-10% -5%', '13,68 €', '4%']);
    expect(m.totali.map((t) => t.valore)).toEqual(['125,05 €', '12,05 €', '137,10 €']);
    expect(m.riepiloghi[0].righe).toEqual([['4%', '43,68 €', '1,75 €']]);
    expect(m.campi).toContainEqual({ etichetta: 'DDT', valore: '501 del 21/09/2026' });
    expect(m.firme).toEqual([]);
  });
});

describe('PDF', () => {
  it('A4 verticale; molte righe su più pagine, ognuna con testata e «pag. N di M»', () => {
    const molte = Array.from({ length: 120 }, (_, i) => riga({ codice: `C${i}`, descrizione: `Articolo di prova numero ${i}` }));
    const pdf = creaPdf(modelloMagazzino(doc(), molte, ALFA, { conValori: true }), 'Economo Alfa');
    const pagine = pdf.getNumberOfPages();
    expect(pagine).toBeGreaterThanOrEqual(3);
    const { width, height } = pdf.internal.pageSize;
    expect([Math.round(width), Math.round(height)]).toEqual([210, 297]);
    const testo = pdf.output();
    expect(testo.startsWith('%PDF')).toBe(true);
    for (let p = 1; p <= pagine; p++) expect(testo).toContain(`(pag. ${p} di ${pagine})`);
    expect(testo.split('(Villaggi di Prova S.r.l.)').length - 1).toBe(pagine); // testata su ogni pagina
    expect(testo).toContain('Riepilogo per destinazione');
    expect(testo).not.toContain('ANNULLATO');
  });

  it('documento annullato: scritta ANNULLATO e motivo', () => {
    const testo = creaPdf(modelloMagazzino(doc({ annullato: true, motivo_annullo: 'prova' }), [riga()], ALFA, { conValori: false }), 'X').output();
    expect(testo).toContain('(ANNULLATO)');
    expect(testo).toContain('motivo: prova');
  });
});

// Fase 3f (27/10/2026): DDT di reso con destinatario e dati di trasporto (tutti facoltativi); distruzione con il motivo
describe('DDT di reso e distruzione', () => {
  const resoVuoto = {
    fornitore: 'Mare Alimentari S.p.A.', indirizzo: null, nota: null, causale: null, trasportatore: null, ritiro_il: null,
    colli: null, peso: null, aspetto_beni: null, porto: null,
  };

  it('reso: mittente e destinatario, dati di trasporto presenti, firme economo e trasportatore', () => {
    const m = modelloMagazzino(
      doc({ tipo: 'reso_fornitore', reparto: null, ricevuto_da: null,
        fattura: { numero: '26/045101', data: '2026-09-20', fornitore: 'Mare Alimentari S.p.A.' },
        reso: { ...resoVuoto, indirizzo: 'Via Roma 1, Città di Prova', causale: 'Reso merce', trasportatore: 'Vettore Rossi', colli: 2, porto: 'Franco' } }),
      [riga({ destinazione: null, valore: '20.00' })], ALFA, { conValori: true },
    );
    expect(m.titolo).toBe('DDT di reso al fornitore');
    expect(m.emittente.titolo).toBe('Mittente');
    expect(m.destinatario).toEqual({ titolo: 'Destinatario', righe: ['Mare Alimentari S.p.A.', 'Via Roma 1, Città di Prova'] });
    expect(m.campi.map((c) => c.etichetta)).toEqual(["Fattura d'acquisto", 'Causale del trasporto', 'Trasportatore', 'Colli', 'Porto', 'Righe']);
    expect(m.firme).toEqual(['Economo: Economo Alfa', 'Trasportatore: Vettore Rossi']);
    expect(m.note.some((n) => n.includes('definitivi con la nota di credito'))).toBe(true);
  });

  it('reso senza dati di trasporto: si stampa lo stesso, senza campi vuoti', () => {
    const m = modelloMagazzino(doc({ tipo: 'reso_fornitore', reparto: null, reso: resoVuoto }), [riga({ destinazione: null })], ALFA, { conValori: false });
    expect(m.campi.map((c) => c.etichetta)).toEqual(['Righe']);
    expect(m.firme).toEqual(['Economo: Economo Alfa', 'Trasportatore']);
  });

  it('distruzione: motivo, destinazione del costo sulle righe, firme economo e testimone', () => {
    const m = modelloMagazzino(doc({ tipo: 'distruzione', reparto: null, motivo: 'Scaduto' }), [riga({ destinazione: 'perdite' })], ALFA,
      { conValori: true, nomiDestinazioni: { perdite: 'Perdite e distruzioni' } });
    expect(m.campi[0]).toEqual({ etichetta: 'Motivo', valore: 'Scaduto' });
    expect(m.corpo.righe[0]).toContain('Perdite e distruzioni');
    expect(m.firme).toEqual(['Economo: Economo Alfa', 'Testimone']);
  });
});
