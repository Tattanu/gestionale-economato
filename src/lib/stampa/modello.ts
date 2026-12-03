import { Big, daDatabase } from '../decimale';
import { DESTINAZIONI, TIPI_DOCUMENTO, VENDITA_DIRETTA, type TipoDocumento } from '../dominio';
import { nomeTipoDocumento, type DdtLetto, type RiepilogoIva, type Sconto } from '../fatture/fatturapa';
import { data as fData, dataOra, euro, numero, prezzo, quantita } from '../formato';

// Stampa completa di un documento (decisioni del 15/10/2026): testata con i dati societari della
// struttura, corpo con le righe, piede con totali, riepiloghi, note e firme. Qui solo il «modello»
// (funzioni pure, provate dai test); il disegno del PDF è in pdf.ts.

export interface Blocco {
  titolo: string;
  righe: string[];
}

export interface Tabella {
  titolo?: string;
  colonne: { titolo: string; destra?: boolean; larghezza?: number }[];
  righe: string[][];
}

export interface ModelloStampa {
  /** es. «Documento di spostamento» */
  titolo: string;
  /** es. «n. 2026/0261 del 14/10/2026» */
  estremi: string;
  /** chi emette il documento (testata, ripetuta su ogni pagina) */
  emittente: Blocco;
  /** chi riceve (reparto, cliente…), solo sulla prima pagina */
  destinatario?: Blocco;
  /** dati del documento: reparto, consegna, DDT, causale… */
  campi: { etichetta: string; valore: string }[];
  corpo: Tabella;
  totali: { etichetta: string; valore: string; forte?: boolean }[];
  /** riepiloghi sotto i totali (IVA, destinazioni) */
  riepiloghi: Tabella[];
  note: string[];
  firme: string[];
  /** motivo, se il documento è annullato (scritta ANNULLATO su ogni pagina) */
  annullato: string | null;
  nomeFile: string;
}

export interface DatiStruttura {
  codice: string;
  nome: string;
  societa_ragione_sociale: string | null;
  societa_sede: string | null;
  societa_partita_iva: string | null;
  societa_codice_fiscale: string | null;
  telefono: string | null;
  email: string | null;
  pec: string | null;
  codice_sdi: string | null;
  indirizzo: string | null;
}

const unisci = (parti: (string | null | undefined | false)[], sep = ' · ') => parti.filter(Boolean).join(sep);

/** Testata con i dati societari della struttura (quelli disponibili). */
export function bloccoSocieta(s: DatiStruttura, titolo: string): Blocco {
  const righe = [
    s.societa_ragione_sociale ?? `${s.nome} (dati societari non compilati)`,
    s.societa_sede ? `Sede legale: ${s.societa_sede}` : null,
    unisci([s.societa_partita_iva && `P.IVA ${s.societa_partita_iva}`, s.societa_codice_fiscale && s.societa_codice_fiscale !== s.societa_partita_iva && `C.F. ${s.societa_codice_fiscale}`]),
    unisci([s.telefono && `Tel. ${s.telefono}`, s.email && `Email ${s.email}`]),
    unisci([s.pec && `PEC ${s.pec}`, s.codice_sdi && `Codice SDI ${s.codice_sdi}`]),
    unisci([`Struttura: ${s.nome} (${s.codice})`, s.indirizzo]),
  ].filter((r): r is string => Boolean(r));
  return { titolo, righe };
}

const nomeFile = (titolo: string, estremi: string) =>
  `${titolo} ${estremi}`.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim() + '.pdf';

const etichettaDestinazione = (d: string | null, nomi: Record<string, string> = {}) =>
  d === null ? 'non attribuita' : d === VENDITA_DIRETTA.valore ? 'vendita diretta bar' : (nomi[d] ?? DESTINAZIONI.find((x) => x.valore === d)?.etichetta ?? d);

// ---------------------------------------------------------------------
// Documenti di magazzino
// ---------------------------------------------------------------------

