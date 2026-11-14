// Fatture elettroniche di ESEMPIO per i test (fornitori, clienti e partite IVA inventati).
// Uso: node tests/fixtures/fatture/genera-esempi.mjs
// Le versioni firmate .p7m si rifanno con OpenSSL (incluso in Git per Windows), dalla cartella del file:
//   openssl req -x509 -newkey rsa:2048 -nodes -keyout k.pem -out c.pem -days 3650 -subj "/CN=Firma di prova"
//   openssl cms -sign -binary -nodetach -outform DER -in esempio-normale.xml -signer c.pem -inkey k.pem -out esempio-normale.xml.p7m
//   openssl cms -sign -binary -nodetach -stream -outform DER -in esempio-latin1.xml -signer c.pem -inkey k.pem -out esempio-latin1-ber.xml.p7m
//   openssl base64 -in esempio-normale.xml.p7m -out esempio-normale-base64.xml.p7m
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';

const QUI = dirname(fileURLToPath(import.meta.url));

const testa = (fornitore, progressivo) => `<?xml version="1.0" encoding="ENC"?>
<p:FatturaElettronica versione="FPR12" xmlns:ds="http://www.w3.org/2000/09/xmldsig#" xmlns:p="http://ivaservizi.agenziaentrate.gov.it/docs/xsd/fatture/v1.2" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <FatturaElettronicaHeader>
    <DatiTrasmissione>
      <IdTrasmittente><IdPaese>IT</IdPaese><IdCodice>${fornitore.piva}</IdCodice></IdTrasmittente>
      <ProgressivoInvio>${progressivo}</ProgressivoInvio>
      <FormatoTrasmissione>FPR12</FormatoTrasmissione>
      <CodiceDestinatario>PRV0001</CodiceDestinatario>
    </DatiTrasmissione>
    <CedentePrestatore>
      <DatiAnagrafici>
        <IdFiscaleIVA><IdPaese>IT</IdPaese><IdCodice>${fornitore.piva}</IdCodice></IdFiscaleIVA>
        ${fornitore.cf ? `<CodiceFiscale>${fornitore.cf}</CodiceFiscale>` : ''}
        <Anagrafica>${fornitore.anagrafica}</Anagrafica>
        <RegimeFiscale>RF01</RegimeFiscale>
      </DatiAnagrafici>
      <Sede><Indirizzo>Via Esempio 1</Indirizzo><CAP>07026</CAP><Comune>Olbia</Comune><Provincia>SS</Provincia><Nazione>IT</Nazione></Sede>
    </CedentePrestatore>
    <CessionarioCommittente>
      <DatiAnagrafici>
        <IdFiscaleIVA><IdPaese>IT</IdPaese><IdCodice>08888880928</IdCodice></IdFiscaleIVA>
        <Anagrafica><Denominazione>Villaggi di Prova S.r.l.</Denominazione></Anagrafica>
      </DatiAnagrafici>
      <Sede><Indirizzo>Localita Sa Prova</Indirizzo><CAP>07020</CAP><Comune>Palau</Comune><Provincia>SS</Provincia><Nazione>IT</Nazione></Sede>
    </CessionarioCommittente>
  </FatturaElettronicaHeader>`;

const linea = (l) => `      <DettaglioLinee>
        <NumeroLinea>${l.n}</NumeroLinea>${l.tc ? `\n        <TipoCessionePrestazione>${l.tc}</TipoCessionePrestazione>` : ''}${(l.codici ?? []).map(([t, v]) => `\n        <CodiceArticolo><CodiceTipo>${t}</CodiceTipo><CodiceValore>${v}</CodiceValore></CodiceArticolo>`).join('')}
        <Descrizione>${l.d}</Descrizione>${l.q ? `\n        <Quantita>${l.q}</Quantita>` : ''}${l.um ? `\n        <UnitaMisura>${l.um}</UnitaMisura>` : ''}
        <PrezzoUnitario>${l.pu}</PrezzoUnitario>${(l.sconti ?? []).map((s) => `\n        <ScontoMaggiorazione><Tipo>SC</Tipo><Percentuale>${s}</Percentuale></ScontoMaggiorazione>`).join('')}
        <PrezzoTotale>${l.pt}</PrezzoTotale>
        <AliquotaIVA>${l.iva}</AliquotaIVA>
      </DettaglioLinee>`;

