// Estrae il contenuto firmato (l'XML della fattura) da un file .p7m:
// busta CMS «SignedData» in codifica DER o BER (anche con lunghezze
// indefinite e contenuto spezzato in blocchi), oppure la stessa in base64.
// La firma NON viene verificata: la verifica legale la fa già lo SdI.

interface Nodo {
  classe: number; // 0 universale, 2 contesto
  costruito: boolean;
  numero: number; // numero del tag
  inizio: number; // primo byte del contenuto
  fine: number; // primo byte dopo il contenuto (escluso il terminatore 00 00)
  dopo: number; // primo byte dopo il nodo intero
}

const OID_SIGNED_DATA = [0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x07, 0x02]; // 1.2.840.113549.1.7.2

function errore(): never {
  throw new Error('Il file .p7m non è una busta firmata leggibile (CMS SignedData).');
}

function leggiNodo(b: Uint8Array, pos: number, limite: number): Nodo {
  if (pos + 2 > limite) errore();
  const t = b[pos++];
  const classe = t >> 6;
  const costruito = (t & 0x20) !== 0;
  let numero = t & 0x1f;
  if (numero === 0x1f) {
    numero = 0;
    let c: number;
    do {
      if (pos >= limite) errore();
      c = b[pos++];
      numero = (numero << 7) | (c & 0x7f);
    } while (c & 0x80);
  }
  if (pos >= limite) errore();
  const l = b[pos++];
  if (l === 0x80) {
    // lunghezza indefinita (BER): il contenuto finisce al terminatore 00 00
    if (!costruito) errore();
    const inizio = pos;
    let p = pos;
    while (true) {
      if (p + 2 > limite) errore();
      if (b[p] === 0 && b[p + 1] === 0) return { classe, costruito, numero, inizio, fine: p, dopo: p + 2 };
      p = leggiNodo(b, p, limite).dopo;
    }
  }
  let lunghezza = l;
  if (l & 0x80) {
    const n = l & 0x7f;
    if (n > 4 || pos + n > limite) errore();
    lunghezza = 0;
    for (let i = 0; i < n; i++) lunghezza = lunghezza * 256 + b[pos++];
  }
  if (pos + lunghezza > limite) errore();
  return { classe, costruito, numero, inizio: pos, fine: pos + lunghezza, dopo: pos + lunghezza };
}

function figli(b: Uint8Array, n: Nodo): Nodo[] {
  const out: Nodo[] = [];
  for (let p = n.inizio; p < n.fine; ) {
    const f = leggiNodo(b, p, n.fine);
    out.push(f);
    p = f.dopo;
  }
  return out;
}

/** Contenuto di un OCTET STRING, anche spezzato in blocchi (BER costruito). */
function ottetti(b: Uint8Array, n: Nodo): Uint8Array[] {
  if (n.classe !== 0 || n.numero !== 4) errore();
  if (!n.costruito) return [b.subarray(n.inizio, n.fine)];
  return figli(b, n).flatMap((f) => ottetti(b, f));
}

function unisci(parti: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parti.reduce((s, p) => s + p.length, 0));
  let i = 0;
  for (const p of parti) {
    out.set(p, i);
    i += p.length;
  }
  return out;
}

/** Il p7m in base64 (anche con intestazioni «-----BEGIN …-----») torna binario. */
function daBase64SeServe(b: Uint8Array): Uint8Array {
  if (b[0] === 0x30) return b; // inizia già con una SEQUENCE: è binario
  const testo = new TextDecoder('latin1').decode(b).replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(testo)) errore();
  const bin = atob(testo);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function estraiDaP7m(file: Uint8Array): Uint8Array {
  const b = daBase64SeServe(file);
  // ContentInfo ::= SEQUENCE { contentType OID, [0] EXPLICIT content }
  const radice = leggiNodo(b, 0, b.length);
  const [tipo, contenuto] = figli(b, radice);
  if (!tipo || tipo.numero !== 6 || !contenuto) errore();
  const oid = b.subarray(tipo.inizio, tipo.fine);
  if (oid.length !== OID_SIGNED_DATA.length || OID_SIGNED_DATA.some((x, i) => oid[i] !== x)) errore();
  // SignedData ::= SEQUENCE { version, digestAlgorithms, encapContentInfo, … }
  const [signedData] = figli(b, contenuto);
  const parti = figli(b, signedData);
  const encap = parti[2];
  if (!encap) errore();
  // EncapsulatedContentInfo ::= SEQUENCE { eContentType OID, [0] EXPLICIT OCTET STRING }
  const [, econtent] = figli(b, encap);
  if (!econtent || econtent.classe !== 2) errore(); // firma «staccata»: il contenuto non c'è
  const [octet] = figli(b, econtent);
  return unisci(ottetti(b, octet));
}