export interface DocMagazzino {
  tipo: TipoDocumento;
  numero: number | null;
  anno: number | null;
  data: string;
  reparto: string | null;
  consegnato_da: string | null;
  ricevuto_da: string | null;
  note: string | null;
  annullato: boolean;
  motivo_annullo: string | null;
  /** «carico da fattura», e «carico da DDT» abbinato */
  fattura?: { numero: string; data: string; fornitore: string } | null;
  /** solo «carico da DDT» (Fase 3d) */
  ddt?: { numero: string; fornitore: string } | null;
  /** Fase 3f: DDT di reso al fornitore (destinatario e dati di trasporto, tutti facoltativi) */
  reso?: {
    fornitore: string;
    indirizzo: string | null;
    nota: { numero: string; data: string } | null;
    causale: string | null;
    trasportatore: string | null;
    ritiro_il: string | null;
    colli: number | null;
    peso: string | null;
    aspetto_beni: string | null;
    porto: string | null;
  } | null;
  /** Fase 3f: motivo della distruzione */
  motivo?: string | null;
}

export interface RigaMagazzino {
  codice: string;
  descrizione: string;
  quantita: string;
  unita: string;
  quantita_uscita: string | null;
  um_uscita: string;
  destinazione: string | null;
  /** carichi: valore della riga; scarichi: valore FIFO/FEFO dal server (o null se non ancora calcolato) */
  valore: string | null;
  provvisorio: boolean;
  scadenza: string | null;
  lotto: string | null;
  annullata: boolean;
}

export function estremiDocumento(d: { numero: number | null; anno: number | null; data: string }): string {
  return `${d.numero ? `n. ${d.anno}/${String(d.numero).padStart(4, '0')}` : 'numero provvisorio'} del ${fData(d.data)}`;
}

