import { useQuery } from '@powersync/react';
import { useCallback } from 'react';
import { aggiungiGiorni } from './report';
import { descriviVoce, type DaRivedere, type RigaRivedere } from '../calcoli/rivedere';
import { oggiRoma } from '../formato';
import { usePreferenza } from '../preferenze';

// Elenco «da rivedere» dell'economo (decisione del 16/10/2026): quello che i magazzinieri hanno fatto
// in autonomia dall'ultimo «Visto». Nessun blocco: il lavoro vale subito, l'elenco serve a controllarlo.
// Il «visto» è una preferenza dell'economo (segue il suo account).
// Dal 19/10/2026 ogni voce dice esattamente cosa è cambiato (giorno e numeri delle presenze, righe e valore
// della giacenza…) e il collegamento apre la pagina con l'elemento evidenziato (?evidenzia=, vedi TabellaDati).

export type { DaRivedere };

/** Voce vista singolarmente: chiave + ora della modifica (se il dato cambia di nuovo, la voce torna). */
const firma = (v: Pick<DaRivedere, 'chiave' | 'quando'>) => `${v.chiave}@${v.quando}`;

// Revisione dei menu (03/12/2026): il controllore (anche l'F&B manager) rivede solo gli ingredienti dello chef.
export function useDaRivedere(attivo: boolean, soloIngredienti = false): {
  voci: DaRivedere[]; visto: string; segnaVisto: () => void; segnaVoce: (v: DaRivedere) => void;
} {
  const [valore, salva] = usePreferenza('Da rivedere');
  // senza «visto»: dagli ultimi 7 giorni (riferimento fisso nella giornata)
  let visto = `${aggiungiGiorni(oggiRoma(), -7)}T00:00:00Z`;
  // 19/10/2026: anche le singole voci si segnano come viste (richiesta dell'utente)
  let singole: string[] = [];
  try {
    const p = JSON.parse(valore ?? '{}');
    if (typeof p.visto === 'string') visto = p.visto;
    if (Array.isArray(p.singole)) singole = p.singole.filter((x: unknown) => typeof x === 'string');
  } catch {
    // preferenza rovinata: si riparte dagli ultimi 7 giorni
  }
  const p = [attivo ? visto : '9999'];
  const { data } = useQuery<RigaRivedere>(
    `WITH magazzinieri AS (SELECT id, nome FROM colleghi WHERE ruolo = 'magazziniere')
     SELECT 'doc:' || d.id AS chiave, d.struttura_id, d.tipo, d.id, d.creato_il AS quando, m.nome AS autore,
            d.numero AS a, d.anno AS b, d.data AS c,
            (SELECT count(*) FROM righe_documento r WHERE r.documento_id = d.id AND r.annullata = 0) AS d,
            (SELECT group_concat(r.importo, ';') FROM righe_documento r WHERE r.documento_id = d.id AND r.annullata = 0) AS e,
            NULL AS f
       FROM documenti d JOIN magazzinieri m ON m.id = d.creato_da
      WHERE d.tipo = 'giacenza_iniziale' AND julianday(d.creato_il) > julianday(?1)
     UNION ALL
     SELECT 'fat:' || f.id, f.struttura_id, 'fattura', f.id, max(d.creato_il), m.nome,
            fo.ragione_sociale, f.numero, f.data, f.imponibile, group_concat(DISTINCT d.data), NULL
       FROM documenti d JOIN magazzinieri m ON m.id = d.creato_da JOIN fatture f ON f.id = d.fattura_id
       JOIN fornitori fo ON fo.id = f.fornitore_id
      WHERE d.tipo = 'carico_fattura' AND julianday(d.creato_il) > julianday(?1)
      GROUP BY f.id
     UNION ALL
     SELECT 'pre:' || p.id, p.struttura_id, 'presenze', p.id, p.modificato_il, m.nome,
            p.data, p.colazione, p.pranzo, p.cena, p.ai,
            CASE WHEN p.attivo = 0 THEN 'tolte'
                 -- all'inserimento le due ore coincidono (il server può solo riportare indietro un orologio avanti)
                 WHEN p.creato_da = p.modificato_da
                      AND abs(julianday(p.modificato_il) - julianday(p.creato_il)) * 86400 < 60 THEN 'nuove'
                 ELSE 'corrette' END
       FROM presenze p JOIN magazzinieri m ON m.id = p.modificato_da
      WHERE julianday(p.modificato_il) > julianday(?1)
     UNION ALL
     -- 19/10/2026: numeri dei tipi di presenza nuovi (es. Infant)
     SELECT 'pra:' || p.id, p.struttura_id, 'presenze_altre', p.id, p.modificato_il, m.nome,
            p.data, t.nome, p.numero, NULL, NULL,
            CASE WHEN p.attivo = 0 THEN 'tolte'
                 WHEN p.creato_da = p.modificato_da
                      AND abs(julianday(p.modificato_il) - julianday(p.creato_il)) * 86400 < 60 THEN 'nuove'
                 ELSE 'corrette' END
       FROM presenze_altre p JOIN magazzinieri m ON m.id = p.modificato_da JOIN tipi_presenza t ON t.id = p.tipo_presenza_id
      WHERE julianday(p.modificato_il) > julianday(?1)
     UNION ALL
     SELECT 'art:' || a.id, NULL, 'articolo', a.id, a.creato_il, m.nome,
            a.codice, a.descrizione, c.nome, a.um_acquisto, a.um_uscita, a.fattore_conversione
       FROM articoli a JOIN magazzinieri m ON m.id = a.creato_da LEFT JOIN categorie c ON c.id = a.categoria_id
      WHERE julianday(a.creato_il) > julianday(?1)
     UNION ALL
     SELECT 'ano:' || rf.id, rf.struttura_id, 'anomalia', rf.fattura_id, rf.modificato_il, m.nome,
            rf.codice || ' ' || rf.descrizione, rf.prezzo_totale, rf.quantita, rf.prezzo_riferimento, rf.scostamento_percento,
            fo.ragione_sociale || ' n. ' || f.numero || coalesce(' — nota: ' || rf.nota_anomalia, '')
       FROM righe_fattura rf JOIN magazzinieri m ON m.id = rf.modificato_da
       JOIN fatture f ON f.id = rf.fattura_id JOIN fornitori fo ON fo.id = f.fornitore_id
      WHERE rf.fuori_soglia = 1 AND julianday(rf.modificato_il) > julianday(?1)
     UNION ALL
     -- Fase 3d: quantità diversa tra DDT e fattura (vale la fattura) e merce dei DDT che la fattura non riporta
     SELECT 'qta:' || rf.id, rf.struttura_id, 'quantita_ddt', rf.fattura_id, rf.modificato_il, coalesce(u.nome, ''),
            rf.codice || ' ' || rf.descrizione, rf.quantita_ddt, rf.quantita, rf.unita_misura, a.um_uscita,
            fo.ragione_sociale || ' n. ' || f.numero
       FROM righe_fattura rf JOIN fatture f ON f.id = rf.fattura_id JOIN fornitori fo ON fo.id = f.fornitore_id
       LEFT JOIN articoli a ON a.id = rf.articolo_id LEFT JOIN colleghi u ON u.id = rf.modificato_da
      WHERE rf.anomalia_quantita = 1 AND julianday(rf.modificato_il) > julianday(?1)
     UNION ALL
     SELECT 'nof:' || rd.id, rd.struttura_id, 'ddt_non_fatturato', d.id, f.creato_il, coalesce(u.nome, ''),
            a.codice || ' ' || a.descrizione, rd.quantita, rd.unita, d.numero_ddt, d.data, fo.ragione_sociale || ' n. ' || f.numero
       FROM righe_documento rd JOIN documenti d ON d.id = rd.documento_id JOIN fatture f ON f.id = d.fattura_id
       JOIN fornitori fo ON fo.id = f.fornitore_id JOIN articoli a ON a.id = rd.articolo_id LEFT JOIN colleghi u ON u.id = d.modificato_da
      WHERE d.tipo = 'carico_ddt' AND d.annullato = 0 AND rd.annullata = 0 AND rd.riga_fattura_id IS NULL
        AND julianday(f.modificato_il) > julianday(?1)
     UNION ALL
     -- Fase 3e: nota di credito di prezzo applicata dal magazziniere (abbassa il costo della merce)
     SELECT 'nc:' || f.id, f.struttura_id, 'nota_credito', f.id, f.modificato_il, m.nome,
            fo.ragione_sociale, f.numero, f.data, f.imponibile,
            (SELECT group_concat(DISTINCT fc.numero) FROM abbuoni ab JOIN fatture fc ON fc.id = ab.fattura_id
              WHERE ab.nota_id = f.id AND ab.annullato = 0), f.tipo_nota
       FROM fatture f JOIN magazzinieri m ON m.id = f.modificato_da JOIN fornitori fo ON fo.id = f.fornitore_id
      WHERE f.tipo_documento = 'TD04' AND f.stato = 'caricata' AND julianday(f.modificato_il) > julianday(?1)
     UNION ALL
     SELECT 'lis:' || p.id, NULL, 'prezzo_fattura', p.listino_id, p.creato_il, m.nome,
            p.codice, p.descrizione, p.prezzo, p.unita, l.nome, NULL
       FROM prezzi_listino p JOIN magazzinieri m ON m.id = p.creato_da JOIN listini l ON l.id = p.listino_id
      WHERE p.origine = 'fattura' AND julianday(p.creato_il) > julianday(?1)
     UNION ALL
     -- Fase 3f: reso al fornitore e distruzione fatti dal magazziniere; Fase 4a: reso dal reparto
     SELECT 'doc:' || d.id, d.struttura_id, d.tipo, d.id, d.creato_il, m.nome,
            d.numero, d.anno, d.data,
            (SELECT count(*) FROM righe_documento r WHERE r.documento_id = d.id AND r.annullata = 0),
            coalesce(fo.ragione_sociale, mo.nome, rp.nome),
            (SELECT group_concat(v.importo, ';') FROM valorizzazioni v JOIN righe_documento r ON r.id = v.id
              WHERE r.documento_id = d.id AND r.annullata = 0)
       FROM documenti d JOIN magazzinieri m ON m.id = d.creato_da
       LEFT JOIN fornitori fo ON fo.id = d.fornitore_id LEFT JOIN motivi_distruzione mo ON mo.id = d.motivo_id
       LEFT JOIN reparti rp ON rp.id = d.reparto_id
      WHERE d.tipo IN ('reso_fornitore', 'distruzione', 'reso_reparto') AND julianday(d.creato_il) > julianday(?1)
     UNION ALL
     -- Fase 5a: ingredienti creati o cambiati dallo chef (decisione del 03/12/2026: li crea lui, l'economo li rivede)
     SELECT 'ing:' || i.id, NULL, 'ingrediente', i.id, i.modificato_il, ch.nome, i.nome,
            (SELECT group_concat(a.descrizione, ', ') FROM ingredienti_articoli ia JOIN articoli a ON a.id = ia.articolo_id
              WHERE ia.ingrediente_id = i.id AND ia.attivo = 1),
            CASE WHEN i.attivo = 0 THEN 'disattivato'
                 WHEN abs(julianday(i.modificato_il) - julianday(i.creato_il)) * 86400 < 60 THEN 'nuovo' ELSE 'cambiato' END,
            NULL, NULL, NULL
       FROM ingredienti i JOIN colleghi ch ON ch.id = i.modificato_da AND ch.ruolo = 'chef'
      WHERE julianday(i.modificato_il) > julianday(?1)
     UNION ALL
     SELECT 'mot:' || x.id, NULL, 'motivo', x.id, x.creato_il, m.nome, x.nome, NULL, NULL, NULL, NULL, NULL
       FROM motivi_distruzione x JOIN magazzinieri m ON m.id = x.creato_da WHERE julianday(x.creato_il) > julianday(?1)
     UNION ALL
     SELECT 'cat:' || c.id, NULL, 'categoria', c.id, c.creato_il, m.nome, c.nome, NULL, NULL, NULL, NULL, NULL
       FROM categorie c JOIN magazzinieri m ON m.id = c.creato_da WHERE julianday(c.creato_il) > julianday(?1)
     UNION ALL
     SELECT 'um:' || u.id, NULL, 'unita', u.id, u.creato_il, m.nome, u.sigla, NULL, NULL, NULL, NULL, NULL
       FROM unita_misura u JOIN magazzinieri m ON m.id = u.creato_da WHERE julianday(u.creato_il) > julianday(?1)
     ORDER BY quando DESC`,
    p,
  );
  const tutte = data.filter((r) => !soloIngredienti || r.chiave.startsWith('ing:')).map(descriviVoce);
  const viste = new Set(singole);
  const voci = tutte.filter((v) => !viste.has(firma(v)));
  const segnaVisto = useCallback(() => salva(JSON.stringify({ visto: new Date().toISOString(), singole: [] })), [salva]);
  const segnaVoce = (v: DaRivedere) => {
    // si tengono solo le firme delle voci ancora in elenco: la preferenza non cresce all'infinito
    const ancora = new Set(tutte.map(firma));
    salva(JSON.stringify({ visto, singole: [...singole.filter((x) => ancora.has(x)), firma(v)] }));
  };
  return { voci: attivo ? voci : [], visto, segnaVisto, segnaVoce };
}
