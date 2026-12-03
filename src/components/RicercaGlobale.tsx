import { Combobox, Group, Kbd, Text, TextInput, useCombobox } from '@mantine/core';
import { useHotkeys } from '@mantine/hooks';
import { useQuery } from '@powersync/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { TIPI_DOCUMENTO, type TipoDocumento } from '../lib/dominio';
import { data as fData } from '../lib/formato';
import { cerca, comeSiFa, funzioni, normalizza, sezioniManuale, type VoceRicerca } from '../lib/ricerca/catalogo';
import { useSessione } from '../lib/sessione';

// Barra di ricerca fissa in alto (richiesta del 20/10/2026): tutto quello che si può fare (funzioni,
// pagine, spiegazioni della Guida) e quello che il programma contiene (articoli, fatture, documenti e DDT,
// reparti, categorie, listini), dal database del dispositivo: funziona anche senza rete. Ctrl+K per arrivarci.

interface Risultato {
  chiave: string;
  gruppo: string;
  titolo: string;
  descrizione: string;
  link: string;
}

/** Condizione «tutte le parole» su un campo di testo SQL (al massimo 4 parole). */
function tutteLeParole(campo: string, parole: string[]): { sql: string; valori: string[] } {
  const p = parole.slice(0, 4);
  return { sql: p.length ? p.map(() => `${campo} LIKE ?`).join(' AND ') : '0', valori: p.map((x) => `%${x}%`) };
}

