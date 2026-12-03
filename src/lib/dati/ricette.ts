import { useQuery } from '@powersync/react';
import { useMemo } from 'react';
import type { DatiPiatti, Marca, RigaPiatto } from '../calcoli/ricette';

// Fase 5b — dati del dispositivo per calcolare gli allergeni dei piatti di un ricettario (calcoli/ricette.ts).
// Le marche si guardano nella struttura del ricettario (marche_in_casa: in magazzino sì/no e ultimo carico, senza importi).

export interface Ricettario { id: string; struttura_id: string; anno: number; stato: string; chiuso_il: string | null; note: string | null }

export interface RicettaRiga {
  id: string;
  ricettario_id: string;
  struttura_id: string;
  nome: string;
  nomi: string | null;
  categoria_id: string | null;
  categoria: string | null;
  ordine_categoria: number | null;
  porzioni: string | null;
  procedimento: string | null;
  allergeni_aggiunti: string | null;
  nota_aggiunti: string | null;
  origine_id: string | null;
  attivo: number;
}

export const SQL_RICETTE = `SELECT r.*, c.nome AS categoria, c.ordine AS ordine_categoria
                              FROM ricette r LEFT JOIN categorie_piatti c ON c.id = r.categoria_id
                             WHERE r.ricettario_id = ? AND r.attivo = 1
                             ORDER BY coalesce(c.ordine, 999), r.nome`;

export function useRicettari(strutturaId: string | null): Ricettario[] {
  const { data } = useQuery<Ricettario>('SELECT * FROM ricettari WHERE struttura_id = ? ORDER BY anno DESC', [strutturaId ?? '']);
  return data;
}

interface RigaMarca extends Omit<Marca, 'in_casa'> { ingrediente_id: string; in_casa: number | null }

/** Tutto quello che serve al calcolo degli allergeni dei piatti del ricettario. */
export function useDatiPiatti(ricettarioId: string | null, strutturaId: string | null): DatiPiatti & { pronto: boolean } {
  const id = ricettarioId ?? '';
  const { data: ricette } = useQuery<{ id: string; nome: string; allergeni_aggiunti: string | null }>(
    'SELECT id, nome, allergeni_aggiunti FROM ricette WHERE ricettario_id = ?', [id],
  );
  const { data: righe } = useQuery<RigaPiatto & { ricetta_id: string }>(
    `SELECT rr.ricetta_id, rr.ingrediente_id, rr.semilavorato_id FROM righe_ricetta rr
       JOIN ricette r ON r.id = rr.ricetta_id WHERE r.ricettario_id = ? AND rr.attivo = 1 ORDER BY rr.ordine`, [id],
  );
  const { data: ingredienti } = useQuery<{ id: string; nome: string }>('SELECT id, nome FROM ingredienti');
  const { data: marche, isLoading } = useQuery<RigaMarca>(
    `SELECT ia.ingrediente_id, a.id, a.descrizione, a.allergeni, a.allergeni_verificati_il, m.in_casa, m.ultimo_carico_il
       FROM ingredienti_articoli ia JOIN articoli a ON a.id = ia.articolo_id
       LEFT JOIN marche_in_casa m ON m.articolo_id = a.id AND m.struttura_id = ?
      WHERE ia.attivo = 1`, [strutturaId ?? ''],
  );
  return useMemo(() => {
    const perRicetta = new Map<string, RigaPiatto[]>();
    for (const r of righe) {
      const l = perRicetta.get(r.ricetta_id) ?? [];
      l.push({ ingrediente_id: r.ingrediente_id, semilavorato_id: r.semilavorato_id });
      perRicetta.set(r.ricetta_id, l);
    }
    const perIngrediente = new Map<string, Marca[]>();
    for (const m of marche) {
      const l = perIngrediente.get(m.ingrediente_id) ?? [];
      l.push({ ...m, in_casa: !!m.in_casa });
      perIngrediente.set(m.ingrediente_id, l);
    }
    return {
      righe: perRicetta,
      aggiunti: new Map(ricette.map((r) => [r.id, r.allergeni_aggiunti])),
      nomi: new Map([...ingredienti.map((i) => [i.id, i.nome] as const), ...ricette.map((r) => [r.id, r.nome] as const)]),
      marche: perIngrediente,
      pronto: !isLoading,
    };
  }, [righe, marche, ricette, ingredienti, isLoading]);
}
