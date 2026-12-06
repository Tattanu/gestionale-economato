import { data as fData, euro } from '../formato';
import { NESSUNA, linkDocumenti } from '../dati/filtriDocumenti';
import type { QuadroStruttura } from '../dati/principale';

// Segnalazioni (scelte dell'utente del 06/12/2026): tutto ciò che chiede un intervento o attenzione, in un solo elenco.
// - «Oggi» mostra una riga generica per categoria che porta alla pagina dove si risolve; lì le voci sono in evidenza.
// - La pagina d'area mostra in cima le segnalazioni delle sue pagine, con il dettaglio.
// - Menu, barra in basso e schede delle pagine hanno un pallino con il numero, del colore della più importante:
//   rosso = molto importante (soldi da recuperare, sicurezza dei clienti, dati non arrivati al server), arancio =
//   da fare, giallo = da tenere d'occhio. Solo le cose molto importanti accendono il rosso, per non allarmare.

export type Livello = 'rosso' | 'arancio' | 'giallo';

export interface Segnalazione {
  chiave: string;
  livello: Livello;
  n: number;
  /** nome generico della categoria, per «Oggi» */
  titolo: string;
  /** frase con i particolari (il più vecchio, l'importo…), per la pagina d'area */
  dettaglio: string;
  /** dove si risolve */
  link: string;
  /** etichetta del tasto */
  azione: string;
  /** voce del menu che riceve il pallino ('/' = «Oggi») */
  pagina: string;
}

const PESO: Record<Livello, number> = { rosso: 3, arancio: 2, giallo: 1 };

/** Pallino di un gruppo di segnalazioni: somma dei numeri e colore della più importante (null se non ce ne sono). */
export function riassumi(s: Segnalazione[]): { n: number; livello: Livello } | null {
  if (!s.length) return null;
  const livello = s.reduce<Livello>((m, x) => (PESO[x.livello] > PESO[m] ? x.livello : m), 'giallo');
  return { n: s.reduce((t, x) => t + x.n, 0), livello };
}

/** Segnalazioni di una pagina del menu (anche con parametri: conta la pagina base). */
export function diPagina(s: Segnalazione[], link: string): Segnalazione[] {
  return s.filter((x) => x.pagina === link);
}

/** Segnalazioni delle pagine di un'area che il ruolo vede (le pagine dell'area sono già filtrate per ruolo). */
export function diArea(s: Segnalazione[], area: { pagine: { link: string }[] } | undefined): Segnalazione[] {
  return area ? s.filter((x) => area.pagine.some((p) => p.link === x.pagina)) : [];
}

const piu = (n: number, uno: string, tanti: string) => (n === 1 ? `1 ${uno}` : `${n} ${tanti}`);

