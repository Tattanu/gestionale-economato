import { Alert, Badge, Button, Group, Modal, MultiSelect, Stack, Switch, Text, TextInput, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useState } from 'react';
import { VENDITA_DIRETTA } from '../lib/dominio';
import { creaTipoReparto, useTipiReparto } from '../lib/dati/elenchi';
import { db } from '../lib/powersync/db';
import type { Reparto } from '../lib/powersync/schema';
import { aggiorna, inserisci } from '../lib/scrittura';
import { useSessione } from '../lib/sessione';
import { SelectConNuovo } from '../components/SelectConNuovo';
import { TabellaDati, type Colonna } from '../components/TabellaDati';

type RepartoRiga = Reparto & { id: string };

function leggiDestinazioni(json: string | null): string[] {
  try {
    const v = JSON.parse(json ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/**
 * Destinazioni che si possono ammettere per un reparto: i budget attivi (compresi quelli creati
 * dall'amministratore, es. Biberoneria; non il materiale di consumo, che non passa dai reparti)
 * e la vendita diretta bar. Prima era un elenco fisso e i budget nuovi non comparivano.
 */
function useDestinazioni() {
  const { data } = useQuery<{ codice: string; nome: string; attivo: number }>('SELECT codice, nome, attivo FROM tipi_budget ORDER BY ordine, nome');
  const scegli = [
    ...data.filter((t) => t.attivo && t.codice !== 'materiale_consumo').map((t) => ({ value: t.codice, label: t.nome })),
    { value: VENDITA_DIRETTA.valore, label: VENDITA_DIRETTA.etichetta },
  ];
  const etichetta = (v: string) => data.find((t) => t.codice === v)?.nome ?? (v === VENDITA_DIRETTA.valore ? VENDITA_DIRETTA.etichetta : v);
  return { scegli, etichetta };
}

export function Reparti() {
  const { struttura, gestisceStruttura } = useSessione();
  const [scheda, setScheda] = useState<RepartoRiga | 'nuovo' | null>(null);
  const tipi = useTipiReparto();
  const { etichetta: etichettaDest } = useDestinazioni();
  const { data: reparti } = useQuery<RepartoRiga>(
    'SELECT * FROM reparti WHERE struttura_id = ? ORDER BY attivo DESC, nome',
    [struttura?.id ?? ''],
  );

  if (!struttura) return <Text>Nessuna struttura disponibile.</Text>;

  return (
    <Stack>
      <Group justify="space-between" wrap="wrap">
        <Title order={2}>Reparti · {struttura.nome}</Title>
        {gestisceStruttura && (
          <Button size="md" onClick={() => setScheda('nuovo')} data-aiuto="reparti.nuovo">
            ＋ Nuovo reparto
          </Button>
        )}
      </Group>
      <Text c="dimmed">
        Le destinazioni ammesse sono facoltative: se non ne indichi, nello spostamento si può scegliere qualsiasi
        destinazione o nessuna (in quel caso la merce è «speso non attribuito»).
      </Text>
      <TabellaDati
        titolo="Reparti"
        colonne={[
          { chiave: 'nome', titolo: 'Reparto', valore: (r) => r.nome, filtro: 'testo' },
          { chiave: 'tipo', titolo: 'Tipo', valore: (r) => tipi.find((t) => t.value === r.tipo)?.label ?? r.tipo ?? '' },
          {
            chiave: 'destinazioni', titolo: 'Destinazioni ammesse', filtro: 'testo',
            valore: (r) => {
              const dest = leggiDestinazioni(r.destinazioni_ammesse);
              return dest.length ? dest.map(etichettaDest).join(', ') : 'Tutte (nessun limite)';
            },
          },
          {
            chiave: 'stato', titolo: 'Stato', valore: (r) => (r.attivo ? 'attivo' : 'disattivato'),
            mostra: (r) => (r.attivo ? <Badge variant="light">Attivo</Badge> : <Badge color="gray">Disattivato</Badge>),
          },
        ] satisfies Colonna<RepartoRiga>[]}
        righe={reparti}
        chiave={(r) => r.id}
        onRiga={gestisceStruttura ? setScheda : undefined}
        minWidth={560}
        vuoto="Nessun reparto."
      />
      {scheda && (
        <SchedaReparto reparto={scheda === 'nuovo' ? null : scheda} strutturaId={struttura.id} onChiudi={() => setScheda(null)} />
      )}
    </Stack>
  );
}

function SchedaReparto({ reparto, strutturaId, onChiudi }: { reparto: RepartoRiga | null; strutturaId: string; onChiudi: () => void }) {
  const { utenteId } = useSessione();
  const tipi = useTipiReparto();
  const destinazioni = useDestinazioni();
  const [nome, setNome] = useState(reparto?.nome ?? '');
  const [tipo, setTipo] = useState<string | null>(reparto?.tipo ?? 'cucina');
  const [dest, setDest] = useState<string[]>(leggiDestinazioni(reparto?.destinazioni_ammesse ?? null));
  const [attivo, setAttivo] = useState(reparto ? Boolean(reparto.attivo) : true);
  const [errore, setErrore] = useState<string | null>(null);

  const salva = async () => {
    const n = nome.trim();
    if (!n || !tipo) return setErrore('Indica nome e tipo.');
    if (await db.getOptional('SELECT id FROM reparti WHERE struttura_id = ? AND lower(nome) = lower(?) AND id != ?', [strutturaId, n, reparto?.id ?? ''])) {
      return setErrore(`Esiste già un reparto «${n}».`);
    }
    const dati = { nome: n, tipo, destinazioni_ammesse: JSON.stringify(dest), attivo: attivo ? 1 : 0 };
    if (reparto) await aggiorna('reparti', reparto.id, utenteId!, dati);
    else await inserisci('reparti', utenteId!, { ...dati, struttura_id: strutturaId });
    notifications.show({ color: 'green', message: `Reparto ${n} salvato.` });
    onChiudi();
  };

  return (
    <Modal opened onClose={onChiudi} title={reparto ? `Reparto ${reparto.nome}` : 'Nuovo reparto'} size="lg">
      <Stack>
        <TextInput label="Nome" value={nome} onChange={(e) => setNome(e.currentTarget.value)} size="md" placeholder="es. Bar piscina" />
        <SelectConNuovo
          label="Tipo"
          data-aiuto="voce.tipo-reparto"
          data={tipi}
          value={tipo}
          onChange={setTipo}
          nuovaVoce={{ titolo: 'Nuovo tipo di reparto', crea: (t) => creaTipoReparto(t, utenteId!) }}
          size="md"
        />
        <MultiSelect
          label="Destinazioni ammesse (facoltativo)"
          description="Vuoto = nessun limite"
          // una destinazione già ammessa ma oggi disattivata resta visibile, per poterla togliere
          data={[...destinazioni.scegli, ...dest.filter((d) => !destinazioni.scegli.some((o) => o.value === d)).map((d) => ({ value: d, label: destinazioni.etichetta(d) }))]}
          value={dest}
          onChange={setDest}
          clearable
          size="md"
        />
        {reparto && <Switch label="Attivo" checked={attivo} onChange={(e) => setAttivo(e.currentTarget.checked)} />}
        {errore && <Alert color="red">{errore}</Alert>}
        <Group justify="flex-end">
          <Button variant="default" onClick={onChiudi} size="md">
            Annulla
          </Button>
          <Button onClick={salva} size="md">
            Salva
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
