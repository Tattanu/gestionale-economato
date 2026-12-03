import {
  ActionIcon, Badge, Button, Checkbox, Group, MultiSelect, Paper, Popover, Select, Stack, Table, Text, TextInput, Title, UnstyledButton,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { etichettaRuolo } from '../lib/dominio';
import { esportaExcel, esportaPdf } from '../lib/esporta';
import { useLayoutTabella } from '../lib/preferenze';
import { useTelefono } from '../lib/schermo';
import { useSessione } from '../lib/sessione';
import {
  NUMERICI,
  colonneVisibili,
  disponiColonne,
  limitaLarghezza,
  mostraColonna,
  spostaColonna,
  descriviFiltri,
  filtra,
  filtroAttivo,
  ordina,
  testoCella,
  tipoFiltro,
  valoriDistinti,
  type Colonna,
  type Filtro,
  type Layout,
  type Ordine,
} from '../lib/tabella';

export type { Colonna } from '../lib/tabella';

interface Props<T> {
  /** Titolo dell'esportazione (e a video se titoloVisibile). */
  titolo: string;
  /** Nome con cui si ricorda la disposizione delle colonne dell'utente (se omesso: il titolo; serve se il titolo cambia). */
  id?: string;
  colonne: Colonna<T>[];
  righe: T[];
  chiave: (r: T) => string;
  /** Righe di intestazione dell'esportazione; se omesso: la struttura scelta (o niente se gruppo). */
  contesto?: string[];
  /** Dati uguali per tutto il gruppo: niente struttura nell'intestazione. */
  gruppo?: boolean;
  /** Righe di totale calcolate sulle righe filtrate. */
  piede?: (filtrate: T[], tutte: T[]) => T[];
  ordine?: Ordine | null;
  onRiga?: (r: T) => void;
  minWidth?: number;
  titoloVisibile?: boolean;
  vuoto?: ReactNode;
  /** Righe mostrate prima di «Mostra tutte» (l'esportazione le comprende sempre tutte). */
  limite?: number;
  /** riga di suggerimento sotto i pulsanti (si toglie dove le tabelle sono tante) */
  aiutoBreve?: boolean;
  /** Spiegazione della tabella (suggerimento approfondito sul titolo). */
  aiuto?: string;
  /** Righe da far notare (es. giorni senza presenze): sfondo arancione chiaro. */
  evidenzia?: (r: T) => boolean;
}

const VUOTO = '__vuoto__';

export function TabellaDati<T>({
  titolo,
  id,
  colonne: tutteLeColonne,
  righe,
  chiave,
  contesto,
  gruppo = false,
  piede,
  ordine: ordineIniziale = null,
  onRiga,
  minWidth = 600,
  titoloVisibile = false,
  vuoto = 'Nessun dato.',
  limite: limiteIniziale = 100,
  aiutoBreve = true,
  aiuto,
  evidenzia,
}: Props<T>) {
  const { struttura, profilo, ruolo } = useSessione();
  // smartphone (03/12/2026): righe come schede, niente scorrimento di lato
  const telefono = useTelefono();
  const [cerca, setCerca] = useState('');
  const [filtri, setFiltri] = useState<Record<string, Filtro>>({});
  const [mostraFiltri, setMostraFiltri] = useState(false);
  const [ordineLocale, setOrdineLocale] = useState<Ordine | null>(ordineIniziale);
  const [limite, setLimite] = useState(limiteIniziale);
  const [esportando, setEsportando] = useState<'excel' | 'pdf' | null>(null);
  // disposizione personale delle colonne (ordine, nascoste, larghezze, ordinamento), salvata sull'account
  const [layout, salvaLayout] = useLayoutTabella(id ?? titolo);
  const [trascina, setTrascina] = useState<{ chiave: string; px: number } | null>(null);
  const colonne = useMemo(() => colonneVisibili(tutteLeColonne, layout), [tutteLeColonne, layout]);
  const ordine = layout && layout.ordine !== undefined ? layout.ordine : ordineLocale;
  const larghezza = (c: Colonna<T>) => (trascina?.chiave === c.chiave ? trascina.px : layout?.larghezze?.[c.chiave]);
  const cambiaLayout = (l: Layout) => salvaLayout(l);

  const filtrate = useMemo(() => ordina(filtra(righe, colonne, filtri, cerca), colonne, ordine), [righe, colonne, filtri, cerca, ordine]);
  const righePiede = piede ? piede(filtrate, righe) : [];
  const nFiltri = colonne.filter((c) => filtroAttivo(filtri[c.chiave])).length + (cerca.trim() ? 1 : 0);

  // ?evidenzia=<chiave della riga> (es. dall'elenco «da rivedere»): la riga si porta in vista e lampeggia
  // qualche secondo, così non va cercata tra le altre. Una volta per pagina aperta.
  const [parametri] = useSearchParams();
  const daEvidenziare = parametri.get('evidenzia');
  const [lampo, setLampo] = useState<string | null>(null);
  const giaEvidenziata = useRef<string | null>(null);
  const rigaLampo = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!daEvidenziare || giaEvidenziata.current === daEvidenziare) return;
    const i = filtrate.findIndex((r) => chiave(r) === daEvidenziare);
    if (i < 0) return; // righe non ancora lette
    giaEvidenziata.current = daEvidenziare;
    if (i >= limite) setLimite(i + 1);
    setLampo(daEvidenziare);
  }, [daEvidenziare, filtrate, chiave, limite]);
  useEffect(() => {
    if (!lampo) return;
    const scorri = requestAnimationFrame(() => rigaLampo.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
    const fine = setTimeout(() => setLampo(null), 6000);
    return () => {
      cancelAnimationFrame(scorri);
      clearTimeout(fine);
    };
  }, [lampo]);

  const cambiaOrdine = (c: Colonna<T>) => {
    if (c.soloVideo) return;
    const o = ordine;
    const nuovo: Ordine | null =
      o?.chiave !== c.chiave ? { chiave: c.chiave, verso: 'asc' } : o.verso === 'asc' ? { chiave: c.chiave, verso: 'desc' } : null;
    setOrdineLocale(nuovo);
    cambiaLayout({ ...layout, ordine: nuovo });
  };

  /** Trascinando il bordo destro del titolo si cambia la larghezza; si salva quando si lascia. Doppio clic: larghezza automatica. */
  const iniziaTrascina = (e: React.PointerEvent<HTMLDivElement>, c: Colonna<T>) => {
    e.preventDefault();
    e.stopPropagation();
    const x0 = e.clientX;
    const w0 = e.currentTarget.parentElement!.getBoundingClientRect().width;
    const px = (x: number) => limitaLarghezza(w0 + x - x0);
    const muovi = (ev: PointerEvent) => setTrascina({ chiave: c.chiave, px: px(ev.clientX) });
    const fine = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', muovi);
      window.removeEventListener('pointerup', fine);
      setTrascina(null);
      if (Math.abs(ev.clientX - x0) > 2) cambiaLayout({ ...layout, larghezze: { ...layout?.larghezze, [c.chiave]: px(ev.clientX) } });
    };
    window.addEventListener('pointermove', muovi);
    window.addEventListener('pointerup', fine);
  };
  const larghezzaAutomatica = (c: Colonna<T>) => {
    const larghezze = { ...layout?.larghezze };
    delete larghezze[c.chiave];
    cambiaLayout({ ...layout, larghezze });
  };
  const disposte = disponiColonne(tutteLeColonne, layout);
  const imposta = (k: string, f: Filtro) => setFiltri((x) => ({ ...x, [k]: f }));
  const azzera = () => {
    setFiltri({});
    setCerca('');
  };

  const esporta = async (formato: 'excel' | 'pdf') => {
    setEsportando(formato);
    try {
      const dati = {
        titolo,
        intestazione: [
          ...(contesto ?? (gruppo || !struttura ? [] : [`Struttura: ${struttura.nome}`])),
          ...descriviFiltri(colonne, filtri, cerca, ordine),
        ],
        utente: `${profilo?.nome ?? ''} (${etichettaRuolo(ruolo)})`,
        colonne,
        righe: filtrate,
        piede: righePiede,
      };
      await (formato === 'excel' ? esportaExcel(dati) : esportaPdf(dati));
    } catch (e) {
      notifications.show({ color: 'red', title: 'Esportazione non riuscita', message: (e as Error).message, autoClose: false });
    } finally {
      setEsportando(null);
    }
  };

  const destra = (c: Colonna<T>) => NUMERICI.includes(c.tipo ?? 'testo');
  const freccia = (c: Colonna<T>) => (ordine?.chiave === c.chiave ? (ordine.verso === 'asc' ? ' ▲' : ' ▼') : '');

  const controlloFiltro = (c: Colonna<T>) => {
    const tipo = tipoFiltro(c, righe);
    const f = filtri[c.chiave];
    if (!tipo) return null;
    if (tipo === 'testo') {
      return (
        <TextInput size="xs" placeholder="contiene…" aria-label={`Filtro ${c.titolo}`}
          value={f?.tipo === 'testo' ? f.testo : ''} onChange={(e) => imposta(c.chiave, { tipo: 'testo', testo: e.currentTarget.value })} />
      );
    }
    if (tipo === 'elenco') {
      const valori = valoriDistinti(c, righe);
      return (
        <MultiSelect size="xs" placeholder="tutti" aria-label={`Filtro ${c.titolo}`} searchable clearable miw={130}
          data={valori.map((v) => ({ value: v === '' ? VUOTO : v, label: v === '' ? '(vuoto)' : v }))}
          value={f?.tipo === 'elenco' ? f.valori.map((v) => (v === '' ? VUOTO : v)) : []}
          onChange={(vs) => imposta(c.chiave, { tipo: 'elenco', valori: vs.map((v) => (v === VUOTO ? '' : v)) })} />
      );
    }
    const data = c.tipo === 'data' || c.tipo === 'dataOra';
    const val = f?.tipo === 'intervallo' ? f : { tipo: 'intervallo' as const, da: '', a: '' };
    return (
      <Stack gap={2} miw={data ? 130 : 80}>
        <TextInput size="xs" placeholder="da" aria-label={`${c.titolo} da`} type={data ? 'date' : 'text'} inputMode={data ? undefined : 'decimal'}
          value={val.da} onChange={(e) => imposta(c.chiave, { ...val, da: e.currentTarget.value })} />
        <TextInput size="xs" placeholder="a" aria-label={`${c.titolo} a`} type={data ? 'date' : 'text'} inputMode={data ? undefined : 'decimal'}
          value={val.a} onChange={(e) => imposta(c.chiave, { ...val, a: e.currentTarget.value })} />
      </Stack>
    );
  };

  const valore = (c: Colonna<T>, r: T) => (c.mostra ? c.mostra(r) : testoCella(c, r));
  /** Smartphone: una riga = una scheda. In grassetto le prime due colonne, sotto le altre come «titolo valore»;
   *  le colonne senza titolo (pulsanti) in fondo. Le celle vuote non si mostrano. */
  const scheda = (r: T, k: string, totale = false) => {
    // senza testo la colonna non si mostra (le colonne di soli pulsanti, senza titolo, restano sempre)
    const piene = colonne.filter((c) => !c.titolo || c.sempre || testoCella(c, r) !== '');
    const testa = piene.filter((c) => c.titolo).slice(0, 2);
    const altre = piene.filter((c) => c.titolo && !testa.includes(c));
    const pulsanti = piene.filter((c) => !c.titolo);
    const lampeggia = lampo === k;
    return (
      <Paper
        key={k}
        withBorder
        px="xs"
        py={6}
        className={lampeggia ? 'scheda-riga riga-lampo' : 'scheda-riga'}
        ref={lampeggia ? (el: HTMLDivElement | null) => { rigaLampo.current = el; } : undefined}
        data-testid={lampeggia ? 'riga-lampo' : 'scheda-riga'}
        onClick={onRiga && !totale ? () => onRiga(r) : undefined}
        style={{
          ...(onRiga && !totale ? { cursor: 'pointer' } : {}),
          ...(evidenzia?.(r) ? { backgroundColor: 'var(--mantine-color-orange-light)' } : {}),
          ...(totale ? { borderWidth: 2 } : {}),
        }}
      >
        <Group gap={6} wrap="wrap" fw={700} fz="sm">
          {totale && <span>Totale</span>}
          {testa.map((c, i) => (
            <span key={c.chiave}>{i > 0 && <Text span c="dimmed" fz="sm">· </Text>}{valore(c, r)}</span>
          ))}
        </Group>
        {altre.length > 0 && (
          <Group gap="2px 12px" wrap="wrap" mt={2}>
            {altre.map((c) => (
              <Text key={c.chiave} className="campo-scheda" fz="sm" fw={totale ? 700 : undefined} lineClamp={testoCella(c, r).length > 70 ? 2 : undefined}
                style={testoCella(c, r).length > 40 ? { flexBasis: '100%' } : undefined}>
                <Text span c="dimmed" fz="xs">{c.titolo} </Text>
                <span className="valore-scheda">{valore(c, r)}</span>
              </Text>
            ))}
          </Group>
        )}
        {pulsanti.length > 0 && (
          <Group gap={6} mt={4} onClick={(e) => e.stopPropagation()}>
            {pulsanti.map((c) => <span key={c.chiave}>{valore(c, r)}</span>)}
          </Group>
        )}
      </Paper>
    );
  };
  const ordinabili = colonne.filter((c) => !c.soloVideo && c.titolo);

  const cella = (c: Colonna<T>, r: T) => {
    const w = larghezza(c);
    const unaRiga = c.nowrap || destra(c) || c.tipo === 'data' || c.tipo === 'dataOra';
    return (
      <Table.Td key={c.chiave} ta={destra(c) ? 'right' : undefined}
        style={{
          ...(unaRiga ? { whiteSpace: 'nowrap' } : {}),
          ...(w ? { maxWidth: w, overflow: 'hidden', textOverflow: 'ellipsis', overflowWrap: 'anywhere' } : {}),
        }}>
        {valore(c, r)}
      </Table.Td>
    );
  };

  return (
    <Stack gap="xs">
      {titoloVisibile && (
        <Title order={3} data-aiuto={aiuto ? '' : undefined} data-aiuto-titolo={titolo} data-aiuto-testo={aiuto}>{titolo}</Title>
      )}
      <Group justify={telefono ? "flex-start" : "space-between"} wrap="wrap" gap="xs">
        {/* sullo smartphone i due gruppi si sciolgono: ricerca su una riga, tutti i pulsanti insieme sotto */}
        <Group wrap="wrap" gap="xs" style={telefono ? { display: 'contents' } : { flex: '1 1 320px' }}>
          <TextInput placeholder="Cerca nella tabella" value={cerca} onChange={(e) => setCerca(e.currentTarget.value)}
            aria-label={`Cerca in ${titolo}`} style={{ flex: '1 1 200px' }} data-aiuto="tabella.cerca" size={telefono ? 'xs' : undefined} />
          <Button size={telefono ? 'xs' : undefined} variant={mostraFiltri ? 'filled' : 'light'} color="violet" onClick={() => setMostraFiltri((m) => !m)} data-aiuto="tabella.filtri"
            rightSection={nFiltri > 0 ? <Badge size="sm" circle>{nFiltri}</Badge> : null}>
            Filtri
          </Button>
          {nFiltri > 0 && <Button size={telefono ? 'xs' : undefined} variant="subtle" color="violet" onClick={azzera} data-aiuto="tabella.azzera">Azzera filtri</Button>}
        </Group>
        <Group gap="xs" style={telefono ? { display: 'contents' } : undefined}>
          <Popover width={320} position="bottom-end" shadow="md" withinPortal>
            <Popover.Target>
              <Button size={telefono ? 'xs' : undefined} variant="default" data-aiuto="tabella.colonne">⚙ Colonne</Button>
            </Popover.Target>
            <Popover.Dropdown>
              <Stack gap={4}>
                <Text size="xs" c="dimmed">Ordine e colonne visibili: valgono solo per te, su ogni dispositivo.</Text>
                {disposte.map((x, i) => {
                  const nome = x.colonna.titolo || '(pulsanti)';
                  return (
                    <Group key={x.colonna.chiave} gap={4} wrap="nowrap">
                      <Checkbox
                        style={{ flex: 1 }}
                        label={nome}
                        checked={x.visibile}
                        disabled={x.visibile && colonne.length === 1}
                        onChange={(e) => cambiaLayout(mostraColonna(tutteLeColonne, layout, x.colonna.chiave, e.currentTarget.checked))}
                      />
                      <ActionIcon variant="subtle" color="gray" aria-label={`Sposta ${nome} a sinistra`} disabled={i === 0}
                        onClick={() => cambiaLayout(spostaColonna(tutteLeColonne, layout, x.colonna.chiave, -1))}>▲</ActionIcon>
                      <ActionIcon variant="subtle" color="gray" aria-label={`Sposta ${nome} a destra`} disabled={i === disposte.length - 1}
                        onClick={() => cambiaLayout(spostaColonna(tutteLeColonne, layout, x.colonna.chiave, 1))}>▼</ActionIcon>
                    </Group>
                  );
                })}
                {!telefono && <Text size="xs" c="dimmed">Larghezza: trascina la barretta grigia tra i titoli (doppio clic: automatica).</Text>}
                <Button variant="subtle" color="red" size="compact-sm" onClick={() => { setOrdineLocale(ordineIniziale); cambiaLayout({}); }}
                  data-aiuto="tabella.ripristina">
                  Ripristina come in origine
                </Button>
              </Stack>
            </Popover.Dropdown>
          </Popover>
          <Button size={telefono ? 'xs' : undefined} variant="light" color="green" onClick={() => esporta('excel')} loading={esportando === 'excel'} disabled={!!esportando} data-aiuto="tabella.excel">⤓ Excel</Button>
          <Button size={telefono ? 'xs' : undefined} variant="light" color="red" onClick={() => esporta('pdf')} loading={esportando === 'pdf'} disabled={!!esportando} data-aiuto="tabella.pdf">⤓ PDF</Button>
        </Group>
      </Group>
      {aiutoBreve && !telefono && (
        <Text size="xs" c="dimmed" mt={-4}>
          Tocca un titolo per ordinare · Filtri per restringere · Colonne per disporle a piacere · Excel e PDF esportano le righe che vedi
        </Text>
      )}

      {telefono ? (
        <Stack gap={6} data-testid="tabella-schede">
          {/* ordinamento e filtri senza i titoli delle colonne */}
          <Group gap={6} wrap="nowrap">
            <Select
              size="xs"
              style={{ flex: 1 }}
              aria-label="Ordina per"
              placeholder="Ordina per…"
              clearable
              data={ordinabili.map((c) => ({ value: c.chiave, label: c.titolo }))}
              value={ordine?.chiave ?? null}
              onChange={(v) => {
                const nuovo: Ordine | null = v ? { chiave: v, verso: ordine?.chiave === v ? ordine.verso : 'asc' } : null;
                setOrdineLocale(nuovo);
                cambiaLayout({ ...layout, ordine: nuovo });
              }}
              data-aiuto="tabella.ordina"
            />
            {ordine && (
              <Button
                size="xs"
                variant="default"
                aria-label="Inverti l'ordine"
                onClick={() => {
                  const nuovo: Ordine = { chiave: ordine.chiave, verso: ordine.verso === 'asc' ? 'desc' : 'asc' };
                  setOrdineLocale(nuovo);
                  cambiaLayout({ ...layout, ordine: nuovo });
                }}
              >
                {ordine.verso === 'asc' ? '▲ crescente' : '▼ decrescente'}
              </Button>
            )}
          </Group>
          {mostraFiltri && (
            <Paper withBorder p="xs">
              <Stack gap={6}>
                {colonne.map((c) => {
                  const ctrl = controlloFiltro(c);
                  return ctrl ? (
                    <div key={c.chiave}>
                      <Text fz="xs" fw={600}>{c.titolo}</Text>
                      {ctrl}
                    </div>
                  ) : null;
                })}
              </Stack>
            </Paper>
          )}
          {filtrate.slice(0, limite).map((r) => scheda(r, chiave(r)))}
          {righePiede.map((r, i) => scheda(r, `piede-${i}`, true))}
        </Stack>
      ) : (
      <Table.ScrollContainer minWidth={minWidth}>
        <Table striped highlightOnHover={!!onRiga} verticalSpacing="xs">
          <Table.Thead>
            <Table.Tr>
              {colonne.map((c) => (
                <Table.Th key={c.chiave} ta={destra(c) ? 'right' : undefined}
                  style={{ position: 'relative', paddingRight: 14, ...(larghezza(c) ? { width: larghezza(c), minWidth: larghezza(c), maxWidth: larghezza(c) } : {}) }}
                  aria-sort={ordine?.chiave === c.chiave ? (ordine.verso === 'asc' ? 'ascending' : 'descending') : undefined}>
                  {c.soloVideo ? <span data-aiuto={c.aiuto ? '' : undefined} data-aiuto-titolo={c.titolo} data-aiuto-testo={c.aiuto}>{c.titolo}</span> : (
                    <UnstyledButton onClick={() => cambiaOrdine(c)} fw={700} fz="sm" style={{ textAlign: 'inherit' }} data-aiuto="tabella.ordina" data-aiuto-titolo={c.titolo} data-aiuto-testo={c.aiuto}>
                      {c.titolo}{freccia(c) || <Text span c="dimmed" fz="xs">{' ⇅'}</Text>}
                    </UnstyledButton>
                  )}
                  <div
                    role="separator"
                    aria-orientation="vertical"
                    title={`Larghezza della colonna ${c.titolo}: trascina (doppio clic = automatica)`}
                    data-aiuto="tabella.larghezza"
                    className="divisore-colonna"
                    data-attivo={trascina?.chiave === c.chiave}
                    onPointerDown={(e) => iniziaTrascina(e, c)}
                    onDoubleClick={() => larghezzaAutomatica(c)}
                  />
                </Table.Th>
              ))}
            </Table.Tr>
            {mostraFiltri && (
              <Table.Tr>
                {colonne.map((c) => (
                  <Table.Th key={c.chiave} style={{ verticalAlign: 'top', fontWeight: 400 }}>{controlloFiltro(c)}</Table.Th>
                ))}
              </Table.Tr>
            )}
          </Table.Thead>
          <Table.Tbody>
            {filtrate.slice(0, limite).map((r) => (
              <Table.Tr key={chiave(r)} onClick={onRiga ? () => onRiga(r) : undefined}
                data-evidenziata={evidenzia?.(r) || undefined}
                {...(lampo === chiave(r) ? { ref: (el: HTMLTableRowElement | null) => { rigaLampo.current = el; }, className: 'riga-lampo', 'data-testid': 'riga-lampo' } : {})}
                style={{
                  ...(onRiga ? { cursor: 'pointer' } : {}),
                  ...(evidenzia?.(r) ? { backgroundColor: 'var(--mantine-color-orange-light)' } : {}),
                }}>
                {colonne.map((c) => cella(c, r))}
              </Table.Tr>
            ))}
            {righePiede.map((r, i) => (
              <Table.Tr key={`piede-${i}`} fw={700}>
                {colonne.map((c) => cella(c, r))}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      )}

      {filtrate.length === 0 ? (
        <Text c="dimmed">{righe.length === 0 ? vuoto : 'Nessuna riga corrisponde ai filtri.'}</Text>
      ) : (
        <Group gap="xs">
          <Text size="sm" c="dimmed">
            {filtrate.length > limite ? `Mostrate ${limite} di ${filtrate.length} righe` : filtrate.length === 1 ? '1 riga' : `${filtrate.length} righe`}
            {filtrate.length !== righe.length && ` (su ${righe.length})`}
          </Text>
          {filtrate.length > limite && (
            <Button size="compact-sm" variant="subtle" onClick={() => setLimite(filtrate.length)} data-aiuto="tabella.mostra-tutte">Mostra tutte</Button>
          )}
        </Group>
      )}
    </Stack>
  );
}
