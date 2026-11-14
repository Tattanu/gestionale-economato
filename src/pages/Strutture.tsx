import { Alert, Badge, Button, Fieldset, Group, Modal, Radio, SimpleGrid, Stack, Switch, Text, TextInput, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useState } from 'react';
import { leggiInput, perDatabase } from '../lib/decimale';
import { numero } from '../lib/formato';
import { db } from '../lib/powersync/db';
import type { Struttura } from '../lib/powersync/schema';
import { aggiorna, inserisci } from '../lib/scrittura';
import { useSessione } from '../lib/sessione';
import { TabellaDati, type Colonna } from '../components/TabellaDati';

type StrutturaRiga = Struttura & { id: string };

type CampoSocieta =
  | 'societa_ragione_sociale' | 'societa_sede' | 'societa_partita_iva' | 'societa_codice_fiscale'
  | 'telefono' | 'email' | 'pec' | 'codice_sdi' | 'indirizzo';

const testo = (s: string) => s.trim().replace(/\s+/g, ' ');
const CAMPI_SOCIETA: { campo: CampoSocieta; etichetta: string; esempio: string; normalizza: (s: string) => string; formato?: RegExp; errore?: string }[] = [
  { campo: 'societa_ragione_sociale', etichetta: 'Ragione sociale', esempio: 'Villaggi di Prova S.r.l.', normalizza: testo },
  { campo: 'societa_sede', etichetta: 'Sede legale', esempio: 'Via Roma 1, 07026 Olbia (SS)', normalizza: testo },
  { campo: 'societa_partita_iva', etichetta: 'Partita IVA', esempio: '01234567890', normalizza: (s) => s.replace(/\s/g, '').replace(/^IT/i, ''),
    formato: /^[0-9]{11}$/, errore: 'servono 11 cifre.' },
  { campo: 'societa_codice_fiscale', etichetta: 'Codice fiscale', esempio: '01234567890', normalizza: (s) => s.replace(/\s/g, '').toUpperCase(),
    formato: /^[A-Z0-9]{11,16}$/, errore: 'da 11 a 16 lettere o cifre.' },
  { campo: 'telefono', etichetta: 'Telefono', esempio: '0789 123456', normalizza: testo },
  { campo: 'email', etichetta: 'Email', esempio: 'economato@esempio.it', normalizza: (s) => s.trim(),
    formato: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, errore: 'indirizzo email non valido.' },
  { campo: 'pec', etichetta: 'PEC', esempio: 'societa@pec.it', normalizza: (s) => s.trim(),
    formato: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, errore: 'indirizzo PEC non valido.' },
  { campo: 'codice_sdi', etichetta: 'Codice destinatario SDI', esempio: 'ABC1234', normalizza: (s) => s.replace(/\s/g, '').toUpperCase(),
    formato: /^[A-Z0-9]{7}$/, errore: 'servono 7 lettere o cifre.' },
  { campo: 'indirizzo', etichetta: 'Indirizzo della struttura', esempio: 'Località Sa Prova, 07020 Palau (SS)', normalizza: testo },
];

const MODI_CONSUMO = {
  al_carico: '(a) al carico della fattura, senza giacenza',
  all_uscita: "(b) all'uscita dall'economato",
};

export function Strutture() {
  const { gestisceAnagrafica, ruolo } = useSessione();
  const [scheda, setScheda] = useState<StrutturaRiga | 'nuova' | null>(null);
  const { data: strutture } = useQuery<StrutturaRiga>('SELECT * FROM strutture ORDER BY attivo DESC, nome');

  return (
    <Stack>
      <Group justify="space-between" wrap="wrap">
        <Title order={2}>Strutture</Title>
        {gestisceAnagrafica && (
          <Button size="md" onClick={() => setScheda('nuova')} data-aiuto="strutture.nuova">
            ＋ Nuova struttura
          </Button>
        )}
      </Group>
      <Text c="dimmed">Vedi solo le strutture a cui sei assegnato.</Text>
      <TabellaDati
        titolo="Strutture"
        colonne={[
          { chiave: 'codice', titolo: 'Codice', valore: (x) => x.codice, filtro: 'testo' },
          { chiave: 'nome', titolo: 'Nome', valore: (x) => x.nome, filtro: 'testo' },
          { chiave: 'consumo', titolo: 'Materiale di consumo sul budget', valore: (x) => MODI_CONSUMO[x.scarico_materiale_consumo as keyof typeof MODI_CONSUMO] },
          { chiave: 'soglia', titolo: 'Soglia prezzo %', tipo: 'numero', decimali: 2, valore: (x) => x.soglia_prezzo_percento, testo: (x) => `± ${numero(x.soglia_prezzo_percento, 2)}%` },
          {
            chiave: 'stato', titolo: 'Stato', valore: (x) => (x.attivo ? 'attiva' : 'disattivata'),
            mostra: (x) => (x.attivo ? <Badge variant="light">Attiva</Badge> : <Badge color="gray">Disattivata</Badge>),
          },
        ] satisfies Colonna<StrutturaRiga>[]}
        righe={strutture}
        chiave={(x) => x.id}
        gruppo
        onRiga={gestisceAnagrafica || ruolo === 'economo' ? setScheda : undefined}
        minWidth={640}
        vuoto="Nessuna struttura."
      />
      {scheda && <SchedaStruttura struttura={scheda === 'nuova' ? null : scheda} onChiudi={() => setScheda(null)} />}
    </Stack>
  );
}