function useDati(testo: string, strutturaId: string): Risultato[] {
  const parole = normalizza(testo).split(' ').filter(Boolean);
  const attiva = testo.trim().length >= 2;
  const art = tutteLeParole("(codice || ' ' || descrizione)", parole);
  const fat = tutteLeParole("(f.numero || ' ' || fo.ragione_sociale || ' ' || coalesce(fo.sigla, ''))", parole);
  const doc = tutteLeParole(
    "(coalesce(d.anno || '/' || substr('0000' || d.numero, -4), '') || ' ' || coalesce(d.numero_ddt, '') || ' ' || coalesce(d.ricevuto_da, '') || ' ' || coalesce(r.nome, '') || ' ' || coalesce(fo.ragione_sociale, '') || ' ' || coalesce(f.numero, '') || ' ' || coalesce(ff.ragione_sociale, ''))",
    parole,
  );
  const rep = tutteLeParole('nome', parole);
  const lis = tutteLeParole("(l.nome || ' ' || fo.ragione_sociale)", parole);
  const vuoto = attiva ? '' : ' AND 0';
  const { data: articoli } = useQuery<{ id: string; codice: string; descrizione: string }>(
    `SELECT id, codice, descrizione FROM articoli WHERE attivo = 1 AND ${art.sql}${vuoto} ORDER BY codice LIMIT 6`, art.valori,
  );
  const { data: fatture } = useQuery<{ id: string; numero: string; data: string; tipo_documento: string; fornitore: string; stato: string }>(
    `SELECT f.id, f.numero, f.data, f.tipo_documento, fo.ragione_sociale AS fornitore, f.stato FROM fatture f JOIN fornitori fo ON fo.id = f.fornitore_id
      WHERE f.struttura_id = ? AND ${fat.sql}${vuoto} ORDER BY f.data DESC LIMIT 6`, [strutturaId, ...fat.valori],
  );
  const { data: documenti } = useQuery<{ id: string; tipo: TipoDocumento; numero: number | null; anno: number | null; data: string; numero_ddt: string | null; reparto: string | null; ricevuto_da: string | null; fornitore: string | null; fattura: string | null }>(
    `SELECT d.id, d.tipo, d.numero, d.anno, d.data, d.numero_ddt, r.nome AS reparto, d.ricevuto_da,
            coalesce(fo.ragione_sociale, ff.ragione_sociale) AS fornitore, f.numero AS fattura
       FROM documenti d LEFT JOIN reparti r ON r.id = d.reparto_id LEFT JOIN fornitori fo ON fo.id = d.fornitore_id
       LEFT JOIN fatture f ON f.id = d.fattura_id LEFT JOIN fornitori ff ON ff.id = f.fornitore_id
      WHERE d.struttura_id = ? AND ${doc.sql}${vuoto} ORDER BY d.data DESC, d.creato_il DESC LIMIT 6`, [strutturaId, ...doc.valori],
  );
  const { data: reparti } = useQuery<{ id: string; nome: string }>(
    `SELECT id, nome FROM reparti WHERE struttura_id = ? AND attivo = 1 AND ${rep.sql}${vuoto} ORDER BY nome LIMIT 4`, [strutturaId, ...rep.valori],
  );
  const { data: categorie } = useQuery<{ id: string; nome: string }>(
    `SELECT id, nome FROM categorie WHERE attivo = 1 AND ${rep.sql}${vuoto} ORDER BY nome LIMIT 4`, rep.valori,
  );
  const { data: listini } = useQuery<{ id: string; nome: string; anno: number; fornitore: string }>(
    `SELECT l.id, l.nome, l.anno, fo.ragione_sociale AS fornitore FROM listini l JOIN fornitori fo ON fo.id = l.fornitore_id
      WHERE l.attivo = 1 AND ${lis.sql}${vuoto} ORDER BY l.anno DESC LIMIT 4`, lis.valori,
  );
  if (!attiva) return [];
  const numero = (d: { numero: number | null; anno: number | null }) => (d.numero ? `n. ${d.anno}/${String(d.numero).padStart(4, '0')}` : 'numero provvisorio');
  return [
    ...articoli.map((a) => ({ chiave: `art-${a.id}`, gruppo: 'Articoli', titolo: `${a.codice} · ${a.descrizione}`, descrizione: 'Storia dei movimenti dell\'articolo', link: `/storia/${a.id}` })),
    ...fatture.map((f) => ({
      chiave: `fat-${f.id}`, gruppo: 'Fatture', titolo: `${f.tipo_documento === 'TD04' ? 'Nota di credito' : 'Fattura'} ${f.numero} · ${f.fornitore}`,
      descrizione: `del ${fData(f.data)} · ${f.stato === 'da_caricare' ? 'da caricare' : f.stato}`, link: `/fatture/${f.id}`,
    })),
    ...documenti.map((d) => ({
      chiave: `doc-${d.id}`, gruppo: 'Documenti di magazzino',
      titolo: `${TIPI_DOCUMENTO[d.tipo]?.breve ?? d.tipo} ${d.numero_ddt ? `DDT n. ${d.numero_ddt}` : numero(d)}`,
      descrizione: [`del ${fData(d.data)}`, d.reparto, d.ricevuto_da, d.fornitore, d.fattura && `fattura n. ${d.fattura}`].filter(Boolean).join(' · '), link: `/magazzino/${d.id}`,
    })),
    ...reparti.map((r) => ({ chiave: `rep-${r.id}`, gruppo: 'Reparti', titolo: r.nome, descrizione: 'Reparto della struttura', link: `/reparti?evidenzia=${r.id}` })),
    ...categorie.map((c) => ({ chiave: `cat-${c.id}`, gruppo: 'Categorie', titolo: c.nome, descrizione: 'Gli articoli della categoria', link: `/categorie/${c.id}` })),
    ...listini.map((l) => ({ chiave: `lis-${l.id}`, gruppo: 'Listini', titolo: `${l.nome} ${l.anno}`, descrizione: l.fornitore, link: `/listini/${l.id}` })),
  ];
}

