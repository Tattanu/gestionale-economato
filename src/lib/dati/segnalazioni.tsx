import { useQuery } from '@powersync/react';
import { createContext, useContext, type ReactNode } from 'react';
import { useAvvisiAllergeni } from '../../components/AvvisiRicette';
import { verificato } from '../calcoli/allergeni';
import { calcolaSegnalazioni, type Segnalazione } from '../calcoli/segnalazioni';
import { oggiRoma } from '../formato';
import { useSessione } from '../sessione';
import { useQuadro, type QuadroStruttura } from './principale';
import { useDaRivedere } from './rivedere';

export { diArea, diPagina, riassumi, type Livello, type Segnalazione } from '../calcoli/segnalazioni';

// Calcolo delle segnalazioni dai dati del dispositivo, una volta sola per tutte le pagine. Regole in lib/calcoli/segnalazioni.ts.

interface Contesto {
  quadri: QuadroStruttura[];
  pronto: boolean;
  segnalazioni: Segnalazione[];
}

const ContestoSegnalazioni = createContext<Contesto>({ quadri: [], pronto: false, segnalazioni: [] });

/** Calcola una volta sola quadri e segnalazioni per tutte le pagine (sta in Layout). */
export function SegnalazioniProvider({ children }: { children: ReactNode }) {
  const { ruolo, struttura, strutture, lavoraFatture, scrivePresenze, gestisceStruttura, scriveAllergeni } = useSessione();
  const oggi = oggiRoma();
  const { quadri, pronto } = useQuadro(strutture.map((s) => s.id), oggi);
  const q = quadri.find((x) => x.strutturaId === struttura?.id) ?? null;
  const { data: respinti } = useQuery<{ n: number }>('SELECT count(*) AS n FROM invii_respinti WHERE visto = 0');
  const { data: inventari } = useQuery<{ id: string }>(
    "SELECT id FROM documenti WHERE tipo = 'inventario' AND stato = 'aperto' AND annullato = 0 AND struttura_id = ? ORDER BY creato_il DESC",
    [struttura?.id ?? ''],
  );
  const { data: prodotti } = useQuery<{ allergeni: string | null; allergeni_verificati_il: string | null }>(
    'SELECT allergeni, allergeni_verificati_il FROM articoli WHERE attivo = 1 AND materiale_consumo = 0',
  );
  const economo = ruolo === 'economo';
  const revisore = ruolo === 'controllore';
  const rivedere = useDaRivedere(economo || revisore, revisore);
  const allergeni = useAvvisiAllergeni();
  // gli avvisi sugli allergeni dei piatti li vedono economo, chef, ricevimento, controllori e direzione
  const vedeAvvisiAllergeni = ['economo', 'chef', 'ricevimento', 'controllore', 'direzione'].includes(ruolo ?? '');
  const segnalazioni = calcolaSegnalazioni({
    q: pronto ? q : null,
    oggi,
    scrive: lavoraFatture,
    scrivePresenze,
    gestisceStruttura,
    respinti: respinti[0]?.n ?? 0,
    avvisiAllergeni: vedeAvvisiAllergeni ? allergeni.voci.length : 0,
    daVerificare: scriveAllergeni ? prodotti.filter((p) => !verificato(p)).length : 0,
    daRivedere: rivedere.voci.length,
    inventarioAperto: lavoraFatture ? inventari[0]?.id ?? null : null,
  });
  return <ContestoSegnalazioni.Provider value={{ quadri, pronto, segnalazioni }}>{children}</ContestoSegnalazioni.Provider>;
}

export function useSegnalazioni(): Contesto {
  return useContext(ContestoSegnalazioni);
}
