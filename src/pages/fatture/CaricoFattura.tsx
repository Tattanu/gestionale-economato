import {
  Alert, Badge, Button, Checkbox, Group, Modal, Paper, SegmentedControl, SimpleGrid, Stack, Switch, Text, TextInput, Title,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@powersync/react';
import { useMemo, useState } from 'react';
import { CercaArticolo, type ArticoloScelto } from '../../components/CercaArticolo';
import { SelectConNuovo } from '../../components/SelectConNuovo';
import { creaCategoria, creaUnita, useCategorie, useUnita } from '../../lib/dati/elenchi';
import { Big, leggiInput, perDatabase } from '../../lib/decimale';
import {
  abbina, chiaveRiga, codiceArticoloNuovo, dataCarico, fattoreDaUnita, pianoCarico, propostaTipoRiga,
  type Abbinamento, type ArticoloBase, type Corrispondenza, type RigaDecisa, type RigaPerCarico, type TipoRiga,
} from '../../lib/fatture/carico';
import { abbinaDdt, ddtCitati, type RigaDdt, type RigaFatturaDdt } from '../../lib/fatture/ddt';
import { approvaArticolo, caricaFattura } from '../../lib/fatture/salvaCarico';
import { db } from '../../lib/powersync/db';
import { data as fData, euro, numero, prezzo as fPrezzo, quantita as fQuantita } from '../../lib/formato';
import { useListiniValidi, usePrezziFornitore } from '../../lib/dati/listini';
import {
  confronta, percentuale, prezzoDiListino, prezzoEffettivo, ultimoPrezzoPagato, type Confronto, type PrezzoPagato,
} from '../../lib/listini/riferimento';
import { useSessione } from '../../lib/sessione';
import { NonAListino, NonAListinoRiga } from './NonAListino';

// Fase 3b — abbinamento delle righe agli articoli e carico in magazzino (pagina della fattura).

export interface FatturaPerCarico {
  id: string;
  struttura_id: string;
  fornitore_id: string;
  numero: string;
  data: string;
  imponibile: string;
  fornitore: string;
  sigla: string;
}

const numeroBreve = (v: string) => numero(v, 4).replace(/,?0+$/, '');

interface DdtAperto {
  id: string;
  numero_ddt: string;
  data: string;
}
interface RigaDdtDb {
  id: string;
  documento_id: string;
  articolo_id: string;
  quantita: string;
  unita: string;
  um_uscita: string;
  fattore_conversione: string;
  codice: string;
  descrizione: string;
}

export function CaricoFattura({ fattura }: { fattura: FatturaPerCarico }) {
  const { utenteId } = useSessione();
  const { data: righe } = useQuery<RigaPerCarico & { prezzo_unitario: string; ddt_numero: string | null }>(
    `SELECT id, numero_linea, tipo_cessione, codice, descrizione, quantita, unita_misura, prezzo_unitario, prezzo_totale, ddt_data, ddt_numero
       FROM righe_fattura WHERE fattura_id = ? ORDER BY numero_linea`,
    [fattura.id],
  );
  // Fase 3c: prezzo di riferimento (listino valido alla data della fattura, altrimenti ultimo prezzo pagato)
  const listiniValidi = useListiniValidi(fattura.struttura_id, fattura.fornitore_id);
  const prezziListino = usePrezziFornitore(fattura.fornitore_id);
  const { data: soglie } = useQuery<{ soglia: string }>('SELECT soglia_prezzo_percento AS soglia FROM strutture WHERE id = ?', [fattura.struttura_id]);
  const { data: pagati } = useQuery<PrezzoPagato>(
    `SELECT rf.fattura_id, f.numero, f.data, f.creato_il, rf.codice, rf.unita_misura, rf.quantita, rf.prezzo_unitario, rf.prezzo_totale
       FROM righe_fattura rf JOIN fatture f ON f.id = rf.fattura_id
      WHERE f.fornitore_id = ? AND f.stato <> 'annullata' AND f.tipo_documento <> 'TD04' AND rf.codice IS NOT NULL
        AND coalesce(rf.tipo_riga, 'merce') = 'merce'`,
    [fattura.fornitore_id],
  );
  const soglia = soglie[0]?.soglia ?? '2';
  const [visti, setVisti] = useState<Record<string, boolean>>({});
  const [noteAnomalia, setNoteAnomalia] = useState<Record<string, string>>({});
  const { data: corr } = useQuery<Corrispondenza & { chiave: string }>(
    'SELECT chiave, articolo_id, unita_fornitore, fattore FROM codici_fornitore WHERE fornitore_id = ? AND attivo = 1',
    [fattura.fornitore_id],
  );
  const { data: articoli } = useQuery<ArticoloBase & { da_ddt: number }>(
    `SELECT id, codice, descrizione, um_acquisto, um_uscita, fattore_conversione, da_ddt FROM articoli
      WHERE codice LIKE ? OR id IN (SELECT articolo_id FROM codici_fornitore WHERE fornitore_id = ?)`,
    [`%-${fattura.sigla}`, fattura.fornitore_id],
  );
  // Fase 3d: DDT dello stesso fornitore ancora senza fattura e DDT citati dalla fattura
  const { data: citati } = useQuery<{ ddt: string }>('SELECT ddt FROM fatture WHERE id = ?', [fattura.id]);
  const { data: ddtAperti } = useQuery<DdtAperto>(
    `SELECT id, numero_ddt, data FROM documenti
      WHERE tipo = 'carico_ddt' AND struttura_id = ? AND fornitore_id = ? AND annullato = 0 AND fattura_id IS NULL
      ORDER BY data, creato_il`,
    [fattura.struttura_id, fattura.fornitore_id],
  );
  const { data: righeDdtDb } = useQuery<RigaDdtDb>(
    `SELECT rd.id, rd.documento_id, rd.articolo_id, rd.quantita, rd.unita, a.um_uscita, a.fattore_conversione, a.codice, a.descrizione
       FROM righe_documento rd JOIN articoli a ON a.id = rd.articolo_id JOIN documenti d ON d.id = rd.documento_id
      WHERE d.tipo = 'carico_ddt' AND d.struttura_id = ? AND d.fornitore_id = ? AND d.annullato = 0 AND d.fattura_id IS NULL
        AND rd.annullata = 0`,
    [fattura.struttura_id, fattura.fornitore_id],
  );
  const [sceltiDdt, setSceltiDdt] = useState<Record<string, boolean>>({});
  const [tipi, setTipi] = useState<Record<string, TipoRiga>>({});
  const [date, setDate] = useState<Record<string, string>>({});
  const [approva, setApprova] = useState<RigaPerCarico | null>(null);
  const [attesa, setAttesa] = useState(false);

  const ricordati = useMemo(() => new Map(corr.map((c) => [c.chiave, c])), [corr]);
  const perCodice = useMemo(() => new Map(articoli.map((a) => [a.codice, a])), [articoli]);
  const perId = useMemo(() => new Map(articoli.map((a) => [a.id, a])), [articoli]);

  const decise = righe.map((r) => {
    const tipo = tipi[r.id] ?? propostaTipoRiga(r);
    const ab: Abbinamento | null = tipo === 'merce' ? abbina(r, fattura.sigla, ricordati, perCodice) : null;
    const art = ab?.stato === 'abbinata' ? perId.get(ab.articoloId) : undefined;
    const proposta = dataCarico(r, fattura.data);
    const daListino = tipo === 'merce' && r.codice ? prezzoDiListino(r.codice, fattura.data, listiniValidi, prezziListino) : null;
    const riferimento = daListino ?? (tipo === 'merce' && r.codice ? ultimoPrezzoPagato(r.codice, fattura.data, fattura.id, pagati) : null);
    const confronto: Confronto | null = tipo === 'merce' && r.codice ? confronta(r, riferimento, soglia) : null;
    return {
      r,
      ab,
      art,
      daListino,
      confronto,
      decisa: {
        ...r,
        tipo,
        articoloId: ab?.stato === 'abbinata' ? ab.articoloId : null,
        umUscita: art?.um_uscita ?? null,
        fattore: ab?.stato === 'abbinata' ? ab.fattore : null,
        data: date[proposta] ?? proposta,
      } satisfies RigaDecisa,
    };
  });
  // merce con codice non presente in nessun listino valido (gli omaggi a prezzo zero non sono da listino)
  const nonAListino = (d: (typeof decise)[number]) => d.decisa.tipo === 'merce' && Boolean(d.r.codice) && !d.daListino && !prezzoEffettivo(d.r).eq(0);
  // Fase 3d: DDT abbinati (citati dalla fattura, più quelli scelti a mano) e loro righe coperte dalla fattura
  const automatici = useMemo(() => {
    let elenco: { numero: string; data: string }[] = [];
    try {
      elenco = JSON.parse(citati[0]?.ddt ?? '[]');
    } catch {
      /* elenco dei DDT della fattura non leggibile: si sceglie a mano */
    }
    return new Set(ddtCitati(elenco, ddtAperti));
  }, [citati, ddtAperti]);
  const ddtScelti = ddtAperti.filter((d) => sceltiDdt[d.id] ?? automatici.has(d.id));
  const pianoSenzaDdt = pianoCarico(decise.map((d) => d.decisa), fattura.imponibile);
  const righeFatturaDdt: RigaFatturaDdt[] = decise
    .filter((d) => d.decisa.tipo === 'merce' && d.decisa.articoloId && pianoSenzaDdt.merceRiga.has(d.r.id))
    .map((d) => ({
      id: d.r.id, numero_linea: d.r.numero_linea, articoloId: d.decisa.articoloId!, ddt_numero: d.r.ddt_numero,
      quantita: pianoSenzaDdt.merceRiga.get(d.r.id)!.quantita, importo: pianoSenzaDdt.merceRiga.get(d.r.id)!.importo,
    }));
  const righeDdt: RigaDdt[] = righeDdtDb
    .filter((x) => ddtScelti.some((d) => d.id === x.documento_id))
    .map((x) => {
      const d = ddtScelti.find((y) => y.id === x.documento_id)!;
      const q = new Big(x.quantita);
      return {
        id: x.id, documentoId: x.documento_id, numero_ddt: d.numero_ddt, data: d.data, articoloId: x.articolo_id,
        quantita: x.unita === x.um_uscita ? q : q.times(x.fattore_conversione).round(3, Big.roundHalfUp),
      };
    });
  const abbinamento = abbinaDdt(righeFatturaDdt, righeDdt);
  const piano = pianoCarico(decise.map((d) => d.decisa), fattura.imponibile, new Set(abbinamento.coperte.keys()));
  const ddtDiRiga = (rigaId: string) => {
    const c = abbinamento.coperte.get(rigaId);
    if (!c) return null;
    const docs = [...new Set(c.righe.map((x) => righeDdt.find((y) => y.id === x.id)!.documentoId))]
      .map((id) => ddtScelti.find((d) => d.id === id)!);
    return { c, docs };
  };
  const dateProposte = [...new Set(righe.filter((r) => !abbinamento.coperte.has(r.id)).map((r) => dataCarico(r, fattura.data)))].sort();
  const daApprovare = decise.filter((d) => d.ab?.stato === 'da_approvare').length;
  // fuori listino oltre la soglia: per caricare l'operatore spunta «visto» (decisione del 19/10/2026)
  const anomalieDaVedere = decise.filter((d) => d.confronto?.stato === 'confrontato' && d.confronto.fuoriSoglia && !visti[d.r.id]).length;

  const datiConfronto = (c: Confronto | null, rigaId: string) => {
    if (!c || c.stato === 'senza_riferimento') return {};
    const base = {
      prezzo_riferimento: c.riferimento.prezzo.toFixed(8),
      riferimento_origine: c.riferimento.origine,
      riferimento_listino_id: c.riferimento.listinoId,
    };
    if (c.stato !== 'confrontato') return { ...base, scostamento_percento: null, fuori_soglia: 0, anomalia_vista: 0, nota_anomalia: null };
    return {
      ...base,
      scostamento_percento: c.scostamento.toFixed(2),
      fuori_soglia: c.fuoriSoglia ? 1 : 0,
      anomalia_vista: c.fuoriSoglia && visti[rigaId] ? 1 : 0,
      nota_anomalia: c.fuoriSoglia ? noteAnomalia[rigaId]?.trim() || null : null,
    };
  };

  const carica = async () => {
    setAttesa(true);
    try {
      const ids = await caricaFattura(
        fattura,
        piano,
        decise.map((d) => ({ rigaId: d.r.id, tipo: d.decisa.tipo, articoloId: d.decisa.articoloId, confronto: datiConfronto(d.confronto, d.r.id) })),
        utenteId!,
        ddtScelti.length
          ? {
              documenti: ddtScelti.map((d) => d.id),
              abbinamento,
              unitaUscita: new Map(righeDdtDb.map((x) => [x.id, x.um_uscita])),
            }
          : null,
      );
      const parti = [
        ids.length ? `${ids.length} ${ids.length === 1 ? 'documento' : 'documenti'} di carico` : '',
        ddtScelti.length ? `${ddtScelti.length} ${ddtScelti.length === 1 ? 'DDT abbinato' : 'DDT abbinati'} (valori della fattura)` : '',
      ].filter(Boolean);
      notifications.show({ color: 'green', message: `Fattura caricata in magazzino: ${parti.join(' e ')}.` });
    } catch (e) {
      notifications.show({ color: 'red', title: 'Carico non riuscito', message: (e as Error).message });
    } finally {
      setAttesa(false);
    }
  };

  return (
    <Paper withBorder p="md" data-testid="carico-fattura">
      <Stack>
        <Group justify="space-between" wrap="wrap">
          <Title order={3}>Carico in magazzino</Title>
          <Badge color={daApprovare ? 'orange' : 'green'} variant="light" size="lg">
            {daApprovare ? `${daApprovare} ${daApprovare === 1 ? 'riga da abbinare' : 'righe da abbinare'}` : 'tutte le righe abbinate'}
          </Badge>
        </Group>
        <Text size="sm" c="dimmed">
          Per ogni riga scegli «Merce» (entra in magazzino) o «Non di magazzino» (trasporto, contributi, sconti: costo a parte, fuori da giacenze
          e budget). Le righe di merce vanno abbinate a un articolo: quelle già viste si abbinano da sole.
        </Text>

        {(ddtAperti.length > 0 || automatici.size > 0) && (
          <Paper withBorder p="sm" data-testid="ddt-fattura" data-aiuto="carico.ddt">
            <Text fw={600} size="sm">DDT di {fattura.fornitore} ancora senza fattura</Text>
            <Text size="xs" c="dimmed" mb="xs">
              Merce già entrata con il carico da DDT. Quelli citati dalla fattura sono già spuntati; spunta gli altri che questa fattura
              paga. Le loro righe prendono quantità e prezzi della fattura (vale la fattura) e lo speso dei giorni passati si ricalcola.
            </Text>
            <Stack gap={4}>
              {ddtAperti.map((d) => (
                <Checkbox
                  key={d.id}
                  checked={sceltiDdt[d.id] ?? automatici.has(d.id)}
                  onChange={(e) => setSceltiDdt({ ...sceltiDdt, [d.id]: e.currentTarget.checked })}
                  label={`DDT n. ${d.numero_ddt} del ${fData(d.data)} · ${righeDdtDb.filter((x) => x.documento_id === d.id).length} righe${automatici.has(d.id) ? ' · citato in fattura' : ''}`}
                  aria-label={`Abbina il DDT ${d.numero_ddt}`}
                />
              ))}
            </Stack>
            {abbinamento.nonFatturate.length > 0 && (
              <Alert color="orange" mt="xs" data-testid="ddt-non-fatturate">
                {abbinamento.nonFatturate.length === 1 ? '1 riga dei DDT scelti non è' : `${abbinamento.nonFatturate.length} righe dei DDT scelti non sono`} in
                questa fattura:{' '}
                {abbinamento.nonFatturate.map((x) => {
                  const a = righeDdtDb.find((y) => y.id === x.id);
                  return `${a?.codice} ${a?.descrizione} (${fQuantita(x.quantita)} ${a?.um_uscita}, DDT ${x.numero_ddt})`;
                }).join('; ')}. Restano a valore provvisorio e l'economo le vede in «da rivedere».
              </Alert>
            )}
          </Paper>
        )}

        <NonAListino
          fattura={fattura}
          listini={listiniValidi}
          righe={decise.filter(nonAListino).map((d) => d.r)}
        />

        <Stack gap={6}>
          {decise.map(({ r, ab, art, decisa, confronto, daListino }) => (
            <Paper key={r.id} withBorder p="xs" data-testid={`riga-carico-${r.numero_linea}`}>
              <Group justify="space-between" wrap="wrap" gap="xs" align="flex-start">
                <Stack gap={2} style={{ flex: '1 1 320px' }}>
                  <Text size="sm">
                    <b>{r.numero_linea}.</b> {r.codice && <span style={{ whiteSpace: 'nowrap' }}>{r.codice} · </span>}{r.descrizione}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {r.quantita ? `${fQuantita(r.quantita)} ${r.unita_misura ?? ''} · ` : ''}{euro(r.prezzo_totale)}
                  </Text>
                  {decisa.tipo === 'merce' && ab?.stato === 'abbinata' && art && (
                    <Text size="sm" c="green.8">
                      → {art.codice} {art.descrizione}
                      {' · '}
                      <span style={{ whiteSpace: 'nowrap' }}>1 {r.unita_misura ?? 'unità'} = {numeroBreve(ab.fattore)} {art.um_uscita}</span>
                      {ab.origine === 'codice' && ' (stesso codice)'}
                    </Text>
                  )}
                  {decisa.tipo === 'merce' && ab?.stato === 'da_approvare' && (
                    <Text size="sm" c="orange.8">Da abbinare: {ab.motivo}</Text>
                  )}
                  {(() => {
                    const x = ddtDiRiga(r.id);
                    if (!x) return null;
                    const um = art?.um_uscita ?? '';
                    const q = piano.merceRiga.get(r.id)?.quantita;
                    return (
                      <Text size="sm" c={x.c.anomalia ? 'orange.8' : 'blue.8'} data-testid={`ddt-riga-${r.numero_linea}`}>
                        Merce già entrata con {x.docs.map((d) => `DDT n. ${d.numero_ddt} del ${fData(d.data)}`).join(', ')}
                        {x.c.anomalia
                          ? ` · ⚠ quantità diversa: DDT ${fQuantita(x.c.quantitaDdt)} ${um}, fattura ${q ? fQuantita(q) : ''} ${um}. Vale la fattura; l'economo lo vede in «da rivedere».`
                          : ` (${fQuantita(x.c.quantitaDdt)} ${um}): prende il prezzo della fattura.`}
                      </Text>
                    );
                  })()}
                  {decisa.tipo === 'merce' && art?.da_ddt ? (
                    <ArticoloDaDdt articolo={art} riga={r} sigla={fattura.sigla} />
                  ) : null}
                  {decisa.tipo === 'non_magazzino' && <Text size="sm" c="dimmed">Costo a parte, fuori da giacenze e budget</Text>}
                  {nonAListino({ r, decisa, daListino } as (typeof decise)[number]) && (
                    <NonAListinoRiga fattura={fattura} listini={listiniValidi} riga={r} />
                  )}
                  {confronto && (
                    <ConfrontoPrezzo
                      riga={r}
                      confronto={confronto}
                      soglia={soglia}
                      visto={Boolean(visti[r.id])}
                      onVisto={(v) => setVisti({ ...visti, [r.id]: v })}
                      nota={noteAnomalia[r.id] ?? ''}
                      onNota={(t) => setNoteAnomalia({ ...noteAnomalia, [r.id]: t })}
                    />
                  )}
                </Stack>
                <Group gap="xs">
                  <SegmentedControl
                    size="xs"
                    value={decisa.tipo}
                    onChange={(v) => setTipi({ ...tipi, [r.id]: v as TipoRiga })}
                    data={[{ value: 'merce', label: 'Merce' }, { value: 'non_magazzino', label: 'Non di magazzino' }]}
                    aria-label={`Tipo della riga ${r.numero_linea}`}
                    data-aiuto="carico.tipo"
                  />
                  {decisa.tipo === 'merce' && (
                    <Button
                      size="xs"
                      color="cyan"
                      variant={ab?.stato === 'da_approvare' ? 'filled' : 'light'}
                      onClick={() => setApprova(r)}
                      data-aiuto="carico.abbina"
                    >
                      {ab?.stato === 'da_approvare' ? 'Abbina o crea articolo' : 'Cambia'}
                    </Button>
                  )}
                </Group>
              </Group>
            </Paper>
          ))}
        </Stack>


        {dateProposte.length > 0 && (
        <Paper withBorder p="sm" bg="var(--mantine-color-default-hover)">
          <Text fw={600} size="sm" mb={4}>Data di arrivo della merce</Text>
          <Text size="xs" c="dimmed" mb="xs">Proposta dal DDT di ogni riga (senza DDT: data della fattura). Un documento di carico per ogni data.</Text>
          <SimpleGrid cols={{ base: 1, sm: 3 }}>
            {dateProposte.map((d) => (
              <TextInput
                key={d}
                type="date"
                label={righe.some((r) => r.ddt_data === d) ? `Righe del DDT del ${fData(d)}` : 'Righe senza DDT'}
                value={date[d] ?? d}
                onChange={(e) => setDate({ ...date, [d]: e.currentTarget.value || d })}
                data-aiuto="carico.data"
              />
            ))}
          </SimpleGrid>
        </Paper>
        )}

        <Group justify="space-between" wrap="wrap" align="flex-end">
          <Stack gap={2} data-testid="quadratura-carico">
            <Text size="sm">Merce in magazzino: <b>{euro(piano.merce)}</b></Text>
            <Text size="sm">Costo a parte (non di magazzino): <b>{euro(piano.nonMagazzino)}</b></Text>
            <Text size="sm">
              Imponibile della fattura: <b>{euro(fattura.imponibile)}</b>{' '}
              {piano.differenza.eq(0)
                ? <Badge color="green" variant="light">torna al centesimo</Badge>
                : <Badge color="red" variant="light">differenza {euro(piano.differenza)}</Badge>}
            </Text>
          </Stack>
          <Button
            size="lg"
            color="green"
            onClick={carica}
            loading={attesa}
            disabled={piano.errori.length > 0 || !piano.differenza.eq(0) || anomalieDaVedere > 0}
            data-aiuto="carico.carica"
          >
            Carica in magazzino
          </Button>
        </Group>
        {/* pulsante grigio: si dice sempre cosa manca per attivarlo (richiesta del 19/10/2026) */}
        {(daApprovare > 0 || anomalieDaVedere > 0 || piano.errori.length > 0 || !piano.differenza.eq(0)) && (
          <Alert color="orange" title="Per attivare «Carica in magazzino»" data-testid="cosa-manca">
            <Stack gap={4}>
              {daApprovare > 0 && (
                <Text size="sm">
                  • {daApprovare === 1 ? 'Abbina la riga' : 'Abbina le righe'}{' '}
                  {numeriRiga(decise.filter((d) => d.ab?.stato === 'da_approvare'))} a un articolo: su ciascuna premi
                  «Abbina o crea articolo» (articolo nuovo con la categoria, oppure uno già esistente).
                </Text>
              )}
              {anomalieDaVedere > 0 && (
                <Text size="sm" data-testid="anomalie-da-vedere">
                  • {anomalieDaVedere === 1 ? '1 riga ha' : `${anomalieDaVedere} righe hanno`} il prezzo fuori listino oltre la soglia
                  (righe {numeriRiga(decise.filter((d) => d.confronto?.stato === 'confrontato' && d.confronto.fuoriSoglia && !visti[d.r.id]))}):
                  controlla il riquadro arancione e spunta «Visto», con una nota se serve.
                </Text>
              )}
              {daApprovare === 0 && piano.errori.map((e) => <Text key={e} size="sm">• {e}</Text>)}
              {piano.errori.length === 0 && daApprovare === 0 && !piano.differenza.eq(0) && (
                <Text size="sm">
                  • Merce più costo a parte non tornano con l'imponibile della fattura (differenza {euro(piano.differenza)}): controlla che ogni
                  riga sia nel tipo giusto («Merce» o «Non di magazzino») e, se in alto ci sono «Controlli dei conti da guardare», leggi cosa non torna.
                </Text>
              )}
            </Stack>
          </Alert>
        )}
      </Stack>
      {approva && (
        <ApprovaRiga
          riga={approva}
          fattura={fattura}
          attuale={decise.find((d) => d.r.id === approva.id)?.art ?? null}
          onChiudi={() => setApprova(null)}
        />
      )}
    </Paper>
  );
}

function ApprovaRiga({ riga, fattura, attuale, onChiudi }: {
  riga: RigaPerCarico; fattura: FatturaPerCarico; attuale: ArticoloBase | null; onChiudi: () => void;
}) {
  const { utenteId, lavoraFatture } = useSessione();
  const categorie = useCategorie();
  const umFattura = riga.unita_misura?.trim().toUpperCase() || null;
  const [modo, setModo] = useState<'nuovo' | 'esistente'>(attuale ? 'esistente' : 'nuovo');
  // articolo nuovo
  const [codiceProdotto, setCodiceProdotto] = useState(riga.codice ?? '');
  const [descrizione, setDescrizione] = useState(riga.descrizione);
  const [categoria, setCategoria] = useState<string | null>(null);
  const [umAcquisto, setUmAcquisto] = useState(umFattura ?? 'PZ');
  const [umUscita, setUmUscita] = useState<string | null>(umFattura ?? 'PZ');
  const [fattoreNuovo, setFattoreNuovo] = useState('1');
  const [consumo, setConsumo] = useState(false);
  const [fefo, setFefo] = useState(false);
  // articolo esistente
  const [scelto, setScelto] = useState<ArticoloBase | null>(attuale);
  const [fattoreEsistente, setFattoreEsistente] = useState(() => (attuale ? numeroBreve(fattoreDaUnita(attuale, umFattura) ?? '1') : '1'));
  const [errore, setErrore] = useState<string | null>(null);
  const [attesa, setAttesa] = useState(false);

  const codiceNuovo = codiceProdotto.trim() ? codiceArticoloNuovo(codiceProdotto, fattura.sigla) : '';
  const scegli = (a: ArticoloScelto) => {
    setScelto(a);
    setFattoreEsistente(numeroBreve(fattoreDaUnita(a, umFattura) ?? '1'));
  };

  const conferma = async () => {
    setErrore(null);
    try {
      if (modo === 'nuovo') {
        const f = leggiInput(fattoreNuovo);
        if (!codiceProdotto.trim()) return setErrore('Scrivi il codice prodotto del fornitore.');
        if (!descrizione.trim()) return setErrore('Scrivi la descrizione.');
        if (!categoria) return setErrore('Scegli la categoria merceologica.');
        if (!umAcquisto.trim() || !umUscita) return setErrore('Indica le unità di misura.');
        if (!f || f.lte(0)) return setErrore('Il fattore di conversione deve essere maggiore di zero.');
        if (umAcquisto.trim().toUpperCase() === umUscita && !f.eq(1)) return setErrore('Con la stessa unità di acquisto e di uscita il fattore è 1.');
        setAttesa(true);
        await approvaArticolo({
          fornitoreId: fattura.fornitore_id, chiave: chiaveRiga(riga), codice: riga.codice, descrizione: riga.descrizione,
          unitaFornitore: umFattura, articoloId: null, fattore: perDatabase(f),
          nuovo: {
            codice: codiceNuovo, descrizione: descrizione.trim(), categoria_id: categoria, um_acquisto: umAcquisto.trim().toUpperCase(),
            um_uscita: umUscita, fattore_conversione: perDatabase(f), materiale_consumo: consumo, fefo,
          },
        }, utenteId!);
        notifications.show({ color: 'green', message: `Articolo ${codiceNuovo} creato e abbinato.` });
      } else {
        const f = leggiInput(fattoreEsistente);
        if (!scelto) return setErrore('Cerca e scegli l\'articolo.');
        if (!f || f.lte(0)) return setErrore('La conversione deve essere maggiore di zero.');
        setAttesa(true);
        await approvaArticolo({
          fornitoreId: fattura.fornitore_id, chiave: chiaveRiga(riga), codice: riga.codice, descrizione: riga.descrizione,
          unitaFornitore: umFattura, articoloId: scelto.id, nuovo: null, fattore: perDatabase(f),
        }, utenteId!);
        notifications.show({ color: 'green', message: `Riga abbinata a ${scelto.codice}.` });
      }
      onChiudi();
    } catch (e) {
      setErrore((e as Error).message);
    } finally {
      setAttesa(false);
    }
  };

  const unita = useUnita([umFattura, umAcquisto, umUscita]);
  const nuovaUnita = lavoraFatture
    ? { titolo: 'Nuova unità di misura', maiuscolo: true, crea: (t: string) => creaUnita(t, utenteId!) }
    : undefined;
  return (
    <Modal opened onClose={onChiudi} title={`Riga ${riga.numero_linea}: ${riga.descrizione}`} size="lg">
      <Stack>
        <Text size="sm" c="dimmed">
          {fattura.fornitore} · codice {riga.codice ?? '(nessuno)'} · {riga.quantita ? `${fQuantita(riga.quantita)} ${riga.unita_misura ?? ''}` : ''} ·{' '}
          {euro(riga.prezzo_totale)}. L'abbinamento si ricorda per le prossime fatture di questo fornitore.
        </Text>
        <SegmentedControl
          value={modo}
          onChange={(v) => setModo(v as 'nuovo' | 'esistente')}
          data={[{ value: 'nuovo', label: 'Articolo nuovo' }, { value: 'esistente', label: 'Articolo esistente' }]}
        />
        {modo === 'nuovo' ? (
          <>
            <Group grow wrap="wrap" align="flex-start">
              <TextInput
                label="Codice prodotto del fornitore"
                value={codiceProdotto}
                onChange={(e) => setCodiceProdotto(e.currentTarget.value)}
                disabled={Boolean(riga.codice)}
                description={codiceNuovo ? `Codice dell'articolo: ${codiceNuovo}` : 'Riga senza codice: scrivilo tu'}
              />
              <SelectConNuovo
                label="Categoria merceologica"
                data-aiuto="voce.categoria"
                data={categorie}
                value={categoria}
                onChange={setCategoria}
                required
                nuovaVoce={lavoraFatture ? { titolo: 'Nuova categoria merceologica', crea: (t) => creaCategoria(t, utenteId!) } : undefined}
              />
            </Group>
            <TextInput label="Descrizione" value={descrizione} onChange={(e) => setDescrizione(e.currentTarget.value)} required />
            <Group grow wrap="wrap" align="flex-start">
              {umFattura ? (
                <TextInput label="Unità di acquisto" description="Come in fattura" value={umAcquisto} disabled />
              ) : (
                <SelectConNuovo label="Unità di acquisto" data-aiuto="voce.unita" data={unita} value={umAcquisto} onChange={(v) => setUmAcquisto(v ?? '')} nuovaVoce={nuovaUnita} />
              )}
              <TextInput label={`1 ${umAcquisto || '…'} = … ${umUscita ?? ''}`} value={fattoreNuovo} onChange={(e) => setFattoreNuovo(e.currentTarget.value)} inputMode="decimal" />
              <SelectConNuovo label="Unità di uscita" data-aiuto="voce.unita" data={unita} value={umUscita} onChange={setUmUscita} nuovaVoce={nuovaUnita} />
            </Group>
            <Switch label="Materiale di consumo (si scarica direttamente sul suo budget)" checked={consumo} onChange={(e) => setConsumo(e.currentTarget.checked)} />
            <Switch label="FEFO: esce prima la merce che scade prima (altrimenti FIFO)" checked={fefo} onChange={(e) => setFefo(e.currentTarget.checked)} />
          </>
        ) : (
          <>
            <CercaArticolo onScelto={scegli} autoFocus />
            {scelto && (
              <Paper withBorder p="xs">
                <Text size="sm"><b>{scelto.codice}</b> {scelto.descrizione}</Text>
                <Text size="xs" c="dimmed">Unità: acquisto {scelto.um_acquisto}, uscita {scelto.um_uscita}</Text>
              </Paper>
            )}
            {scelto && (
              <TextInput
                label={`Conversione: 1 ${umFattura ?? 'unità della fattura'} = … ${scelto.um_uscita}`}
                description={fattoreDaUnita(scelto, umFattura) ? 'Proposta dalle unità dell\'articolo' : 'L\'unità della fattura non è tra quelle dell\'articolo: controlla'}
                value={fattoreEsistente}
                onChange={(e) => setFattoreEsistente(e.currentTarget.value)}
                inputMode="decimal"
              />
            )}
          </>
        )}
        {errore && <Alert color="red">{errore}</Alert>}
        <Group justify="flex-end">
          <Button variant="default" onClick={onChiudi}>Annulla</Button>
          <Button color="green" onClick={conferma} loading={attesa}>
            {modo === 'nuovo' ? 'Crea articolo e abbina' : 'Abbina'}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

/**
 * Articolo creato dal DDT (Fase 3d): la fattura ha i dati giusti, si propone di aggiornare codice e descrizione.
 * Resta lo stesso articolo (le righe del DDT restano legate); la modifica va nel registro.
 */
function ArticoloDaDdt({ articolo, riga, sigla }: { articolo: ArticoloBase; riga: RigaPerCarico; sigla: string }) {
  const { utenteId } = useSessione();
  const codice = riga.codice?.trim() ? codiceArticoloNuovo(riga.codice, sigla) : articolo.codice;
  const uguale = codice === articolo.codice && riga.descrizione.trim() === articolo.descrizione;
  const salva = async (aggiorna: boolean) => {
    try {
      if (aggiorna && codice !== articolo.codice && (await db.getOptional('SELECT id FROM articoli WHERE codice = ? AND id <> ?', [codice, articolo.id]))) {
        throw new Error(`Il codice ${codice} è già di un altro articolo.`);
      }
      const dati = aggiorna ? { codice, descrizione: riga.descrizione.trim(), da_ddt: 0 } : { da_ddt: 0 };
      const c = Object.keys(dati);
      await db.execute(
        `UPDATE articoli SET ${c.map((k) => `${k} = ?`).join(', ')}, modificato_il = ?, modificato_da = ? WHERE id = ?`,
        [...c.map((k) => dati[k as keyof typeof dati]), new Date().toISOString(), utenteId, articolo.id],
      );
      notifications.show({ color: 'green', message: aggiorna ? `Articolo aggiornato: ${codice}.` : 'Articolo confermato così.' });
    } catch (e) {
      notifications.show({ color: 'red', message: (e as Error).message });
    }
  };
  return (
    <Paper p={6} withBorder style={{ borderColor: 'var(--mantine-color-blue-6)' }} data-testid={`articolo-da-ddt-${riga.numero_linea}`}>
      <Text size="sm" fw={600}>Articolo creato dal DDT: completalo con i dati della fattura</Text>
      {uguale ? (
        <Text size="xs" c="dimmed">Codice e descrizione coincidono già con la fattura.</Text>
      ) : (
        <Text size="xs">
          Ora: {articolo.codice} · {articolo.descrizione} → dalla fattura: <b>{codice} · {riga.descrizione}</b>
        </Text>
      )}
      <Group gap="xs" mt={4}>
        {!uguale && <Button size="compact-sm" color="green" onClick={() => salva(true)} data-aiuto="carico.articolo-ddt">Aggiorna con i dati della fattura</Button>}
        <Button size="compact-sm" variant="default" onClick={() => salva(false)}>{uguale ? 'Conferma' : 'Lascia così'}</Button>
      </Group>
    </Paper>
  );
}

/** Prezzo unitario leggibile: al massimo 4 decimali, con il simbolo ("2,2326 €", "2,40 €"). */
const euroUnitario = (v: Big) => `${fPrezzo(v.round(4, Big.roundHalfUp))} €`;

/** Sotto la riga: prezzo pagato contro riferimento; fuori soglia in arancione con «Visto» e nota. */
function ConfrontoPrezzo({ riga, confronto: c, soglia, visto, onVisto, nota, onNota }: {
  riga: RigaPerCarico; confronto: Confronto; soglia: string; visto: boolean; onVisto: (v: boolean) => void; nota: string; onNota: (t: string) => void;
}) {
  if (c.stato === 'senza_riferimento') return null;
  const rif = c.riferimento;
  const fonte = rif.origine === 'listino' ? `Listino «${rif.fonte}» dal ${fData(rif.dal)}` : `Ultimo prezzo pagato (${rif.fonte} del ${fData(rif.dal)})`;
  const prezzoRif = `${euroUnitario(rif.prezzo)}${rif.unita ? ` / ${rif.unita}` : ''}`;
  if (c.stato === 'unita_diversa') {
    return (
      <Text size="sm" c="dimmed" data-testid={`confronto-${riga.numero_linea}`}>
        {fonte}: {prezzoRif}. Unità diversa dal listino (in fattura {riga.unita_misura}): prezzo non confrontato.
      </Text>
    );
  }
  if (c.stato === 'non_confrontabile') return <Text size="sm" c="dimmed">{fonte}: prezzo zero, non confrontato.</Text>;
  if (!c.fuoriSoglia) {
    return (
      <Text size="sm" c="dimmed" data-testid={`confronto-${riga.numero_linea}`}>
        {fonte}: {prezzoRif} · pagato {euroUnitario(c.pagato)} ({percentuale(c.scostamento)}) ✓
      </Text>
    );
  }
  return (
    <Paper p={6} withBorder style={{ borderColor: 'var(--mantine-color-orange-6)' }} data-testid={`confronto-${riga.numero_linea}`}>
      <Text size="sm" c="orange.8" fw={600}>
        Fuori listino: pagato {euroUnitario(c.pagato)} invece di {prezzoRif} ({percentuale(c.scostamento)}, soglia ±{numero(soglia, 2).replace(/,00$/, '')}%)
      </Text>
      <Text size="xs" c="dimmed">{fonte}</Text>
      <Group gap="xs" mt={4} wrap="wrap">
        <Checkbox label="Visto" checked={visto} onChange={(e) => onVisto(e.currentTarget.checked)} color="orange"
          aria-label={`Visto il prezzo della riga ${riga.numero_linea}`} data-aiuto="carico.visto" />
        <TextInput size="xs" placeholder="Nota (facoltativa): es. aumento comunicato dal fornitore" value={nota}
          onChange={(e) => onNota(e.currentTarget.value)} style={{ flex: '1 1 260px' }} aria-label={`Nota della riga ${riga.numero_linea}`} />
      </Group>
    </Paper>
  );
}

/** Numeri delle righe in italiano: «2, 5 e 7». */
function numeriRiga(dd: { r: { numero_linea: number } }[]): string {
  const n = dd.map((d) => String(d.r.numero_linea));
  return n.length > 1 ? `${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}` : n[0] ?? '';
}
