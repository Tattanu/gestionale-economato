import { Alert, Button, Group, Modal, Stack, Switch, Text, TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useState } from 'react';
import { SelectConNuovo } from './SelectConNuovo';
import { creaCategoria, creaUnita, useCategorie, useUnita } from '../lib/dati/elenchi';
import { leggiInput, perDatabase } from '../lib/decimale';
import { dataOra, numero } from '../lib/formato';
import { db } from '../lib/powersync/db';
import { aggiorna, inserisci } from '../lib/scrittura';
import { useSessione } from '../lib/sessione';

export interface ArticoloScheda {
  id: string;
  codice: string;
  descrizione: string;
  categoria_id: string | null;
  um_acquisto: string;
  um_uscita: string;
  fattore_conversione: string;
  materiale_consumo: number | null;
  fefo: number | null;
  attivo: number | null;
  creato_il?: string | null;
}

/**
 * Scheda dell'articolo: i dati che lo definiscono. La modificano amministratore ed economo;
 * gli altri la vedono in sola lettura. Si apre dalla pagina Articoli e toccando un articolo ovunque (19/10/2026).
 */
export function SchedaArticolo({ articolo, onChiudi, onStoria }: {
  articolo: ArticoloScheda | null; onChiudi: () => void; onStoria?: () => void;
}) {
  // dal 19/10/2026 la modificano amministratore ed economo (migrazione 12)
  const { utenteId, gestisceStruttura } = useSessione();
  const solaLettura = !gestisceStruttura;
  const { data: codici } = useQuery<{ fornitore: string; codice: string | null; descrizione: string | null; unita_fornitore: string | null; fattore: string }>(
    `SELECT f.ragione_sociale AS fornitore, c.codice, c.descrizione, c.unita_fornitore, c.fattore
       FROM codici_fornitore c JOIN fornitori f ON f.id = c.fornitore_id
      WHERE c.articolo_id = ? AND c.attivo = 1 ORDER BY f.ragione_sociale`,
    [articolo?.id ?? ''],
  );
  const categorie = useCategorie();
  const [codice, setCodice] = useState(articolo?.codice ?? '');
  const [descrizione, setDescrizione] = useState(articolo?.descrizione ?? '');
  const [categoriaId, setCategoriaId] = useState<string | null>(articolo?.categoria_id ?? null);
  const [umAcquisto, setUmAcquisto] = useState<string | null>(articolo?.um_acquisto ?? 'PZ');
  const [umUscita, setUmUscita] = useState<string | null>(articolo?.um_uscita ?? 'PZ');
  const unita = useUnita([umAcquisto, umUscita]);
  const nuovaUnita = { titolo: 'Nuova unità di misura', maiuscolo: true, crea: (t: string) => creaUnita(t, utenteId!) };
  const [fattore, setFattore] = useState(articolo ? numero(articolo.fattore_conversione, 4).replace(/,?0+$/, '') : '1');
  const [materialeConsumo, setMaterialeConsumo] = useState(Boolean(articolo?.materiale_consumo));
  const [fefo, setFefo] = useState(Boolean(articolo?.fefo));
  const [attivo, setAttivo] = useState(articolo ? Boolean(articolo.attivo) : true);
  const [errore, setErrore] = useState<string | null>(null);

  const salva = async () => {
    setErrore(null);
    const f = leggiInput(fattore);
    const cod = codice.trim().toUpperCase();
    if (!cod || !descrizione.trim() || !umAcquisto || !umUscita) {
      setErrore('Compila codice, descrizione e unità di misura.');
      return;
    }
    if (!f || f.lte(0)) {
      setErrore('Il fattore di conversione deve essere un numero maggiore di zero.');
      return;
    }
    if (umAcquisto === umUscita && !f.eq(1)) {
      setErrore('Con la stessa unità di acquisto e di uscita il fattore deve essere 1.');
      return;
    }
    const doppio = await db.getOptional<{ id: string }>('SELECT id FROM articoli WHERE codice = ? AND id != ?', [
      cod,
      articolo?.id ?? '',
    ]);
    if (doppio) {
      setErrore(`Il codice ${cod} è già usato da un altro articolo.`);
      return;
    }
    const dati = {
      codice: cod,
      descrizione: descrizione.trim(),
      categoria_id: categoriaId,
      um_acquisto: umAcquisto,
      um_uscita: umUscita,
      fattore_conversione: perDatabase(f),
      materiale_consumo: materialeConsumo ? 1 : 0,
      fefo: fefo ? 1 : 0,
      attivo: attivo ? 1 : 0,
    };
    if (articolo) await aggiorna('articoli', articolo.id, utenteId!, dati);
    else await inserisci('articoli', utenteId!, dati);
    notifications.show({ color: 'green', message: `Articolo ${cod} salvato.` });
    onChiudi();
  };

  return (
    <Modal opened onClose={onChiudi} title={articolo ? `Scheda articolo ${articolo.codice}` : 'Nuovo articolo'} size="lg">
      <Stack>
        {solaLettura && <Text size="sm" c="dimmed">Sola lettura: i dati dell'articolo li correggono l'economo e l'amministratore.</Text>}
        <fieldset disabled={solaLettura} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <Stack>
        <Group grow wrap="wrap">
          <TextInput label="Codice interno" value={codice} onChange={(e) => setCodice(e.currentTarget.value)} required size="md" />
          <SelectConNuovo
            label="Categoria merceologica"
            data-aiuto="voce.categoria"
            data={categorie}
            value={categoriaId}
            onChange={setCategoriaId}
            nuovaVoce={{ titolo: 'Nuova categoria merceologica', crea: (t) => creaCategoria(t, utenteId!) }}
            clearable
            size="md"
          />
        </Group>
        <TextInput label="Descrizione" value={descrizione} onChange={(e) => setDescrizione(e.currentTarget.value)} required size="md" />
        <Group grow wrap="wrap">
          <SelectConNuovo label="Unità di acquisto" data-aiuto="voce.unita" data={unita} value={umAcquisto} onChange={setUmAcquisto} nuovaVoce={nuovaUnita} size="md" />
          <TextInput
            label={`Fattore: 1 ${umAcquisto ?? ''} = … ${umUscita ?? ''}`}
            value={fattore}
            onChange={(e) => setFattore(e.currentTarget.value)}
            inputMode="decimal"
            size="md"
          />
          <SelectConNuovo label="Unità di uscita" data-aiuto="voce.unita" data={unita} value={umUscita} onChange={setUmUscita} nuovaVoce={nuovaUnita} size="md" />
        </Group>
        <Switch
          label="Materiale di consumo (si scarica direttamente sul budget, non passa dai reparti)"
          checked={materialeConsumo}
          onChange={(e) => setMaterialeConsumo(e.currentTarget.checked)}
        />
        <Switch
          label="FEFO: esce prima la merce che scade prima (altrimenti FIFO)"
          checked={fefo}
          onChange={(e) => setFefo(e.currentTarget.checked)}
        />
        {articolo && (
          <Switch
            label="Attivo (un articolo non si cancella: si disattiva)"
            checked={attivo}
            onChange={(e) => setAttivo(e.currentTarget.checked)}
          />
        )}
        </Stack>
        </fieldset>
        {codici.length > 0 && (
          <Stack gap={2}>
            <Text size="sm" fw={600}>Codici dei fornitori abbinati</Text>
            {codici.map((c) => (
              <Text key={`${c.fornitore}${c.codice}${c.descrizione}`} size="sm">
                {c.fornitore}: {c.codice ?? c.descrizione}{c.unita_fornitore ? ` · 1 ${c.unita_fornitore} = ${numero(c.fattore, 4).replace(/,?0+$/, '')} ${articolo?.um_uscita ?? ''}` : ''}
              </Text>
            ))}
          </Stack>
        )}
        {articolo?.creato_il && <Text size="xs" c="dimmed">Creato il {dataOra(articolo.creato_il)}</Text>}
        {errore && <Alert color="red">{errore}</Alert>}
        <Group justify="space-between">
          {onStoria ? <Button variant="light" color="indigo" onClick={onStoria} size="md">📈 Storia dei movimenti</Button> : <span />}
          <Group>
            <Button variant="default" onClick={onChiudi} size="md">
              {solaLettura ? 'Chiudi' : 'Annulla'}
            </Button>
            {!solaLettura && (
              <Button color="green" onClick={salva} size="md">
                Salva
              </Button>
            )}
          </Group>
        </Group>
      </Stack>
    </Modal>
  );
}
