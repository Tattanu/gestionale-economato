import { Alert, Badge, Button, Group, Paper, SimpleGrid, Stack, Text, ThemeIcon, Title, UnstyledButton } from '@mantine/core';
import { useQuery } from '@powersync/react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { SchedaForfait } from '../components/SchedaForfait';
import { PrincipaleCucina } from './PrincipaleCucina';
import { useCodaInvio } from '../components/StatoSincronizzazione';
import { passiAvvioStagione, prossimoPasso, type Passo } from '../lib/calcoli/promemoria';
import { NESSUNA, linkDocumenti } from '../lib/dati/filtriDocumenti';
import { aggiungiGiorni } from '../lib/dati/report';
import { useQuadro, type CostoPasto, type QuadroStruttura } from '../lib/dati/principale';
import { useDaRivedere } from '../lib/dati/rivedere';
import { DomandaChiusuraRicettari, RiquadroAvvisiAllergeni } from '../components/AvvisiRicette';
import { etichettaRuolo } from '../lib/dominio';
import { data as fData, dataOra, euro, oggiRoma } from '../lib/formato';
import { useSessione } from '../lib/sessione';

// Pagina principale guidata (decisione del 15/10/2026, dettagli del 16/10/2026): si apre sempre dopo
// l'accesso; maxi tasti per area diversi per ruolo, avvisi solo quando c'è qualcosa da fare, percorsi a
// passi numerati che si spuntano da soli. Il magazziniere deve cavarsela anche senza l'economo.

interface Tasto {
  etichetta: string;
  descrizione: string;
  link: string;
  /** colore principale = creare qualcosa di nuovo; grigio = consultare */
  crea?: boolean;
  badge?: string | null;
  aiuto?: string;
}

function MaxiTasto({ t }: { t: Tasto }) {
  return (
    <Button
      component={Link}
      to={t.link}
      variant={t.crea ? 'filled' : 'light'}
      color={t.crea ? undefined : 'gray'}
      h="auto"
      py="md"
      fullWidth
      justify="flex-start"
      data-aiuto={t.aiuto}
      styles={{ label: { whiteSpace: 'normal', width: '100%' }, inner: { width: '100%' } }}
    >
      <Stack gap={2} align="flex-start" style={{ textAlign: 'left', width: '100%' }}>
        <Group gap="xs" wrap="nowrap" justify="space-between" w="100%">
          <Text fw={700} fz="lg" c={t.crea ? 'white' : undefined}>{t.etichetta}</Text>
          {t.badge && <Badge color="orange" variant="filled" size="lg">{t.badge}</Badge>}
        </Group>
        <Text fz="sm" fw={400} c={t.crea ? 'white' : 'dimmed'}>{t.descrizione}</Text>
      </Stack>
    </Button>
  );
}

function Area({ titolo, tasti, aiuto }: { titolo: string; tasti: Tasto[]; aiuto?: string }) {
  if (tasti.length === 0) return null;
  return (
    <Stack gap="xs">
      <Title order={4} data-aiuto={aiuto}>{titolo}</Title>
      <SimpleGrid cols={{ base: 1, xs: 2, lg: 3 }} spacing="sm">
        {tasti.map((t) => <MaxiTasto key={t.link + t.etichetta} t={t} />)}
      </SimpleGrid>
    </Stack>
  );
}

function Esito({ c, senzaPresenze }: { c: CostoPasto; senzaPresenze?: boolean }) {
  const scost = c.speso.minus(c.budget);
  if (c.budget.eq(0)) {
    return <Text span fz="sm" c={senzaPresenze ? 'orange' : 'dimmed'}>{senzaPresenze ? 'mancano le presenze: budget non calcolabile' : 'budget non impostato'}</Text>;
  }
  const sopra = scost.gt(0);
  return (
    <Text span fz="sm" fw={700} c={sopra ? 'var(--mantine-color-red-text)' : 'var(--mantine-color-green-text)'}>
      {sopra ? '● sopra budget' : '● entro il budget'} ({sopra ? '+' : ''}{euro(scost)})
    </Text>
  );
}

