import { Badge, Button, Group, Paper, Select, Stack, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useState } from 'react';
import { Link } from 'react-router';
import { aggiungiDaFattura } from '../../lib/dati/listini';
import { Big } from '../../lib/decimale';
import type { RigaPerCarico } from '../../lib/fatture/carico';
import { data as fData, prezzo } from '../../lib/formato';
import { normalizzaCodice, prezzoEffettivo, type ListinoValido } from '../../lib/listini/riferimento';
import { useSessione } from '../../lib/sessione';

// Fase 3c — righe di merce della fattura il cui codice non è in nessun listino valido per la struttura
// (decisione del 19/10/2026): sezione NON bloccante; da qui si aggiungono al listino del fornitore con il
// prezzo della fattura, valido dalla data della fattura. Lo fanno anche i magazzinieri (va in «da rivedere»).

type Riga = RigaPerCarico & { prezzo_unitario: string };

type FatturaBreve = { id: string; fornitore_id: string; fornitore: string; data: string };

/**
 * Listini a cui si può aggiungere: dell'anno della fattura, il più specifico per primo. Il magazziniere solo ai
 * listini delle sue strutture, non a quelli di tutte le strutture (decisione del 19/10/2026).
 */
function listiniPerAggiunta(listini: ListinoValido[], data: string, ruolo: string | null) {
  const anno = Number(data.slice(0, 4));
  return listini
    .filter((l) => l.anno === anno && (ruolo !== 'magazziniere' || l.nStrutture !== null))
    .sort((a, b) => (a.nStrutture ?? Number.MAX_SAFE_INTEGER) - (b.nStrutture ?? Number.MAX_SAFE_INTEGER));
}

/** Perché non si può aggiungere (nessun listino adatto). */
function motivoNessunListino(listini: ListinoValido[], fattura: FatturaBreve, ruolo: string | null) {
  const anno = Number(fattura.data.slice(0, 4));
  return ruolo === 'magazziniere' && listini.some((l) => l.anno === anno)
    ? `Il listino di ${fattura.fornitore} vale per tutte le strutture: gli articoli mancanti li aggiunge l'economo (li ritrova nella fattura).`
    : `Nessun listino di ${fattura.fornitore} valido per questa struttura nel ${anno}.`;
}

/** Aggiunge le righe al listino con il prezzo della fattura, valido dalla data della fattura. */
function useAggiunta(fattura: FatturaBreve) {
  const { utenteId } = useSessione();
  const [attesa, setAttesa] = useState(false);
  const aggiungi = async (listinoId: string | null, daAggiungere: Riga[]) => {
    if (!listinoId) return;
    setAttesa(true);
    try {
      for (const r of daAggiungere) {
        await aggiungiDaFattura({ id: listinoId, fornitore_id: fattura.fornitore_id }, {
          rigaFatturaId: r.id,
          codice: normalizzaCodice(r.codice!),
          descrizione: r.descrizione,
          unita: r.unita_misura?.trim().toUpperCase() || null,
          prezzo: prezzoEffettivo(r).round(4, Big.roundHalfUp).toFixed(4),
          validoDal: fattura.data,
        }, utenteId!);
      }
      notifications.show({ color: 'green', message: `${daAggiungere.length === 1 ? '1 articolo aggiunto' : `${daAggiungere.length} articoli aggiunti`} al listino, con il prezzo di questa fattura.` });
    } catch (e) {
      notifications.show({ color: 'red', title: 'Non aggiunto', message: (e as Error).message });
    } finally {
      setAttesa(false);
    }
  };
  return { aggiungi, attesa };
}

