import { Big, daDatabase } from '../decimale';
import { data as fData, euro } from '../formato';

// Voci dell'elenco «da rivedere» a parole (funzioni pure; la lettura è in src/lib/dati/rivedere.ts).

export interface DaRivedere {
  chiave: string;
  struttura_id: string | null;
  cosa: string;
  descrizione: string;
  quando: string;
  autore: string;
  link: string | null;
}

/** Riga letta dal database: il significato dei campi a…f dipende dal tipo (vedi descriviVoce). */
export interface RigaRivedere {
  chiave: string;
  struttura_id: string | null;
  tipo: string;
  id: string;
  quando: string;
  autore: string;
  a: string | null;
  b: string | null;
  c: string | null;
  d: string | null;
  e: string | null;
  f: string | null;
}

const GIORNI_SETT = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
const giornoSett = (d: string) => GIORNI_SETT[new Date(`${d}T12:00:00Z`).getUTCDay()];
const conta = (n: string | null, uno: string, tanti: string) => (Number(n) === 1 ? `1 ${uno}` : `${Number(n ?? 0)} ${tanti}`);

/** Somma di importi del database separati da «;» (big.js, mai number). */
export function sommaImporti(lista: string | null): Big {
  return (lista ?? '').split(';').reduce((s, x) => s.plus(daDatabase(x) ?? 0), new Big(0));
}

/** Fattore di conversione senza zeri inutili, con la virgola: "12.000" → "12", "0.500" → "0,5". */
function numeroSemplice(v: string | null): string {
  const n = daDatabase(v);
  return n ? n.toString().replace('.', ',') : '';
}

/** Prezzo unitario in euro con almeno 2 e al massimo 4 decimali: "4,30 €", "0,1234 €". */
function prezzoBreve(v: Big | null): string {
  if (!v) return '';
  const [i, d = ''] = v.round(4, Big.roundHalfUp).toFixed(4).split('.');
  return `${euro(i).replace(/,00 €$/, '')},${d.replace(/0+$/, '').padEnd(2, '0')} €`;
}

