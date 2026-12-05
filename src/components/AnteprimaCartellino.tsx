import { Text } from '@mantine/core';
import { useEffect, useMemo, useState } from 'react';
import { disegnaPezzo, PT, type DatiCartellino, type Elemento, type Misura } from '../lib/cartellini/disegno';
import { altezzaPezzo, type Colori, type ImpostazioniCartellino, type Logo } from '../lib/cartellini/impostazioni';
import { misuraDa } from '../lib/stampa/cartellini';

// Fase 5d — anteprima dal vivo del cartellino: gli stessi elementi del PDF disegnati in SVG, misure in mm.
// Le larghezze dei testi le misura jsPDF (caricato al primo uso), come nel PDF.

const FAMIGLIA = { helvetica: 'Helvetica, Arial, sans-serif', times: '"Times New Roman", Times, serif', courier: '"Courier New", Courier, monospace' };

/** Misuratore dei testi di jsPDF, caricato una volta. */
export function useMisura(): Misura | null {
  const [misura, setMisura] = useState<Misura | null>(null);
  useEffect(() => {
    let vivo = true;
    void import('jspdf').then(({ jsPDF }) => {
      if (vivo) setMisura(() => misuraDa(new jsPDF({ unit: 'mm', format: 'a4' })));
    });
    return () => {
      vivo = false;
    };
  }, []);
  return misura;
}

function Svg({ e, logo }: { e: Elemento; logo: Logo | null }) {
  switch (e.tipo) {
    case 'rett':
      return <rect x={e.x} y={e.y} width={e.w} height={e.h} fill={e.riempi ?? 'none'} stroke={e.bordo} strokeWidth={e.bordo ? (e.spessore ?? 0.3) : 0} />;
    case 'testo':
      return (
        <text
          x={e.x} y={e.y} fontSize={e.pt * PT} fill={e.colore} fontFamily={FAMIGLIA[e.carattere]}
          fontWeight={e.stile === 'bold' ? 700 : 400} fontStyle={e.stile === 'italic' ? 'italic' : 'normal'}
          transform={e.angolo ? `rotate(180 ${e.x} ${e.y})` : undefined} style={{ whiteSpace: 'pre' }}
        >
          {e.testo}
        </text>
      );
    case 'cerchio':
      return <circle cx={e.cx} cy={e.cy} r={e.r} fill={e.riempi} />;
    case 'immagine':
      return logo ? (
        <image href={logo.immagine} x={e.x} y={e.y} width={e.w} height={e.h} preserveAspectRatio="none"
          transform={e.ruotata ? `rotate(180 ${e.x + e.w / 2} ${e.y + e.h / 2})` : undefined} />
      ) : null;
    case 'linea':
      return <line x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} stroke={e.colore} strokeWidth={e.spessore} />;
  }
}

export function AnteprimaCartellino({ impostazioni, colori, logo, piatto, larghezzaMax = 420 }: {
  impostazioni: ImpostazioniCartellino; colori: Colori; logo: Logo | null; piatto: DatiCartellino; larghezzaMax?: number;
}) {
  const misura = useMisura();
  const elementi = useMemo(
    () => (misura ? disegnaPezzo(impostazioni, colori, logo, piatto, misura) : []),
    [misura, impostazioni, colori, logo, piatto],
  );
  if (!misura) return <Text size="sm" c="dimmed">Preparo l’anteprima…</Text>;
  const W = impostazioni.larghezza;
  const H = altezzaPezzo(impostazioni);
  // a grandezza reale se ci sta (1 mm ≈ 3,78 punti dello schermo), altrimenti ridotta
  const larghezza = Math.min(larghezzaMax, W * 3.78);
  return (
    <svg
      data-testid="anteprima-cartellino" viewBox={`0 0 ${W} ${H}`} width={larghezza} height={(larghezza * H) / W}
      style={{ maxWidth: '100%', height: 'auto', boxShadow: '0 1px 4px rgba(0,0,0,.25)', background: '#fff' }}
      role="img" aria-label={`Anteprima del cartellino ${piatto.nome}`}
    >
      {elementi.map((e, i) => <Svg key={i} e={e} logo={logo} />)}
    </svg>
  );
}
