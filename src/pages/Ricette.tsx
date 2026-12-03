import { Alert, Badge, Button, Group, Select, Stack, Text, Title, Tooltip } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ImportaRicette } from '../components/ImportaRicette';
import { TabellaDati, type Colonna } from '../components/TabellaDati';
import { allergeniPiatto, leggiNomi, type AllergeniPiatto } from '../lib/calcoli/ricette';
import { useDatiPiatti, useRicettari, SQL_RICETTE, type RicettaRiga } from '../lib/dati/ricette';
import { nomeAllergene } from '../lib/dominio';
import { oggiRoma } from '../lib/formato';
import { aggiorna, inserisci } from '../lib/scrittura';
import { useSessione } from '../lib/sessione';

// Fase 5b — ricettario della struttura per stagione (decisioni del 03/12/2026): un ricettario per struttura e anno,
// preparabile prima dell'apertura; chiuso = sola lettura. Allergeni dei piatti calcolati dal vivo (calcoli/ricette.ts).

export function AllergeniPiattoBadge({ a }: { a: AllergeniPiatto }) {
  return (
    <Group gap={4}>
      {a.allergeni.map((c) => (
        <Badge key={c} variant="light" color={a.aggiunti.includes(c) ? 'grape' : undefined}>{nomeAllergene(c)}</Badge>
      ))}
      {!a.allergeni.length && !a.daVerificare && <Badge color="green" variant="light">nessun allergene</Badge>}
      {a.daVerificare && (
        <Tooltip label={a.motivi.join(' · ')} multiline w={320}>
          <Badge color="orange" variant="light">da verificare</Badge>
        </Tooltip>
      )}
    </Group>
  );
}

export function testoAllergeniPiatto(a: AllergeniPiatto): string {
  const nomi = a.allergeni.map(nomeAllergene).join(', ') || 'nessuno';
  return a.daVerificare ? `${nomi} (da verificare: ${a.motivi.join('; ')})` : nomi;
}

type Riga = RicettaRiga & { a: AllergeniPiatto; inglese: string; ingredienti: number };

