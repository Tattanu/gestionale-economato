import { Alert, Badge, Button, Checkbox, Group, Paper, SegmentedControl, Stack, Text, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Big } from '../../lib/decimale';
import { fattureCitate, pianoNota, propostaTipoNota, type LottoNota, type RigaNota, type TipoNota, type TipoRigaNota } from '../../lib/fatture/note';
import { data as fData, euro } from '../../lib/formato';
import { db } from '../../lib/powersync/db';
import { useSessione } from '../../lib/sessione';
import { NotaReso, NotaResoAbbinata } from './NotaReso';

// Fase 3e — nota di credito (decisioni del 20/10/2026): tipo proposto e confermato; di prezzo = abbuono sui lotti
// delle fatture collegate (citate o scelte), in proporzione; merce resa = si abbina al DDT di reso (3f, NotaReso.tsx).

export interface NotaPerAbbuono {
  id: string;
  struttura_id: string;
  fornitore_id: string;
  numero: string;
  data: string;
  imponibile: string;
  causale: string | null;
  fatture_collegate: string;
  stato: string;
  tipo_nota: string | null;
  fornitore: string;
  /** DDT citati dal file (JSON): per la merce resa, il DDT di reso (Fase 3f) */
  ddt?: string | null;
}

interface FatturaFornitore {
  id: string;
  numero: string;
  data: string;
  stato: string;
  imponibile: string;
}
interface LottoDb {
  id: string;
  fattura_id: string;
  articolo_id: string;
  codice: string;
  descrizione: string;
  importo: string;
  abbuonati: string | null;
}

