import { XMLParser } from 'fast-xml-parser';
import { Big } from '../decimale';

// Lettura di una fattura elettronica FatturaPA (formato «FPR12» tra privati,
// schema 1.2.x dell'Agenzia delle Entrate). Funzione pura: dal testo XML ai
// dati della fattura, con i controlli dei conti (importo di riga, riepiloghi,
// totale) come li fa lo SdI. I numeri restano stringhe con il punto decimale.

export interface CodiceArticolo {
  tipo: string;
  valore: string;
}

export interface Sconto {
  tipo: 'SC' | 'MG'; // sconto o maggiorazione
  percentuale: string | null;
  importo: string | null;
}

export interface RigaLetta {
  numeroLinea: number;
  tipoCessione: string | null; // SC sconto, PR premio, AB abbuono, AC spesa accessoria
  codici: CodiceArticolo[];
  /** codice prodotto del fornitore scelto tra i CodiceArticolo (null se non c'è) */
  codice: string | null;
  descrizione: string;
  quantita: string | null;
  unitaMisura: string | null;
  prezzoUnitario: string;
  sconti: Sconto[];
  prezzoTotale: string;
  aliquotaIva: string;
  natura: string | null;
  ddt: { numero: string; data: string } | null;
}

export interface RiepilogoIva {
  aliquota: string;
  natura: string | null;
  imponibile: string;
  imposta: string;
}

export interface DdtLetto {
  numero: string;
  data: string;
  righe: number[];
}

export interface FatturaLetta {
  /** posizione del corpo nel file (un file può contenere più fatture) */
  indice: number;
  fornitore: { idFiscale: string; codiceFiscale: string | null; ragioneSociale: string };
  cliente: { idFiscale: string | null; ragioneSociale: string };
  tipoDocumento: string;
  divisa: string;
  data: string;
  numero: string;
  causale: string | null;
  ddt: DdtLetto[];
  collegate: { numero: string; data: string | null }[];
  righe: RigaLetta[];
  riepiloghi: RiepilogoIva[];
  imponibile: string;
  imposta: string;
  /** ImportoTotaleDocumento; se manca, imponibile + imposta */
  totale: string;
  /** controlli dei conti non superati (non bloccano l'import) */
  avvisi: string[];
}

export const TIPI_DOCUMENTO_FATTURA: Record<string, string> = {
  TD01: 'Fattura',
  TD02: 'Acconto su fattura',
  TD04: 'Nota di credito',
  TD05: 'Nota di debito',
  TD06: 'Parcella',
  TD24: 'Fattura differita',
  TD25: 'Fattura differita (triangolare)',
};

export function nomeTipoDocumento(td: string | null | undefined): string {
  return (td && TIPI_DOCUMENTO_FATTURA[td]) ?? td ?? '';
}

// Elementi che possono ripetersi: sempre come elenco.
const RIPETUTI = new Set([
  'FatturaElettronicaBody', 'DettaglioLinee', 'DatiRiepilogo', 'CodiceArticolo', 'ScontoMaggiorazione',
  'DatiDDT', 'RiferimentoNumeroLinea', 'DatiFattureCollegate', 'Causale', 'AltriDatiGestionali',
  'DatiPagamento', 'DettaglioPagamento', 'Allegati', 'DatiOrdineAcquisto', 'DatiContratto',
]);

const lettore = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  removeNSPrefix: true,
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  isArray: (nome) => RIPETUTI.has(nome),
});

// Codici che non sono il codice prodotto del fornitore (codici a barre, doganali…)
const CODICI_NON_FORNITORE = /EAN|GTIN|UPC|BARCODE|TARIC|CPV|ISBN|SSCC|AIC|MINSAN/i;

type Nodo = Record<string, unknown>;
const testo = (v: unknown): string | null => {
  if (v === undefined || v === null) return null;
  if (typeof v === 'object') return testo((v as Nodo)['#text']);
  const s = String(v).trim();
  return s === '' ? null : s;
};
const nodo = (v: unknown): Nodo => (v && typeof v === 'object' ? (v as Nodo) : {});
const elenco = (v: unknown): Nodo[] => (Array.isArray(v) ? v.map(nodo) : v ? [nodo(v)] : []);

function decimale(v: unknown, campo: string): string {
  const s = testo(v);
  if (s === null || !/^-?\d+(\.\d+)?$/.test(s)) throw new Error(`Valore non valido in ${campo}: «${s ?? ''}»`);
  return new Big(s).toFixed();
}
const decimaleOpz = (v: unknown, campo: string) => (testo(v) === null ? null : decimale(v, campo));

function anagrafica(a: Nodo): string {
  const den = testo(a.Denominazione);
  if (den) return den;
  return [testo(a.Titolo), testo(a.Nome), testo(a.Cognome)].filter(Boolean).join(' ');
}

function idFiscale(d: Nodo): string | null {
  const iva = nodo(d.IdFiscaleIVA);
  const paese = testo(iva.IdPaese);
  const codice = testo(iva.IdCodice);
  if (paese && codice) return (paese + codice).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const cf = testo(d.CodiceFiscale);
  return cf ? `CF${cf.toUpperCase().replace(/[^A-Z0-9]/g, '')}` : null;
}

