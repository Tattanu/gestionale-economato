import { ActionIcon, Button, Group, Menu, NavLink, Stack, Text, UnstyledButton } from '@mantine/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink as RouterLink, useLocation, useNavigate } from 'react-router';
import { areaDiIndirizzo, areeDelRuolo, titoloIndirizzo, type Area } from '../lib/aree';
import { usePreferiti } from '../lib/navigazione';
import { diArea, diPagina, useSegnalazioni } from '../lib/dati/segnalazioni';
import { PallinoDi } from './Pallino';
import { useSessione } from '../lib/sessione';

// Menu in aree (scelta dell'utente del 06/12/2026, modo A): pezzi usati da Layout e dalla pagina d'area. Vedi lib/aree.ts.

/** Le aree del ruolo di chi è collegato. */
export function useAree(): Area[] {
  const { ruolo, gestisceStruttura, gestisceAnagrafica, lavoraFatture, scrivePresenze, vedeCosti, scriveRicette, vedeComune, compilaMenu } = useSessione();
  return useMemo(
    () => areeDelRuolo({ ruolo, gestisceStruttura, gestisceAnagrafica, lavoraFatture, scrivePresenze, vedeCosti, scriveRicette, vedeComune, compilaMenu }),
    [ruolo, gestisceStruttura, gestisceAnagrafica, lavoraFatture, scrivePresenze, vedeCosti, scriveRicette, vedeComune, compilaMenu],
  );
}

/** Tasto «＋ Nuovo», sempre visibile: tutte le azioni del ruolo, divise per area. */
export function TastoNuovo({ compatto = false }: { compatto?: boolean }) {
  const aree = useAree().filter((a) => a.azioni.length > 0);
  const navigate = useNavigate();
  if (aree.length === 0) return null;
  return (
    <Menu position="bottom-end" shadow="md" width={300} withinPortal>
      <Menu.Target>
        {compatto ? (
          <ActionIcon size="lg" aria-label="Nuovo" data-aiuto="nuovo">＋</ActionIcon>
        ) : (
          <Button data-aiuto="nuovo" px="sm" style={{ flexShrink: 0 }}>＋ Nuovo</Button>
        )}
      </Menu.Target>
      <Menu.Dropdown mah="75vh" style={{ overflowY: 'auto' }} data-testid="menu-nuovo">
        {aree.map((a) => (
          <div key={a.id}>
            <Menu.Label>{a.icona} {a.titolo}</Menu.Label>
            {a.azioni.map((f) => (
              <Menu.Item key={f.chiave} onClick={() => navigate(f.link)}>
                {f.titolo}
              </Menu.Item>
            ))}
          </div>
        ))}
      </Menu.Dropdown>
    </Menu>
  );
}

/** Stellina per aggiungere o togliere un indirizzo dai preferiti. */
export function Stella({ link, etichetta }: { link: string; etichetta: string }) {
  const { preferito, cambia } = usePreferiti();
  const si = preferito(link);
  return (
    <ActionIcon
      variant="subtle"
      color={si ? 'yellow' : 'gray'}
      size="sm"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        cambia(link);
      }}
      aria-label={si ? `Togli dai preferiti: ${etichetta}` : `Aggiungi ai preferiti: ${etichetta}`}
      data-aiuto="preferito"
    >
      {si ? '★' : '☆'}
    </ActionIcon>
  );
}

function VoceMenu({ link, etichetta, telefono, onClick, stella = true, aiuto, destra }: { link: string; etichetta: string; telefono: boolean; onClick: () => void; stella?: boolean; aiuto?: string; destra?: React.ReactNode }) {
  const posizione = useLocation();
  const attiva = link === '/' ? posizione.pathname === '/' : posizione.pathname + posizione.search === link || posizione.pathname.startsWith(link + '/') || posizione.pathname === link;
  const voce = <NavLink component={RouterLink} to={link} label={etichetta} active={attiva} onClick={onClick} py={telefono ? 6 : 'sm'} style={{ flex: 1 }} data-aiuto={aiuto} rightSection={destra} />;
  if (!stella) return voce;
  // la stellina sta accanto alla voce, non dentro il collegamento (un pulsante dentro un collegamento confonde i lettori di schermo)
  return (
    <Group gap={0} wrap="nowrap">
      {voce}
      <Stella link={link} etichetta={etichetta} />
    </Group>
  );
}

/** Preferiti e usati di recente in cima al menu. */
export function PreferitiERecenti({ recenti, telefono, onClick }: { recenti: string[]; telefono: boolean; onClick: () => void }) {
  const { preferiti } = usePreferiti();
  const conNome = (l: string[]) => l.map((link) => ({ link, etichetta: titoloIndirizzo(link) })).filter((x): x is { link: string; etichetta: string } => !!x.etichetta);
  const pref = conNome(preferiti);
  const rec = conNome(recenti).filter((r) => !preferiti.includes(r.link)).slice(0, 3);
  return (
    <>
      {pref.length > 0 && (
        <NavLink label="★ Preferiti" defaultOpened childrenOffset={8} py={telefono ? 6 : 'sm'} data-aiuto="preferiti">
          {pref.map((p) => <VoceMenu key={p.link} {...p} telefono={telefono} onClick={onClick} />)}
        </NavLink>
      )}
      {rec.length > 0 && (
        <NavLink label="🕘 Usati di recente" defaultOpened={!telefono} childrenOffset={8} py={telefono ? 6 : 'sm'} data-aiuto="recenti">
          {rec.map((p) => <VoceMenu key={p.link} {...p} telefono={telefono} onClick={onClick} />)}
        </NavLink>
      )}
    </>
  );
}

