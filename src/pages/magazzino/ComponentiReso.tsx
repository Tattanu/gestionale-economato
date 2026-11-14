import { Autocomplete, Group, NumberInput, Paper, Select, Text, TextInput } from '@mantine/core';
import { useQuery } from '@powersync/react';
import { SelectConNuovo } from '../../components/SelectConNuovo';
import { creaMotivoDistruzione, useMotiviDistruzione } from '../../lib/dati/elenchi';
import { data as fData, euro } from '../../lib/formato';
import { useSessione } from '../../lib/sessione';
import type { Trasporto } from '../../lib/dati/trasporto';

// Fase 3f — DDT di reso al fornitore e distruzione (decisioni del 15/10 e del 27/10/2026):
// fattura d'acquisto facoltativa, dati di trasporto completi ma mai obbligatori, motivo della distruzione.

interface FatturaAcquisto {
  id: string;
  numero: string;
  data: string;
  imponibile: string;
}

/** Fattura d'acquisto del reso (facoltativa): fatture caricate dello stesso fornitore, le più recenti prima. */
export function SceltaFattura({ strutturaId, fornitoreId, value, onChange, disabled }: {
  strutturaId: string; fornitoreId: string | null; value: string | null; onChange: (id: string | null) => void; disabled?: boolean;
}) {
  const { data: fatture } = useQuery<FatturaAcquisto>(
    `SELECT id, numero, data, imponibile FROM fatture
      WHERE struttura_id = ? AND fornitore_id = ? AND tipo_documento <> 'TD04' AND stato = 'caricata' ORDER BY data DESC LIMIT 200`,
    [strutturaId, fornitoreId ?? ''],
  );
  return (
    <Select
      label="Fattura d'acquisto (facoltativa)"
      data-aiuto="reso.fattura"
      data-invio="testa"
      description={fornitoreId ? 'Escono prima i lotti di questa fattura, al loro costo' : 'Prima scegli il fornitore'}
      placeholder="nessuna: esce in FIFO/FEFO"
      data={fatture.map((f) => ({ value: f.id, label: `n. ${f.numero} del ${fData(f.data)} · ${euro(f.imponibile)}` }))}
      value={value}
      onChange={onChange}
      searchable
      clearable
      disabled={disabled || !fornitoreId}
      nothingFoundMessage="Nessuna fattura caricata di questo fornitore"
      size="md"
    />
  );
}

/** Dati di trasporto del DDT di reso: tutti facoltativi, il reso si emette comunque. */
export function CampiTrasporto({ valore, onChange, disabled, suggerimenti }: {
  valore: Trasporto; onChange: (t: Trasporto) => void; disabled?: boolean;
  /** indirizzi e trasportatori usati nei resi precedenti dello stesso fornitore */
  suggerimenti: { indirizzi: string[]; trasportatori: string[] };
}) {
  const campo = (k: keyof Trasporto) => ({
    value: valore[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange({ ...valore, [k]: e.currentTarget.value }),
    disabled,
    size: 'md' as const,
  });
  return (
    <Paper withBorder p="md" data-aiuto="reso.trasporto">
      <Text fw={600}>Dati di trasporto</Text>
      <Text size="sm" c="dimmed" mb="xs">
        Vanno sul DDT stampato che accompagna la merce. Nessuno è obbligatorio: se non li hai, il reso si emette lo stesso.
      </Text>
      <Group grow wrap="wrap" align="start">
        <Autocomplete
          label="Destinatario: indirizzo"
          description="Dove va la merce (sede o magazzino del fornitore)"
          data={suggerimenti.indirizzi}
          value={valore.indirizzo_destinatario}
          onChange={(v) => onChange({ ...valore, indirizzo_destinatario: v })}
          disabled={disabled}
          size="md"
        />
        <TextInput label="Causale del trasporto" {...campo('causale_trasporto')} />
        <Autocomplete
          label="Trasportatore"
          description="Chi porta la merce: vettore, il fornitore stesso o noi"
          data={[...new Set(['Mittente', 'Destinatario (il fornitore)', ...suggerimenti.trasportatori])]}
          value={valore.trasportatore}
          onChange={(v) => onChange({ ...valore, trasportatore: v })}
          disabled={disabled}
          size="md"
        />
      </Group>
      <Group grow wrap="wrap" align="start" mt="sm">
        <TextInput label="Data e ora del ritiro" type="datetime-local" {...campo('ritiro_il')} />
        <NumberInput
          label="Colli"
          min={0}
          allowDecimal={false}
          value={valore.colli}
          onChange={(v) => onChange({ ...valore, colli: String(v ?? '') })}
          disabled={disabled}
          size="md"
        />
        <TextInput label="Peso" placeholder="es. 12 kg" {...campo('peso')} />
        <Autocomplete
          label="Aspetto dei beni"
          data={['Cartoni', 'Casse', 'Sacchi', 'Pallet', 'Sfuso', 'Confezioni integre']}
          value={valore.aspetto_beni}
          onChange={(v) => onChange({ ...valore, aspetto_beni: v })}
          disabled={disabled}
          size="md"
        />
        <Select
          label="Porto"
          data={['Franco', 'Assegnato']}
          value={valore.porto || null}
          onChange={(v) => onChange({ ...valore, porto: v ?? '' })}
          clearable
          disabled={disabled}
          size="md"
        />
      </Group>
    </Paper>
  );
}

/** Motivo della distruzione: elenco con voci create al volo (decisione del 27/10/2026). */
export function CampoMotivo({ value, onChange, disabled }: { value: string | null; onChange: (id: string | null) => void; disabled?: boolean }) {
  const { utenteId } = useSessione();
  const motivi = useMotiviDistruzione();
  return (
    <SelectConNuovo
      label="Motivo della distruzione"
      data-aiuto="distruzione.motivo"
      data-invio="testa"
      description="Perché la merce si elimina; per i dettagli usa le note"
      searchable
      selectFirstOptionOnChange
      data={motivi}
      value={value}
      onChange={onChange}
      disabled={disabled}
      size="md"
      nuovaVoce={{ titolo: 'Nuovo motivo di distruzione', crea: (t) => creaMotivoDistruzione(t, utenteId!) }}
    />
  );
}
