import { ActionIcon, Alert, Badge, Button, Group, Modal, Paper, Select, Stack, Switch, Text, TextInput, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useMemo, useState } from 'react';
import { TabellaDati, type Colonna } from '../components/TabellaDati';
import { unisciAllergeni, type AllergeniInsieme } from '../lib/calcoli/allergeni';
import { nomeAllergene } from '../lib/dominio';
import { db } from '../lib/powersync/db';
import { aggiorna, inserisci } from '../lib/scrittura';
import { useSessione } from '../lib/sessione';
import { ElencoAllergeni } from './Allergeni';

// Fase 5a — ingredienti: gruppi di prodotti equivalenti (es. «Panna da cucina» con le sue marche). La ricetta userà
// l'ingrediente; gli allergeni dell'ingrediente sono l'unione di quelli dei suoi prodotti. Li scrivono amministratore,
// economo e chef.

interface Ingrediente { id: string; nome: string; note: string | null; attivo: number }
interface Legame {
  id: string;
  ingrediente_id: string;
  articolo_id: string;
  attivo: number;
  descrizione: string;
  codice: string;
  allergeni: string | null;
  allergeni_verificati_il: string | null;
}
interface Prodotto { id: string; codice: string; descrizione: string; allergeni: string | null; allergeni_verificati_il: string | null }

const SQL_LEGAMI = `SELECT ia.id, ia.ingrediente_id, ia.articolo_id, ia.attivo, a.descrizione, a.codice, a.allergeni, a.allergeni_verificati_il
                      FROM ingredienti_articoli ia JOIN articoli a ON a.id = ia.articolo_id`;
const SQL_PRODOTTI = `SELECT id, codice, descrizione, allergeni, allergeni_verificati_il FROM articoli
                       WHERE attivo = 1 AND materiale_consumo = 0 ORDER BY descrizione`;

type Riga = Ingrediente & { prodotti: Legame[]; insieme: AllergeniInsieme };

function testoAllergeni(i: AllergeniInsieme): string {
  if (!i.prodotti) return 'nessun prodotto';
  const nomi = i.allergeni.map(nomeAllergene).join(', ') || 'nessuno';
  return i.daVerificare ? `${nomi} (+ ${i.daVerificare} da verificare)` : nomi;
}

export function AllergeniInsiemeBadge({ i }: { i: AllergeniInsieme }) {
  if (!i.prodotti) return <Badge color="gray" variant="light">nessun prodotto</Badge>;
  return (
    <Group gap={4}>
      {i.allergeni.map((c) => <Badge key={c} variant="light">{nomeAllergene(c)}</Badge>)}
      {!i.allergeni.length && !i.daVerificare && <Badge color="green" variant="light">nessun allergene</Badge>}
      {i.daVerificare > 0 && <Badge color="orange" variant="light">{i.daVerificare} da verificare</Badge>}
    </Group>
  );
}

export function Ingredienti() {
  const { scriveRicette } = useSessione();
  const { data: ingredienti } = useQuery<Ingrediente>('SELECT id, nome, note, attivo FROM ingredienti ORDER BY attivo DESC, nome');
  const { data: legami } = useQuery<Legame>(SQL_LEGAMI);
  const [scheda, setScheda] = useState<Riga | 'nuovo' | null>(null);

  const righe = useMemo<Riga[]>(() => ingredienti.map((i) => {
    const prodotti = legami.filter((l) => l.ingrediente_id === i.id && l.attivo);
    return { ...i, prodotti, insieme: unisciAllergeni(prodotti) };
  }), [ingredienti, legami]);

  return (
    <Stack>
      <Group justify="space-between" wrap="wrap">
        <Title order={2}>Ingredienti</Title>
        {scriveRicette && (
          <Button size="md" onClick={() => setScheda('nuovo')} data-aiuto="ingredienti.nuovo">＋ Nuovo ingrediente</Button>
        )}
      </Group>
      <Text c="dimmed">
        Un ingrediente raccoglie i prodotti equivalenti di marche diverse (es. «Panna da cucina»). Le ricette useranno
        l'ingrediente: se cambia la marca, gli allergeni dei piatti si aggiornano da soli.
      </Text>
      <TabellaDati
        id="ingredienti"
        titolo="Ingredienti"
        colonne={[
          { chiave: 'nome', titolo: 'Ingrediente', valore: (r) => r.nome, filtro: 'testo' },
          { chiave: 'prodotti', titolo: 'Prodotti', valore: (r) => r.prodotti.map((p) => p.descrizione).join(', '), filtro: 'testo' },
          { chiave: 'allergeni', titolo: 'Allergeni', valore: (r) => testoAllergeni(r.insieme), mostra: (r) => <AllergeniInsiemeBadge i={r.insieme} />, filtro: 'testo', sempre: true },
          { chiave: 'stato', titolo: 'Stato', valore: (r) => (r.attivo ? 'attivo' : 'disattivato'), nascosta: true },
        ] satisfies Colonna<Riga>[]}
        righe={righe}
        chiave={(r) => r.id}
        onRiga={scriveRicette ? setScheda : undefined}
        minWidth={560}
        vuoto="Nessun ingrediente."
      />
      {scheda && <SchedaIngrediente ing={scheda === 'nuovo' ? null : scheda} onChiudi={() => setScheda(null)} />}
    </Stack>
  );
}