function sceltaCodice(codici: CodiceArticolo[]): string | null {
  return (codici.find((c) => !CODICI_NON_FORNITORE.test(c.tipo)) ?? codici[0])?.valore ?? null;
}

/** Importo atteso di una riga: (prezzo unitario ± sconti e maggiorazioni a cascata) × quantità. */
export function importoAtteso(r: Pick<RigaLetta, 'prezzoUnitario' | 'quantita' | 'sconti'>): Big {
  let unitario = new Big(r.prezzoUnitario);
  for (const s of r.sconti) {
    const segno = s.tipo === 'SC' ? -1 : 1;
    if (s.percentuale !== null) unitario = unitario.times(new Big(100).plus(new Big(s.percentuale).times(segno))).div(100);
    else if (s.importo !== null) unitario = unitario.plus(new Big(s.importo).times(segno));
  }
  return unitario.times(r.quantita ?? 1);
}

const CENTESIMO = new Big('0.01');
const euro = (b: Big) => b.toFixed(2).replace('.', ',');

/** Legge un file FatturaPA (testo XML): una FatturaLetta per ogni corpo. */
export function leggiFatturaPA(xml: string): FatturaLetta[] {
  if (/<!DOCTYPE/i.test(xml)) throw new Error('Il file contiene una dichiarazione DOCTYPE: non è una fattura elettronica valida.');
  let radice: Nodo;
  try {
    radice = nodo(lettore.parse(xml).FatturaElettronica);
  } catch (e) {
    throw new Error(`Il file non è un XML leggibile: ${(e as Error).message}`);
  }
  const header = nodo(radice.FatturaElettronicaHeader);
  const corpi = elenco(radice.FatturaElettronicaBody);
  if (!radice.FatturaElettronicaHeader || corpi.length === 0) {
    throw new Error('Il file non è una fattura elettronica (manca FatturaElettronica con intestazione e corpo).');
  }
  const ced = nodo(nodo(header.CedentePrestatore).DatiAnagrafici);
  const ces = nodo(nodo(header.CessionarioCommittente).DatiAnagrafici);
  const fornitore = {
    idFiscale: idFiscale(ced) ?? '',
    codiceFiscale: testo(ced.CodiceFiscale),
    ragioneSociale: anagrafica(nodo(ced.Anagrafica)),
  };
  if (!fornitore.idFiscale || !fornitore.ragioneSociale) throw new Error('Mancano i dati del fornitore (partita IVA e ragione sociale).');
  const cliente = { idFiscale: idFiscale(ces), ragioneSociale: anagrafica(nodo(ces.Anagrafica)) };

  return corpi.map((corpo, indice) => {
    const generali = nodo(corpo.DatiGenerali);
    const doc = nodo(generali.DatiGeneraliDocumento);
    const beni = nodo(corpo.DatiBeniServizi);
    const numero = testo(doc.Numero);
    const data = testo(doc.Data);
    if (!numero || !data || !/^\d{4}-\d{2}-\d{2}$/.test(data)) throw new Error('Mancano numero o data della fattura.');

    const ddt: DdtLetto[] = elenco(generali.DatiDDT).map((d) => ({
      numero: testo(d.NumeroDDT) ?? '',
      data: testo(d.DataDDT) ?? '',
      righe: elenco(d.RiferimentoNumeroLinea).length
        ? (d.RiferimentoNumeroLinea as unknown[]).map((x) => Number(testo(x)))
        : [],
    }));
    const ddtPerRiga = new Map<number, { numero: string; data: string }>();
    for (const d of ddt) for (const n of d.righe) ddtPerRiga.set(n, { numero: d.numero, data: d.data });
    // un solo DDT senza righe indicate: vale per tutta la fattura
    const ddtUnico = ddt.length === 1 && ddt[0].righe.length === 0 ? { numero: ddt[0].numero, data: ddt[0].data } : null;

    const righe: RigaLetta[] = elenco(beni.DettaglioLinee).map((l) => {
      const n = Number(testo(l.NumeroLinea));
      const codici = elenco(l.CodiceArticolo)
        .map((c) => ({ tipo: testo(c.CodiceTipo) ?? '', valore: testo(c.CodiceValore) ?? '' }))
        .filter((c) => c.valore);
      return {
        numeroLinea: n,
        tipoCessione: testo(l.TipoCessionePrestazione),
        codici,
        codice: sceltaCodice(codici),
        descrizione: testo(l.Descrizione) ?? '',
        quantita: decimaleOpz(l.Quantita, `riga ${n}, Quantita`),
        unitaMisura: testo(l.UnitaMisura),
        prezzoUnitario: decimale(l.PrezzoUnitario, `riga ${n}, PrezzoUnitario`),
        sconti: elenco(l.ScontoMaggiorazione).map((s) => ({
          tipo: testo(s.Tipo) === 'MG' ? 'MG' : 'SC',
          percentuale: decimaleOpz(s.Percentuale, `riga ${n}, sconto`),
          importo: decimaleOpz(s.Importo, `riga ${n}, sconto`),
        })),
        prezzoTotale: decimale(l.PrezzoTotale, `riga ${n}, PrezzoTotale`),
        aliquotaIva: decimale(l.AliquotaIVA, `riga ${n}, AliquotaIVA`),
        natura: testo(l.Natura),
        ddt: ddtPerRiga.get(n) ?? ddtUnico,
      };
    });

    const riepiloghi = elenco(beni.DatiRiepilogo).map((r) => ({
      aliquota: decimale(r.AliquotaIVA, 'DatiRiepilogo, AliquotaIVA'),
      natura: testo(r.Natura),
      imponibile: decimale(r.ImponibileImporto, 'DatiRiepilogo, ImponibileImporto'),
      imposta: decimale(r.Imposta, 'DatiRiepilogo, Imposta'),
      // solo per il controllo dei conti, non si conservano
      arrotondamento: decimaleOpz(r.Arrotondamento, 'DatiRiepilogo, Arrotondamento'),
      spese: decimaleOpz(r.SpeseAccessorie, 'DatiRiepilogo, SpeseAccessorie'),
    }));

    // --- controlli dei conti (come lo SdI): avvisi, non errori ---
    const avvisi: string[] = [];
    for (const r of righe) {
      const atteso = importoAtteso(r);
      if (atteso.minus(r.prezzoTotale).abs().gt(CENTESIMO)) {
        avvisi.push(`Riga ${r.numeroLinea}: importo ${euro(new Big(r.prezzoTotale))} diverso da quantità × prezzo (${euro(atteso.round(2))}).`);
      }
    }
    const perAliquota = new Map<string, Big>();
    for (const r of righe) {
      const k = `${new Big(r.aliquotaIva).toFixed(2)}|${r.natura ?? ''}`;
      perAliquota.set(k, (perAliquota.get(k) ?? new Big(0)).plus(r.prezzoTotale));
    }
    let imponibile = new Big(0);
    let imposta = new Big(0);
    for (const r of riepiloghi) {
      const k = `${new Big(r.aliquota).toFixed(2)}|${r.natura ?? ''}`;
      const righeAliquota = (perAliquota.get(k) ?? new Big(0)).plus(r.arrotondamento ?? 0).plus(r.spese ?? 0);
      if (righeAliquota.round(2).minus(r.imponibile).abs().gt(CENTESIMO)) {
        avvisi.push(`IVA ${new Big(r.aliquota).toFixed(0)}%: imponibile ${euro(new Big(r.imponibile))} diverso dalla somma delle righe (${euro(righeAliquota.round(2))}).`);
      }
      const impostaAttesa = new Big(r.imponibile).times(r.aliquota).div(100).round(2);
      if (impostaAttesa.minus(r.imposta).abs().gt(CENTESIMO)) {
        avvisi.push(`IVA ${new Big(r.aliquota).toFixed(0)}%: imposta ${euro(new Big(r.imposta))} diversa da imponibile × aliquota (${euro(impostaAttesa)}).`);
      }
      perAliquota.delete(k);
      imponibile = imponibile.plus(r.imponibile);
      imposta = imposta.plus(r.imposta);
    }
    for (const k of perAliquota.keys()) avvisi.push(`Righe con IVA ${k.split('|')[0].replace(/\.00$/, '')}% senza riepilogo.`);
    const calcolato = imponibile.plus(imposta).plus(decimaleOpz(doc.Arrotondamento, 'Arrotondamento') ?? 0);
    const dichiarato = decimaleOpz(doc.ImportoTotaleDocumento, 'ImportoTotaleDocumento');
    const bollo = decimaleOpz(nodo(doc.DatiBollo).ImportoBollo, 'ImportoBollo');
    if (dichiarato !== null && new Big(dichiarato).minus(calcolato).abs().gt(CENTESIMO)
        && !(bollo && new Big(dichiarato).minus(calcolato).minus(bollo).abs().lte(CENTESIMO))) {
      avvisi.push(`Totale documento ${euro(new Big(dichiarato))} diverso da imponibile + IVA (${euro(calcolato)}).`);
    }

    return {
      indice,
      fornitore,
      cliente,
      tipoDocumento: testo(doc.TipoDocumento) ?? 'TD01',
      divisa: testo(doc.Divisa) ?? 'EUR',
      data,
      numero,
      causale: elenco(doc.Causale).length ? (doc.Causale as unknown[]).map(testo).filter(Boolean).join(' ') : null,
      ddt,
      collegate: elenco(generali.DatiFattureCollegate).map((c) => ({ numero: testo(c.IdDocumento) ?? '', data: testo(c.Data) })),
      righe,
      riepiloghi: riepiloghi.map((r) => ({ aliquota: r.aliquota, natura: r.natura, imponibile: r.imponibile, imposta: r.imposta })),
      imponibile: imponibile.toFixed(2),
      imposta: imposta.toFixed(2),
      totale: dichiarato !== null ? new Big(dichiarato).toFixed(2) : calcolato.toFixed(2),
      avvisi,
    };
  });
}
