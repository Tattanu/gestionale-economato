import { Paper, Portal, Text } from '@mantine/core';
import { useEffect, useState } from 'react';
import { AIUTI } from '../lib/aiuto/testi';

// Suggerimento approfondito: se mouse o dito restano fermi 3 secondi su un elemento con
// data-aiuto="chiave", compare la spiegazione (testi in src/lib/aiuto/testi.ts).
// In alternativa (o in aggiunta) il testo può stare sull'elemento: data-aiuto-titolo e data-aiuto-testo.
// Sul tablet il tocco prolungato non attiva il pulsante: si chiude toccando altrove.

export const ATTESA_AIUTO_MS = 3000;
const TOLLERANZA_PX = 12;

interface Mostrato {
  titolo: string;
  testo: string;
  x: number;
  y: number;
  sopra: boolean;
}

export function AiutoProlungato() {
  const [mostrato, setMostrato] = useState<Mostrato | null>(null);

  useEffect(() => {
    let timer: number | undefined;
    let bersaglio: Element | null = null;
    let inizio = { x: 0, y: 0 };
    let tocco = false;
    let sopprimiClic = false;

    const ferma = () => {
      window.clearTimeout(timer);
      bersaglio = null;
    };
    const mostra = (el: Element) => {
      const base = AIUTI[el.getAttribute('data-aiuto') ?? ''];
      const titolo = el.getAttribute('data-aiuto-titolo') ?? base?.titolo;
      const testo = [el.getAttribute('data-aiuto-testo'), base?.testo].filter(Boolean).join(' ');
      if (!titolo || !testo) return;
      const r = el.getBoundingClientRect();
      const sopra = r.bottom + 220 > window.innerHeight;
      setMostrato({ titolo, testo, x: Math.min(Math.max(r.left, 8), window.innerWidth - 360), y: sopra ? r.top - 8 : r.bottom + 8, sopra });
      if (tocco) sopprimiClic = true;
    };
    const avvia = (el: Element | null, x: number, y: number) => {
      ferma();
      if (!el) return;
      bersaglio = el;
      inizio = { x, y };
      timer = window.setTimeout(() => bersaglio === el && mostra(el), ATTESA_AIUTO_MS);
    };
    const elemento = (e: Event) => (e.target instanceof Element ? e.target.closest('[data-aiuto]') : null);

    const muovi = (e: PointerEvent) => {
      const el = elemento(e);
      const spostato = Math.hypot(e.clientX - inizio.x, e.clientY - inizio.y) > TOLLERANZA_PX;
      if (e.pointerType === 'mouse') {
        // il mouse deve restare fermo: ogni spostamento riparte da zero
        if (el !== bersaglio || spostato) avvia(el, e.clientX, e.clientY);
      } else if (spostato) {
        ferma(); // il dito si è mosso (scorrimento): niente suggerimento
      }
    };
    const giu = (e: PointerEvent) => {
      tocco = e.pointerType !== 'mouse';
      if (!(e.target instanceof Element && e.target.closest('[data-aiuto-finestra]'))) setMostrato(null);
      if (tocco) avvia(elemento(e), e.clientX, e.clientY);
    };
    const su = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') ferma();
    };
    const clic = (e: MouseEvent) => {
      // dopo un tocco prolungato che ha aperto il suggerimento, il rilascio non deve attivare il pulsante
      if (sopprimiClic) {
        e.preventDefault();
        e.stopPropagation();
        sopprimiClic = false;
      }
    };
    const menuContestuale = (e: Event) => {
      if (tocco && elemento(e)) e.preventDefault();
    };
    const chiudi = () => setMostrato(null);
    const tasto = (e: KeyboardEvent) => e.key === 'Escape' && chiudi();

    window.addEventListener('pointermove', muovi, { passive: true });
    window.addEventListener('pointerdown', giu, true);
    window.addEventListener('pointerup', su, true);
    window.addEventListener('pointercancel', ferma, true);
    window.addEventListener('click', clic, true);
    window.addEventListener('contextmenu', menuContestuale, true);
    window.addEventListener('scroll', chiudi, true);
    window.addEventListener('keydown', tasto);
    return () => {
      ferma();
      window.removeEventListener('pointermove', muovi);
      window.removeEventListener('pointerdown', giu, true);
      window.removeEventListener('pointerup', su, true);
      window.removeEventListener('pointercancel', ferma, true);
      window.removeEventListener('click', clic, true);
      window.removeEventListener('contextmenu', menuContestuale, true);
      window.removeEventListener('scroll', chiudi, true);
      window.removeEventListener('keydown', tasto);
    };
  }, []);

  if (!mostrato) return null;
  const a = mostrato;
  return (
    <Portal>
      <Paper
        role="tooltip"
        data-aiuto-finestra
        data-testid="aiuto-approfondito"
        shadow="lg"
        withBorder
        p="md"
        maw={340}
        style={{
          position: 'fixed',
          left: mostrato.x,
          top: mostrato.y,
          transform: mostrato.sopra ? 'translateY(-100%)' : undefined,
          zIndex: 1000,
          borderColor: 'var(--mantine-color-indigo-filled)',
        }}
      >
        <Text fw={700} c="var(--mantine-color-indigo-light-color)" mb={4}>💡 {a.titolo}</Text>
        <Text size="sm">{a.testo}</Text>
        <Text size="xs" c="dimmed" mt="xs">Tocca altrove per chiudere.</Text>
      </Paper>
    </Portal>
  );
}