function CostoRiga({ titolo, c, senzaPresenze }: { titolo: string; c: CostoPasto | null; senzaPresenze?: boolean }) {
  return (
    <Group justify="space-between" wrap="wrap" gap="xs">
      <Text fz="sm">{titolo}</Text>
      {c ? (
        <Group gap="xs" wrap="wrap">
          <Text fz="sm" fw={600}>{euro(c.speso)} su {euro(c.budget)}</Text>
          <Esito c={c} senzaPresenze={senzaPresenze} />
        </Group>
      ) : (
        <Text fz="sm" c="dimmed">—</Text>
      )}
    </Group>
  );
}

/** Numero di avvisi aperti di una struttura (per il riepilogo). */
function avvisiDi(q: QuadroStruttura): { testo: string; n: number }[] {
  return [
    { testo: 'giorni senza presenze', n: q.presenzeMancanti.length },
    ...q.altreMancanti.map((m) => ({ testo: `giorni senza presenze ${m.nome}`, n: m.giorni.length })),
    { testo: 'fatture da caricare', n: q.fatture.length },
    { testo: 'DDT senza fattura', n: q.ddtInRitardo.length },
    { testo: 'resi senza nota di credito', n: q.resiInRitardo.length },
    { testo: 'note di merce resa da abbinare', n: q.noteResoDaAbbinare.length },
    { testo: 'righe senza destinazione', n: q.nonAttribuite },
    { testo: 'valori provvisori', n: q.provvisori },
  ].filter((a) => a.n > 0);
}

function Percorso({ titolo, passi, aiuto, ruoloUtente, azione }: { titolo: string; passi: Passo[]; aiuto?: string; ruoloUtente: string | null; azione?: ReactNode }) {
  const prossimo = prossimoPasso(passi);
  return (
    <Paper withBorder p="md" data-aiuto={aiuto}>
      <Stack gap="xs">
        <Group justify="space-between" wrap="wrap">
          <Title order={4}>{titolo}</Title>
          {azione}
          {!prossimo && <Badge color="green" variant="light" size="lg">✓ completato</Badge>}
        </Group>
        {passi.map((p, i) => {
          const tocca = !p.chi || p.chi === ruoloUtente || ruoloUtente === 'amministratore';
          const corrente = prossimo?.chiave === p.chiave;
          return (
            <Group key={p.chiave} wrap="nowrap" align="flex-start" gap="sm">
              <ThemeIcon radius="xl" size="lg" color={p.fatto ? 'green' : corrente ? 'blue' : 'gray'} variant={p.fatto || corrente ? 'filled' : 'light'}>
                {p.fatto ? '✓' : i + 1}
              </ThemeIcon>
              <Stack gap={0} style={{ flex: 1 }}>
                <Text fw={corrente ? 700 : 500}>{p.titolo}{p.chi && !tocca ? ` (lo fa ${p.chi === 'amministratore' ? 'l\'amministratore' : 'l\'economo'})` : ''}</Text>
                <Text fz="sm" c="dimmed">{p.dettaglio}</Text>
              </Stack>
              {!p.fatto && tocca && p.link && (
                <Button component={Link} to={p.link} size="sm" variant={corrente ? 'filled' : 'light'}>Vai</Button>
              )}
            </Group>
          );
        })}
      </Stack>
    </Paper>
  );
}

// Fase 5a: chef e ricevimento hanno una pagina principale propria, senza costi
export function Principale() {
  const { vedeCosti } = useSessione();
  return vedeCosti ? <PrincipaleGestione /> : <PrincipaleCucina />;
}