/** Sulla riga della fattura (segnalato il 19/10/2026: in fondo al riquadro il pulsante non si trovava). */
export function NonAListinoRiga({ fattura, listini, riga }: { fattura: FatturaBreve; listini: ListinoValido[]; riga: Riga }) {
  const { ruolo } = useSessione();
  const possibili = listiniPerAggiunta(listini, fattura.data, ruolo);
  const { aggiungi, attesa } = useAggiunta(fattura);
  return (
    <Group gap="xs" wrap="wrap" data-testid={`non-a-listino-${riga.numero_linea}`}>
      <Badge color="gray" variant="light">Non a listino</Badge>
      {possibili.length > 0 ? (
        <Button size="compact-sm" variant="light" color="cyan" loading={attesa} onClick={() => aggiungi(possibili[0].id, [riga])}
          aria-label={`Aggiungi al listino la riga ${riga.numero_linea}`} data-aiuto="carico.non-a-listino">
          Aggiungi a «{possibili[0].nome}» a {prezzo(prezzoEffettivo(riga).round(4, Big.roundHalfUp))} €
        </Button>
      ) : (
        <Text size="xs" c="dimmed">{motivoNessunListino(listini, fattura, ruolo)}</Text>
      )}
    </Group>
  );
}

/** Riepilogo in cima al riquadro del carico, con «Aggiungi tutte». */
export function NonAListino({ fattura, listini, righe }: { fattura: FatturaBreve; listini: ListinoValido[]; righe: Riga[] }) {
  const { ruolo } = useSessione();
  const possibili = listiniPerAggiunta(listini, fattura.data, ruolo);
  const [scelto, setScelto] = useState<string | null>(null);
  const { aggiungi: aggiungiA, attesa } = useAggiunta(fattura);
  if (righe.length === 0) return null;
  const listinoId = scelto ?? possibili[0]?.id ?? null;
  const aggiungi = (rr: Riga[]) => aggiungiA(listinoId, rr);

  return (
    <Paper withBorder p="sm" data-testid="non-a-listino">
      <Stack gap="xs">
        <Group justify="space-between" wrap="wrap">
          <Group gap="xs">
            <Text fw={600} size="sm">Non a listino</Text>
            <Badge color="gray" variant="light">{righe.length}</Badge>
          </Group>
          {possibili.length > 0 && righe.length > 1 && (
            <Button size="xs" variant="light" color="cyan" loading={attesa} onClick={() => aggiungi(righe)} data-aiuto="carico.non-a-listino">
              Aggiungi tutte al listino
            </Button>
          )}
        </Group>
        <Text size="xs" c="dimmed">
          Non blocca il carico. Questi codici non sono nel listino di {fattura.fornitore} per questa struttura: il prezzo si confronta con
          l'ultimo pagato. Aggiungendoli, dalle prossime fatture si confrontano con il prezzo di oggi (valido dal {fData(fattura.data)}).
        </Text>
        {possibili.length === 0 ? (
          <Group gap="xs" wrap="wrap">
            <Text size="sm">{motivoNessunListino(listini, fattura, ruolo)}</Text>
            {(ruolo === 'economo' || ruolo === 'amministratore') && (
              <Button component={Link} to={`/listini?nuovo=${fattura.fornitore_id}`} size="xs" variant="light">＋ Crea il listino</Button>
            )}
          </Group>
        ) : (
          <>
            {possibili.length > 1 && (
              <Select label="Aggiungi al listino" size="xs" w={320} value={listinoId} onChange={setScelto} allowDeselect={false}
                data={possibili.map((l) => ({ value: l.id, label: `${l.nome}${l.nStrutture === null ? ' (tutte le strutture)' : ''}` }))} />
            )}
            {righe.map((r) => (
              <Group key={r.id} justify="space-between" wrap="wrap" gap="xs">
                <Text size="sm">
                  <b>{r.numero_linea}.</b> {r.codice} · {r.descrizione} · {prezzo(prezzoEffettivo(r).round(4, Big.roundHalfUp))} €
                  {r.unita_misura ? ` / ${r.unita_misura}` : ''}
                </Text>
                <Button size="compact-sm" variant="light" color="cyan" loading={attesa} onClick={() => aggiungi([r])}
                  aria-label={`Aggiungi al listino la riga ${r.numero_linea}`}>
                  Aggiungi al listino
                </Button>
              </Group>
            ))}
          </>
        )}
      </Stack>
    </Paper>
  );
}