const corpo = (c) => `  <FatturaElettronicaBody>
    <DatiGenerali>
      <DatiGeneraliDocumento>
        <TipoDocumento>${c.td}</TipoDocumento>
        <Divisa>EUR</Divisa>
        <Data>${c.data}</Data>
        <Numero>${c.numero}</Numero>
        <ImportoTotaleDocumento>${c.totale}</ImportoTotaleDocumento>${c.causale ? `\n        <Causale>${c.causale}</Causale>` : ''}
      </DatiGeneraliDocumento>${(c.collegate ?? []).map(([n, d]) => `\n      <DatiFattureCollegate><IdDocumento>${n}</IdDocumento><Data>${d}</Data></DatiFattureCollegate>`).join('')}${(c.ddt ?? []).map((d) => `\n      <DatiDDT><NumeroDDT>${d.n}</NumeroDDT><DataDDT>${d.data}</DataDDT>${(d.righe ?? []).map((r) => `<RiferimentoNumeroLinea>${r}</RiferimentoNumeroLinea>`).join('')}</DatiDDT>`).join('')}
    </DatiGenerali>
    <DatiBeniServizi>
${c.linee.map(linea).join('\n')}
${c.riepiloghi.map(([iva, imp, tax]) => `      <DatiRiepilogo><AliquotaIVA>${iva}</AliquotaIVA><ImponibileImporto>${imp}</ImponibileImporto><Imposta>${tax}</Imposta><EsigibilitaIVA>I</EsigibilitaIVA></DatiRiepilogo>`).join('\n')}
    </DatiBeniServizi>
  </FatturaElettronicaBody>`;

const file = (t, corpi, enc = 'UTF-8') => `${t.replace('ENC', enc)}\n${corpi.join('\n')}\n</p:FatturaElettronica>\n`;

const ORTOFRUTTA = { piva: '01234567897', anagrafica: '<Denominazione>Ortofrutta di Prova S.r.l.</Denominazione>' };
const CASEIFICIO = { piva: '02345678902', anagrafica: '<Denominazione>Caseificio Esempio Soc. Coop.</Denominazione>' };
const PERSONA = { piva: '03456789017', cf: 'RSSMRA70A41G015X', anagrafica: '<Nome>Maria</Nome><Cognome>Rossi</Cognome>' };

// 1 — fattura normale: due codici su una riga, sconti a cascata, prezzo a 8 decimali, trasporto, un DDT
const normale = file(testa(ORTOFRUTTA, '00001'), [corpo({
  td: 'TD01', data: '2026-09-21', numero: 'A/123', totale: '137.10', ddt: [{ n: '501', data: '2026-09-21' }],
  linee: [
    { n: 1, codici: [['EAN', '8001234567895'], ['COD. FORNITORE', 'POM-01']], d: 'POMODORI CILIEGINO', q: '12.500', um: 'KG', pu: '2.40', pt: '30.00', iva: '4.00' },
    { n: 2, codici: [['COD. FORNITORE', 'ZUC-02']], d: 'ZUCCHINE', q: '8.00', um: 'KG', pu: '2.00', sconti: ['10.00', '5.00'], pt: '13.68', iva: '4.00' },
    { n: 3, codici: [['COD. FORNITORE', 'OLI-10']], d: 'OLIO DI SEMI 10 L', q: '3.00', um: 'N.', pu: '21.12345678', pt: '63.37', iva: '10.00' },
    { n: 4, codici: [['COD. FORNITORE', 'ACQ-15']], d: 'ACQUA MINERALE 1,5 L', q: '24.00', um: 'PZ', pu: '0.25', pt: '6.00', iva: '22.00' },
    { n: 5, d: 'SPESE DI TRASPORTO', q: '1.00', pu: '12.00', pt: '12.00', iva: '22.00' },
    { n: 6, codici: [['COD. FORNITORE', 'LIM-03']], d: 'LIMONI OMAGGIO', q: '2.00', um: 'KG', pu: '0.00', pt: '0.00', iva: '4.00' },
  ],
  // 4%: 30,00 + 13,68 + 0 = 43,68 → 1,75 · 10%: 63,37 → 6,34 · 22%: 18,00 → 3,96 ; totale 125,05 + 12,05 = 137,10
  riepiloghi: [['4.00', '43.68', '1.75'], ['10.00', '63.37', '6.34'], ['22.00', '18.00', '3.96']],
})]);

