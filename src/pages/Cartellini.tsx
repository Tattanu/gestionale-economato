import {
  Alert, Badge, Button, Checkbox, Chip, ColorInput, FileButton, Group, Image, Menu, Modal, NumberInput, Paper,
  SegmentedControl, Select, SimpleGrid, Stack, Switch, Text, TextInput, Title,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useEffect, useState } from 'react';
import { AnteprimaCartellino } from '../components/AnteprimaCartellino';
import { TabellaDati, type Colonna } from '../components/TabellaDati';
import { PIATTO_ESEMPIO } from '../lib/cartellini/disegno';
import {
  descriviModello, griglia, MISURE, PREIMPOSTAZIONI, type Colori, type ImpostazioniCartellino,
} from '../lib/cartellini/impostazioni';
import { preparaLogo, salvaColori, salvaLogo, useAspettoCartellini, useModelliCartellino, type ModelloCartellino } from '../lib/dati/cartellini';
import { aggiorna, inserisci } from '../lib/scrittura';
import { useSessione } from '../lib/sessione';

// Fase 5d — pagina dell'amministratore: modelli dei cartellini stampati, logo e colori del gruppo
// (decisioni del 05/12/2026: tutto all'amministratore, uguale per tutto il gruppo). Editor con anteprima dal vivo.

export function Cartellini() {
  const { ruolo, utenteId } = useSessione();
  const modelli = useModelliCartellino();
  const { logo, colori } = useAspettoCartellini();
  const [scheda, setScheda] = useState<{ id: string | null; nome: string; impostazioni: ImpostazioniCartellino; attivo: boolean } | null>(null);

  if (ruolo !== 'amministratore' || !utenteId) {
    return <Alert color="blue">Modelli, logo e colori dei cartellini li decide l’amministratore.</Alert>;
  }

  const colonne: Colonna<ModelloCartellino>[] = [
    { chiave: 'nome', titolo: 'Modello', valore: (m) => m.nome, filtro: 'testo', sempre: true },
    { chiave: 'misura', titolo: 'Misura e lati', valore: (m) => descriviModello(m.impostazioni) },
    { chiave: 'stato', titolo: 'Stato', valore: (m) => (m.attivo ? 'In uso' : 'Tolto'), filtro: 'elenco',
      mostra: (m) => <Badge color={m.attivo ? 'green' : 'gray'} variant="light">{m.attivo ? 'In uso' : 'Tolto'}</Badge> },
  ];

  return (
    <Stack>
      <Group justify="space-between" wrap="wrap">
        <Title order={2}>Modelli dei cartellini</Title>
        <Menu position="bottom-end">
          <Menu.Target>
            <Button data-aiuto="cartellini.nuovo">＋ Nuovo modello</Button>
          </Menu.Target>
          <Menu.Dropdown>
            <Menu.Label>Parti da una preimpostazione</Menu.Label>
            {PREIMPOSTAZIONI.map((p) => (
              <Menu.Item key={p.nome} onClick={() => setScheda({ id: null, nome: p.nome, impostazioni: { ...p.impostazioni }, attivo: true })}>
                {p.nome} <Text span size="xs" c="dimmed">· {griglia(p.impostazioni).perFoglio} per foglio</Text>
              </Menu.Item>
            ))}
          </Menu.Dropdown>
        </Menu>
      </Group>
      <Text size="sm" c="dimmed">
        I cartellini del buffet si stampano dal Libro allergeni («Stampa i cartellini»). Qui l’amministratore prepara i modelli e
        sceglie logo e colori, uguali per tutto il gruppo. Senza modelli, alla stampa si scelgono le preimpostazioni.
      </Text>

      <LogoEColori logo={logo} colori={colori} utenteId={utenteId} />

      <TabellaDati
        id="modelli-cartellino"
        titolo="Modelli dei cartellini"
        colonne={colonne}
        righe={modelli}
        chiave={(m) => m.id}
        onRiga={(m) => setScheda({ id: m.id, nome: m.nome, impostazioni: m.impostazioni, attivo: m.attivo })}
        vuoto="Nessun modello: «＋ Nuovo modello» per crearne uno da una preimpostazione."
      />

      {scheda && (
        <EditorModello
          iniziale={scheda} colori={colori} logo={logo} utenteId={utenteId} onChiudi={() => setScheda(null)}
        />
      )}
    </Stack>
  );
}

