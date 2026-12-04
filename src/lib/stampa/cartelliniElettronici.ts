import type { Libro } from '../calcoli/libro';
import { ALLERGENI, nomeAllergeneIn } from '../dominio';
import { nomeFile, scarica } from '../esporta';
import { dataOra } from '../formato';

// Fase 5c-3 — esportazione per i cartellini elettronici (decisioni del 03/12/2026, docs/piano-fase-5.md punto 4-ter).
// Un file valido per qualsiasi marca: chi carica i cartellini prende le colonne che servono. Una riga per piatto (nel
// libro di tutto il giorno, una per servizio). Colonne: codice fisso del piatto, servizio (se tutto il giorno),
// categoria, nome in ogni lingua, allergeni a parole in italiano e inglese, Sì/No per ognuno dei 14, da verificare,
// ultimo cambio. CSV con il punto e virgola (si apre con Excel in italiano) e codifica UTF-8.

export interface TabellaEsportazione {
  intestazioni: string[];
  righe: string[][];
}

/** @param lingue tutte le lingue in più delle ricette (codice e nome), nell'ordine dell'elenco */
export function tabellaCartellini(libro: Libro, lingue: { codice: string; nome: string }[]): TabellaEsportazione {
  const servizio = !!libro.perServizio;
  const intestazioni = [
    'Codice',
    ...(servizio ? ['Servizio'] : []),
    'Categoria',
    'Nome',
    ...lingue.map((l) => `Nome (${l.nome.toLowerCase()})`),
    'Allergeni',
    'Allergeni (inglese)',
    ...ALLERGENI.map((a) => a.nome),
    'Da verificare',
    'Ultimo cambio',
  ];
  const righe = libro.piatti.map((p) => [
    p.codice,
    ...(servizio ? [p.servizio ?? ''] : []),
    p.categoria,
    p.nome,
    ...lingue.map((l) => p.nomi[l.codice] ?? ''),
    p.allergeni.map((c) => nomeAllergeneIn(c, 'it')).join(', '),
    p.allergeni.map((c) => nomeAllergeneIn(c, 'en')).join(', '),
    ...ALLERGENI.map((a) => (p.allergeni.includes(a.codice) ? 'Sì' : 'No')),
    p.daVerificare ? 'Sì' : 'No',
    p.ultimoCambio ? dataOra(p.ultimoCambio) : '',
  ]);
  return { intestazioni, righe };
}

/** Testo CSV: punto e virgola, virgolette solo dove servono, righe con a capo di Windows. */
export function testoCsv(t: TabellaEsportazione): string {
  const cella = (v: string) => (/[;"\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return [t.intestazioni, ...t.righe].map((r) => r.map(cella).join(';')).join('\r\n') + '\r\n';
}

export function esportaCartelliniCsv(libro: Libro, lingue: { codice: string; nome: string }[], titolo: string): void {
  // il segno iniziale (BOM) fa leggere a Excel le lettere accentate
  const blob = new Blob(['﻿', testoCsv(tabellaCartellini(libro, lingue))], { type: 'text/csv;charset=utf-8' });
  scarica(blob, nomeFile(`Cartellini elettronici ${titolo}`, 'csv'));
}

export async function esportaCartelliniExcel(libro: Libro, lingue: { codice: string; nome: string }[], titolo: string, utente: string): Promise<void> {
  const { default: ExcelJS } = await import('exceljs');
  const t = tabellaCartellini(libro, lingue);
  const file = new ExcelJS.Workbook();
  file.creator = utente;
  // nessuna riga di titolo: la prima riga sono le intestazioni, come vogliono i programmi dei cartellini
  const foglio = file.addWorksheet('Piatti');
  const testa = foglio.addRow(t.intestazioni);
  testa.font = { bold: true };
  for (const r of t.righe) foglio.addRow(r);
  t.intestazioni.forEach((h, i) => {
    const larghezze = [h, ...t.righe.slice(0, 300).map((r) => r[i])].map((s) => s.length);
    foglio.getColumn(i + 1).width = Math.min(50, Math.max(6, ...larghezze) + 2);
  });
  foglio.views = [{ state: 'frozen', ySplit: 1 }];
  const buffer = await file.xlsx.writeBuffer();
  scarica(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), nomeFile(`Cartellini elettronici ${titolo}`, 'xlsx'));
}