/** `autoFocus`: sullo smartphone la ricerca si apre in una finestra e il cursore è già nel campo. */
export function RicercaGlobale({ autoFocus = false }: { autoFocus?: boolean } = {}) {
  const sessione = useSessione();
  const navigate = useNavigate();
  const [testo, setTesto] = useState('');
  const campo = useRef<HTMLInputElement>(null);
  const combobox = useCombobox({ onDropdownClose: () => combobox.resetSelectedOption() });
  useHotkeys([['mod+K', () => campo.current?.focus()]], []);

  const { ruolo, gestisceStruttura, gestisceAnagrafica, lavoraFatture, scrivePresenze, vedeCosti, scriveRicette, vedeComune, compilaMenu } = sessione;
  const catalogo = useMemo(
    () => {
      const p = { ruolo, gestisceStruttura, gestisceAnagrafica, lavoraFatture, scrivePresenze, vedeCosti, scriveRicette, vedeComune, compilaMenu };
      return [...funzioni(p), ...sezioniManuale(), ...comeSiFa(p)];
    },
    [ruolo, gestisceStruttura, gestisceAnagrafica, lavoraFatture, scrivePresenze, vedeCosti, scriveRicette, vedeComune, compilaMenu],
  );
  const trovate = cerca(testo, catalogo, 40);
  // Fase 5a: chef e ricevimento non cercano tra articoli, fatture e documenti (pagine non loro)
  const datiTutti = useDati(testo, sessione.struttura?.id ?? '');
  const dati = vedeCosti ? datiTutti : [];
  const perGruppo = (g: string, max: number) => trovate.filter((v: VoceRicerca) => v.gruppo === g).slice(0, max);
  const risultati: Risultato[] = [...perGruppo('Funzioni', 6), ...perGruppo('Pagine', 4), ...dati, ...perGruppo('Manuale', 5), ...perGruppo('Come si fa', 4)];
  const gruppi = [...new Set(risultati.map((r) => r.gruppo))];
  // Invio sceglie il primo risultato; le frecce scorrono gli altri
  const firmaRisultati = risultati.map((r) => r.chiave).join('|');
  useEffect(() => {
    if (testo.trim()) combobox.selectFirstOption();
  }, [firmaRisultati]); // eslint-disable-line react-hooks/exhaustive-deps

  const vai = (chiave: string) => {
    const r = risultati.find((x) => x.chiave === chiave);
    if (!r) return;
    navigate(r.link);
    setTesto('');
    combobox.closeDropdown();
    campo.current?.blur();
  };

  return (
    <Combobox store={combobox} onOptionSubmit={vai} withinPortal position="bottom-start" width="target" zIndex={300}>
      <Combobox.Target>
        <TextInput
          ref={campo}
          autoFocus={autoFocus}
          value={testo}
          onChange={(e) => {
            setTesto(e.currentTarget.value);
            combobox.openDropdown();
            combobox.updateSelectedOptionIndex();
          }}
          onFocus={() => testo && combobox.openDropdown()}
          onBlur={() => combobox.closeDropdown()}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setTesto('');
              combobox.closeDropdown();
            }
          }}
          placeholder="Cerca funzioni, articoli, fatture, documenti…"
          aria-label="Cerca nel programma"
          leftSection="🔍"
          rightSection={<Kbd size="xs" visibleFrom="lg">Ctrl K</Kbd>}
          rightSectionWidth={56}
          w={{ base: '100%', lg: 380 }}
          data-aiuto="ricerca"
          data-testid="ricerca-globale"
        />
      </Combobox.Target>
      <Combobox.Dropdown hidden={testo.trim() === ''}>
        <Combobox.Options mah={autoFocus ? '60dvh' : 460} style={{ overflowY: 'auto' }}>
          {risultati.length === 0 ? (
            <Combobox.Empty>Nessun risultato per «{testo}». Prova con un'altra parola.</Combobox.Empty>
          ) : (
            gruppi.map((g) => (
              <Combobox.Group label={g} key={g}>
                {risultati.filter((r) => r.gruppo === g).map((r) => (
                  <Combobox.Option value={r.chiave} key={r.chiave} aria-label={r.titolo}>
                    <Group gap={4} wrap="nowrap">
                      <div style={{ minWidth: 0 }}>
                        <Text size="sm" fw={600} truncate>{r.titolo}</Text>
                        {/* sulla voce evidenziata (sfondo colorato) il grigio non si leggerebbe: stesso colore, più leggero */}
                        <Text size="xs" lineClamp={2} style={{ opacity: 0.75 }}>{r.descrizione}</Text>
                      </div>
                    </Group>
                  </Combobox.Option>
                ))}
              </Combobox.Group>
            ))
          )}
        </Combobox.Options>
      </Combobox.Dropdown>
    </Combobox>
  );
}