function LogoEColori({ logo, colori, utenteId }: { logo: ReturnType<typeof useAspettoCartellini>['logo']; colori: Colori; utenteId: string }) {
  const [c, setC] = useState<Colori>(colori);
  useEffect(() => setC(colori), [colori]);
  const cambiati = c.sfondo !== colori.sfondo || c.testo !== colori.testo || c.accento !== colori.accento;
  const carica = async (file: File | null) => {
    if (!file) return;
    try {
      await salvaLogo(await preparaLogo(file), utenteId);
      notifications.show({ color: 'green', message: 'Logo salvato.' });
    } catch (e) {
      notifications.show({ color: 'red', message: (e as Error).message });
    }
  };
  const valido = (s: string) => /^#[0-9a-f]{6}$/i.test(s);
  return (
    <Paper withBorder p="md" data-aiuto="cartellini.aspetto">
      <Title order={4} mb="xs">Logo e colori del gruppo</Title>
      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        <Stack gap="xs">
          {logo ? <Image src={logo.immagine} alt="Logo dei cartellini" h={70} w="auto" fit="contain" /> : <Text size="sm" c="dimmed">Nessun logo.</Text>}
          <Group gap="xs">
            <FileButton onChange={carica} accept="image/png,image/jpeg">
              {(p) => <Button variant="light" {...p}>{logo ? 'Cambia il logo' : 'Carica il logo'}</Button>}
            </FileButton>
            {logo && <Button variant="subtle" color="red" onClick={() => void salvaLogo(null, utenteId)}>Togli il logo</Button>}
          </Group>
          <Text size="xs" c="dimmed">PNG o JPG; il programma lo riduce da solo. Meglio con lo sfondo trasparente (PNG).</Text>
        </Stack>
        <Stack gap="xs">
          <ColorInput label="Sfondo del cartellino" value={c.sfondo} onChange={(v) => setC({ ...c, sfondo: v })} format="hex" />
          <ColorInput label="Testo" value={c.testo} onChange={(v) => setC({ ...c, testo: v })} format="hex" />
          <ColorInput label="Cerchi degli allergeni e bordo" value={c.accento} onChange={(v) => setC({ ...c, accento: v })} format="hex" />
          <Group>
            <Button color="green" disabled={!cambiati || !valido(c.sfondo) || !valido(c.testo) || !valido(c.accento)}
              onClick={async () => {
                await salvaColori(c, utenteId);
                notifications.show({ color: 'green', message: 'Colori salvati.' });
              }}>Salva i colori</Button>
          </Group>
        </Stack>
      </SimpleGrid>
    </Paper>
  );
}

