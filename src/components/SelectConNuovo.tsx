import { Alert, Button, Group, Modal, Select, Stack, Text, TextInput, type SelectProps } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useState, type ReactNode } from 'react';
import { confrontaVoce, normalizzaVoce, pulisciVoce } from '../lib/vociElenco';

const NUOVA = '__nuova_voce__';
const SUGGERIMENTO = '__suggerimento__';

export type NuovaVoce = {
  /** titolo della finestra, es. «Nuova categoria merceologica» */
  titolo: string;
  maiuscolo?: boolean;
  /** campi in più nella finestra (es. il tipo del reparto) */
  campi?: ReactNode;
  /** crea la voce e restituisce il valore da scegliere; un errore si mostra nella finestra */
  crea: (testo: string) => Promise<string>;
};

type Voce = { value: string; label: string };

type Props = Omit<SelectProps, 'data' | 'onChange' | 'value'> & {
  data: (Voce | string)[];
  value: string | null;
  onChange: (valore: string | null) => void;
  /** se manca (ruolo che non può creare) è un menu normale */
  nuovaVoce?: NuovaVoce;
};

/**
 * Menu a tendina che, se la voce non c'è, la fa creare senza lasciare la maschera:
 * si scrive il nome, si sceglie «＋ Crea …» (anche con frecce e Invio), si conferma.
 */
export function SelectConNuovo({ data, value, onChange, nuovaVoce, onSearchChange, ...resto }: Props) {
  const [cerca, setCerca] = useState('');
  const [finestra, setFinestra] = useState<string | null>(null);
  const voci: Voce[] = data.map((d) => (typeof d === 'string' ? { value: d, label: d } : d));

  if (!nuovaVoce) return <Select {...resto} data={voci} value={value} onChange={onChange} onSearchChange={onSearchChange} />;

  const testo = cerca.trim();
  const esiste = testo !== '' && voci.some((v) => normalizzaVoce(v.label) === normalizzaVoce(testo));
  const corrisponde = (label: string, search: string) => {
    const s = normalizzaVoce(search);
    return !s || normalizzaVoce(label).includes(s);
  };
  // «＋ Crea» non si evidenzia mai da sola: Invio scritto in fretta (o con l'elenco non ancora pronto)
  // non apre la finestra per sbaglio; per creare si scende con la freccia e si preme Invio
  const nessunaVoce = !voci.some((v) => corrisponde(v.label, cerca));
  const extra: (Voce & { disabled?: boolean })[] =
    testo && !esiste
      ? [{ value: NUOVA, label: `＋ Crea «${pulisciVoce(testo, nuovaVoce.maiuscolo)}»` }]
      : [{ value: SUGGERIMENTO, label: 'Non c\'è? Scrivi il nome e scegli «＋ Crea»', disabled: true }];

  return (
    <>
      <Select
        {...resto}
        data={[...voci, ...extra]}
        value={value}
        onChange={(v) => {
          if (v === NUOVA) setFinestra(pulisciVoce(testo, nuovaVoce.maiuscolo));
          else if (v !== SUGGERIMENTO) onChange(v);
        }}
        onSearchChange={(s) => {
          setCerca(s);
          onSearchChange?.(s);
        }}
        searchable
        selectFirstOptionOnChange={Boolean(resto.selectFirstOptionOnChange) && !nessunaVoce}
        filter={({ options, search }) =>
          (options as Voce[]).filter((o) => o.value === NUOVA || o.value === SUGGERIMENTO || corrisponde(o.label, search))
        }
      />
      {finestra !== null && (
        <FinestraNuovaVoce
          iniziale={finestra}
          nuovaVoce={nuovaVoce}
          esistenti={voci}
          onScegli={(v) => {
            setFinestra(null);
            onChange(v);
          }}
          onChiudi={() => setFinestra(null)}
        />
      )}
    </>
  );
}

function FinestraNuovaVoce({ iniziale, nuovaVoce, esistenti, onScegli, onChiudi }: {
  iniziale: string;
  nuovaVoce: NuovaVoce;
  esistenti: Voce[];
  onScegli: (valore: string) => void;
  onChiudi: () => void;
}) {
  const [testo, setTesto] = useState(iniziale);
  const [errore, setErrore] = useState<string | null>(null);
  const [attesa, setAttesa] = useState(false);
  const pulito = pulisciVoce(testo, nuovaVoce.maiuscolo);
  const { uguale, simili } = confrontaVoce(pulito, esistenti.map((v) => v.label));
  const valoreDi = (label: string) => esistenti.find((v) => v.label === label)!.value;

  const crea = async () => {
    if (!pulito) return setErrore('Scrivi il nome.');
    if (uguale) return;
    setAttesa(true);
    setErrore(null);
    try {
      const valore = await nuovaVoce.crea(pulito);
      notifications.show({ color: 'green', message: `Creata la voce «${pulito}»: vale per tutte le strutture.` });
      onScegli(valore);
    } catch (e) {
      setErrore((e as Error).message);
    } finally {
      setAttesa(false);
    }
  };

  return (
    <Modal opened onClose={onChiudi} title={nuovaVoce.titolo} size="md">
      {/* i tasti restano nella finestra: Ctrl+Invio non salva il documento sotto */}
      <Stack onKeyDown={(e) => e.stopPropagation()} data-aiuto="voce.nuova">
        <TextInput
          label="Nome"
          value={testo}
          onChange={(e) => setTesto(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void crea();
            }
          }}
          description={nuovaVoce.maiuscolo ? 'Si salva in maiuscolo' : undefined}
          autoFocus
          data-autofocus
          size="md"
        />
        {nuovaVoce.campi}
        {uguale && (
          <Alert color="red">
            Esiste già «{uguale}».{' '}
            <Button size="compact-sm" variant="light" onClick={() => onScegli(valoreDi(uguale))}>Usa «{uguale}»</Button>
          </Alert>
        )}
        {!uguale && simili.length > 0 && (
          <Alert color="orange" title="Forse cercavi…">
            <Stack gap={6}>
              <Group gap={6}>
                {simili.map((s) => (
                  <Button key={s} size="compact-sm" variant="light" color="orange" onClick={() => onScegli(valoreDi(s))}>{s}</Button>
                ))}
              </Group>
              <Text size="sm">Se è un'altra cosa puoi crearla lo stesso.</Text>
            </Stack>
          </Alert>
        )}
        <Text size="sm" c="dimmed">La voce nuova vale subito per tutte le strutture; solo l'amministratore può rinominarla o disattivarla.</Text>
        {errore && <Alert color="red">{errore}</Alert>}
        <Group justify="flex-end">
          <Button variant="default" onClick={onChiudi} size="md">Annulla</Button>
          <Button onClick={crea} loading={attesa} disabled={!pulito || Boolean(uguale)} size="md">＋ Crea</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
