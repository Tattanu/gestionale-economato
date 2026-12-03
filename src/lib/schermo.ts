import { useMediaQuery } from '@mantine/hooks';
import { useEffect, useState } from 'react';

/**
 * Smartphone (03/12/2026): schermo stretto (meno di 576 px, cioè un telefono in verticale) oppure basso con il
 * dito (un telefono in orizzontale). Tablet e PC restano con l'interfaccia di sempre.
 * La stessa condizione è in `src/index.css` (regole `@media` per lo smartphone): se cambia qui, va cambiata anche là.
 */
export const QUERY_TELEFONO = '(max-width: 35.99em), (max-height: 31em) and (pointer: coarse)';

/** Vero sugli smartphone. Il primo valore è già quello giusto: niente salto alla prima apertura. */
export function useTelefono(): boolean {
  return useMediaQuery(QUERY_TELEFONO, window.matchMedia(QUERY_TELEFONO).matches, { getInitialValueInEffect: false });
}

/** Campi che aprono la tastiera a schermo (non caselle, pulsanti, date o menu a tendina non scrivibili). */
function apreTastiera(el: Element | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el instanceof HTMLTextAreaElement) return !el.readOnly;
  if (el.isContentEditable) return true;
  if (!(el instanceof HTMLInputElement) || el.readOnly || el.disabled) return false;
  return ['text', 'search', 'email', 'number', 'tel', 'password', 'url', ''].includes(el.type);
}

/** Altezza visibile della pagina: con la tastiera a schermo aperta si accorcia. */
const altezzaVisibile = () => Math.min(window.innerHeight, window.visualViewport?.height ?? window.innerHeight);

/**
 * Vero mentre sullo smartphone si scrive in un campo della pagina con la tastiera a schermo aperta: in quel momento la
 * barra in alto e quella di salvataggio si nascondono, per lasciare vedere i campi.
 * La tastiera si riconosce dall'altezza visibile, più bassa di almeno un quarto rispetto alla massima vista con la stessa
 * larghezza (03/12/2026): su Android la tastiera si chiude con «indietro» lasciando il cursore nel campo, e le barre
 * devono tornare subito (prima si guardava solo il campo attivo e «Salva» restava nascosto).
 * Aggiunge anche la classe `scrive` a <html>, usata dagli stili.
 */
export function useScriveSulTelefono(): boolean {
  const telefono = useTelefono();
  const [scrive, setScrive] = useState(false);
  useEffect(() => {
    if (!telefono) {
      setScrive(false);
      return;
    }
    // altezza massima per larghezza dello schermo (verticale e orizzontale sono diverse)
    const massime = new Map<number, number>();
    let attesa: number | undefined;
    const controlla = () => {
      window.clearTimeout(attesa);
      // un attimo di attesa: passando da un campo all'altro la barra non lampeggia
      attesa = window.setTimeout(() => {
        const h = altezzaVisibile();
        const w = window.innerWidth;
        const max = Math.max(massime.get(w) ?? 0, h);
        massime.set(w, max);
        const tastiera = h < max * 0.75;
        const el = document.activeElement;
        // i campi della barra in alto non contano: nasconderla mentre ci si scrive la farebbe sparire sotto il dito
        setScrive(tastiera && apreTastiera(el) && !el?.closest('.mantine-AppShell-header'));
      }, 120);
    };
    document.addEventListener('focusin', controlla);
    document.addEventListener('focusout', controlla);
    window.addEventListener('resize', controlla);
    window.visualViewport?.addEventListener('resize', controlla);
    controlla();
    return () => {
      window.clearTimeout(attesa);
      document.removeEventListener('focusin', controlla);
      document.removeEventListener('focusout', controlla);
      window.removeEventListener('resize', controlla);
      window.visualViewport?.removeEventListener('resize', controlla);
    };
  }, [telefono]);
  useEffect(() => {
    document.documentElement.classList.toggle('scrive', scrive);
  }, [scrive]);
  return scrive;
}
