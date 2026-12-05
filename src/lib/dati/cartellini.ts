import { useQuery } from '@powersync/react';
import { useMemo } from 'react';
import {
  CHIAVE_COLORI, CHIAVE_LOGO, ID_COLORI, ID_LOGO, leggiColori, leggiImpostazioni, leggiLogo, PREIMPOSTAZIONI,
  type Colori, type ImpostazioniCartellino, type Logo,
} from '../cartellini/impostazioni';
import { salvaConId } from '../scrittura';

// Fase 5d — modelli dei cartellini, logo e colori del gruppo, dal database del dispositivo (anche senza rete).

export interface ModelloCartellino {
  id: string;
  nome: string;
  impostazioni: ImpostazioniCartellino;
  attivo: boolean;
  /** preimpostazione del programma (non salvata nel database) */
  preimpostato?: boolean;
}

interface RigaModello { id: string; nome: string; impostazioni: string | null; attivo: number | null }

/** Tutti i modelli salvati dall'amministratore (anche quelli tolti, per la pagina dei modelli). */
export function useModelliCartellino(): ModelloCartellino[] {
  const { data } = useQuery<RigaModello>('SELECT id, nome, impostazioni, attivo FROM modelli_cartellino ORDER BY attivo DESC, ordine, nome');
  return useMemo(() => data.map((r) => ({ id: r.id, nome: r.nome, impostazioni: leggiImpostazioni(r.impostazioni), attivo: !!r.attivo })), [data]);
}

/** Modelli tra cui scegliere alla stampa: quelli attivi; se l'amministratore non ne ha fatti, le preimpostazioni. */
export function useModelliPerStampa(): ModelloCartellino[] {
  const modelli = useModelliCartellino();
  return useMemo(() => {
    const attivi = modelli.filter((m) => m.attivo);
    if (attivi.length) return attivi;
    return PREIMPOSTAZIONI.map((p, i) => ({ id: `preimpostazione-${i}`, nome: p.nome, impostazioni: p.impostazioni, attivo: true, preimpostato: true }));
  }, [modelli]);
}

/** Logo e colori del gruppo. */
export function useAspettoCartellini(): { logo: Logo | null; colori: Colori } {
  const { data } = useQuery<{ chiave: string; valore: string | null; attivo: number | null }>(
    'SELECT chiave, valore, attivo FROM impostazioni_gruppo WHERE chiave IN (?, ?)', [CHIAVE_LOGO, CHIAVE_COLORI],
  );
  return useMemo(() => {
    const voce = (k: string) => data.find((r) => r.chiave === k && r.attivo !== 0)?.valore ?? null;
    return { logo: leggiLogo(voce(CHIAVE_LOGO)), colori: leggiColori(voce(CHIAVE_COLORI)) };
  }, [data]);
}

export async function salvaLogo(logo: Logo | null, utenteId: string): Promise<void> {
  await salvaConId('impostazioni_gruppo', ID_LOGO, utenteId, {
    chiave: CHIAVE_LOGO, valore: logo ? JSON.stringify(logo) : null, attivo: logo ? 1 : 0,
  });
}

export async function salvaColori(colori: Colori, utenteId: string): Promise<void> {
  await salvaConId('impostazioni_gruppo', ID_COLORI, utenteId, { chiave: CHIAVE_COLORI, valore: JSON.stringify(colori), attivo: 1 });
}

/** Immagine scelta dall'amministratore, ridotta sul dispositivo (lato massimo 600 punti), in PNG. */
export async function preparaLogo(file: File): Promise<Logo> {
  if (!/^image\/(png|jpe?g)$/i.test(file.type)) throw new Error('Serve un\'immagine PNG o JPG.');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scala = Math.min(1, 600 / Math.max(img.naturalWidth, img.naturalHeight));
    const larghezza = Math.max(1, Math.round(img.naturalWidth * scala));
    const altezza = Math.max(1, Math.round(img.naturalHeight * scala));
    const tela = document.createElement('canvas');
    tela.width = larghezza;
    tela.height = altezza;
    const ctx = tela.getContext('2d');
    if (!ctx) throw new Error('Il dispositivo non riesce a preparare l\'immagine.');
    ctx.drawImage(img, 0, 0, larghezza, altezza);
    return { immagine: tela.toDataURL('image/png'), larghezza, altezza };
  } finally {
    URL.revokeObjectURL(url);
  }
}