/** Cosa, descrizione e collegamento di una voce, a parole. Funzione pura. */
export function descriviVoce(r: RigaRivedere): DaRivedere {
  const base = { chiave: r.chiave, struttura_id: r.struttura_id, quando: r.quando, autore: r.autore };
  switch (r.tipo) {
    case 'giacenza_iniziale': {
      // a numero, b anno, c data, d righe, e importi
      const numero = r.a ? `n. ${r.b}/${String(r.a).padStart(4, '0')}` : 'numero provvisorio';
      return {
        ...base,
        cosa: 'Giacenza iniziale',
        descrizione: `${numero} del ${fData(r.c)} · ${conta(r.d, 'articolo', 'articoli')} · valore ${euro(sommaImporti(r.e))}`,
        link: `/magazzino/${r.id}`,
      };
    }
    case 'fattura':
      // a fornitore, b numero, c data, d imponibile, e date di arrivo della merce
      return {
        ...base,
        cosa: 'Fattura caricata in magazzino',
        descrizione: `${r.a} n. ${r.b} del ${fData(r.c)} · imponibile ${euro(daDatabase(r.d))}` +
          (r.e ? ` · arrivo merce ${r.e.split(',').sort().map((x) => fData(x)).join(', ')}` : ''),
        link: `/fatture/${r.id}`,
      };
    case 'presenze': {
      // a data, b colazione, c pranzo, d cena, e AI, f stato (nuove | corrette | tolte)
      const giorno = `${giornoSett(r.a!)} ${fData(r.a)}`;
      const cosa = r.f === 'tolte' ? 'Presenze tolte' : r.f === 'corrette' ? 'Presenze corrette' : 'Presenze inserite';
      const numeri = `colazione ${r.b ?? 0} · pranzo ${r.c ?? 0} · cena ${r.d ?? 0} · AI ${r.e ?? 0}`;
      return {
        ...base,
        cosa,
        descrizione: r.f === 'tolte' ? giorno : `${giorno}: ${numeri}`,
        link: `/presenze?mese=${r.a!.slice(0, 7)}&evidenzia=${r.a}`,
      };
    }
    case 'presenze_altre': {
      // 19/10/2026. a data, b nome del tipo (es. Infant), c numero, f stato (nuove | corrette | tolte)
      const giorno = `${giornoSett(r.a!)} ${fData(r.a)}`;
      const cosa = `Presenze ${r.b} ${r.f === 'tolte' ? 'tolte' : r.f === 'corrette' ? 'corrette' : 'inserite'}`;
      return {
        ...base,
        cosa,
        descrizione: r.f === 'tolte' ? giorno : `${giorno}: ${r.b} ${r.c ?? 0}`,
        link: `/presenze?mese=${r.a!.slice(0, 7)}&evidenzia=${r.a}`,
      };
    }
    case 'articolo':
      // a codice, b descrizione, c categoria, d unità di acquisto, e unità di uscita, f fattore
      return {
        ...base,
        cosa: 'Articolo nuovo',
        descrizione: `${r.a} · ${r.b}${r.c ? ` · ${r.c}` : ''} · ` +
          (r.d === r.e || !r.d ? `${r.e}` : `${r.d} da ${numeroSemplice(r.f)} ${r.e}`),
        link: `/articoli?evidenzia=${r.id}`,
      };
    case 'anomalia': {
      // Fase 3c. id fattura; a codice e descrizione, b importo riga, c quantità, d riferimento, e scostamento, f fattura e nota
      const q = daDatabase(r.c);
      const pagato = q && !q.eq(0) ? (daDatabase(r.b) ?? new Big(0)).div(q) : daDatabase(r.b);
      const s = daDatabase(r.e) ?? new Big(0);
      const segno = s.gt(0) ? '+' : s.lt(0) ? '−' : '';
      return {
        ...base,
        cosa: 'Prezzo fuori listino caricato',
        descrizione: `${r.a}: pagato ${prezzoBreve(pagato)} invece di ${prezzoBreve(daDatabase(r.d))} (${segno}${s.abs().toFixed(2).replace(/\.?0+$/, '').replace('.', ',')}%) · ${r.f}`,
        link: `/fatture/${r.id}?evidenzia=${r.chiave.slice(4)}`,
      };
    }
    case 'prezzo_fattura':
      // Fase 3c. id listino; a codice, b descrizione, c prezzo, d unità, e listino
      return {
        ...base,
        cosa: 'Articolo aggiunto al listino',
        descrizione: `${r.a}${r.b ? ` · ${r.b}` : ''} · ${prezzoBreve(daDatabase(r.c))}${r.d ? ` / ${r.d}` : ''} · ${r.e}`,
        link: `/listini/${r.id}?evidenzia=${encodeURIComponent(r.a ?? '')}`,
      };
    case 'quantita_ddt': {
      // Fase 3d. id fattura; a codice e descrizione, b quantità dei DDT (unità di uscita), c quantità in fattura, d sua unità,
      // e unità di uscita dell'articolo, f fornitore e numero della fattura
      return {
        ...base,
        cosa: 'Quantità diversa tra DDT e fattura',
        descrizione: `${r.a}: DDT ${numeroSemplice(r.b)} ${r.e ?? ''}, fattura ${numeroSemplice(r.c)} ${r.d ?? ''} (vale la fattura) · ${r.f}`,
        link: `/fatture/${r.id}?evidenzia=${r.chiave.slice(4)}`,
      };
    }
    case 'ddt_non_fatturato':
      // Fase 3d. id DDT; a codice e descrizione, b quantità, c unità, d numero del DDT, e sua data, f fattura abbinata
      return {
        ...base,
        cosa: 'Merce del DDT non in fattura',
        descrizione: `${r.a}: ${numeroSemplice(r.b)} ${r.c ?? ''} del DDT n. ${r.d} del ${fData(r.e)}, non riportata nella fattura ${r.f} (valore provvisorio)`,
        link: `/magazzino/${r.id}`,
      };
    case 'nota_credito':
      // Fase 3e. id nota; a fornitore, b numero, c data, d imponibile, e fatture su cui è andato l'abbuono, f tipo della nota
      if (r.f === 'merce_resa') {
        return {
          ...base,
          cosa: 'Nota di credito abbinata al reso',
          descrizione: `${r.a} n. ${r.b} del ${fData(r.c)} · valore riconosciuto ${euro(daDatabase(r.d)?.abs() ?? null)}`,
          link: `/fatture/${r.id}`,
        };
      }
      return {
        ...base,
        cosa: 'Nota di credito applicata',
        descrizione: `${r.a} n. ${r.b} del ${fData(r.c)} · abbuono ${euro(daDatabase(r.d))}${r.e ? ` sulle fatture ${r.e.split(',').join(', ')}` : ''}`,
        link: `/fatture/${r.id}`,
      };
    case 'reso_reparto': {
      // Fase 4a. a numero, b anno, c data, d righe, e reparto, f valori delle righe (negativi: speso che cala)
      const numero = r.a ? `n. ${r.b}/${String(r.a).padStart(4, '0')}` : 'numero provvisorio';
      return {
        ...base,
        cosa: 'Reso dal reparto',
        descrizione: `${numero} del ${fData(r.c)} · da ${r.e ?? ''} · ${conta(r.d, 'articolo', 'articoli')} · rientrano ${euro(sommaImporti(r.f).abs())}`,
        link: `/magazzino/${r.id}`,
      };
    }
    case 'reso_fornitore':
    case 'distruzione': {
      // Fase 3f. a numero, b anno, c data, d righe, e fornitore (reso) o motivo (distruzione), f costi delle righe
      const numero = r.a ? `n. ${r.b}/${String(r.a).padStart(4, '0')}` : 'numero provvisorio';
      const reso = r.tipo === 'reso_fornitore';
      return {
        ...base,
        cosa: reso ? 'Reso al fornitore' : 'Distruzione di merce',
        descrizione: `${numero} del ${fData(r.c)} · ${reso ? `a ${r.e ?? ''}` : `motivo: ${r.e ?? ''}`} · ${conta(r.d, 'articolo', 'articoli')}` +
          ` · costo ${euro(sommaImporti(r.f))}`,
        link: `/magazzino/${r.id}`,
      };
    }
    case 'ingrediente':
      // Fase 5a. id ingrediente; a nome, b prodotti collegati, c stato (nuovo | cambiato | disattivato)
      return {
        ...base,
        cosa: r.c === 'disattivato' ? 'Ingrediente disattivato dallo chef' : r.c === 'cambiato' ? 'Ingrediente cambiato dallo chef' : 'Ingrediente nuovo dello chef',
        descrizione: `${r.a ?? ''} · ${r.b ? `prodotti: ${r.b}` : 'nessun prodotto collegato'}`,
        link: `/ingredienti?evidenzia=${r.id}`,
      };
    case 'motivo':
      return { ...base, cosa: 'Motivo di distruzione nuovo', descrizione: r.a ?? '', link: null };
    case 'categoria':
      return { ...base, cosa: 'Categoria nuova', descrizione: r.a ?? '', link: `/categorie?evidenzia=${r.id}` };
    default:
      return { ...base, cosa: 'Unità di misura nuova', descrizione: r.a ?? '', link: null };
  }
}
