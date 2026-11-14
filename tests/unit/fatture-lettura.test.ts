// Fase 3a — lettura delle fatture elettroniche: .xml (anche ISO-8859-1), .p7m (DER, BER, base64),
// .zip, controlli dei conti, sigla del fornitore, doppioni. Esempi inventati in tests/fixtures/fatture,
// validati con lo schema ufficiale FatturaPA FPR12 1.2.3 (tests/fixtures/xsd).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateXML } from 'xmllint-wasm';
import { importoAtteso, leggiFatturaPA } from '../../src/lib/fatture/fatturapa';
import { decodificaXml, improntaFattura, leggiFile } from '../../src/lib/fatture/file';
import { candidateSigla, controllaSigla, idFornitore, motivoDoppione, proponiSigla } from '../../src/lib/fatture/fornitori';
import { estraiDaP7m } from '../../src/lib/fatture/p7m';

const CARTELLA = resolve(__dirname, '../fixtures/fatture');
const XSD = resolve(__dirname, '../fixtures/xsd');
const bytes = (nome: string) => new Uint8Array(readFileSync(resolve(CARTELLA, nome)));
const leggi = (nome: string) => leggiFatturaPA(decodificaXml(bytes(nome)));

describe('esempi conformi allo schema ufficiale FatturaPA 1.2.3', () => {
  const schema = readFileSync(resolve(XSD, 'Schema_VFPR12_v1.2.3.xsd'), 'utf8').replace(
    'http://www.w3.org/TR/2002/REC-xmldsig-core-20020212/xmldsig-core-schema.xsd',
    'xmldsig-core-schema.xsd',
  );
  const dsig = readFileSync(resolve(XSD, 'xmldsig-core-schema.xsd'), 'utf8').replace(/<!DOCTYPE[\s\S]*?\]>/, '');
  const valida = (nome: string, contenuto: string) =>
    validateXML({
      xml: [{ fileName: nome, contents: contenuto }],
      schema: [{ fileName: 'Schema_VFPR12_v1.2.3.xsd', contents: schema }],
      preload: [{ fileName: 'xmldsig-core-schema.xsd', contents: dsig }],
    });

  it.each(['esempio-normale.xml', 'esempio-lotto.xml', 'esempio-latin1.xml', 'esempio-conti-sbagliati.xml'])('%s è valido', async (nome) => {
    const r = await valida(nome, decodificaXml(bytes(nome)).replace(/encoding="ISO-8859-1"/, 'encoding="UTF-8"'));
    expect(r.errors.map((e) => e.message)).toEqual([]);
    expect(r.valid).toBe(true);
  });

  it('il controllo scarta davvero un file sbagliato', async () => {
    const rotto = decodificaXml(bytes('esempio-normale.xml')).replace('<AliquotaIVA>10.00</AliquotaIVA>', '<AliquotaIVA>10</AliquotaIVA>');
    expect((await valida('rotto.xml', rotto)).valid).toBe(false);
  });
});