export function modelloMagazzino(
  doc: DocMagazzino,
  righe: RigaMagazzino[],
  struttura: DatiStruttura,
  /** nomiDestinazioni: nome dei budget per codice (anche quelli creati dall'amministratore, es. Biberoneria) */
  opzioni: { conValori: boolean; nomiDestinazioni?: Record<string, string> },
): ModelloStampa {
  const info = TIPI_DOCUMENTO[doc.tipo];
  const carico = info.carico;
  const conValori = carico || opzioni.conValori;
  const nomeDest = (d: string | null) => etichettaDestinazione(d, opzioni.nomiDestinazioni);
  const attive = righe.filter((r) => !r.annullata);
  const estremi = estremiDocumento(doc);
  const conDestinazione = doc.tipo === 'spostamento' || doc.tipo === 'distruzione' || doc.tipo === 'reso_reparto';
  const reso = doc.tipo === 'reso_fornitore' ? doc.reso ?? null : null;
  const conLotti = carico && attive.some((r) => r.scadenza || r.lotto);

  const colonne: Tabella['colonne'] = [
    { titolo: 'N.', destra: true, larghezza: 8 },
    { titolo: 'Codice', larghezza: 22 },
    { titolo: 'Descrizione' },
    { titolo: 'Quantità', destra: true, larghezza: 20 },
    { titolo: 'U.M.', larghezza: 12 },
    ...(conDestinazione ? [{ titolo: 'Destinazione', larghezza: 28 }] : []),
    ...(carico ? [{ titolo: 'Prezzo unit.', destra: true, larghezza: 22 }] : []),
    ...(conLotti ? [{ titolo: 'Scadenza / lotto', larghezza: 26 }] : []),
    ...(conValori ? [{ titolo: 'Valore', destra: true, larghezza: 24 }] : []),
  ];

  let totale = new Big(0);
  let provvisori = 0;
  let mancanti = 0;
  let senzaPrezzo = 0;
  const perDestinazione = new Map<string, Big>();
  const corpo = attive.map((r, i) => {
    const q = daDatabase(r.quantita) ?? new Big(0);
    const v = daDatabase(r.valore);
    if (v) totale = totale.plus(v);
    else if (doc.tipo === 'carico_ddt') senzaPrezzo++;
    else mancanti++;
    if (v && r.provvisorio) provvisori++;
    if (v && conDestinazione) perDestinazione.set(r.destinazione ?? '', (perDestinazione.get(r.destinazione ?? '') ?? new Big(0)).plus(v));
    // quantità nell'unità scritta; se diversa dall'unità di uscita, anche la conversione
    const qTesto = r.unita !== r.um_uscita && r.quantita_uscita ? `${quantita(q)} (= ${quantita(r.quantita_uscita)} ${r.um_uscita})` : quantita(q);
    return [
      String(i + 1),
      r.codice,
      r.descrizione,
      qTesto,
      r.unita,
      ...(conDestinazione ? [nomeDest(r.destinazione)] : []),
      ...(carico ? [v && q.gt(0) ? prezzo(v.div(q).round(4)) : ''] : []),
      ...(conLotti ? [unisci([r.scadenza && fData(r.scadenza), r.lotto], ' / ')] : []),
      ...(conValori ? [v ? `${euro(v)}${r.provvisorio ? ' *' : ''}` : doc.tipo === 'carico_ddt' ? 'senza prezzo' : 'da calcolare'] : []),
    ];
  });

  const sePresente = (etichetta: string, valore: string | number | null | undefined) =>
    valore === null || valore === undefined || valore === '' ? [] : [{ etichetta, valore: String(valore) }];
  const campi = [
    ...(doc.ddt ? [{ etichetta: 'DDT', valore: `n. ${doc.ddt.numero} del ${fData(doc.data)} · ${doc.ddt.fornitore}` }] : []),
    ...(doc.fattura ? [{ etichetta: reso ? "Fattura d'acquisto" : 'Fattura', valore: `${doc.fattura.numero} del ${fData(doc.fattura.data)} · ${doc.fattura.fornitore}` }] : []),
    ...(reso
      ? [
          ...sePresente('Causale del trasporto', reso.causale),
          ...sePresente('Trasportatore', reso.trasportatore),
          ...sePresente('Data e ora del ritiro', reso.ritiro_il && dataOra(reso.ritiro_il)),
          ...sePresente('Colli', reso.colli),
          ...sePresente('Peso', reso.peso),
          ...sePresente('Aspetto dei beni', reso.aspetto_beni),
          ...sePresente('Porto', reso.porto),
          ...(reso.nota ? [{ etichetta: 'Nota di credito', valore: `${reso.nota.numero} del ${fData(reso.nota.data)}` }] : []),
        ]
      : []),
    ...sePresente('Motivo', doc.tipo === 'distruzione' ? doc.motivo : null),
    ...(doc.reparto ? [{ etichetta: doc.tipo === 'reso_reparto' ? 'Reparto che restituisce' : 'Reparto che riceve', valore: doc.reparto }] : []),
    ...(doc.tipo === 'spostamento' || doc.tipo === 'scarico_consumo'
      ? [{ etichetta: 'Consegna', valore: doc.consegnato_da ?? '' }, { etichetta: 'Riceve', valore: doc.ricevuto_da ?? '' }]
      : doc.tipo === 'reso_reparto'
        ? [{ etichetta: 'Riporta', valore: doc.ricevuto_da ?? '' }, { etichetta: 'Riceve in magazzino', valore: doc.consegnato_da ?? '' }]
        : []),
    { etichetta: 'Righe', valore: `${attive.length}${righe.length > attive.length ? ` (più ${righe.length - attive.length} annullate, non stampate)` : ''}` },
  ];

  const note: string[] = [];
  if (doc.note) note.push(`Note: ${doc.note}`);
  if (senzaPrezzo) {
    note.push(`${senzaPrezzo} ${senzaPrezzo === 1 ? 'riga senza prezzo' : 'righe senza prezzo'}: in magazzino valgono l'ultimo costo noto (provvisorio) fino alla fattura del fornitore. Totale parziale.`);
  }
  if (conValori && doc.tipo === 'reso_reparto') {
    note.push("Valori al costo con cui la merce era uscita verso il reparto (all'ultimo costo d'acquisto se manca lo spostamento d'origine), IVA esclusa: lo speso del reparto cala di tanto nel giorno del reso.");
  } else if (conValori && !carico && !reso) {
    note.push('Valori al costo FIFO/FEFO calcolato dal server (IVA esclusa).');
    if (provvisori) note.push(`* ${provvisori} ${provvisori === 1 ? 'valore provvisorio' : 'valori provvisori'}: merce uscita oltre la giacenza, ricalcolata al prossimo carico.`);
    if (mancanti) note.push(`${mancanti} ${mancanti === 1 ? 'riga non ancora valorizzata' : 'righe non ancora valorizzate'} dal server (documento non ancora sincronizzato): totale parziale.`);
  }
  if (carico) note.push('Valori di carico IVA esclusa.');
  if (reso && conValori) {
    note.push(reso.nota
      ? 'Valori riconosciuti dalla nota di credito del fornitore (IVA esclusa).'
      : "Valori del reso IVA esclusa: proposti dal costo d'acquisto, definitivi con la nota di credito del fornitore.");
  }
  if (!doc.numero) note.push('Numero provvisorio: il numero definitivo lo assegna il server alla sincronizzazione.');

  const riepiloghi: Tabella[] = [];
  if (conValori && conDestinazione && perDestinazione.size > 0) {
    riepiloghi.push({
      titolo: 'Riepilogo per destinazione',
      colonne: [{ titolo: 'Destinazione' }, { titolo: 'Valore', destra: true, larghezza: 30 }],
      righe: [...perDestinazione.entries()]
        .sort((a, b) => nomeDest(a[0] || null).localeCompare(nomeDest(b[0] || null)))
        .map(([d, v]) => [nomeDest(d || null), euro(v)]),
    });
  }

  // firme secondo il documento (decisione del 15/10/2026)
  const firme =
    doc.tipo === 'spostamento' || doc.tipo === 'scarico_consumo'
      ? [`Consegna${doc.consegnato_da ? `: ${doc.consegnato_da}` : ''}`, `Riceve${doc.ricevuto_da ? `: ${doc.ricevuto_da}` : ''}`]
      : doc.tipo === 'reso_fornitore'
        ? [`Economo${doc.consegnato_da ? `: ${doc.consegnato_da}` : ''}`, `Trasportatore${reso?.trasportatore ? `: ${reso.trasportatore}` : ''}`]
        : doc.tipo === 'distruzione'
          ? [`Economo${doc.consegnato_da ? `: ${doc.consegnato_da}` : ''}`, 'Testimone']
          : doc.tipo === 'reso_reparto'
            ? [`Riporta${doc.ricevuto_da ? `: ${doc.ricevuto_da}` : ''}`, `Riceve in magazzino${doc.consegnato_da ? `: ${doc.consegnato_da}` : ''}`]
          : ['Merce ricevuta da'];

  return {
    titolo: info.etichetta,
    estremi,
    emittente: bloccoSocieta(struttura, reso ? 'Mittente' : 'Emittente'),
    ...(reso ? { destinatario: { titolo: 'Destinatario', righe: [reso.fornitore, ...(reso.indirizzo ? [reso.indirizzo] : [])] } } : {}),
    campi,
    corpo: { colonne, righe: corpo },
    totali: conValori ? [{ etichetta: mancanti ? 'Totale (parziale)' : 'Totale', valore: euro(totale), forte: true }] : [],
    riepiloghi,
    note,
    firme,
    annullato: doc.annullato ? (doc.motivo_annullo ?? '') : null,
    nomeFile: nomeFile(info.breve, estremi),
  };
}