export function Ricette() {
  const { struttura, scriveRicette, vedeComune, utenteId, gestisceStruttura } = useSessione();
  const [importa, setImporta] = useState(false);
  const navigate = useNavigate();
  const [parametri, setParametri] = useSearchParams();
  const ricettari = useRicettari(struttura?.id ?? null);
  const annoOggi = Number(oggiRoma().slice(0, 4));
  const annoScelto = Number(parametri.get('anno')) || (ricettari.find((r) => r.anno === annoOggi)?.anno ?? ricettari[0]?.anno ?? annoOggi);
  const ricettario = ricettari.find((r) => r.anno === annoScelto) ?? null;
  const chiuso = ricettario?.stato === 'chiuso';
  const modifica = scriveRicette && !!ricettario && !chiuso;

  const { data: ricette } = useQuery<RicettaRiga>(SQL_RICETTE, [ricettario?.id ?? '']);
  const dati = useDatiPiatti(ricettario?.id ?? null, struttura?.id ?? null);
  const righe = useMemo<Riga[]>(() => ricette.map((r) => ({
    ...r,
    a: allergeniPiatto(r.id, dati),
    inglese: leggiNomi(r.nomi).en ?? '',
    ingredienti: dati.righe.get(r.id)?.length ?? 0,
  })), [ricette, dati]);

  // anni proposti: quelli che hanno un ricettario, più quest'anno e il prossimo (si prepara prima dell'apertura)
  const anni = [...new Set([annoOggi + 1, annoOggi, ...ricettari.map((r) => r.anno)])].sort((a, b) => b - a);

  const apri = async () => {
    if (!struttura || !utenteId) return;
    await inserisci('ricettari', utenteId, { struttura_id: struttura.id, anno: annoScelto, stato: 'aperto' });
    notifications.show({ color: 'green', message: `Ricettario ${annoScelto} aperto.` });
  };

  // Fase 5b-3: chiudono e riaprono economo e amministratore (anche la domanda di fine stagione nella pagina principale)
  const cambiaStato = async (stato: 'aperto' | 'chiuso') => {
    if (!ricettario || !utenteId) return;
    await aggiorna('ricettari', ricettario.id, utenteId, { stato });
    notifications.show({ color: stato === 'chiuso' ? 'orange' : 'green', message: stato === 'chiuso' ? `Ricettario ${annoScelto} chiuso: sola lettura.` : `Ricettario ${annoScelto} riaperto.` });
  };

  if (!struttura) return <Text>Nessuna struttura disponibile.</Text>;

  return (
    <Stack>
      <Group justify="space-between" wrap="wrap">
        <Group gap="sm">
          <Title order={2}>Ricettario</Title>
          <Select
            aria-label="Anno del ricettario"
            data-aiuto="ricette.anno"
            data={anni.map((a) => ({ value: String(a), label: `${struttura.nome} ${a}${ricettari.some((r) => r.anno === a) ? '' : ' (da aprire)'}` }))}
            value={String(annoScelto)}
            onChange={(v) => v && setParametri({ anno: v }, { replace: true })}
            allowDeselect={false}
            w={260}
          />
          {chiuso && <Badge color="gray" size="lg">chiuso: sola lettura</Badge>}
          {gestisceStruttura && ricettario && (
            chiuso
              ? <Button variant="light" onClick={() => cambiaStato('aperto')} data-aiuto="ricette.riapri">Riapri il ricettario</Button>
              : <Button variant="light" color="orange" onClick={() => cambiaStato('chiuso')} data-aiuto="ricette.chiudi">Chiudi il ricettario</Button>
          )}
        </Group>
        <Group gap="xs">
          {ricettario && <Button size="md" variant="light" component={Link} to={`/libro-allergeni?anno=${annoScelto}`} data-aiuto="principale.libro">Libro allergeni</Button>}
          {vedeComune && <Button size="md" variant="light" component={Link} to="/ricette/comune" data-aiuto="ricette.comune">Ricettario comune</Button>}
          {modifica && <Button size="md" variant="light" onClick={() => setImporta(true)} data-aiuto="ricette.importa">Importa ricette</Button>}
          {modifica && (
            <Button size="md" component={Link} to={`/ricette/nuova?ricettario=${ricettario!.id}`} data-aiuto="ricette.nuova">＋ Nuova ricetta</Button>
          )}
        </Group>
      </Group>

      {importa && ricettario && (
        <ImportaRicette destinazione={ricettario} nomeDestinazione={`${struttura.nome} ${annoScelto}`} onChiudi={() => setImporta(false)} />
      )}
      {!ricettario ? (
        <Alert color="blue" title={`Il ricettario ${annoScelto} non è ancora aperto`}>
          <Stack gap="xs">
            <Text size="sm">Ogni struttura ha un ricettario per stagione: si può preparare anche prima dell'apertura. Dopo averlo aperto si possono importare le ricette di un altro ricettario o del ricettario comune.</Text>
            {scriveRicette
              ? <Group><Button onClick={apri} data-aiuto="ricette.apri">Apri il ricettario {annoScelto}</Button></Group>
              : <Text size="sm" c="dimmed">Lo aprono economo e chef.</Text>}
          </Stack>
        </Alert>
      ) : (
        <>
          <Text c="dimmed">
            Gli allergeni di ogni piatto si calcolano dagli ingredienti: valgono le marche presenti in magazzino; se non ce
            n'è nessuna, quella dell'ultimo carico. In viola gli allergeni aggiunti a mano.
          </Text>
          <TabellaDati
            id="ricette"
            titolo={`Ricettario ${struttura.nome} ${annoScelto}`}
            colonne={[
              { chiave: 'nome', titolo: 'Piatto', valore: (r) => r.nome, filtro: 'testo', sempre: true },
              { chiave: 'categoria', titolo: 'Categoria', valore: (r) => r.categoria ?? '', filtro: 'testo' },
              { chiave: 'inglese', titolo: 'Inglese', valore: (r) => r.inglese, filtro: 'testo' },
              { chiave: 'allergeni', titolo: 'Allergeni', valore: (r) => testoAllergeniPiatto(r.a), mostra: (r) => <AllergeniPiattoBadge a={r.a} />, filtro: 'testo', sempre: true },
              { chiave: 'ingredienti', titolo: 'Righe', valore: (r) => String(r.ingredienti), nascosta: true },
              { chiave: 'semilavorato', titolo: 'Solo semilavorato', valore: (r) => (r.solo_semilavorato ? 'Sì' : ''), filtro: 'elenco', nascosta: true },
            ] satisfies Colonna<Riga>[]}
            righe={righe}
            chiave={(r) => r.id}
            onRiga={(r) => navigate(`/ricette/${r.id}`)}
            minWidth={560}
            vuoto={modifica ? 'Nessuna ricetta: «＋ Nuova ricetta» per cominciare.' : 'Nessuna ricetta.'}
          />
        </>
      )}
    </Stack>
  );
}