function SchedaIngrediente({ ing, onChiudi }: { ing: Riga | null; onChiudi: () => void }) {
  const { utenteId } = useSessione();
  const { data: prodotti } = useQuery<Prodotto>(SQL_PRODOTTI);
  const [nome, setNome] = useState(ing?.nome ?? '');
  const [note, setNote] = useState(ing?.note ?? '');
  const [attivo, setAttivo] = useState(ing ? Boolean(ing.attivo) : true);
  const [scelti, setScelti] = useState<string[]>(ing?.prodotti.map((p) => p.articolo_id) ?? []);
  const [errore, setErrore] = useState<string | null>(null);
  const perId = useMemo(() => new Map(prodotti.map((p) => [p.id, p])), [prodotti]);
  const insieme = unisciAllergeni(scelti.map((id) => perId.get(id)).filter((p): p is Prodotto => !!p));

  const salva = async () => {
    const n = nome.trim();
    if (!n) return setErrore('Scrivi il nome dell’ingrediente.');
    if (await db.getOptional('SELECT id FROM ingredienti WHERE lower(trim(nome)) = lower(?) AND id != ?', [n, ing?.id ?? ''])) {
      return setErrore(`Esiste già l’ingrediente «${n}».`);
    }
    const dati = { nome: n, note: note.trim() || null, attivo: attivo ? 1 : 0 };
    let id = ing?.id;
    if (id) await aggiorna('ingredienti', id, utenteId!, dati);
    else id = await inserisci('ingredienti', utenteId!, dati);
    // legami: mai cancellati, si disattivano e si riattivano
    const tutti = await db.getAll<{ id: string; articolo_id: string; attivo: number }>(
      'SELECT id, articolo_id, attivo FROM ingredienti_articoli WHERE ingrediente_id = ?', [id],
    );
    for (const l of tutti) {
      const voglio = scelti.includes(l.articolo_id);
      if (voglio !== Boolean(l.attivo)) await aggiorna('ingredienti_articoli', l.id, utenteId!, { attivo: voglio ? 1 : 0 });
    }
    for (const a of scelti.filter((a) => !tutti.some((l) => l.articolo_id === a))) {
      await inserisci('ingredienti_articoli', utenteId!, { ingrediente_id: id, articolo_id: a, attivo: 1 });
    }
    notifications.show({ color: 'green', message: `Ingrediente ${n} salvato.` });
    onChiudi();
  };

  return (
    <Modal opened onClose={onChiudi} title={ing ? ing.nome : 'Nuovo ingrediente'} size="lg">
      <Stack>
        <TextInput label="Nome" placeholder="es. Panna da cucina" value={nome} onChange={(e) => setNome(e.currentTarget.value)} size="md" />
        <Text fw={600}>Prodotti equivalenti</Text>
        {scelti.map((id) => {
          const p = perId.get(id);
          return (
            <Paper key={id} withBorder p="xs">
              <Group justify="space-between" wrap="nowrap">
                <div>
                  <Text size="sm">{p?.descrizione ?? id}</Text>
                  {p && <ElencoAllergeni p={p} />}
                </div>
                <ActionIcon color="red" variant="light" size="lg" aria-label={`Togli ${p?.descrizione ?? ''}`} onClick={() => setScelti(scelti.filter((x) => x !== id))}>✕</ActionIcon>
              </Group>
            </Paper>
          );
        })}
        <Select
          label="Aggiungi un prodotto"
          placeholder="Cerca per nome o codice"
          data-aiuto="ingredienti.prodotto"
          searchable
          clearable
          value={null}
          data={prodotti.filter((p) => !scelti.includes(p.id)).map((p) => ({ value: p.id, label: `${p.descrizione} · ${p.codice}` }))}
          onChange={(v) => v && setScelti([...scelti, v])}
          nothingFoundMessage="Nessun prodotto"
          size="md"
        />
        <Group gap="xs">
          <Text size="sm" fw={600}>Allergeni dell’ingrediente:</Text>
          <AllergeniInsiemeBadge i={insieme} />
        </Group>
        <TextInput label="Note (facoltative)" value={note} onChange={(e) => setNote(e.currentTarget.value)} size="md" />
        {ing && <Switch label="Attivo" checked={attivo} onChange={(e) => setAttivo(e.currentTarget.checked)} />}
        {errore && <Alert color="red">{errore}</Alert>}
        <Group justify="flex-end">
          <Button variant="default" onClick={onChiudi} size="md">Annulla</Button>
          <Button color="green" onClick={salva} size="md">Salva</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