// ---------------------------------------------------------------------
// Inventario del magazzino (Fase 4b)
// ---------------------------------------------------------------------

export interface DocInventarioStampa {
  numero: number | null;
  anno: number | null;
  data: string;
  ora_riferimento: string;
  stato: string;
  /** descrizione di cosa si conta (es. «tutto il magazzino», «3 categorie») */
  ambito: string;
  note: string | null;
  annullato: boolean;
  motivo_annullo: string | null;
}

export interface RigaInventarioStampa {
  codice: string;
  descrizione: string;
  um: string;
  contata: Big | null;
  teorica: Big;
  differenza: Big | null;
  valore: Big | null;
  stima: boolean;
}

/** Inventario: contato, teorico all'ora di riferimento, differenza e suo valore; gli articoli non contati in fondo. */
export function modelloInventario(doc: DocInventarioStampa, righe: RigaInventarioStampa[], struttura: DatiStruttura): ModelloStampa {
  const estremi = estremiDocumento(doc);
  const contate = righe.filter((r) => r.contata);
  const nonContate = righe.filter((r) => !r.contata);
  const conSegno = (v: Big, t: string) => `${v.gt(0) ? '+' : ''}${t}`;
  let ammanchi = new Big(0);
  let eccedenze = new Big(0);
  let stima = false;
  for (const r of contate) {
    if (r.stima) stima = true;
    if (r.valore?.lt(0)) ammanchi = ammanchi.plus(r.valore.abs());
    if (r.valore?.gt(0)) eccedenze = eccedenze.plus(r.valore);
  }
  const note: string[] = [];
  if (doc.note) note.push(`Note: ${doc.note}`);
  note.push("Giacenza teorica all'ora di riferimento; i movimenti registrati dopo non toccano l'inventario. Valori IVA esclusa.");
  note.push(doc.stato === 'chiuso'
    ? 'Inventario chiuso: ammanchi al costo FIFO/FEFO, eccedenze all\'ultimo costo, su «Perdite e distruzioni».'
    : 'Inventario aperto: valori stimati all\'ultimo costo; quelli definitivi li calcola il server alla chiusura.');
  if (stima && doc.stato === 'chiuso') note.push('* Alcuni valori sono ancora stimati: il server non li ha ancora calcolati (documento non ancora sincronizzato).');
  if (!doc.numero) note.push('Numero provvisorio: il numero definitivo lo assegna il server alla sincronizzazione.');
  return {
    titolo: TIPI_DOCUMENTO.inventario.etichetta,
    estremi,
    emittente: bloccoSocieta(struttura, 'Struttura'),
    campi: [
      { etichetta: 'Riferito al', valore: dataOra(doc.ora_riferimento) },
      { etichetta: 'Cosa si conta', valore: doc.ambito },
      { etichetta: 'Stato', valore: doc.stato === 'chiuso' ? 'Chiuso' : 'Aperto (in corso)' },
      { etichetta: 'Articoli', valore: `${contate.length} contati${nonContate.length ? `, ${nonContate.length} non contati (restano come sono)` : ''}` },
    ],
    corpo: {
      colonne: [
        { titolo: 'Codice', larghezza: 22 },
        { titolo: 'Descrizione' },
        { titolo: 'U.M.', larghezza: 12 },
        { titolo: 'Teorica', destra: true, larghezza: 20 },
        { titolo: 'Contata', destra: true, larghezza: 20 },
        { titolo: 'Differenza', destra: true, larghezza: 20 },
        { titolo: 'Valore', destra: true, larghezza: 24 },
      ],
      righe: [...contate, ...nonContate].map((r) => [
        r.codice,
        r.descrizione,
        r.um,
        quantita(r.teorica),
        r.contata ? quantita(r.contata) : 'non contato',
        r.differenza ? conSegno(r.differenza, quantita(r.differenza)) : '',
        r.valore && r.differenza && !r.differenza.eq(0) ? `${conSegno(r.valore, euro(r.valore))}${r.stima ? ' *' : ''}` : '',
      ]),
    },
    totali: [
      { etichetta: 'Ammanchi', valore: euro(ammanchi) },
      { etichetta: 'Eccedenze', valore: euro(eccedenze) },
      { etichetta: 'Differenza sulle perdite', valore: euro(ammanchi.minus(eccedenze)), forte: true },
    ],
    riepiloghi: [],
    note,
    firme: ['Ha contato', 'Economo'],
    annullato: doc.annullato ? (doc.motivo_annullo ?? '') : null,
    nomeFile: nomeFile('Inventario', estremi),
  };
}

