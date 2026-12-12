import { Big } from '../decimale';

// Stessa logica della funzione SQL ricalcola_articolo (migrazione 2):
// sul server è quella che fa fede; qui serve per i test e per stimare il
// valore provvisorio sul dispositivo quando manca la rete.

export interface Movimento {
  id: string;
  tipo: 'carico' | 'scarico';
  data: string; // AAAA-MM-GG
  ordine: number; // ordine di registrazione nello stesso giorno
  quantita: string; // in unità di uscita
  importo?: string; // solo carichi
  scadenza?: string | null;
}

export interface Opzioni {
  fefo: boolean;
  /** materiale di consumo con impostazione (a): il carico è già consumo */
  consumoAlCarico: boolean;
}

export interface Valore {
  importo: Big;
  provvisorio: boolean;
  effetto: 'scarico' | 'consumo_al_carico';
}

interface Lotto {
  q: Big;
  v: Big;
  c: Big;
  scadenza: string | null;
}

/** Un'uscita non vale mai più del residuo del lotto: con costi sotto il centesimo il residuo andrebbe in negativo. */
const alMassimo = (v: Big, residuo: Big) => (v.gt(residuo) ? residuo : v);

export function valorizza(movimenti: Movimento[], op: Opzioni) {
  const ordinati = [...movimenti].sort(
    (a, b) =>
      a.data.localeCompare(b.data) ||
      (a.tipo === b.tipo ? 0 : a.tipo === 'carico' ? -1 : 1) ||
      a.ordine - b.ordine,
  );
  const lotti: Lotto[] = [];
  const debiti: { id: string; q: Big }[] = [];
  const acc = new Map<string, { s: Big; p: Big; e: Valore['effetto'] }>();
  let ultimoCosto: Big | null = null;

  for (const m of ordinati) {
    const q0 = new Big(m.quantita);
    if (m.tipo === 'carico') {
      const importo = new Big(m.importo ?? 0);
      if (op.consumoAlCarico) {
        acc.set(m.id, { s: importo, p: new Big(0), e: 'consumo_al_carico' });
        continue;
      }
      const costo = importo.div(q0);
      if (costo.gt(0)) ultimoCosto = costo; // un omaggio non cambia l'ultimo costo (12/12/2026)
      let q = q0;
      let val = importo;
      for (const d of debiti) {
        if (q.lte(0)) break;
        if (d.q.lte(0)) continue;
        const take = d.q.lt(q) ? d.q : q;
        const sv = take.eq(q) ? val : alMassimo(take.times(costo).round(2, Big.roundHalfUp), val);
        const a = acc.get(d.id)!;
        a.s = a.s.plus(sv);
        a.p = a.p.minus(take);
        d.q = d.q.minus(take);
        q = q.minus(take);
        val = val.minus(sv);
      }
      if (q.gt(0)) lotti.push({ q, v: val, c: costo, scadenza: m.scadenza ?? null });
    } else {
      let q = q0;
      let sv = new Big(0);
      while (q.gt(0)) {
        let best: Lotto | null = null;
        for (const l of lotti) {
          if (l.q.lte(0)) continue;
          if (!best) {
            best = l;
            if (!op.fefo) break;
          } else if (l.scadenza && (!best.scadenza || l.scadenza < best.scadenza)) {
            best = l;
          }
        }
        if (!best) break;
        const take = q.lt(best.q) ? q : best.q;
        const val = take.eq(best.q) ? best.v : alMassimo(take.times(best.c).round(2, Big.roundHalfUp), best.v);
        best.q = best.q.minus(take);
        best.v = best.v.minus(val);
        sv = sv.plus(val);
        q = q.minus(take);
      }
      acc.set(m.id, { s: sv, p: q, e: 'scarico' });
      if (q.gt(0)) debiti.push({ id: m.id, q });
    }
  }

  const valori = new Map<string, Valore>();
  for (const [id, a] of acc) {
    const provv = a.p.gt(0) ? a.p.times(ultimoCosto ?? 0).round(2, Big.roundHalfUp) : new Big(0);
    valori.set(id, { importo: a.s.plus(provv), provvisorio: a.p.gt(0), effetto: a.e });
  }
  const scoperto = debiti.reduce((s, d) => s.plus(d.q), new Big(0));
  const giacenza = {
    quantita: lotti.reduce((s, l) => s.plus(l.q), new Big(0)).minus(scoperto),
    valore: lotti
      .reduce((s, l) => s.plus(l.v), new Big(0))
      .minus(scoperto.times(ultimoCosto ?? 0).round(2, Big.roundHalfUp)),
    lotti: lotti.filter((l) => l.q.gt(0)).map((l) => ({ quantita: l.q, valore: l.v, costo: l.c, scadenza: l.scadenza })),
  };
  return { valori, giacenza };
}