/** Elenco delle segnalazioni della struttura scelta (funzione pura, provata con i test unitari). */
export function calcolaSegnalazioni(d: {
  q: QuadroStruttura | null;
  oggi: string;
  scrive: boolean;
  scrivePresenze: boolean;
  gestisceStruttura: boolean;
  respinti: number;
  avvisiAllergeni: number;
  daVerificare: number;
  daRivedere: number;
  inventarioAperto: string | null;
}): Segnalazione[] {
  const { q, oggi } = d;
  const s: Segnalazione[] = [];
  if (d.respinti) {
    s.push({
      chiave: 'respinti', livello: 'rosso', n: d.respinti, titolo: 'Operazioni respinte dal server',
      dettaglio: `${piu(d.respinti, 'operazione respinta', 'operazioni respinte')} dal server su questo dispositivo: non sono perse, vanno sistemate.`,
      link: '/respinti', azione: 'Risolvi', pagina: '/respinti',
    });
  }
  if (d.avvisiAllergeni) {
    s.push({
      chiave: 'allergeni-piatti', livello: 'rosso', n: d.avvisiAllergeni, titolo: 'Allergeni dei piatti cambiati',
      dettaglio: `${piu(d.avvisiAllergeni, 'piatto ha', 'piatti hanno')} cambiato allergeni: controlla il libro allergeni e i cartellini.`,
      link: '/libro-allergeni', azione: 'Controlla', pagina: '/libro-allergeni',
    });
  }
  if (q && d.scrive) {
    if (q.ddtInRitardo.length) {
      const x = q.ddtInRitardo[0];
      s.push({
        chiave: 'ddt', livello: 'rosso', n: q.ddtInRitardo.length, titolo: 'DDT senza fattura, in ritardo',
        dettaglio: `${piu(q.ddtInRitardo.length, 'DDT', 'DDT')} senza fattura oltre la fine del mese successivo (il più vecchio: ${x.fornitore}, n. ${x.numero_ddt} del ${fData(x.data)}): sollecita la fattura al fornitore. La merce vale ancora l'ultimo costo noto (provvisorio).`,
        link: linkDocumenti({ dal: x.data, al: oggi, tipo: 'carico_ddt' }), azione: 'Vedi i DDT', pagina: '/magazzino',
      });
    }
    if (q.resiInRitardo.length) {
      const x = q.resiInRitardo[0];
      s.push({
        chiave: 'resi', livello: 'rosso', n: q.resiInRitardo.length, titolo: 'Resi senza nota di credito, in ritardo',
        dettaglio: `${piu(q.resiInRitardo.length, 'reso', 'resi')} al fornitore senza nota di credito oltre la fine del mese successivo (il più vecchio: ${x.fornitore}, del ${fData(x.data)}): sollecita la nota al fornitore.`,
        link: linkDocumenti({ dal: x.data, al: oggi, tipo: 'reso_fornitore' }), azione: 'Vedi i resi', pagina: '/magazzino',
      });
    }
    // giorni con qualche presenza da inserire (anche dei tipi nuovi)
    const giorni = [...new Set([...q.presenzeMancanti, ...q.altreMancanti.flatMap((m) => m.giorni)])].sort();
    if (giorni.length) {
      const altre = q.altreMancanti.map((m) => m.nome).join(', ');
      s.push({
        chiave: 'presenze', livello: 'arancio', n: giorni.length, titolo: 'Giorni senza presenze',
        dettaglio: (giorni.length === 1 ? `Mancano le presenze del ${fData(giorni[0])}` : `Mancano le presenze di ${giorni.length} giorni (l'ultimo: ${fData(giorni[giorni.length - 1])})`)
          + (altre ? ` (anche ${altre}).` : '.'),
        link: `/presenze?mese=${giorni[0].slice(0, 7)}`, azione: d.scrivePresenze ? 'Inserisci le presenze' : 'Vedi', pagina: '/presenze',
      });
    }
    if (q.fatture.length) {
      const x = q.fatture[0];
      s.push({
        chiave: 'fatture', livello: 'arancio', n: q.fatture.length, titolo: 'Fatture da caricare',
        dettaglio: `${piu(q.fatture.length, 'fattura da caricare', 'fatture da caricare')} in magazzino (la più vecchia: ${x.fornitore}, ${fData(x.data)}).`,
        link: '/fatture', azione: 'Vedi le fatture', pagina: '/fatture',
      });
    }
    if (q.noteResoDaAbbinare.length) {
      const x = q.noteResoDaAbbinare[0];
      s.push({
        chiave: 'note-reso', livello: 'arancio', n: q.noteResoDaAbbinare.length, titolo: 'Note di merce resa da abbinare',
        dettaglio: `${piu(q.noteResoDaAbbinare.length, 'nota di credito', 'note di credito')} per merce resa da abbinare al DDT di reso (${x.fornitore}, n. ${x.numero} del ${fData(x.data)}).`,
        link: q.noteResoDaAbbinare.length === 1 ? `/fatture/${x.id}` : '/fatture', azione: q.noteResoDaAbbinare.length === 1 ? 'Apri la nota' : 'Vedi le note', pagina: '/fatture',
      });
    }
    if (q.nonAttribuite) {
      s.push({
        chiave: 'non-attribuito', livello: 'arancio', n: q.nonAttribuite, titolo: 'Speso senza destinazione',
        dettaglio: `${piu(q.nonAttribuite, 'riga', 'righe')} di speso senza destinazione (${euro(q.nonAttribuitoValore)}): non contano in nessun budget.`,
        link: linkDocumenti({ dal: q.dal, al: oggi, dest: [NESSUNA] }), azione: d.gestisceStruttura ? 'Vedi e attribuisci' : 'Vedi', pagina: '/magazzino',
      });
    }
    if (q.provvisori) {
      s.push({
        chiave: 'provvisori', livello: 'giallo', n: q.provvisori, titolo: 'Valori provvisori',
        dettaglio: `${piu(q.provvisori, 'uscita', 'uscite')} con valore provvisorio: è uscita più merce di quella in giacenza. Il valore si ricalcola quando la merce viene caricata.`,
        link: linkDocumenti({ dal: q.dal, al: oggi, provv: true }), azione: 'Vedi', pagina: '/magazzino',
      });
    }
    if (d.inventarioAperto) {
      s.push({
        chiave: 'inventario', livello: 'giallo', n: 1, titolo: 'Inventario del magazzino aperto',
        dettaglio: 'Un inventario del magazzino è aperto: finisci di contare; lo chiude l\'economo.',
        link: `/magazzino/${d.inventarioAperto}`, azione: 'Continua', pagina: '/magazzino',
      });
    }
  }
  if (d.daVerificare) {
    s.push({
      chiave: 'allergeni-prodotti', livello: 'giallo', n: d.daVerificare, titolo: 'Prodotti con allergeni da verificare',
      dettaglio: `${piu(d.daVerificare, 'prodotto alimentare ha', 'prodotti alimentari hanno')} gli allergeni ancora da verificare sulla scheda tecnica.`,
      link: '/allergeni', azione: 'Verifica', pagina: '/allergeni',
    });
  }
  if (d.daRivedere) {
    s.push({
      chiave: 'rivedere', livello: 'giallo', n: d.daRivedere, titolo: 'Da rivedere',
      dettaglio: `${piu(d.daRivedere, 'cosa fatta', 'cose fatte')} da altri da quando hai guardato l'ultima volta.`,
      link: '/#rivedere', azione: 'Rivedi', pagina: '/',
    });
  }
  return s;
}