// ---------------------------------------------------------------------
// Inventario di reparto (Fase 4c)
// ---------------------------------------------------------------------

export interface DocInventarioRepartoStampa {
  numero: number | null;
  anno: number | null;
  data: string;
  ora_riferimento: string;
  stato: string;
  reparto: string;
  ricevuto_da: string | null;
  /** inventario precedente dello stesso reparto («n. 2026/0003 del …»), null se è il primo */
  precedente: string | null;
  note: string | null;
  annullato: boolean;
  motivo_annullo: string | null;
}

export interface RigaInventarioRepartoStampa {
  codice: string;
  descrizione: string;
  um: string;
  precedente: Big | null;
  arrivati: Big;
  contata: Big | null;
  valore: Big | null;
  consumo: Big | null;
  consumoValore: Big | null;
}

/** Inventario di reparto: precedente, arrivati, contata e suo valore, consumo reale. Solo informativo. */
export function modelloInventarioReparto(doc: DocInventarioRepartoStampa, righe: RigaInventarioRepartoStampa[], struttura: DatiStruttura): ModelloStampa {
  const estremi = estremiDocumento(doc);
  let valore = new Big(0);
  let consumo = new Big(0);
  for (const r of righe) {
    valore = valore.plus(r.valore ?? 0);
    consumo = consumo.plus(r.consumoValore ?? 0);
  }
  const note: string[] = [];
  if (doc.note) note.push(`Note: ${doc.note}`);
  note.push('Solo informativo: non cambia giacenze né budget. Merce contata all’ultimo costo d’acquisto, arrivi al costo FIFO/FEFO. Valori IVA esclusa.');
  note.push(doc.precedente
    ? 'Consumo reale = inventario precedente + arrivati − contata; un articolo non contato vale zero.'
    : 'Primo inventario del reparto: arrivati negli ultimi 30 giorni; il consumo reale si calcola dal prossimo inventario.');
  if (!doc.numero) note.push('Numero provvisorio: il numero definitivo lo assegna il server alla sincronizzazione.');
  return {
    titolo: TIPI_DOCUMENTO.inventario_reparto.etichetta,
    estremi,
    emittente: bloccoSocieta(struttura, 'Struttura'),
    campi: [
      { etichetta: 'Reparto', valore: doc.reparto },
      { etichetta: 'Contato il', valore: `${dataOra(doc.ora_riferimento)}${doc.ricevuto_da ? ` da ${doc.ricevuto_da}` : ''}` },
      { etichetta: 'Inventario precedente', valore: doc.precedente ?? 'nessuno' },
      { etichetta: 'Stato', valore: doc.stato === 'chiuso' ? 'Chiuso' : 'Aperto (in corso)' },
    ],
    corpo: {
      colonne: [
        { titolo: 'Codice', larghezza: 22 },
        { titolo: 'Descrizione' },
        { titolo: 'U.M.', larghezza: 12 },
        { titolo: 'Precedente', destra: true, larghezza: 20 },
        { titolo: 'Arrivati', destra: true, larghezza: 20 },
        { titolo: 'Contata', destra: true, larghezza: 20 },
        { titolo: 'Valore', destra: true, larghezza: 22 },
        { titolo: 'Consumo', destra: true, larghezza: 20 },
        { titolo: 'Consumo €', destra: true, larghezza: 22 },
      ],
      righe: righe.map((r) => [
        r.codice,
        r.descrizione,
        r.um,
        r.precedente ? quantita(r.precedente) : '',
        quantita(r.arrivati),
        r.contata ? quantita(r.contata) : 'non contato',
        r.valore ? euro(r.valore) : '',
        r.consumo ? quantita(r.consumo) : '',
        r.consumoValore ? euro(r.consumoValore) : '',
      ]),
    },
    totali: [
      { etichetta: 'Valore contato', valore: euro(valore) },
      ...(doc.precedente ? [{ etichetta: 'Consumo reale', valore: euro(consumo), forte: true }] : []),
    ],
    riepiloghi: [],
    note,
    firme: ['Ha contato', 'Economo'],
    annullato: doc.annullato ? (doc.motivo_annullo ?? '') : null,
    nomeFile: nomeFile(`Inventario ${doc.reparto}`, estremi),
  };
}