function SchedaStruttura({ struttura, onChiudi }: { struttura: StrutturaRiga | null; onChiudi: () => void }) {
  const { utenteId, gestisceAnagrafica } = useSessione();
  const [codice, setCodice] = useState(struttura?.codice ?? '');
  const [nome, setNome] = useState(struttura?.nome ?? '');
  const [modo, setModo] = useState(struttura?.scarico_materiale_consumo ?? 'all_uscita');
  const [soglia, setSoglia] = useState(struttura ? numero(struttura.soglia_prezzo_percento, 2) : '2,00');
  const [attivo, setAttivo] = useState(struttura ? Boolean(struttura.attivo) : true);
  const [societa, setSocieta] = useState<Record<CampoSocieta, string>>(
    Object.fromEntries(CAMPI_SOCIETA.map((c) => [c.campo, struttura?.[c.campo] ?? ''])) as Record<CampoSocieta, string>,
  );
  const [errore, setErrore] = useState<string | null>(null);

  const salva = async () => {
    const cod = codice.trim().toUpperCase();
    const s = leggiInput(soglia);
    if (!/^[A-Z0-9]{2,10}$/.test(cod)) return setErrore('Codice: da 2 a 10 lettere maiuscole o cifre (es. BV).');
    if (!nome.trim()) return setErrore('Indica il nome.');
    if (!s || s.lt(0)) return setErrore('Soglia prezzo non valida.');
    const pulito = Object.fromEntries(CAMPI_SOCIETA.map((c) => [c.campo, c.normalizza(societa[c.campo]) || null])) as Record<CampoSocieta, string | null>;
    for (const c of CAMPI_SOCIETA) {
      const v = pulito[c.campo];
      if (v && c.formato && !c.formato.test(v)) return setErrore(`${c.etichetta}: ${c.errore}`);
    }
    if (await db.getOptional('SELECT id FROM strutture WHERE codice = ? AND id != ?', [cod, struttura?.id ?? ''])) {
      return setErrore(`Il codice ${cod} è già usato.`);
    }
    const dati = {
      codice: cod,
      nome: nome.trim(),
      scarico_materiale_consumo: modo,
      soglia_prezzo_percento: perDatabase(s, 2),
      ...pulito,
      attivo: attivo ? 1 : 0,
    };
    if (struttura) await aggiorna('strutture', struttura.id, utenteId!, dati);
    else await inserisci('strutture', utenteId!, dati);
    notifications.show({ color: 'green', message: `Struttura ${cod} salvata.` });
    onChiudi();
  };

  return (
    <Modal opened onClose={onChiudi} title={struttura ? `Struttura ${struttura.codice}` : 'Nuova struttura'} size="lg">
      <Stack>
        <Group grow wrap="wrap">
          <TextInput label="Codice" value={codice} onChange={(e) => setCodice(e.currentTarget.value)} disabled={!gestisceAnagrafica} size="md" />
          <TextInput label="Nome" value={nome} onChange={(e) => setNome(e.currentTarget.value)} disabled={!gestisceAnagrafica} size="md" />
        </Group>
        <Radio.Group label="Il materiale di consumo va sul budget…" value={modo} onChange={setModo}>
          <Stack gap="xs" mt="xs">
            {Object.entries(MODI_CONSUMO).map(([v, l]) => (
              <Radio key={v} value={v} label={l} />
            ))}
          </Stack>
        </Radio.Group>
        <TextInput
          label="Soglia di segnalazione prezzo fuori listino (± %)"
          value={soglia}
          onChange={(e) => setSoglia(e.currentTarget.value)}
          inputMode="decimal"
          size="md"
        />
        <Fieldset legend="Dati societari (intestazione dei documenti stampati)" data-aiuto="strutture.societa">
          <Text size="sm" c="dimmed" mb="xs">
            I dati della società a cui appartiene questa struttura: compaiono in testa a ogni documento stampato (spostamenti, carichi,
            fatture, DDT di reso). Ogni struttura ha i suoi.
          </Text>
          <SimpleGrid cols={{ base: 1, sm: 2 }}>
            {CAMPI_SOCIETA.map((c) => (
              <TextInput
                key={c.campo}
                label={c.etichetta}
                placeholder={c.esempio}
                value={societa[c.campo]}
                onChange={(e) => setSocieta({ ...societa, [c.campo]: e.currentTarget.value })}
                size="md"
              />
            ))}
          </SimpleGrid>
        </Fieldset>
        {struttura && gestisceAnagrafica && (
          <Switch label="Attiva" checked={attivo} onChange={(e) => setAttivo(e.currentTarget.checked)} />
        )}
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