// 2 — lotto: due fatture nello stesso file (fattura + nota di credito collegata)
const lotto = file(testa(CASEIFICIO, '00002'), [
  corpo({
    td: 'TD01', data: '2026-09-25', numero: '2026/77', totale: '104.00', ddt: [{ n: 'D-90', data: '2026-09-25' }],
    linee: [
      { n: 1, codici: [['INTERNO', 'MOZ-1']], d: 'MOZZARELLA FIOR DI LATTE 1 KG', q: '10.00', um: 'KG', pu: '7.50', pt: '75.00', iva: '4.00' },
      { n: 2, codici: [['INTERNO', 'RIC-1']], d: 'RICOTTA 1,5 KG', q: '4.00', um: 'PZ', pu: '6.25', pt: '25.00', iva: '4.00' },
    ],
    riepiloghi: [['4.00', '100.00', '4.00']],
  }),
  corpo({
    td: 'TD04', data: '2026-09-30', numero: '2026/NC5', totale: '5.20', collegate: [['2026/77', '2026-09-25']], causale: 'ABBUONO MERCE NON CONFORME',
    linee: [{ n: 1, codici: [['INTERNO', 'MOZ-1']], d: 'ABBUONO MOZZARELLA', q: '10.00', um: 'KG', pu: '0.50', pt: '5.00', iva: '4.00' }],
    riepiloghi: [['4.00', '5.00', '0.20']],
  }),
]);

// 3 — codifica ISO-8859-1, fornitore persona fisica, due DDT con le righe indicate
const latin1 = file(testa(PERSONA, '00003'), [corpo({
  td: 'TD24', data: '2026-10-05', numero: '15', totale: '59.80',
  ddt: [{ n: '7', data: '2026-10-01', righe: [1] }, { n: '9', data: '2026-10-03', righe: [2] }],
  linee: [
    { n: 1, codici: [['CODICE', 'CAF']], d: 'CAFFÈ IN GRANI QUALITÀ BAR 1 KG', q: '2.00', um: 'KG', pu: '20.00', pt: '40.00', iva: '22.00' },
    { n: 2, codici: [['CODICE', 'ZUC']], d: 'ZUCCHERO DI CANNA SOCIETÀ AGRICOLA', q: '10.00', um: 'KG', pu: '1.00', pt: '10.00', iva: '10.00' },
  ],
  riepiloghi: [['10.00', '10.00', '1.00'], ['22.00', '40.00', '8.80']],
})], 'ISO-8859-1');

// 4 — conti sbagliati: importo di riga, imposta e totale non tornano (valida per lo schema)
const sbagliata = file(testa(ORTOFRUTTA, '00004'), [corpo({
  td: 'TD01', data: '2026-10-07', numero: 'A/130', totale: '50.00',
  linee: [
    { n: 1, codici: [['COD. FORNITORE', 'POM-01']], d: 'POMODORI CILIEGINO', q: '10.00', um: 'KG', pu: '2.40', pt: '25.00', iva: '4.00' },
    { n: 2, codici: [['COD. FORNITORE', 'ZUC-02']], d: 'ZUCCHINE', q: '5.00', um: 'KG', pu: '2.00', pt: '10.00', iva: '4.00' },
  ],
  riepiloghi: [['4.00', '35.00', '1.50']],
})]);

writeFileSync(resolve(QUI, 'esempio-normale.xml'), normale, 'utf8');
writeFileSync(resolve(QUI, 'esempio-lotto.xml'), lotto, 'utf8');
writeFileSync(resolve(QUI, 'esempio-latin1.xml'), Buffer.from(latin1, 'latin1'));
writeFileSync(resolve(QUI, 'esempio-conti-sbagliati.xml'), sbagliata, 'utf8');
// archivio con dentro una cartella, una fattura, un file estraneo
writeFileSync(resolve(QUI, 'esempio-archivio.zip'), zipSync({
  'fatture/esempio-lotto.xml': Buffer.from(lotto, 'utf8'),
  'fatture/esempio-latin1.xml': Buffer.from(latin1, 'latin1'),
  'fatture/leggimi.txt': Buffer.from('non è una fattura', 'utf8'),
}));
console.log('Esempi scritti in', QUI);
