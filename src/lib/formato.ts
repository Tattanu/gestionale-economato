import { Big, daDatabase } from './decimale';

// Visualizzazione all'italiana: 1.234,56 € — date GG/MM/AAAA, fuso Europe/Rome.

export const FUSO = 'Europe/Rome';

function raggruppa(intero: string): string {
  return intero.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Numero con decimali fissi: 1234.5 → "1.234,50". Non usa mai la virgola mobile. */
export function numero(valore: Big | string | null | undefined, decimali = 2): string {
  const v = valore instanceof Big ? valore : daDatabase(valore ?? null);
  if (v === null) return '';
  const fisso = v.toFixed(decimali, Big.roundHalfUp);
  const negativo = fisso.startsWith('-') && /[1-9]/.test(fisso);
  const [intero, dec] = fisso.replace('-', '').split('.');
  return (negativo ? '−' : '') + raggruppa(intero) + (dec ? ',' + dec : '');
}

/** Importo in euro: "1.234,56 €". */
export function euro(valore: Big | string | null | undefined): string {
  const n = numero(valore, 2);
  return n === '' ? '' : `${n} €`;
}

/** Quantità: fino a 3 decimali, senza zeri finali inutili ("2,5"). */
export function quantita(valore: Big | string | null | undefined): string {
  const n = numero(valore, 3);
  return n.includes(',') ? n.replace(/0+$/, '').replace(/,$/, '') : n;
}

/** Prezzo unitario come in fattura: almeno 2 decimali, fino a 8 senza zeri finali ("21,12345678", "2,40"). */
export function prezzo(valore: Big | string | null | undefined): string {
  const n = numero(valore, 8);
  if (!n.includes(',')) return n;
  const [i, d] = n.split(',');
  return `${i},${d.replace(/0+$/, '').padEnd(2, '0')}`;
}

const fmtData = new Intl.DateTimeFormat('it-IT', {
  timeZone: FUSO,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});
const fmtOra = new Intl.DateTimeFormat('it-IT', {
  timeZone: FUSO,
  hour: '2-digit',
  minute: '2-digit',
});

function comeData(v: string | Date): Date {
  if (v instanceof Date) return v;
  // "2026-10-13" (solo data) va letta come giorno di calendario, non come UTC
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const [a, m, g] = v.split('-').map(Number);
    return new Date(Date.UTC(a, m - 1, g, 12));
  }
  // PowerSync usa "AAAA-MM-GG hh:mm:ss.sssZ" (spazio al posto della T)
  return new Date(v.replace(' ', 'T'));
}

/** "13/10/2026" */
export function data(v: string | Date | null | undefined): string {
  return v ? fmtData.format(comeData(v)) : '';
}

/** "13/10/2026 14:05" */
export function dataOra(v: string | Date | null | undefined): string {
  if (!v) return '';
  const d = comeData(v);
  return `${fmtData.format(d)} ${fmtOra.format(d)}`;
}

/** Data di oggi a Roma in formato database "AAAA-MM-GG". */
export function oggiRoma(adesso: Date = new Date()): string {
  const p = new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(adesso);
  return p; // en-CA produce già AAAA-MM-GG
}
