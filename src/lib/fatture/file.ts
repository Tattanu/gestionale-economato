import { unzipSync } from 'fflate';
import { leggiFatturaPA, type FatturaLetta } from './fatturapa';
import { estraiDaP7m } from './p7m';

// Dai file scelti dall'operatore (.xml, .p7m, .zip, anche molti insieme)
// alle fatture lette, con l'impronta digitale del file (per i doppioni).
// Tutto avviene sul dispositivo: funziona anche senza rete.

export interface FileFattura {
  /** nome del file (per gli archivi: «archivio.zip › fattura.xml») */
  nome: string;
  formato: 'xml' | 'p7m';
  /** il file come ricevuto (da archiviare) */
  originale: Uint8Array;
  /** SHA-256 del file come ricevuto, in esadecimale */
  impronta: string;
  fatture: FatturaLetta[];
}

export interface FileScartato {
  nome: string;
  motivo: string;
}

export async function improntaSha256(b: Uint8Array): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', b as BufferSource);
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

/** Testo dell'XML secondo la codifica dichiarata (UTF-8 se manca; anche ISO-8859-1 e UTF-16). */
export function decodificaXml(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  const testa = new TextDecoder('latin1').decode(b.subarray(0, 200));
  const cod = /encoding\s*=\s*["']([^"']+)["']/i.exec(testa)?.[1]?.toLowerCase() ?? 'utf-8';
  try {
    return new TextDecoder(cod).decode(b).replace(/^﻿/, '');
  } catch {
    return new TextDecoder('utf-8').decode(b).replace(/^﻿/, '');
  }
}

const estensione = (nome: string) => nome.toLowerCase().split('.').pop() ?? '';
const eZip = (b: Uint8Array) => b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;

/**
 * Legge un file scelto: un .zip si apre (anche annidato), un .p7m si sbusta,
 * un .xml si legge. Restituisce le fatture trovate e i file scartati con il motivo.
 */
export async function leggiFile(nome: string, b: Uint8Array): Promise<{ letti: FileFattura[]; scartati: FileScartato[] }> {
  const letti: FileFattura[] = [];
  const scartati: FileScartato[] = [];
  const est = estensione(nome);

  if (est === 'zip' || eZip(b)) {
    let voci: Record<string, Uint8Array>;
    try {
      voci = unzipSync(b);
    } catch {
      return { letti, scartati: [{ nome, motivo: 'Archivio .zip non leggibile.' }] };
    }
    const nomi = Object.keys(voci).filter((n) => !n.endsWith('/') && !n.startsWith('__MACOSX/')).sort();
    if (nomi.length === 0) scartati.push({ nome, motivo: 'Archivio .zip vuoto.' });
    for (const n of nomi) {
      const dentro = await leggiFile(`${nome} › ${n.split('/').pop()}`, voci[n]);
      letti.push(...dentro.letti);
      scartati.push(...dentro.scartati);
    }
    return { letti, scartati };
  }

  // un .p7m vero inizia con una SEQUENCE ASN.1 (0x30) o è in base64; gli XML iniziano con «<»
  const p7m = est === 'p7m' || (b[0] === 0x30 && est !== 'xml');
  if (!p7m && est !== 'xml') {
    return { letti, scartati: [{ nome, motivo: 'Formato non riconosciuto: servono file .xml, .p7m o .zip.' }] };
  }
  try {
    const xml = decodificaXml(p7m ? estraiDaP7m(b) : b);
    const fatture = leggiFatturaPA(xml);
    letti.push({ nome, formato: p7m ? 'p7m' : 'xml', originale: b, impronta: await improntaSha256(b), fatture });
  } catch (e) {
    scartati.push({ nome, motivo: (e as Error).message });
  }
  return { letti, scartati };
}

/** Impronta di una singola fattura: quella del file, con «#n» se il file ne contiene più d'una. */
export function improntaFattura(f: FileFattura, indice: number): string {
  return f.fatture.length > 1 ? `${f.impronta}#${indice + 1}` : f.impronta;
}

export function base64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
