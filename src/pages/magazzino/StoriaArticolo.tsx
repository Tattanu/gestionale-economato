import { SchedaArticolo, type ArticoloScheda } from '../../components/SchedaArticolo';
import { Alert, Badge, Button, Group, Paper, Select, SimpleGrid, Stack, Switch, Text, TextInput, Title } from '@mantine/core';
import { useQuery } from '@powersync/react';
import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { TabellaDati, type Colonna } from '../../components/TabellaDati';
import { costruisciStoria, riepiloga, type Movimento, type RigaStoriaDb, type Riepilogo } from '../../lib/calcoli/storiaArticolo';
import { Big, daDatabase } from '../../lib/decimale';
import { DESTINAZIONI, TIPI_DOCUMENTO, type TipoDocumento } from '../../lib/dominio';
import { data as fData, euro, numero, quantita } from '../../lib/formato';
import { useSessione } from '../../lib/sessione';

interface Articolo {
  id: string;
  codice: string;
  descrizione: string;
  um_uscita: string;
  categoria: string | null;
}

const SQL_STORIA = `
  SELECT rd.id AS riga_id, d.id AS documento_id, d.tipo, d.numero, d.anno, d.data, d.annullato AS documento_annullato,
         rd.annullata AS riga_annullata, r.nome AS reparto, d.ricevuto_da, rd.destinazione, rd.quantita, rd.unita,
         rd.quantita_uscita, rd.importo, v.importo AS valore_server, v.quantita_uscita AS q_rettifica, v.provvisorio, rd.lotto, rd.scadenza, rd.creato_il
  FROM righe_documento rd
  JOIN documenti d ON d.id = rd.documento_id
  LEFT JOIN reparti r ON r.id = d.reparto_id
  LEFT JOIN valorizzazioni v ON v.id = rd.id
  WHERE rd.articolo_id = ? AND d.struttura_id = ? AND d.tipo <> 'inventario_reparto'`;

const numeroDoc = (m: Movimento) => (m.numero ? `${m.anno}/${String(m.numero).padStart(4, '0')}` : 'provvisorio');