export function NotaCredito({ nota }: { nota: NotaPerAbbuono }) {
  const { utenteId, lavoraFatture } = useSessione();
  const { data: righe } = useQuery<{ id: string; numero_linea: number; codice: string | null; descrizione: string; prezzo_totale: string }>(
    'SELECT id, numero_linea, codice, descrizione, prezzo_totale FROM righe_fattura WHERE fattura_id = ? ORDER BY numero_linea',
    [nota.id],
  );
  const { data: fatture } = useQuery<FatturaFornitore>(
    `SELECT id, numero, data, stato, imponibile FROM fatture
      WHERE struttura_id = ? AND fornitore_id = ? AND tipo_documento <> 'TD04' AND stato <> 'annullata' ORDER BY data DESC`,
    [nota.struttura_id, nota.fornitore_id],
  );
  // lotti delle fatture caricate del fornitore, con il valore al netto degli abbuoni già fatti
  const { data: lottiDb } = useQuery<LottoDb>(
    `SELECT rd.id, d.fattura_id, rd.articolo_id, a.codice, a.descrizione, rd.importo,
            (SELECT sum(ab.importo) FROM abbuoni ab WHERE ab.riga_documento_id = rd.id AND ab.annullato = 0) AS abbuonati
       FROM righe_documento rd JOIN documenti d ON d.id = rd.documento_id JOIN fatture f ON f.id = d.fattura_id
       JOIN articoli a ON a.id = rd.articolo_id
      WHERE f.fornitore_id = ? AND d.struttura_id = ? AND d.tipo IN ('carico_fattura', 'carico_ddt')
        AND d.annullato = 0 AND rd.annullata = 0 AND rd.importo IS NOT NULL`,
    [nota.fornitore_id, nota.struttura_id],
  );
  const { data: codici } = useQuery<{ fattura_id: string; codice: string; articolo_id: string }>(
    `SELECT rf.fattura_id, rf.codice, rf.articolo_id FROM righe_fattura rf JOIN fatture f ON f.id = rf.fattura_id
      WHERE f.fornitore_id = ? AND f.struttura_id = ? AND rf.codice IS NOT NULL AND rf.articolo_id IS NOT NULL`,
    [nota.fornitore_id, nota.struttura_id],
  );
  const { data: applicati } = useQuery<{ fattura_id: string; numero: string; data: string; totale: string }>(
    `SELECT ab.fattura_id, f.numero, f.data, sum(ab.importo) AS totale FROM abbuoni ab JOIN fatture f ON f.id = ab.fattura_id
      WHERE ab.nota_id = ? AND ab.annullato = 0 GROUP BY ab.fattura_id, f.numero, f.data ORDER BY f.data`,
    [nota.id],
  );

  const proposta = propostaTipoNota(nota.causale, righe);
  const [tipo, setTipo] = useState<TipoNota | null>(null);
  const tipoScelto = tipo ?? (nota.tipo_nota as TipoNota | null) ?? proposta;
  const citate = useMemo(() => {
    let elenco: { numero: string; data: string | null }[] = [];
    try {
      elenco = JSON.parse(nota.fatture_collegate || '[]');
    } catch {
      /* elenco non leggibile: si scelgono a mano */
    }
    return fattureCitate(elenco, fatture);
  }, [nota.fatture_collegate, fatture]);
  const [scelte, setScelte] = useState<Record<string, boolean>>({});
  const [tipiRiga, setTipiRiga] = useState<Record<string, TipoRigaNota>>({});
  const [attesa, setAttesa] = useState(false);

  const scelta = (f: FatturaFornitore) => scelte[f.id] ?? citate.some((c) => c.id === f.id);
  const collegate = fatture.filter(scelta);
  const nonCaricate = collegate.filter((f) => f.stato !== 'caricata');
  const idCollegate = new Set(collegate.filter((f) => f.stato === 'caricata').map((f) => f.id));
  const lotti: LottoNota[] = lottiDb
    .filter((l) => idCollegate.has(l.fattura_id))
    .map((l) => ({ id: l.id, fatturaId: l.fattura_id, articoloId: l.articolo_id, valore: new Big(l.importo).minus(l.abbuonati ?? 0) }));
  const articoliPerCodice = new Map<string, Set<string>>();
  for (const c of codici.filter((x) => idCollegate.has(x.fattura_id))) {
    const k = c.codice.trim().toUpperCase();
    articoliPerCodice.set(k, new Set([...(articoliPerCodice.get(k) ?? []), c.articolo_id]));
  }
  const righeNota: RigaNota[] = righe.map((r) => ({
    id: r.id, numero_linea: r.numero_linea, codice: r.codice, descrizione: r.descrizione,
    importo: new Big(r.prezzo_totale).abs(), tipo: tipiRiga[r.id] ?? 'abbuono',
  }));
  const piano = pianoNota(righeNota, lotti, articoliPerCodice, nota.imponibile);
  const perLotto = new Map<string, Big>();
  for (const q of piano.quote) perLotto.set(q.rigaDocumentoId, (perLotto.get(q.rigaDocumentoId) ?? new Big(0)).plus(q.importo));

  const mancano = [
    ...(collegate.length === 0 ? ['Scegli la fattura (o le fatture) su cui va l\'abbuono.'] : []),
    ...nonCaricate.map((f) => `Carica prima in magazzino la fattura n. ${f.numero} del ${fData(f.data)}: la nota si applica dopo.`),
    ...(nonCaricate.length === 0 && collegate.length ? piano.errori : []),
    ...(piano.errori.length === 0 && collegate.length && !piano.differenza.eq(0)
      ? [`Abbuoni più costo a parte non tornano con l'imponibile della nota (differenza ${euro(piano.differenza)}).`] : []),
  ];

  const aggiornaNota = async (tx: Parameters<Parameters<typeof db.writeTransaction>[0]>[0], dati: Record<string, string | number | null>) => {
    const c = Object.keys(dati);
    await tx.execute(
      `UPDATE fatture SET ${c.map((k) => `${k} = ?`).join(', ')}, modificato_il = ?, modificato_da = ? WHERE id = ?`,
      [...c.map((k) => dati[k]), new Date().toISOString(), utenteId, nota.id],
    );
  };

  const applica = async () => {
    setAttesa(true);
    try {
      await db.writeTransaction(async (tx) => {
        const s = await tx.getOptional<{ stato: string }>('SELECT stato FROM fatture WHERE id = ?', [nota.id]);
        if (s?.stato !== 'da_caricare') throw new Error('La nota di credito non è più da applicare.');
        const adesso = new Date().toISOString();
        for (const q of piano.quote) {
          await tx.execute(
            `INSERT INTO abbuoni (id, struttura_id, nota_id, fattura_id, riga_documento_id, riga_nota_id, importo, annullato,
                                  creato_il, creato_da, modificato_il, modificato_da) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
            [crypto.randomUUID(), nota.struttura_id, nota.id, q.fatturaId, q.rigaDocumentoId, q.rigaNotaId, q.importo, adesso, utenteId, adesso, utenteId],
          );
        }
        for (const r of righeNota) {
          await tx.execute('UPDATE righe_fattura SET tipo_riga = ?, modificato_il = ?, modificato_da = ? WHERE id = ?',
            [r.tipo === 'abbuono' ? 'merce' : 'non_magazzino', adesso, utenteId, r.id]);
        }
        await aggiornaNota(tx, { tipo_nota: 'prezzo', stato: 'caricata' });
      });
      notifications.show({ color: 'green', message: `Nota di credito applicata: abbuono di ${euro(piano.abbuoni)} sul costo della merce; lo speso si ricalcola.` });
    } catch (e) {
      notifications.show({ color: 'red', title: 'Nota non applicata', message: (e as Error).message });
    } finally {
      setAttesa(false);
    }
  };

  // già abbinata al reso (Fase 3f)
  if (nota.stato === 'caricata' && nota.tipo_nota === 'merce_resa') return <NotaResoAbbinata notaId={nota.id} />;
  // già applicata: cosa ha fatto
  if (nota.stato === 'caricata') {
    return (
      <Paper withBorder p="md" data-testid="nota-applicata">
        <Title order={4}>Nota di credito applicata</Title>
        <Text size="sm" c="dimmed" mb="xs">Abbuono sul costo della merce delle fatture qui sotto; lo speso dei giorni passati è ricalcolato.</Text>
        {applicati.map((a) => (
          <Text key={a.fattura_id} size="sm">
            <Link to={`/fatture/${a.fattura_id}`}>Fattura n. {a.numero} del {fData(a.data)}</Link>: abbuono {euro(a.totale)}
          </Text>
        ))}
      </Paper>
    );
  }

  return (
    <Paper withBorder p="md" data-testid="nota-credito">
      <Stack>
        <Group justify="space-between" wrap="wrap">
          <Title order={3}>Nota di credito</Title>
          <SegmentedControl
            value={tipoScelto}
            onChange={(v) => setTipo(v as TipoNota)}
            data={[{ value: 'prezzo', label: 'Di prezzo (abbuono)' }, { value: 'merce_resa', label: 'Merce resa' }]}
            disabled={!lavoraFatture}
            aria-label="Tipo della nota di credito"
            data-aiuto="nota.tipo"
          />
        </Group>
        <Text size="sm" c="dimmed">
          Proposta dal programma: <b>{proposta === 'prezzo' ? 'di prezzo' : 'merce resa'}</b>{nota.causale ? ` (causale: «${nota.causale}»)` : ''}. Conferma o cambia.
        </Text>

        {tipoScelto === 'merce_resa' ? (
          <NotaReso nota={nota} ddt={nota.ddt ?? '[]'} />
        ) : (
          <>
            <Paper withBorder p="sm" data-aiuto="nota.fatture">
              <Text fw={600} size="sm">Fatture su cui va l'abbuono</Text>
              <Text size="xs" c="dimmed" mb="xs">
                Quelle citate dalla nota sono già spuntate. Se non ne cita (es. premio di fine anno) scegli tu le fatture di {nota.fornitore}:
                l'abbuono si divide in proporzione sulla loro merce.
              </Text>
              <Stack gap={4}>
                {fatture.slice(0, 40).map((f) => (
                  <Checkbox
                    key={f.id}
                    checked={scelta(f)}
                    onChange={(e) => setScelte({ ...scelte, [f.id]: e.currentTarget.checked })}
                    disabled={!lavoraFatture}
                    aria-label={`Abbuono sulla fattura ${f.numero}`}
                    label={`n. ${f.numero} del ${fData(f.data)} · ${euro(f.imponibile)}${citate.some((c) => c.id === f.id) ? ' · citata nella nota' : ''}${f.stato === 'caricata' ? '' : ' · ancora da caricare'}`}
                  />
                ))}
                {fatture.length === 0 && <Text size="sm" c="dimmed">Nessuna fattura di questo fornitore in questa struttura.</Text>}
              </Stack>
            </Paper>

            <Stack gap={6}>
              {righeNota.map((r) => {
                const quote = piano.quote.filter((q) => q.rigaNotaId === r.id);
                return (
                  <Paper key={r.id} withBorder p="xs" data-testid={`riga-nota-${r.numero_linea}`}>
                    <Group justify="space-between" wrap="wrap" align="flex-start">
                      <Stack gap={2} style={{ flex: '1 1 320px' }}>
                        <Text size="sm"><b>{r.numero_linea}.</b> {r.codice ? `${r.codice} · ` : ''}{r.descrizione} · <b>{euro(r.importo)}</b></Text>
                        {r.tipo === 'abbuono' && quote.length > 0 && (
                          <Text size="xs" c="blue.8">
                            {piano.destinazione.get(r.id) === 'articolo' ? 'Sui lotti di questo articolo: ' : 'Diviso su tutta la merce delle fatture scelte: '}
                            {quote.slice(0, 6).map((q) => {
                              const l = lottiDb.find((x) => x.id === q.rigaDocumentoId);
                              return `${l?.codice} −${euro(q.importo)}`;
                            }).join(' · ')}
                            {quote.length > 6 ? ` e altri ${quote.length - 6}` : ''}
                          </Text>
                        )}
                        {r.tipo === 'costo_a_parte' && <Text size="xs" c="dimmed">Minor costo a parte della fattura (es. storno del trasporto): non tocca il costo della merce.</Text>}
                      </Stack>
                      <SegmentedControl
                        size="xs"
                        value={r.tipo}
                        onChange={(v) => setTipiRiga({ ...tipiRiga, [r.id]: v as TipoRigaNota })}
                        data={[{ value: 'abbuono', label: 'Abbuono merce' }, { value: 'costo_a_parte', label: 'Costo a parte' }]}
                        disabled={!lavoraFatture}
                        aria-label={`Tipo della riga ${r.numero_linea} della nota`}
                      />
                    </Group>
                  </Paper>
                );
              })}
            </Stack>

            {perLotto.size > 0 && (
              <Text size="sm" data-testid="effetto-nota">
                Effetto: {[...perLotto.entries()].slice(0, 8).map(([id, v]) => {
                  const l = lottiDb.find((x) => x.id === id)!;
                  const prima = new Big(l.importo).minus(l.abbuonati ?? 0);
                  return `${l.codice} da ${euro(prima)} a ${euro(prima.minus(v))}`;
                }).join(' · ')}{perLotto.size > 8 ? ` e altri ${perLotto.size - 8} lotti` : ''}. Le uscite già fatte da questi lotti si ricalcolano.
              </Text>
            )}
            <Group justify="space-between" wrap="wrap" align="flex-end">
              <Stack gap={2} data-testid="quadratura-nota">
                <Text size="sm">Abbuono sulla merce: <b>{euro(piano.abbuoni)}</b> · costo a parte: <b>{euro(piano.costoAParte)}</b></Text>
                <Text size="sm">
                  Imponibile della nota: <b>{euro(new Big(nota.imponibile).abs())}</b>{' '}
                  {piano.differenza.eq(0) ? <Badge color="green" variant="light">torna al centesimo</Badge> : <Badge color="red" variant="light">differenza {euro(piano.differenza)}</Badge>}
                </Text>
              </Stack>
              {lavoraFatture && (
                <Button size="lg" color="green" onClick={applica} loading={attesa} disabled={mancano.length > 0} data-aiuto="nota.applica">
                  Applica la nota di credito
                </Button>
              )}
            </Group>
            {mancano.length > 0 && (
              <Alert color="orange" title="Per attivare «Applica la nota di credito»" data-testid="cosa-manca-nota">
                <Stack gap={4}>{mancano.map((m) => <Text key={m} size="sm">• {m}</Text>)}</Stack>
              </Alert>
            )}
          </>
        )}
      </Stack>
    </Paper>
  );
}