describe('lettura di una fattura', () => {
  const [f] = leggi('esempio-normale.xml');

  it('fornitore, cliente, dati del documento e DDT', () => {
    expect(f.fornitore).toEqual({ idFiscale: 'IT01234567897', codiceFiscale: null, ragioneSociale: 'Ortofrutta di Prova S.r.l.' });
    expect(f.cliente.ragioneSociale).toBe('Villaggi di Prova S.r.l.');
    expect([f.tipoDocumento, f.numero, f.data, f.divisa]).toEqual(['TD01', 'A/123', '2026-09-21', 'EUR']);
    expect(f.ddt).toEqual([{ numero: '501', data: '2026-09-21', righe: [] }]);
  });

  it('righe: codice del fornitore (non l\'EAN), quantità, sconti a cascata, prezzo a 8 decimali, DDT unico su tutte', () => {
    expect(f.righe).toHaveLength(6);
    const [pomodori, zucchine, olio, , trasporto, omaggio] = f.righe;
    expect(pomodori.codici).toEqual([{ tipo: 'EAN', valore: '8001234567895' }, { tipo: 'COD. FORNITORE', valore: 'POM-01' }]);
    expect(pomodori.codice).toBe('POM-01');
    expect([pomodori.quantita, pomodori.unitaMisura, pomodori.prezzoUnitario, pomodori.prezzoTotale]).toEqual(['12.5', 'KG', '2.4', '30']);
    expect(zucchine.sconti).toEqual([
      { tipo: 'SC', percentuale: '10', importo: null },
      { tipo: 'SC', percentuale: '5', importo: null },
    ]);
    expect(importoAtteso(zucchine).toFixed(2)).toBe('13.68');
    expect(olio.prezzoUnitario).toBe('21.12345678');
    expect(trasporto.codice).toBeNull();
    expect(omaggio.prezzoTotale).toBe('0');
    expect(f.righe.every((r) => r.ddt?.numero === '501')).toBe(true);
  });

  it('riepiloghi e totali tornano: nessun avviso', () => {
    expect(f.riepiloghi.map((r) => [r.aliquota, r.imponibile, r.imposta])).toEqual([['4', '43.68', '1.75'], ['10', '63.37', '6.34'], ['22', '18', '3.96']]);
    expect([f.imponibile, f.imposta, f.totale]).toEqual(['125.05', '12.05', '137.10']);
    expect(f.avvisi).toEqual([]);
  });

  it('un file con due fatture (lotto): fattura e nota di credito collegata', () => {
    const [fa, nc] = leggi('esempio-lotto.xml');
    expect([fa.indice, fa.tipoDocumento, fa.numero, fa.totale]).toEqual([0, 'TD01', '2026/77', '104.00']);
    expect([nc.indice, nc.tipoDocumento, nc.numero, nc.totale]).toEqual([1, 'TD04', '2026/NC5', '5.20']);
    expect(nc.collegate).toEqual([{ numero: '2026/77', data: '2026-09-25' }]);
    expect(nc.causale).toBe('ABBUONO MERCE NON CONFORME');
    expect(fa.fornitore.ragioneSociale).toBe('Caseificio Esempio Soc. Coop.');
  });

  it('ISO-8859-1: lettere accentate giuste; persona fisica; due DDT assegnati alle loro righe', () => {
    const [x] = leggi('esempio-latin1.xml');
    expect(x.righe[0].descrizione).toBe('CAFFÈ IN GRANI QUALITÀ BAR 1 KG');
    expect(x.fornitore).toEqual({ idFiscale: 'IT03456789017', codiceFiscale: 'RSSMRA70A41G015X', ragioneSociale: 'Maria Rossi' });
    expect(x.tipoDocumento).toBe('TD24');
    expect(x.righe.map((r) => r.ddt)).toEqual([{ numero: '7', data: '2026-10-01' }, { numero: '9', data: '2026-10-03' }]);
    expect(x.avvisi).toEqual([]);
  });

  it('conti che non tornano: avvisi chiari (riga, imposta, totale), senza bloccare la lettura', () => {
    const [x] = leggi('esempio-conti-sbagliati.xml');
    expect(x.avvisi).toEqual([
      'Riga 1: importo 25,00 diverso da quantità × prezzo (24,00).',
      'IVA 4%: imposta 1,50 diversa da imponibile × aliquota (1,40).',
      'Totale documento 50,00 diverso da imponibile + IVA (36,50).',
    ]);
    expect(x.totale).toBe('50.00');
  });

  it('rifiuta file che non sono fatture o contengono DOCTYPE', () => {
    expect(() => leggiFatturaPA('<?xml version="1.0"?><altro/>')).toThrow(/non è una fattura elettronica/);
    expect(() => leggiFatturaPA('<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "b">]><x/>')).toThrow(/DOCTYPE/);
    expect(() => leggiFatturaPA('<FatturaElettronica><non chiuso')).toThrow();
  });
});

describe('file .p7m e .zip', () => {
  const xml = bytes('esempio-normale.xml');

  it('estrae l\'XML identico dal .p7m DER, dal .p7m in base64 e dal BER a lunghezza indefinita', () => {
    expect(Buffer.from(estraiDaP7m(bytes('esempio-normale.xml.p7m'))).equals(Buffer.from(xml))).toBe(true);
    expect(Buffer.from(estraiDaP7m(bytes('esempio-normale-base64.xml.p7m'))).equals(Buffer.from(xml))).toBe(true);
    expect(Buffer.from(estraiDaP7m(bytes('esempio-latin1-ber.xml.p7m'))).equals(Buffer.from(bytes('esempio-latin1.xml')))).toBe(true);
  });

  it('rifiuta un .p7m rovinato', () => {
    const rotto = bytes('esempio-normale.xml.p7m').slice(0, 300);
    expect(() => estraiDaP7m(rotto)).toThrow(/p7m/);
  });

  it('leggiFile: .p7m letto come fattura, con impronta del file ricevuto', async () => {
    const { letti, scartati } = await leggiFile('esempio-normale.xml.p7m', bytes('esempio-normale.xml.p7m'));
    expect(scartati).toEqual([]);
    expect(letti).toHaveLength(1);
    expect(letti[0].formato).toBe('p7m');
    expect(letti[0].impronta).toMatch(/^[0-9a-f]{64}$/);
    expect(letti[0].fatture[0].numero).toBe('A/123');
    // stessa fattura in chiaro: impronta diversa (file diverso), stessi dati
    const chiaro = await leggiFile('esempio-normale.xml', xml);
    expect(chiaro.letti[0].impronta).not.toBe(letti[0].impronta);
  });

  it('leggiFile: lo .zip si apre, le fatture del lotto hanno impronte distinte, il file estraneo è scartato con il motivo', async () => {
    const { letti, scartati } = await leggiFile('esempio-archivio.zip', bytes('esempio-archivio.zip'));
    expect(letti.map((l) => l.nome)).toEqual(['esempio-archivio.zip › esempio-latin1.xml', 'esempio-archivio.zip › esempio-lotto.xml']);
    const lotto = letti[1];
    expect(lotto.fatture).toHaveLength(2);
    expect(improntaFattura(lotto, 0)).toBe(`${lotto.impronta}#1`);
    expect(improntaFattura(lotto, 1)).toBe(`${lotto.impronta}#2`);
    expect(improntaFattura(letti[0], 0)).toBe(letti[0].impronta);
    expect(scartati).toEqual([{ nome: 'esempio-archivio.zip › leggimi.txt', motivo: 'Formato non riconosciuto: servono file .xml, .p7m o .zip.' }]);
  });
});