export function StoriaArticolo() {
  const { id = '' } = useParams();
  const [parametri, setParametri] = useSearchParams();
  const navigate = useNavigate();
  const { struttura } = useSessione();
  const dal = parametri.get('dal') ?? '';
  const al = parametri.get('al') ?? '';
  const [ancheAnnullati, setAncheAnnullati] = useState(false);
  // 19/10/2026: dalla storia si apre anche la scheda con i dati dell'articolo
  const [scheda, setScheda] = useState(false);
  const { data: schede } = useQuery<ArticoloScheda>('SELECT * FROM articoli WHERE id = ?', [id]);
  const schedaArt = schede[0] ?? null;
  const imposta = (k: string, v: string) => {
    const p = new URLSearchParams(parametri);
    if (v) p.set(k, v);
    else p.delete(k);
    setParametri(p, { replace: true });
  };

  const { data: articoli } = useQuery<Articolo>(
    `SELECT a.id, a.codice, a.descrizione, a.um_uscita, c.nome AS categoria
     FROM articoli a LEFT JOIN categorie c ON c.id = a.categoria_id ORDER BY a.descrizione`,
  );
  const articolo = articoli.find((a) => a.id === id) ?? null;
  const { data: righe } = useQuery<RigaStoriaDb>(SQL_STORIA, [id, struttura?.id ?? '']);
  const { data: giac } = useQuery<{ quantita: string; valore: string }>(
    'SELECT quantita, valore FROM giacenze WHERE articolo_id = ? AND struttura_id = ?',
    [id, struttura?.id ?? ''],
  );
  const { data: tipiBudget } = useQuery<{ codice: string; nome: string }>('SELECT codice, nome FROM tipi_budget');

  const storia = useMemo(() => costruisciStoria(righe), [righe]);
  const nelPeriodo = storia.filter((m) => (!dal || m.data >= dal) && (!al || m.data <= al));
  const visibili = nelPeriodo.filter((m) => ancheAnnullati || !m.annullato);
  const validi = nelPeriodo.filter((m) => !m.annullato);
  const entrate = validi.filter((m) => m.entrata);
  const uscite = validi.filter((m) => !m.entrata);
  const somma = (xs: Movimento[], f: (m: Movimento) => Big | null) => xs.reduce((t, m) => t.plus(f(m) ?? 0), new Big(0));

  if (!struttura) return <Text>Nessuna struttura disponibile.</Text>;
  const um = articolo?.um_uscita ?? '';
  const q = (v: Big | string | null) => (v === null ? '' : `${quantita(v)} ${um}`);
  const nomeDest = (d: string | null) =>
    d === null ? 'non attribuito' : (tipiBudget.find((t) => t.codice === d)?.nome ?? DESTINAZIONI.find((x) => x.valore === d)?.etichetta ?? d);
  const provenienza = (m: Movimento) =>
    m.entrata ? TIPI_DOCUMENTO[m.tipo as TipoDocumento]?.breve ?? m.tipo : m.tipo === 'scarico_consumo' ? 'Scarico diretto (mat. consumo)' : (m.reparto ?? '—');

  const giacenzaServer = daDatabase(giac[0]?.quantita ?? null) ?? new Big(0);
  const ultimoSaldo = [...storia].reverse().find((m) => m.saldo !== null)?.saldo ?? new Big(0);
  const perReparto = riepiloga(uscite, (m) => provenienza(m));
  const perDestinazione = riepiloga(uscite.filter((m) => m.tipo === 'spostamento'), (m) => nomeDest(m.destinazione));
  const totaleUscito = somma(uscite, (m) => m.q);
  const periodo = dal || al ? `${dal ? `dal ${fData(dal)}` : 'dall\'inizio'} ${al ? `al ${fData(al)}` : 'a oggi'}` : 'tutto lo storico';
  const contesto = [
    `Struttura: ${struttura.nome}`,
    articolo ? `Articolo: ${articolo.codice} · ${articolo.descrizione} (unità ${um})` : '',
    `Periodo: ${periodo}`,
  ].filter(Boolean);

  const colonneMov: Colonna<Movimento>[] = [
    { chiave: 'data', titolo: 'Data', tipo: 'data', valore: (m) => m.data, spareggio: (m) => m.creato_il },
    { chiave: 'creato', titolo: 'Creato il', tipo: 'dataOra', valore: (m) => m.creato_il, nowrap: true, nascosta: true,
      aiuto: 'Giorno e ora in cui la riga è stata inserita. Nascosta di partenza: si mostra con «Colonne».' },
    {
      chiave: 'movimento', titolo: 'Movimento', filtro: 'elenco',
      valore: (m) => (m.annullato ? 'annullato' : m.entrata ? 'entrata' : 'uscita'),
      mostra: (m) =>
        m.annullato ? <Badge color="gray">annullato</Badge>
        : m.entrata ? <Badge color="green" variant="light">↓ entrata</Badge>
        : <Badge color="blue" variant="light">↑ uscita</Badge>,
    },
    { chiave: 'entrata', titolo: `Entrata ${um}`, tipo: 'quantita', valore: (m) => (m.entrata ? m.q : null) },
    { chiave: 'uscita', titolo: `Uscita ${um}`, tipo: 'quantita', valore: (m) => (m.entrata ? null : m.q) },
    {
      chiave: 'saldo', titolo: `Giacenza dopo ${um}`, tipo: 'quantita', valore: (m) => m.saldo,
      aiuto: 'Quanto restava in magazzino subito dopo questo movimento, contando tutti i movimenti precedenti (anche prima del periodo scelto). In rosso se negativa.',
      mostra: (m) => (m.saldo === null ? '—' : <Text span fz="sm" fw={600} c={m.saldo.lt(0) ? 'var(--mantine-color-red-text)' : undefined}>{quantita(m.saldo)}</Text>),
    },
    { chiave: 'dove', titolo: 'Da / verso', valore: provenienza, filtro: 'elenco', aiuto: 'Entrate: da dove arriva la merce (giacenza iniziale, carico manuale; dalla Fase 3 il fornitore). Uscite: il reparto che l\'ha ricevuta.' },
    { chiave: 'destinazione', titolo: 'Destinazione', valore: (m) => (m.tipo === 'spostamento' ? nomeDest(m.destinazione) : ''), filtro: 'elenco' },
    { chiave: 'ricevuto', titolo: 'Ricevuto da', valore: (m) => m.ricevuto_da },
    {
      chiave: 'documento', titolo: 'Documento', valore: (m) => `${TIPI_DOCUMENTO[m.tipo as TipoDocumento]?.breve ?? m.tipo} ${numeroDoc(m)}`,
      mostra: (m) => (
        <>
          {TIPI_DOCUMENTO[m.tipo as TipoDocumento]?.breve ?? m.tipo}{' '}
          {m.numero ? <b>{numeroDoc(m)}</b> : <Badge variant="outline" size="sm">provvisorio</Badge>}
        </>
      ),
    },
    {
      chiave: 'valore', titolo: 'Valore', tipo: 'euro', valore: (m) => m.valore,
      mostra: (m) => <>{m.valore ? euro(m.valore) : '—'} {!m.entrata && (m.provvisorio || !m.valore) && !m.annullato && <Text span size="xs" c="dimmed">(provv.)</Text>}</>,
    },
    { chiave: 'unitario', titolo: `€ per ${um}`, aiuto: 'Valore del movimento diviso quantità: costo unitario di quel carico o di quell\'uscita.', tipo: 'numero', decimali: 4, valore: (m) => (m.valore && m.q.gt(0) ? m.valore.div(m.q) : null) },
    { chiave: 'lotto', titolo: 'Lotto', valore: (m) => m.lotto },
    { chiave: 'scadenza', titolo: 'Scadenza', tipo: 'data', valore: (m) => m.scadenza },
  ];

  const colonneRiep = (titolo: string): Colonna<Riepilogo>[] => [
    { chiave: 'chiave', titolo, valore: (r) => r.chiave },
    { chiave: 'volte', titolo: 'Volte', tipo: 'numero', valore: (r) => r.volte },
    { chiave: 'quantita', titolo: `Quantità ${um}`, tipo: 'quantita', valore: (r) => r.quantita },
    { chiave: 'quota', titolo: '% della quantità', tipo: 'percentuale', valore: (r) => (totaleUscito.gt(0) ? r.quantita.div(totaleUscito).times(100) : null) },
    { chiave: 'valore', titolo: 'Valore', tipo: 'euro', valore: (r) => r.valore },
  ];

  // racconto a parole del periodo
  const frase = articolo && validi.length > 0 && (
    <Text>
      Nel periodo ({periodo}) sono <b>entrati {q(somma(entrate, (m) => m.q))}</b> con {entrate.length}{' '}
      {entrate.length === 1 ? 'carico' : 'carichi'}
      {entrate.length > 0 && <> (primo il {fData(entrate[0].data)})</>} e sono <b>usciti {q(totaleUscito)}</b> in {uscite.length}{' '}
      {uscite.length === 1 ? 'movimento' : 'movimenti'}
      {perReparto.length > 0 && (
        <>
          {' '}verso{' '}
          {[...perReparto]
            .sort((a, b) => b.quantita.cmp(a.quantita))
            .map((r) => `${r.chiave} (${quantita(r.quantita)} ${um}, ${r.volte} ${r.volte === 1 ? 'volta' : 'volte'})`)
            .join(', ')}
        </>
      )}
      .{uscite.length > 0 && <> Ultima uscita il {fData(uscite[uscite.length - 1].data)}.</>}
    </Text>
  );

  return (
    <Stack>
      <Title order={2}>Storia dell'articolo · {struttura.nome}</Title>
      <Group wrap="wrap" align="end">
        <Select
          label="Articolo"
          data-aiuto="storia.articolo"
          placeholder="Cerca per codice o descrizione"
          data={articoli.map((a) => ({ value: a.id, label: `${a.codice} · ${a.descrizione}` }))}
          value={id || null}
          onChange={(v) => v && navigate(`/storia/${v}?${parametri.toString()}`, { replace: true })}
          searchable
          limit={50}
          nothingFoundMessage="Nessun articolo"
          size="md"
          style={{ flex: '1 1 340px' }}
        />
        <TextInput data-aiuto="storia.periodo" label="Dal" type="date" value={dal} onChange={(e) => imposta('dal', e.currentTarget.value)} size="md" />
        <TextInput data-aiuto="storia.periodo" label="Al" type="date" value={al} onChange={(e) => imposta('al', e.currentTarget.value)} size="md" />
        {(dal || al) && <Button variant="subtle" onClick={() => setParametri({}, { replace: true })}>Tutto lo storico</Button>}
        {schedaArt && (
          <Button size="md" variant="light" onClick={() => setScheda(true)} data-aiuto="articolo.scheda">🗂 Scheda articolo</Button>
        )}
      </Group>
      {scheda && schedaArt && <SchedaArticolo articolo={schedaArt} onChiudi={() => setScheda(false)} />}

      {!articolo ? (
        <Text c="dimmed">Scegli un articolo per vedere quando è arrivato e dove è andato.</Text>
      ) : (
        <>
          <Text c="dimmed">
            {articolo.codice} · {articolo.descrizione}
            {articolo.categoria && ` · ${articolo.categoria}`} · quantità in {um}
          </Text>
          <SimpleGrid cols={{ base: 2, md: 4 }}>
            <Paper withBorder p="sm" data-aiuto="storia.giacenza">
              <Text size="sm" c="dimmed">Giacenza oggi</Text>
              <Text size="xl" fw={700} c={giacenzaServer.lt(0) ? 'var(--mantine-color-red-text)' : undefined}>{q(giacenzaServer)}</Text>
              <Text size="sm">{euro(giac[0]?.valore ?? '0')}</Text>
            </Paper>
            <Paper withBorder p="sm" data-aiuto="storia.entrato">
              <Text size="sm" c="dimmed">↓ Entrato nel periodo</Text>
              <Text size="xl" fw={700}>{q(somma(entrate, (m) => m.q))}</Text>
              <Text size="sm">{euro(somma(entrate, (m) => m.valore))} · {entrate.length} carichi</Text>
            </Paper>
            <Paper withBorder p="sm" data-aiuto="storia.uscito">
              <Text size="sm" c="dimmed">↑ Uscito nel periodo</Text>
              <Text size="xl" fw={700}>{q(totaleUscito)}</Text>
              <Text size="sm">{euro(somma(uscite, (m) => m.valore))} · {uscite.length} movimenti</Text>
            </Paper>
            <Paper withBorder p="sm" data-aiuto="storia.costo-medio">
              <Text size="sm" c="dimmed">Costo medio in uscita</Text>
              <Text size="xl" fw={700}>
                {totaleUscito.gt(0) ? `${numero(somma(uscite, (m) => m.valore).div(totaleUscito), 4)} €` : '—'}
              </Text>
              <Text size="sm">per {um}</Text>
            </Paper>
          </SimpleGrid>
          {frase}
          {validi.length === 0 && <Text c="dimmed">Nessun movimento nel periodo.</Text>}
          {!ultimoSaldo.eq(giacenzaServer) && (
            <Alert color="yellow">
              La giacenza ricostruita dai movimenti ({q(ultimoSaldo)}) è diversa da quella calcolata dal server ({q(giacenzaServer)}):
              probabilmente ci sono documenti non ancora sincronizzati.
            </Alert>
          )}

          <Group justify="space-between" mt="sm">
            <Title order={3}>Movimenti</Title>
            <Switch data-aiuto="storia.annullati" label="Mostra anche gli annullati" checked={ancheAnnullati} onChange={(e) => setAncheAnnullati(e.currentTarget.checked)} />
          </Group>
          <TabellaDati
            id="Storia articolo"
            titolo={`Storia ${articolo.codice} · ${articolo.descrizione}`}
            colonne={colonneMov}
            righe={visibili}
            chiave={(m) => m.riga_id}
            contesto={contesto}
            onRiga={(m) => navigate(`/magazzino/${m.documento_id}`)}
            minWidth={1200}
            vuoto="Nessun movimento."
          />
          <Text size="xs" c="dimmed">
            Tocca una riga per aprire il documento. «Giacenza dopo» conta tutti i movimenti dall'inizio, anche prima del periodo scelto.
          </Text>

          <SimpleGrid cols={{ base: 1, lg: 2 }}>
            <TabellaDati
              titolo="Dove è andato (per reparto)"
              aiutoBreve={false}
              titoloVisibile
              colonne={colonneRiep('Reparto')}
              righe={perReparto}
              chiave={(r) => r.chiave}
              contesto={contesto}
              ordine={{ chiave: 'quantita', verso: 'desc' }}
              minWidth={520}
              vuoto="Nessuna uscita."
            />
            <TabellaDati
              titolo="Per destinazione (budget)"
            aiutoBreve={false}
              titoloVisibile
              colonne={colonneRiep('Destinazione')}
              righe={perDestinazione}
              chiave={(r) => r.chiave}
              contesto={contesto}
              ordine={{ chiave: 'quantita', verso: 'desc' }}
              minWidth={520}
              vuoto="Nessuno spostamento."
            />
          </SimpleGrid>
        </>
      )}
    </Stack>
  );
}