// ---------------------------------------------------------------------
// Fatture
// ---------------------------------------------------------------------

export interface FatturaStampa {
  tipo_documento: string;
  numero: string;
  data: string;
  imponibile: string;
  imposta: string;
  totale: string;
  riepilogo_iva: RiepilogoIva[];
  ddt: DdtLetto[];
  collegate: { numero: string; data: string | null }[];
  causale: string | null;
  nome_file: string;
  stato: string;
  motivo_annullo: string | null;
  avvisi: string[];
  fornitore: { ragione_sociale: string; id_fiscale: string; codice_fiscale: string | null; sigla: string | null };
}

export interface RigaFatturaStampa {
  numero_linea: number;
  codice: string | null;
  descrizione: string;
  quantita: string | null;
  unita_misura: string | null;
  prezzo_unitario: string;
  sconti: Sconto[];
  prezzo_totale: string;
  aliquota_iva: string;
  natura: string | null;
  ddt_numero: string | null;
}

const percentuale = (v: string) => `${numero(v, 2).replace(/,00$/, '')}%`;

export function modelloFattura(f: FatturaStampa, righe: RigaFatturaStampa[], struttura: DatiStruttura): ModelloStampa {
  const titolo = nomeTipoDocumento(f.tipo_documento);
  const estremi = `n. ${f.numero} del ${fData(f.data)}`;
  const piva = f.fornitore.id_fiscale.startsWith('IT') ? f.fornitore.id_fiscale.slice(2) : f.fornitore.id_fiscale;
  const note: string[] = [
    'Copia di consultazione della fattura elettronica ricevuta dallo SdI: l\'originale con valore fiscale è il file XML archiviato.',
  ];
  if (f.avvisi.length) note.push(...f.avvisi.map((a) => `Controllo dei conti: ${a}`));
  return {
    titolo,
    estremi,
    emittente: {
      titolo: 'Fornitore',
      righe: [
        f.fornitore.ragione_sociale,
        unisci([`P.IVA ${piva}`, f.fornitore.codice_fiscale && f.fornitore.codice_fiscale !== piva && `C.F. ${f.fornitore.codice_fiscale}`]),
        ...(f.fornitore.sigla ? [`Sigla nei codici articolo: ${f.fornitore.sigla}`] : []),
      ],
    },
    destinatario: bloccoSocieta(struttura, 'Cliente'),
    campi: [
      ...(f.ddt.length ? [{ etichetta: 'DDT', valore: f.ddt.map((d) => `${d.numero} del ${fData(d.data)}`).join(', ') }] : []),
      ...(f.collegate.length ? [{ etichetta: 'Fattura collegata', valore: f.collegate.map((c) => `${c.numero}${c.data ? ` del ${fData(c.data)}` : ''}`).join(', ') }] : []),
      ...(f.causale ? [{ etichetta: 'Causale', valore: f.causale }] : []),
      { etichetta: 'File', valore: f.nome_file },
    ],
    corpo: {
      colonne: [
        { titolo: 'N.', destra: true, larghezza: 8 },
        { titolo: 'Codice', larghezza: 18 },
        { titolo: 'Descrizione' },
        { titolo: 'Quantità', destra: true, larghezza: 17 },
        { titolo: 'U.M.', larghezza: 10 },
        { titolo: 'Prezzo', destra: true, larghezza: 20 },
        { titolo: 'Sconti', larghezza: 16 },
        { titolo: 'Importo', destra: true, larghezza: 22 },
        { titolo: 'IVA', destra: true, larghezza: 12 },
      ],
      righe: righe.map((r) => [
        String(r.numero_linea),
        r.codice ?? '',
        r.descrizione,
        r.quantita ? quantita(r.quantita) : '',
        r.unita_misura ?? '',
        prezzo(r.prezzo_unitario),
        r.sconti.map((s) => `${s.tipo === 'MG' ? '+' : '-'}${s.percentuale !== null ? percentuale(s.percentuale) : euro(s.importo)}`).join(' '),
        euro(r.prezzo_totale),
        `${percentuale(r.aliquota_iva)}${r.natura ? ` ${r.natura}` : ''}`,
      ]),
    },
    totali: [
      { etichetta: 'Imponibile', valore: euro(f.imponibile) },
      { etichetta: 'IVA', valore: euro(f.imposta) },
      { etichetta: 'Totale documento', valore: euro(f.totale), forte: true },
    ],
    riepiloghi: [{
      titolo: 'Riepilogo IVA',
      colonne: [{ titolo: 'Aliquota' }, { titolo: 'Imponibile', destra: true, larghezza: 30 }, { titolo: 'Imposta', destra: true, larghezza: 30 }],
      righe: f.riepilogo_iva.map((r) => [`${percentuale(r.aliquota)}${r.natura ? ` (${r.natura})` : ''}`, euro(r.imponibile), euro(r.imposta)]),
    }],
    note,
    firme: [],
    annullato: f.stato === 'annullata' ? (f.motivo_annullo ?? '') : null,
    nomeFile: nomeFile(`${titolo} ${f.fornitore.ragione_sociale}`, estremi),
  };
}
