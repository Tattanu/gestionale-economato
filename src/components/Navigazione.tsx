import { ActionIcon, Button, Group, Menu, NavLink, SegmentedControl, Stack, Text, UnstyledButton } from '@mantine/core';
import { useMemo } from 'react';
import { Link, NavLink as RouterLink, useLocation, useNavigate } from 'react-router';
import { areaDiIndirizzo, areeDelRuolo, titoloIndirizzo, type Area } from '../lib/aree';
import { usePreferiti, useModoNavigazione, type ModoNavigazione } from '../lib/navigazione';
import { useSessione } from '../lib/sessione';

// Prototipo del menu in aree (05/12/2026): pezzi usati da Layout e dalla pagina d'area. Vedi lib/aree.ts.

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

/** Interruttore del modo di navigazione (finché si provano i prototipi). */
export function SceltaModo() {
  const [modo, salva] = useModoNavigazione();
  return (
    <Stack gap={2} data-aiuto="modo-navigazione" data-testid="scelta-modo">
      <Text size="xs" c="dimmed">Modo di navigazione (prova)</Text>
      <SegmentedControl
        size="xs"
        fullWidth
        // in verticale: nel menu stretto tre pulsanti affiancati uscivano dallo schermo
        orientation="vertical"
        value={modo}
        onChange={(v) => salva(v as ModoNavigazione)}
        data={[
          { value: 'classico', label: 'Come oggi' },
          { value: 'A', label: 'A · aree con tasti' },
          { value: 'B', label: 'B · gruppi apribili' },
        ]}
      />
    </Stack>
  );
}

function VoceMenu({ link, etichetta, telefono, onClick, stella = true }: { link: string; etichetta: string; telefono: boolean; onClick: () => void; stella?: boolean }) {
  const posizione = useLocation();
  const attiva = link === '/' ? posizione.pathname === '/' : posizione.pathname + posizione.search === link || posizione.pathname.startsWith(link + '/') || posizione.pathname === link;
  const voce = <NavLink component={RouterLink} to={link} label={etichetta} active={attiva} onClick={onClick} py={telefono ? 6 : 'sm'} style={{ flex: 1 }} />;
  if (!stella) return voce;
  // la stellina sta accanto alla voce, non dentro il collegamento (un pulsante dentro un collegamento confonde i lettori di schermo)
  return (
    <Group gap={0} wrap="nowrap">
      {voce}
      <Stella link={link} etichetta={etichetta} />
    </Group>
  );
}

/** Preferiti e usati di recente in cima al menu (modi A e B). */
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

/** Voci del menu nei modi A (una voce per area) e B (gruppi apribili con le pagine). */
export function VociAree({ modo, telefono, onClick }: { modo: 'A' | 'B'; telefono: boolean; onClick: () => void }) {
  const aree = useAree();
  const posizione = useLocation();
  const corrente = areaDiIndirizzo(posizione.pathname)?.id;
  return (
    <>
      <VoceMenu link="/" etichetta="☀️ Oggi" telefono={telefono} onClick={onClick} stella={false} />
      {aree.map((a) =>
        modo === 'A' ? (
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
          />
        ) : (
          <NavLink key={a.id} label={`${a.icona} ${a.titolo}`} defaultOpened={corrente === a.id} childrenOffset={12} py={telefono ? 6 : 'sm'} data-aiuto={`area.${a.id}`}>
            {a.pagine.map((p) => <VoceMenu key={p.link} link={p.link} etichetta={p.etichetta} telefono={telefono} onClick={onClick} />)}
          </NavLink>
        ),
      )}
      <VoceMenu link="/manuale" etichetta="📖 Manuale" telefono={telefono} onClick={onClick} stella={false} />
    </>
  );
}

/**
 * Smartphone: barra in basso con le aree del ruolo, a portata di pollice. Al massimo 5 posti: «Oggi», le aree e, se
 * non ci stanno, «Altro». Nel modo A un tocco apre la pagina d'area; nel modo B si apre l'elenco delle pagine dell'area.
 */
export function BarraAree({ modo }: { modo: 'A' | 'B' }) {
  const aree = useAree();
  const posizione = useLocation();
  const navigate = useNavigate();
  const corrente = posizione.pathname === '/' ? 'oggi' : areaDiIndirizzo(posizione.pathname)?.id;
  const posti = aree.length <= 4 ? aree : aree.slice(0, 3);
  const altre = aree.length <= 4 ? [] : aree.slice(3);

  const tasto = (chiave: string, icona: string, nome: string, attivo: boolean, onClick?: () => void, to?: string) => {
    const contenuto = (
      <Stack gap={0} align="center" style={{ color: attivo ? 'var(--mantine-primary-color-filled)' : undefined, fontWeight: attivo ? 700 : 400 }}>
        <span style={{ fontSize: 20, lineHeight: 1.1 }}>{icona}</span>
        <Text size="11px" lh={1.2} inherit>{nome}</Text>
      </Stack>
    );
    return to ? (
      <UnstyledButton key={chiave} component={Link} to={to} className="tasto-barra-aree" aria-label={nome} aria-current={attivo ? 'page' : undefined}>
        {contenuto}
      </UnstyledButton>
    ) : (
      <UnstyledButton key={chiave} onClick={onClick} className="tasto-barra-aree" aria-label={nome} aria-current={attivo ? 'page' : undefined}>
        {contenuto}
      </UnstyledButton>
    );
  };

  const elencoPagine = (a: Area, attivo: boolean) => (
    <Menu key={a.id} position="top" shadow="md" width={260} withinPortal>
      <Menu.Target>{tasto(a.id, a.icona, a.corto, attivo, () => undefined)}</Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>{a.titolo}</Menu.Label>
        {a.pagine.map((p) => (
          <Menu.Item key={p.link} onClick={() => navigate(p.link)}>{p.etichetta}</Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  );

  return (
    <div className="barra-aree" data-testid="barra-aree" data-aiuto="barra-aree">
      {tasto('oggi', '☀️', 'Oggi', corrente === 'oggi', undefined, '/')}
      {posti.map((a) => (modo === 'A' ? tasto(a.id, a.icona, a.corto, corrente === a.id, undefined, `/area/${a.id}`) : elencoPagine(a, corrente === a.id)))}
      {altre.length > 0 && (
        <Menu position="top-end" shadow="md" width={260} withinPortal>
          <Menu.Target>{tasto('altro', '⋯', 'Altro', altre.some((a) => a.id === corrente), () => undefined)}</Menu.Target>
          <Menu.Dropdown>
            {altre.map((a) =>
              modo === 'A' ? (
                <Menu.Item key={a.id} onClick={() => navigate(`/area/${a.id}`)}>{a.icona} {a.titolo}</Menu.Item>
              ) : (
                <div key={a.id}>
                  <Menu.Label>{a.icona} {a.titolo}</Menu.Label>
                  {a.pagine.map((p) => <Menu.Item key={p.link} onClick={() => navigate(p.link)}>{p.etichetta}</Menu.Item>)}
                </div>
              ),
            )}
          </Menu.Dropdown>
        </Menu>
      )}
    </div>
  );
}