function EditorModello({ iniziale, colori, logo, utenteId, onChiudi }: {
  iniziale: { id: string | null; nome: string; impostazioni: ImpostazioniCartellino; attivo: boolean };
  colori: Colori; logo: ReturnType<typeof useAspettoCartellini>['logo']; utenteId: string; onChiudi: () => void;
}) {
  const [nome, setNome] = useState(iniziale.nome);
  const [i, setI] = useState<ImpostazioniCartellino>(iniziale.impostazioni);
  const { data: lingueDb } = useQuery<{ codice: string; nome: string }>('SELECT codice, nome FROM lingue WHERE attivo = 1 ORDER BY ordine, nome');
  const cambia = <K extends keyof ImpostazioniCartellino>(k: K, v: ImpostazioniCartellino[K]) => setI((x) => ({ ...x, [k]: v }));
  const g = griglia(i);

  const salva = async (attivo = iniziale.attivo) => {
    const dati = { nome: nome.trim(), impostazioni: JSON.stringify(i), attivo: attivo ? 1 : 0 };
    if (iniziale.id) await aggiorna('modelli_cartellino', iniziale.id, utenteId, dati);
    else await inserisci('modelli_cartellino', utenteId, { ...dati, ordine: 100 });
    notifications.show({ color: 'green', message: attivo ? `Modello «${dati.nome}» salvato.` : `Modello «${dati.nome}» tolto.` });
    onChiudi();
  };

  return (
    <Modal opened onClose={onChiudi} title={iniziale.id ? 'Modello di cartellino' : 'Nuovo modello di cartellino'} size="xl">
      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="lg">
        <Stack gap="sm">
          <TextInput label="Nome del modello" value={nome} onChange={(e) => setNome(e.currentTarget.value)} required data-aiuto="cartellini.nome" />
          <Group grow data-aiuto="cartellini.misura">
            <NumberInput label="Larghezza (mm)" value={i.larghezza} min={MISURE.larghezzaMin} max={MISURE.larghezzaMax}
              onChange={(v) => typeof v === 'number' && cambia('larghezza', Math.min(MISURE.larghezzaMax, Math.max(MISURE.larghezzaMin, Math.round(v))))} />
            <NumberInput label="Altezza (mm)" value={i.altezza} min={MISURE.altezzaMin} max={MISURE.altezzaMax}
              onChange={(v) => typeof v === 'number' && cambia('altezza', Math.min(MISURE.altezzaMax, Math.max(MISURE.altezzaMin, Math.round(v))))} />
          </Group>
          <div data-aiuto="cartellini.lati">
            <Text size="sm" fw={500}>Lati</Text>
            <SegmentedControl fullWidth value={i.lati} onChange={(v) => cambia('lati', v as ImpostazioniCartellino['lati'])}
              data={[{ value: 'uno', label: 'Un lato' }, { value: 'tenda', label: 'A tenda' }, { value: 'fronte_retro', label: 'Fronte e retro' }]} />
            <Text size="xs" c="dimmed" mt={4}>
              {i.lati === 'tenda'
                ? 'Alto il doppio: si piega a metà e si legge dai due lati del buffet. Va con qualsiasi stampante.'
                : i.lati === 'fronte_retro'
                  ? 'Seconda pagina con il retro: stampa fronte e retro girando il foglio sul lato lungo.'
                  : 'Un solo lato stampato, per i porta-cartellini.'}
              {' '}{g.perFoglio} per foglio A4 ({g.colonne} × {g.righe}).
            </Text>
          </div>
          <div data-aiuto="cartellini.logo">
            <Text size="sm" fw={500}>Logo</Text>
            <SegmentedControl fullWidth value={i.logo} onChange={(v) => cambia('logo', v as ImpostazioniCartellino['logo'])}
              data={[{ value: 'sopra', label: 'Sopra' }, { value: 'sinistra', label: 'A sinistra' }, { value: 'nessuno', label: 'Nessuno' }]} />
            {!logo && i.logo !== 'nessuno' && <Text size="xs" c="orange" mt={4}>Il logo del gruppo non è ancora caricato.</Text>}
          </div>
          <div data-aiuto="cartellini.allergeni">
            <Text size="sm" fw={500}>Allergeni</Text>
            <SegmentedControl fullWidth value={i.allergeni} onChange={(v) => cambia('allergeni', v as ImpostazioniCartellino['allergeni'])}
              data={[{ value: 'numero_nome', label: 'Numero e nome' }, { value: 'numero', label: 'Solo numero' }, { value: 'nome', label: 'Solo nome' }]} />
          </div>
          <Select label="Carattere" value={i.carattere} allowDeselect={false} onChange={(v) => v && cambia('carattere', v as ImpostazioniCartellino['carattere'])}
            data={[{ value: 'helvetica', label: 'Senza grazie (come Arial)' }, { value: 'times', label: 'Con grazie (come Times)' }, { value: 'courier', label: 'Macchina da scrivere' }]} />
          <div data-aiuto="cartellini.lingue">
            <Text size="sm" fw={500} mb={4}>Lingue</Text>
            <Group gap="xs">
              <Chip checked disabled size="sm">Italiano</Chip>
              <Chip.Group multiple value={i.lingue} onChange={(v) => cambia('lingue', lingueDb.map((l) => l.codice).filter((c) => v.includes(c)))}>
                {lingueDb.map((l) => <Chip key={l.codice} value={l.codice} size="sm">{l.nome}</Chip>)}
              </Chip.Group>
            </Group>
          </div>
          <Switch label="Bordo colorato" checked={i.bordo} onChange={(e) => cambia('bordo', e.currentTarget.checked)} />
          <Switch label="Riga in fondo «Per informazioni sugli allergeni rivolgersi al personale»" checked={i.piede} onChange={(e) => cambia('piede', e.currentTarget.checked)} />
          <Checkbox label="Segni di taglio sul foglio" checked={i.segniTaglio} onChange={(e) => cambia('segniTaglio', e.currentTarget.checked)} />
        </Stack>
        <Stack gap="xs" data-aiuto="cartellini.anteprima">
          <Text size="sm" fw={500}>Anteprima</Text>
          <AnteprimaCartellino impostazioni={i} colori={colori} logo={logo} piatto={PIATTO_ESEMPIO} />
          <Text size="xs" c="dimmed">{descriviModello(i)}. Il cartellino stampato è uguale all’anteprima.</Text>
        </Stack>
      </SimpleGrid>
      <Group justify="space-between" mt="lg">
        {iniziale.id ? (
          iniziale.attivo
            ? <Button variant="light" color="red" onClick={() => void salva(false)}>Togli il modello</Button>
            : <Button variant="light" onClick={() => void salva(true)}>Rimetti in uso</Button>
        ) : <span />}
        <Group>
          <Button variant="default" onClick={onChiudi}>Annulla</Button>
          <Button color="green" disabled={!nome.trim()} onClick={() => void salva()}>Salva</Button>
        </Group>
      </Group>
    </Modal>
  );
}
