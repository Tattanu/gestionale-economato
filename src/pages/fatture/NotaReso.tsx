import { Alert, Badge, Button, Group, Paper, Radio, Stack, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Big, daDatabase } from '../../lib/decimale';
import { numeriCitatiDallaNota, pianoReso, resiCitati } from '../../lib/fatture/note';
import { data as fData, euro } from '../../lib/formato';
import { db } from '../../lib/powersync/db';
import { useSessione } from '../../lib/sessione';
import type { NotaPerAbbuono } from './NotaCredito';

// Fase 3f — nota di credito per merce resa (decisioni del 27/10/2026): si abbina al DDT di reso dello stesso
// fornitore, in automatico se lo cita, altrimenti scelto dall'operatore; il valore della nota prende il posto di
// quello scritto nel reso e la differenza con il costo della merce va sulle perdite (la calcola il server).

interface Reso {
  id: string;
  numero: number | null;
  anno: number | null;
  data: string;
}
interface RigaResoDb {
  id: string;
  documento_id: string;
  codice: string;
  descrizione: string;
  importo: string | null;
  costo: string | null;
}

const numeroReso = (r: Reso) => (r.numero ? `${r.anno}/${String(r.numero).padStart(4, '0')}` : 'numero provvisorio');

export function NotaReso({ nota, ddt }: { nota: NotaPerAbbuono; ddt: string }) {
  const { utenteId, lavoraFatture } = useSessione();
  const { data: resi } = useQuery<Reso>(
    `SELECT id, numero, anno, data FROM documenti
      WHERE tipo = 'reso_fornitore' AND struttura_id = ? AND fornitore_id = ? AND nota_id IS NULL AND annullato = 0 ORDER BY data DESC`,
    [nota.struttura_id, nota.fornitore_id],
  );
  const { data: righe } = useQuery<RigaResoDb>(
    `SELECT rd.id, rd.documento_id, a.codice, a.descrizione, rd.importo, v.importo AS costo
       FROM righe_documento rd JOIN documenti d ON d.id = rd.documento_id JOIN articoli a ON a.id = rd.articolo_id
       LEFT JOIN valorizzazioni v ON v.id = rd.id
      WHERE d.tipo = 'reso_fornitore' AND d.struttura_id = ? AND d.fornitore_id = ? AND d.nota_id IS NULL AND d.annullato = 0
        AND rd.annullata = 0 ORDER BY rd.creato_il`,
    [nota.struttura_id, nota.fornitore_id],
  );
  const citati = (() => {
    try {
      return resiCitati(numeriCitatiDallaNota(JSON.parse(ddt || '[]'), nota.causale), resi);
    } catch {
      return resiCitati(numeriCitatiDallaNota([], nota.causale), resi);
    }
  })();
  const [scelto, setScelto] = useState<string | null>(null);
  const resoId = scelto ?? (citati.length === 1 ? citati[0].id : null);
  const [attesa, setAttesa] = useState(false);

  const sue = righe.filter((r) => r.documento_id === resoId);
  const piano = pianoReso(
    sue.map((r) => ({ id: r.id, valore: daDatabase(r.importo) ?? daDatabase(r.costo) ?? new Big(0) })),
    nota.imponibile,
  );
  const costo = sue.reduce((t, r) => t.plus(daDatabase(r.costo) ?? 0), new Big(0));
  const perdita = costo.minus(piano.nota);
  const mancano = [
    ...(resi.length === 0 ? [`Non c'è nessun DDT di reso aperto di ${nota.fornitore}: prima registra il reso dal Magazzino («＋ DDT di reso»).`] : []),
    ...(resi.length > 0 && !resoId ? ['Scegli il DDT di reso a cui si riferisce la nota.'] : []),
  ];

  const abbina = async () => {
    if (!resoId) return;
    setAttesa(true);
    try {
      await db.writeTransaction(async (tx) => {
        const adesso = new Date().toISOString();
        const d = await tx.getOptional<{ nota_id: string | null }>('SELECT nota_id FROM documenti WHERE id = ?', [resoId]);
        if (d?.nota_id) throw new Error('Questo reso ha già la sua nota di credito.');
        await tx.execute('UPDATE documenti SET nota_id = ?, modificato_il = ?, modificato_da = ? WHERE id = ?', [nota.id, adesso, utenteId, resoId]);
        for (const q of piano.quote) {
          await tx.execute('UPDATE righe_documento SET valore_nota = ?, modificato_il = ?, modificato_da = ? WHERE id = ?', [q.valore, adesso, utenteId, q.id]);
        }
        await tx.execute(
          "UPDATE fatture SET tipo_nota = 'merce_resa', stato = 'caricata', modificato_il = ?, modificato_da = ? WHERE id = ?",
          [adesso, utenteId, nota.id],
        );
      });
      notifications.show({ color: 'green', message: `Nota abbinata al reso: valore riconosciuto ${euro(piano.nota)}.` });
    } catch (e) {
      notifications.show({ color: 'red', title: 'Nota non abbinata', message: (e as Error).message });
    } finally {
      setAttesa(false);
    }
  };

  return (
    <Stack data-testid="nota-merce-resa">
      <Text size="sm" c="dimmed">
        La nota accredita merce restituita: si abbina al DDT di reso, il suo valore prende il posto di quello scritto nel reso e
        la differenza con il costo della merce va sulle perdite. Il magazzino non cambia (la merce è già uscita con il reso).
      </Text>
      <Paper withBorder p="sm" data-aiuto="nota.reso">
        <Text fw={600} size="sm" mb={4}>DDT di reso di {nota.fornitore} ancora senza nota</Text>
        <Radio.Group value={resoId} onChange={setScelto}>
          <Stack gap={4}>
            {resi.map((r) => (
              <Radio
                key={r.id}
                value={r.id}
                disabled={!lavoraFatture}
                label={`n. ${numeroReso(r)} del ${fData(r.data)}${citati.some((c) => c.id === r.id) ? ' · citato nella nota' : ''}`}
              />
            ))}
          </Stack>
        </Radio.Group>
        {resi.length === 0 && <Text size="sm" c="dimmed">Nessuno.</Text>}
      </Paper>
      {resoId && (
        <Paper withBorder p="sm" data-testid="piano-reso">
          {sue.map((r) => {
            const q = piano.quote.find((x) => x.id === r.id);
            return (
              <Text key={r.id} size="sm">
                {r.codice} · {r.descrizione}: costo {euro(r.costo)}
                {r.importo ? ` · valore scritto ${euro(r.importo)}` : ''} → <b>dalla nota {euro(q?.valore)}</b>
              </Text>
            );
          })}
          <Group gap="xs" mt="xs">
            <Text size="sm">Imponibile della nota <b>{euro(piano.nota)}</b> · costo della merce resa <b>{euro(costo)}</b></Text>
            {perdita.eq(0) ? (
              <Badge color="green" variant="light">nessuna perdita</Badge>
            ) : (
              <Badge color={perdita.gt(0) ? 'red' : 'teal'} variant="light">
                {perdita.gt(0) ? `perdita ${euro(perdita)}` : `il fornitore riconosce ${euro(perdita.abs())} in più`}
              </Badge>
            )}
          </Group>
        </Paper>
      )}
      {lavoraFatture && (
        <Group justify="flex-end">
          <Button size="lg" color="green" onClick={abbina} loading={attesa} disabled={mancano.length > 0} data-aiuto="nota.abbina-reso">
            Abbina al reso
          </Button>
        </Group>
      )}
      {mancano.length > 0 && (
        <Alert color="orange" title="Per attivare «Abbina al reso»" data-testid="cosa-manca-reso">
          <Stack gap={4}>{mancano.map((m) => <Text key={m} size="sm">• {m}</Text>)}</Stack>
        </Alert>
      )}
    </Stack>
  );
}

/** Nota per merce resa già abbinata: il reso a cui si riferisce. */
export function NotaResoAbbinata({ notaId }: { notaId: string }) {
  const { data } = useQuery<Reso>('SELECT id, numero, anno, data FROM documenti WHERE nota_id = ?', [notaId]);
  const r = data[0];
  return (
    <Paper withBorder p="md" data-testid="nota-applicata">
      <Text fw={700}>Nota di credito per merce resa, abbinata</Text>
      {r ? (
        <Text size="sm">
          Al <Link to={`/magazzino/${r.id}`}>DDT di reso n. {numeroReso(r)} del {fData(r.data)}</Link>: il valore della nota è quello del
          reso, la differenza con il costo della merce è sulle perdite.
        </Text>
      ) : (
        <Text size="sm" c="dimmed">Il reso abbinato non è (ancora) su questo dispositivo.</Text>
      )}
    </Paper>
  );
}