describe('sigla del fornitore (decisione 14/10/2026)', () => {
  it('prime 3 lettere saltando forme societarie e punteggiatura', () => {
    expect(candidateSigla('F.lli Frontini S.r.l.')[0]).toBe('FRO');
    expect(candidateSigla('Mare Alimentari S.p.A.')[0]).toBe('MAR');
    expect(candidateSigla('Caseificio Esempio Soc. Coop.')[0]).toBe('CAS');
    expect(candidateSigla('Rossi & C. S.n.c.')[0]).toBe('ROS');
    expect(candidateSigla('Società Agricola Ù Pìnu')[0]).toBe('AGR');
    expect(candidateSigla('3M Italia S.r.l.')[0]).toBe('MIT');
  });

  it('se la sigla è già usata propone un\'alternativa (iniziale + consonanti, poi numeri)', () => {
    expect(proponiSigla('Martini S.p.A.', ['MAR'])).toEqual({ proposta: 'MRT', base: 'MAR', giaUsata: true });
    expect(proponiSigla('Mare S.p.A.', [])).toEqual({ proposta: 'MAR', base: 'MAR', giaUsata: false });
    const tutte = candidateSigla('Ma').slice(0, -1); // occupate tutte tranne l'ultima
    expect(proponiSigla('Ma', tutte).proposta).toBe('MA9');
  });

  it('controllo della sigla scritta a mano', () => {
    expect(controllaSigla('fro', ['MAR'])).toBeNull();
    expect(controllaSigla('MAR', ['mar'])).toBe('La sigla MAR è già di un altro fornitore.');
    expect(controllaSigla('M', [])).toMatch(/da 2 a 6/);
    expect(controllaSigla('MA-R', [])).toMatch(/solo lettere e numeri/);
  });

  it('id del fornitore stabile (UUID v5 dalla partita IVA): uguale su ogni dispositivo', async () => {
    const a = await idFornitore('IT01234567897');
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(await idFornitore('it01234567897')).toBe(a);
    expect(await idFornitore('IT02345678902')).not.toBe(a);
  });
});

describe('doppioni', () => {
  const base = { impronta: 'a'.repeat(64), fornitore_id: 'f1', numero: 'A/123', data: '2026-09-21', totale: '137.10' };

  it('stesso file → bloccata', () => {
    expect(motivoDoppione(base, [{ ...base, numero: 'altro', stato: 'da_caricare' }])).toBe('file già importato');
  });

  it('file diverso ma stesso fornitore, numero, data e totale → bloccata', () => {
    expect(motivoDoppione(base, [{ ...base, impronta: 'b'.repeat(64), totale: '137.1', stato: 'caricata' }])).toMatch(/stesso fornitore, numero, data e totale/);
  });

  it('non è doppia se cambia il totale, il fornitore o se quella esistente è annullata', () => {
    const altra = { ...base, impronta: 'b'.repeat(64) };
    expect(motivoDoppione(base, [{ ...altra, totale: '137.11', stato: 'da_caricare' }])).toBeNull();
    expect(motivoDoppione(base, [{ ...altra, fornitore_id: 'f2', stato: 'da_caricare' }])).toBeNull();
    expect(motivoDoppione(base, [{ ...base, stato: 'annullata' }])).toBeNull();
  });
});