function PrincipaleGestione() {
  const { profilo, ruolo, struttura, strutture, scegliStruttura, gestisceStruttura, gestisceAnagrafica, lavoraFatture, scrivePresenze } = useSessione();
  const oggi = oggiRoma();
  const ieri = aggiungiGiorni(oggi, -1);
  const { quadri, pronto } = useQuadro(strutture.map((s) => s.id), oggi);
  const q = quadri.find((x) => x.strutturaId === struttura?.id) ?? null;
  const { data: respinti } = useQuery<{ n: number }>('SELECT count(*) AS n FROM invii_respinti WHERE visto = 0');
  // Fase 4b: inventario aperto della struttura (il tasto porta lì per continuare a contare)
  const { data: inventariAperti } = useQuery<{ id: string }>(
    "SELECT id FROM documenti WHERE tipo = 'inventario' AND stato = 'aperto' AND annullato = 0 AND struttura_id = ? ORDER BY creato_il DESC",
    [struttura?.id ?? ''],
  );
  const coda = useCodaInvio();
  const economo = ruolo === 'economo';
  const scrive = lavoraFatture; // amministratore, economo, magazziniere
  // revisione dei menu (03/12/2026): il controllore rivede gli ingredienti creati o cambiati dallo chef
  const revisore = ruolo === 'controllore';
  const rivedere = useDaRivedere(economo || revisore, revisore);
  const nomeStruttura = (id: string | null) => strutture.find((s) => s.id === id)?.nome ?? '';
  const nRespinti = respinti[0]?.n ?? 0;

  if (!struttura) return <Text>Nessuna struttura disponibile.</Text>;

  // --- avvisi della struttura scelta (solo se c'è qualcosa da fare) ---
  const avvisi: { chiave: string; testo: string; azione?: { etichetta: string; link: string } }[] = [];
  if (q && scrive && pronto) {
    const pm = q.presenzeMancanti;
    if (pm.length) {
      avvisi.push({
        chiave: 'presenze',
        testo: pm.length === 1 ? `Mancano le presenze del ${fData(pm[0])}.` : `Mancano le presenze di ${pm.length} giorni (l'ultimo: ${fData(pm[pm.length - 1])}).`,
        azione: scrivePresenze ? { etichetta: 'Inserisci le presenze', link: `/presenze?mese=${pm[0].slice(0, 7)}` } : undefined,
      });
    }
    for (const m of q.altreMancanti) {
      const g = m.giorni;
      avvisi.push({
        chiave: `presenze-${m.tipo_presenza_id}`,
        testo: g.length === 1 ? `Mancano le presenze ${m.nome} del ${fData(g[0])}.` : `Mancano le presenze ${m.nome} di ${g.length} giorni (l'ultimo: ${fData(g[g.length - 1])}).`,
        azione: scrivePresenze ? { etichetta: 'Inserisci le presenze', link: `/presenze?mese=${g[0].slice(0, 7)}` } : undefined,
      });
    }
    if (q.fatture.length) {
      const f = q.fatture[0];
      avvisi.push({
        chiave: 'fatture',
        testo: `${q.fatture.length === 1 ? '1 fattura da caricare' : `${q.fatture.length} fatture da caricare`} in magazzino (la più vecchia: ${f.fornitore}, ${fData(f.data)}).`,
        azione: { etichetta: 'Vedi le fatture', link: '/fatture' },
      });
    }
    if (q.ddtInRitardo.length) {
      const d = q.ddtInRitardo[0];
      avvisi.push({
        chiave: 'ddt',
        testo: `${q.ddtInRitardo.length === 1 ? '1 DDT' : `${q.ddtInRitardo.length} DDT`} senza fattura oltre la fine del mese successivo (il più vecchio: ${d.fornitore}, n. ${d.numero_ddt} del ${fData(d.data)}): sollecita la fattura al fornitore. La merce vale ancora l'ultimo costo noto (provvisorio).`,
        azione: { etichetta: 'Vedi i DDT', link: linkDocumenti({ dal: d.data, al: oggi, tipo: 'carico_ddt' }) },
      });
    }
    if (q.resiInRitardo.length) {
      const r = q.resiInRitardo[0];
      avvisi.push({
        chiave: 'resi',
        testo: `${q.resiInRitardo.length === 1 ? '1 reso' : `${q.resiInRitardo.length} resi`} al fornitore senza nota di credito oltre la fine del mese successivo (il più vecchio: ${r.fornitore}, del ${fData(r.data)}): sollecita la nota al fornitore.`,
        azione: { etichetta: 'Vedi i resi', link: linkDocumenti({ dal: r.data, al: oggi, tipo: 'reso_fornitore' }) },
      });
    }
    if (q.noteResoDaAbbinare.length) {
      const n = q.noteResoDaAbbinare[0];
      avvisi.push({
        chiave: 'note-reso',
        testo: `${q.noteResoDaAbbinare.length === 1 ? '1 nota di credito' : `${q.noteResoDaAbbinare.length} note di credito`} per merce resa da abbinare al DDT di reso (${n.fornitore}, n. ${n.numero} del ${fData(n.data)}).`,
        azione: { etichetta: 'Apri la nota', link: `/fatture/${n.id}` },
      });
    }
    if (q.nonAttribuite) {
      avvisi.push({
        chiave: 'non-attribuito',
        testo: `${q.nonAttribuite === 1 ? '1 riga' : `${q.nonAttribuite} righe`} di speso senza destinazione (${euro(q.nonAttribuitoValore)}): non contano in nessun budget.`,
        azione: gestisceStruttura ? { etichetta: 'Vedi e attribuisci', link: linkDocumenti({ dal: q.dal, al: oggi, dest: [NESSUNA] }) } : { etichetta: 'Vedi', link: linkDocumenti({ dal: q.dal, al: oggi, dest: [NESSUNA] }) },
      });
    }
    if (q.provvisori) {
      avvisi.push({
        chiave: 'provvisori',
        testo: `${q.provvisori === 1 ? '1 uscita' : `${q.provvisori} uscite`} con valore provvisorio: è uscita più merce di quella in giacenza. Il valore si ricalcola quando la merce viene caricata.`,
        azione: { etichetta: 'Vedi', link: linkDocumenti({ dal: q.dal, al: oggi, provv: true }) },
      });
    }
  }
  if (nRespinti) {
    avvisi.push({
      chiave: 'respinti',
      testo: `${nRespinti === 1 ? '1 operazione respinta' : `${nRespinti} operazioni respinte`} dal server su questo dispositivo: non sono perse, vanno sistemate.`,
      azione: { etichetta: 'Risolvi', link: '/respinti' },
    });
  }

  // --- maxi tasti per area, secondo il ruolo ---
  const fattureBadge = q?.fatture.length ? `${q.fatture.length} da caricare` : null;
  // giorni con qualche presenza da inserire (anche dei tipi nuovi)
  const giorniMancanti = q ? new Set([...q.presenzeMancanti, ...q.altreMancanti.flatMap((m) => m.giorni)]).size : 0;
  const presenzeBadge = giorniMancanti ? `${giorniMancanti} mancanti` : null;
  const uscite: Tasto[] = scrive
    ? [
        { etichetta: '＋ Nuovo spostamento', descrizione: 'Merce dal magazzino a un reparto', link: '/magazzino/nuovo/spostamento', crea: true, aiuto: 'principale.spostamento' },
        { etichetta: '＋ Scarico materiale di consumo', descrizione: 'Direttamente sul budget materiale di consumo', link: '/magazzino/nuovo/scarico_consumo', crea: true, aiuto: 'principale.scarico' },
        // Fase 3f: uscite che non sono consumo dei reparti
        // Fase 4a: merce che torna da un reparto al magazzino centrale
        { etichetta: '＋ Reso dal reparto', descrizione: 'Merce che un reparto riporta al magazzino', link: '/magazzino/nuovo/reso_reparto', aiuto: 'principale.reso-reparto' },
        { etichetta: '＋ DDT di reso al fornitore', descrizione: 'Merce restituita, poi la nota di credito', link: '/magazzino/nuovo/reso_fornitore', aiuto: 'principale.reso' },
        { etichetta: '＋ Distruzione merce', descrizione: 'Merce scaduta, avariata o rotta, con il motivo', link: '/magazzino/nuovo/distruzione', aiuto: 'principale.distruzione' },
        inventariAperti[0]
          ? { etichetta: 'Inventario in corso', descrizione: 'Continua il conteggio del magazzino', link: `/magazzino/${inventariAperti[0].id}`, crea: true, badge: 'aperto', aiuto: 'principale.inventario' }
          : { etichetta: '＋ Inventario del magazzino', descrizione: 'Conta la merce, completo o parziale', link: '/magazzino/nuovo/inventario', aiuto: 'principale.inventario' },
        { etichetta: '＋ Inventario di reparto', descrizione: 'Scrivi la merce contata in cucina, al bar…', link: '/magazzino/nuovo/inventario_reparto', aiuto: 'principale.inventario-reparto' },
      ]
    : [];
  const entrata: Tasto[] = scrive
    ? [
        { etichetta: 'Fatture', descrizione: 'Importa le fatture e caricale in magazzino', link: '/fatture', badge: fattureBadge, crea: Boolean(fattureBadge), aiuto: 'principale.fatture' },
        { etichetta: '＋ Carico da DDT', descrizione: 'Merce arrivata prima della fattura', link: '/magazzino/nuovo/carico_ddt', aiuto: 'principale.carico-ddt' },
        { etichetta: '＋ Giacenza iniziale', descrizione: 'Rimanenze di inizio stagione, con il costo', link: '/magazzino/nuovo/giacenza_iniziale', aiuto: 'principale.giacenza' },
        ...(gestisceStruttura ? [{ etichetta: '＋ Carico manuale', descrizione: 'Merce entrata senza fattura', link: '/magazzino/nuovo/carico_manuale', aiuto: 'principale.carico-manuale' }] : []),
        { etichetta: 'Listini', descrizione: gestisceStruttura ? 'Prezzi dei fornitori: importa e aggiorna' : 'Prezzi dei fornitori', link: '/listini', aiuto: 'menu.listini' },
      ]
    : [];
  const presenze: Tasto[] = scrivePresenze
    ? [{ etichetta: 'Presenze del giorno', descrizione: 'Inserisci o importa le presenze', link: '/presenze', badge: presenzeBadge, crea: Boolean(presenzeBadge), aiuto: 'principale.presenze' }]
    : [];
  const controllo: Tasto[] = [
    { etichetta: 'Giacenze', descrizione: 'Quanta merce c\'è in magazzino e quanto vale', link: '/giacenze' },
    { etichetta: 'Storia articolo', descrizione: 'Entrate, uscite e giacenza di un articolo', link: '/storia' },
    { etichetta: 'Documenti di magazzino', descrizione: 'Tutti i movimenti, da cercare e controllare', link: '/magazzino' },
    ...(scrive ? [] : [
      { etichetta: 'Fatture', descrizione: 'Fatture importate e caricate', link: '/fatture' },
      { etichetta: 'Listini', descrizione: 'Prezzi dei fornitori e storico', link: '/listini' },
    ]),
  ];
  const consultazione: Tasto[] = [
    { etichetta: 'Report budget', descrizione: 'Speso, budget e costo pasto per giorno e periodo', link: '/report' },
    { etichetta: 'Consumo dei reparti', descrizione: 'Consumo reale tra due inventari di reparto, accanto al trasferito', link: '/consumo-reparti', aiuto: 'principale.consumo-reparti' },
  ];
  const gestione: Tasto[] = gestisceAnagrafica
    ? [
        { etichetta: 'Articoli', descrizione: 'Anagrafica di gruppo', link: '/articoli' },
        { etichetta: 'Categorie', descrizione: 'Categorie merceologiche', link: '/categorie' },
        { etichetta: 'Budget e stagione', descrizione: 'Date di stagione e importi unitari', link: '/budget' },
        { etichetta: 'Strutture', descrizione: 'Strutture e loro impostazioni', link: '/strutture' },
        { etichetta: 'Utenti', descrizione: 'Persone, ruoli e strutture', link: '/utenti' },
        { etichetta: 'Registro modifiche', descrizione: 'Chi ha cambiato cosa e quando', link: '/registro' },
      ]
    : gestisceStruttura
      ? [
          { etichetta: 'Reparti', descrizione: 'Reparti che ricevono la merce', link: '/reparti' },
          { etichetta: 'Utenti', descrizione: 'Magazzinieri, chef e ricevimento della struttura', link: '/utenti' },
          { etichetta: 'Struttura', descrizione: 'Impostazioni e dati societari', link: '/strutture' },
        ]
      : [];

  const passiAvvio = q
    ? passiAvvioStagione({
        stagione: q.stagione, importiBudget: q.importiBudget, reparti: q.reparti, giacenzeIniziali: q.giacenzeIniziali,
        presenzeMancanti: q.presenzeMancanti.length, spostamenti: q.spostamenti,
      })
    : [];
  const ora = Number(new Intl.DateTimeFormat('it-IT', { hour: 'numeric', hour12: false, timeZone: 'Europe/Rome' }).format(new Date()));
  const saluto = ora < 13 ? 'Buongiorno' : ora < 18 ? 'Buon pomeriggio' : 'Buonasera';

  return (
    <Stack gap="lg">
      <Stack gap={0}>
        <Title order={2}>{saluto}, {profilo?.nome ?? ''}</Title>
        <Text c="dimmed">{etichettaRuolo(ruolo)} · {struttura.nome} · {fData(oggi)}</Text>
      </Stack>

      {strutture.length > 1 && (
        <Stack gap="xs" data-aiuto="principale.riepilogo">
          <Title order={4}>Le tue strutture</Title>
          <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="sm">
            {quadri.map((x) => {
              const a = pronto ? avvisiDi(x) : [];
              const attuale = x.strutturaId === struttura.id;
              return (
                <Paper key={x.strutturaId} withBorder p="sm" style={attuale ? { borderColor: 'var(--mantine-color-blue-6)', borderWidth: 2 } : undefined}>
                  <Stack gap={6}>
                    <Group justify="space-between" wrap="nowrap">
                      <Text fw={700}>{nomeStruttura(x.strutturaId)}</Text>
                      {attuale ? <Badge variant="light">in uso</Badge> : (
                        <Button size="compact-sm" variant="light" onClick={() => scegliStruttura(x.strutturaId)}>Lavora su questa</Button>
                      )}
                    </Group>
                    {a.length ? (
                      <Group gap={6}>{a.map((v) => <Badge key={v.testo} color="orange" variant="light">{v.n} {v.testo}</Badge>)}</Group>
                    ) : pronto ? (
                      <Text fz="sm" c="green">✓ niente in sospeso</Text>
                    ) : (
                      <Text fz="sm" c="dimmed">controllo in corso…</Text>
                    )}
                    <CostoRiga titolo="Costo pasto di ieri" c={x.ieri} senzaPresenze={x.presenzeMancanti.includes(ieri)} />
                  </Stack>
                </Paper>
              );
            })}
          </SimpleGrid>
        </Stack>
      )}

      {!pronto && <Text fz="sm" c="dimmed">Controllo di cosa c'è da fare…</Text>}
      {avvisi.length > 0 && (
        <Stack gap="xs" data-aiuto="principale.avvisi">
          <Title order={4}>Da fare</Title>
          {avvisi.map((a) => (
            <Alert key={a.chiave} color={a.chiave === 'respinti' ? 'red' : 'orange'} p="sm" data-testid={`avviso-${a.chiave}`}>
              <Group justify="space-between" wrap="wrap" gap="xs">
                <Text fz="sm">{a.testo}</Text>
                {a.azione && <Button component={Link} to={a.azione.link} size="sm" color={a.chiave === 'respinti' ? 'red' : 'orange'}>{a.azione.etichetta}</Button>}
              </Group>
            </Alert>
          ))}
        </Stack>
      )}
      {coda > 0 && (
        <Text fz="sm" c="dimmed">{coda === 1 ? '1 operazione' : `${coda} operazioni`} salvate su questo dispositivo in attesa di invio: partono da sole appena c'è la rete.</Text>
      )}

      {/* Fase 4d: durante la pre-apertura, a tutti (anche il magazziniere sceglie la destinazione «Pre-apertura») */}
      {q?.forfait?.fase === 'in_corso' && <SchedaForfait f={q.forfait} compatta />}

      {/* Fase 5b-3: domanda di fine stagione (economo) e avvisi di cambio degli allergeni dei piatti */}
      {economo && <DomandaChiusuraRicettari />}
      {(economo || revisore || ruolo === 'direzione') && <RiquadroAvvisiAllergeni />}
      {(economo || revisore) && (
        <Paper withBorder p="md" data-aiuto="principale.rivedere">
          <Stack gap="xs">
            <Group justify="space-between" wrap="wrap">
              <Title order={4}>{revisore ? 'Da rivedere: ingredienti dello chef' : 'Da rivedere: fatto da magazzinieri e chef'}</Title>
              {rivedere.voci.length > 0 && <Button size="sm" color="green" onClick={rivedere.segnaVisto}>✓ Segna tutto come visto</Button>}
            </Group>
            {rivedere.voci.length === 0 ? (
              <Text fz="sm" c="dimmed">Niente di nuovo dal {dataOra(rivedere.visto)}.</Text>
            ) : (
              rivedere.voci.slice(0, 30).map((v) => {
                const testo = (
                  <Text fz="sm" style={{ flex: '1 1 300px' }}>
                    <b>{v.cosa}</b>{v.descrizione ? ` · ${v.descrizione}` : ''}
                    {strutture.length > 1 && v.struttura_id ? ` · ${nomeStruttura(v.struttura_id)}` : ''}
                    <Text span c="dimmed"> — {v.autore}, {dataOra(v.quando)}</Text>
                  </Text>
                );
                // «✓ Visto» della singola voce (richiesta del 19/10/2026), accanto al collegamento
                const vista = (
                  <Button size="compact-sm" variant="light" color="green" onClick={() => rivedere.segnaVoce(v)}
                    aria-label={`Segna come visto: ${v.cosa}`} data-aiuto="principale.rivedere-voce" style={{ flexShrink: 0 }}>
                    ✓ Visto
                  </Button>
                );
                if (!v.link) return <Group key={v.chiave} p={6} justify="space-between" wrap="nowrap" gap="xs">{testo}{vista}</Group>;
                // tutta la riga porta al dato (evidenziato); se è di un'altra struttura prima si passa a quella
                return (
                  <Group key={v.chiave} wrap="nowrap" gap="xs" align="center">
                    <UnstyledButton component={Link} to={v.link} className="voce-rivedere" p={6} data-testid="voce-rivedere" style={{ flex: 1 }}
                      onClick={() => v.struttura_id && v.struttura_id !== struttura?.id && scegliStruttura(v.struttura_id)}>
                      <Group justify="space-between" wrap="wrap" gap="xs">
                        {testo}
                        <Text fz="sm" c="blue" fw={600}>Apri →</Text>
                      </Group>
                    </UnstyledButton>
                    {vista}
                  </Group>
                );
              })
            )}
            {rivedere.voci.length > 30 && <Text fz="sm" c="dimmed">e altre {rivedere.voci.length - 30}.</Text>}
          </Stack>
        </Paper>
      )}

      {q && (ruolo !== 'magazziniere') && (
        <Paper withBorder p="md" data-aiuto="principale.report">
          <Stack gap="xs">
            <Group justify="space-between" wrap="wrap">
              <Title order={4}>Costo pasto · {struttura.nome}</Title>
              <Button component={Link} to="/report" size="sm" variant="light">Apri il Report</Button>
            </Group>
            {q.stagione ? (
              <>
                <CostoRiga titolo="Ieri" c={q.ieri} senzaPresenze={q.presenzeMancanti.includes(ieri)} />
                <CostoRiga titolo={`Stagione fino a ieri (dal ${fData(q.stagione.apertura)})`} c={q.stagioneFinoAIeri} />
              </>
            ) : (
              <Text fz="sm" c="dimmed">Nessuna stagione impostata per quest'anno.</Text>
            )}
          </Stack>
        </Paper>
      )}

      <Area titolo="Uscite dal magazzino" tasti={uscite} aiuto="principale.area-uscite" />
      <Area titolo="Merce in entrata" tasti={entrata} aiuto="principale.area-entrata" />
      <Area titolo="Presenze" tasti={presenze} />
      <Area titolo="Controllo merce" tasti={controllo} />
      <Area titolo="Budget e report" tasti={consultazione} />
      <Area titolo={gestisceAnagrafica ? 'Anagrafica e gestione del gruppo' : 'Gestione della struttura'} tasti={gestione} />
      {scrive && q && pronto && (
        <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
          <Paper withBorder p="md" data-aiuto="principale.percorso-fatture">
            <Stack gap="xs">
              <Group justify="space-between" wrap="wrap">
                <Title order={4}>Percorso: caricare le fatture</Title>
                <Button component={Link} to="/fatture" size="sm" variant="light">Importa fatture</Button>
              </Group>
              {q.fatture.length === 0 ? (
                <Text fz="sm" c="green">✓ Nessuna fattura da caricare.</Text>
              ) : (
                <>
                  <Text fz="xs" c="dimmed">Passi: 1 importata → 2 articoli abbinati → 3 carico in magazzino</Text>
                  {q.fatture.slice(0, 5).map((f) => {
                    const abbinate = f.stato.daAbbinare === 0;
                    return (
                      <Group key={f.id} wrap="nowrap" gap="xs" data-testid="percorso-fattura"
                        style={{ borderTop: '1px solid var(--mantine-color-default-border)', paddingTop: 6 }}>
                        <Stack gap={2} style={{ flex: 1, minWidth: 0 }}>
                          <Text fz="sm" fw={600} truncate>{f.fornitore} · n. {f.numero} del {fData(f.data)}</Text>
                          <Text fz="xs" c={abbinate ? 'blue' : 'orange'}>
                            {abbinate ? '✓ 1 · ✓ 2 · prossimo passo: 3 carica in magazzino'
                              : `✓ 1 · prossimo passo: 2 abbina ${f.stato.daAbbinare} ${f.stato.daAbbinare === 1 ? 'riga' : 'righe'}`}
                          </Text>
                        </Stack>
                        <Button component={Link} to={`/fatture/${f.id}`} size="compact-sm">Continua</Button>
                      </Group>
                    );
                  })}
                </>
              )}
              {q.fatture.length > 5 && <Text fz="sm" c="dimmed">e altre {q.fatture.length - 5} nella pagina Fatture.</Text>}
            </Stack>
          </Paper>
          <Percorso titolo="Percorso: avvio della stagione" passi={passiAvvio} ruoloUtente={ruolo} aiuto="principale.percorso-avvio" />
        </SimpleGrid>
      )}

    </Stack>
  );
}