/** Voci del menu: «Oggi», una voce per area (apre la pagina d'area) e il Manuale. */
export function VociAree({ telefono, onClick }: { telefono: boolean; onClick: () => void }) {
  const aree = useAree();
  const posizione = useLocation();
  const corrente = areaDiIndirizzo(posizione.pathname)?.id;
  const { segnalazioni } = useSegnalazioni();
  return (
    <>
      <VoceMenu link="/" etichetta="☀️ Oggi" telefono={telefono} onClick={onClick} stella={false} aiuto="menu.principale"
        destra={<PallinoDi s={diPagina(segnalazioni, '/')} />} />
      {aree.map((a) => (
        <NavLink
          key={a.id}
          component={RouterLink}
          to={`/area/${a.id}`}
          label={`${a.icona} ${a.titolo}`}
          description={telefono ? undefined : a.domanda}
          active={corrente === a.id}
          onClick={onClick}
          py={telefono ? 6 : 'sm'}
          data-aiuto={`area.${a.id}`}
          rightSection={<PallinoDi s={diArea(segnalazioni, a)} />}
        />
      ))}
      <VoceMenu link="/manuale" etichetta="📖 Manuale" telefono={telefono} onClick={onClick} stella={false} aiuto="menu.manuale" />
    </>
  );
}

/**
 * Smartphone: barra in basso con «Oggi» e tutte le aree del ruolo, a portata di pollice. Se non ci stanno si scorre
 * a destra e a sinistra (scelta dell'utente del 06/12/2026, al posto del menu «Altro»): le sfumature ai lati dicono
 * che c'è altro, l'area aperta si porta da sola in vista. Un tocco apre la pagina d'area.
 */
export function BarraAree() {
  const aree = useAree();
  const posizione = useLocation();
  const corrente = posizione.pathname === '/' ? 'oggi' : areaDiIndirizzo(posizione.pathname)?.id;
  const { segnalazioni } = useSegnalazioni();
  const perChiave = (chiave: string) => (chiave === 'oggi' ? diPagina(segnalazioni, '/') : diArea(segnalazioni, aree.find((a) => a.id === chiave)));
  const barra = useRef<HTMLDivElement>(null);
  const [lati, setLati] = useState({ sinistra: false, destra: false });

  const misura = useCallback(() => {
    const el = barra.current;
    if (!el) return;
    const sinistra = el.scrollLeft > 4;
    const destra = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setLati((x) => (x.sinistra === sinistra && x.destra === destra ? x : { sinistra, destra }));
  }, []);
  useEffect(() => {
    misura();
    window.addEventListener('resize', misura);
    return () => window.removeEventListener('resize', misura);
  }, [misura, aree.length]);
  useEffect(() => {
    // l'area aperta si porta in vista (per esempio arrivando da un link)
    barra.current?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' });
    misura();
  }, [corrente, misura]);

  const collegamento = (chiave: string, icona: string, nome: string, to: string) => {
    const attivo = corrente === chiave;
    return (
      <UnstyledButton key={chiave} component={Link} to={to} className="tasto-barra-aree" aria-label={nome} aria-current={attivo ? 'page' : undefined}>
        <Stack gap={0} align="center" style={{ color: attivo ? 'var(--mantine-primary-color-filled)' : undefined, fontWeight: attivo ? 700 : 400 }}>
          <span style={{ fontSize: 20, lineHeight: 1.1, position: 'relative' }}>
            {icona}
            <span style={{ position: 'absolute', top: -4, left: '70%' }}><PallinoDi s={perChiave(chiave)} piccolo /></span>
          </span>
          <Text size="11px" lh={1.2} inherit style={{ whiteSpace: 'nowrap' }}>{nome}</Text>
        </Stack>
      </UnstyledButton>
    );
  };

  return (
    <div className="barra-aree-cornice" data-testid="barra-aree" data-aiuto="barra-aree">
      <div className="barra-aree" ref={barra} onScroll={misura}>
        {collegamento('oggi', '☀️', 'Oggi', '/')}
        {aree.map((a) => collegamento(a.id, a.icona, a.corto, `/area/${a.id}`))}
      </div>
      {lati.sinistra && <span className="barra-aree-sfumatura sinistra" aria-hidden />}
      {lati.destra && <span className="barra-aree-sfumatura destra" aria-hidden data-testid="barra-aree-altro" />}
    </div>
  );
}
