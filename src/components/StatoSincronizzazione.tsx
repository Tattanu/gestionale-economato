import { Badge, Button, Group, Tooltip } from '@mantine/core';
import { useTelefono } from '../lib/schermo';
import { useQuery, useStatus } from '@powersync/react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { db } from '../lib/powersync/db';
import { dataOra } from '../lib/formato';

/** Operazioni salvate sul dispositivo e non ancora arrivate al cloud. */
export function useCodaInvio(): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    let attivo = true;
    const leggi = async () => {
      const s = await db.getUploadQueueStats();
      if (attivo) setN(s.count);
    };
    void leggi();
    const t = setInterval(leggi, 1500);
    return () => {
      attivo = false;
      clearInterval(t);
    };
  }, []);
  return n;
}

function useInRete(): boolean {
  const [inRete, setInRete] = useState(navigator.onLine);
  useEffect(() => {
    const su = () => setInRete(true);
    const giu = () => setInRete(false);
    window.addEventListener('online', su);
    window.addEventListener('offline', giu);
    return () => {
      window.removeEventListener('online', su);
      window.removeEventListener('offline', giu);
    };
  }, []);
  return inRete;
}

function operazioni(n: number): string {
  return n === 1 ? '1 operazione in attesa di invio' : `${n} operazioni in attesa di invio`;
}

/** Stato della sincronizzazione, sempre visibile in testata. Testo, non solo colore. */
export function StatoSincronizzazione() {
  // smartphone (03/12/2026): stesso stato con parole più brevi, per stare su una riga sola con la barra in alto
  const telefono = useTelefono();
  const stato = useStatus();
  const coda = useCodaInvio();
  const inRete = useInRete();
  const { data: respinti } = useQuery<{ n: number }>(
    'SELECT count(*) AS n FROM invii_respinti WHERE visto = 0',
  );
  const nRespinti = respinti[0]?.n ?? 0;

  const collegato = inRete && stato.connected;
  // con la rete ma senza collegamento al server non è «senza rete»: lo si dice in modo diverso
  const nonRaggiungibile = inRete && !stato.connected && !stato.connecting;
  let testo: string;
  let colore: string;
  const inAttesa = telefono ? `${coda} in attesa di invio` : operazioni(coda);
  if (!inRete) {
    testo = coda > 0 ? `Senza rete · ${inAttesa}` : telefono ? 'Senza rete' : 'Senza rete · dati salvati sul dispositivo';
    colore = 'orange';
  } else if (!collegato) {
    const stato_ = stato.connecting
      ? telefono ? 'Collegamento…' : 'Collegamento al server…'
      : telefono ? 'Server assente' : 'Server non raggiungibile';
    testo = coda > 0 ? `${stato_} · ${inAttesa}` : stato_;
    colore = stato.connecting ? 'gray' : 'orange';
  } else if (coda > 0 || stato.dataFlowStatus.uploading) {
    testo = coda > 0 ? `${telefono ? 'Invio' : 'Invio in corso'} · ${inAttesa}` : 'Invio in corso';
    colore = 'blue';
  } else {
    testo = 'Sincronizzato';
    colore = 'green';
  }

  const errore = stato.dataFlowStatus.downloadError ?? stato.dataFlowStatus.uploadError;
  const ultimo = [
    stato.lastSyncedAt ? `Ultimo allineamento: ${dataOra(stato.lastSyncedAt)}` : 'Mai allineato con il cloud',
    nonRaggiungibile && errore ? `Errore: ${errore.message}` : '',
  ].filter(Boolean).join(' · ');

  return (
    <Group gap={telefono ? 4 : 'xs'} wrap={telefono ? 'nowrap' : 'wrap'}>
      <Tooltip label={ultimo}>
        <Badge
          color={colore}
          variant="light"
          size={telefono ? 'md' : 'lg'}
          maw={telefono ? 150 : undefined}
          style={telefono ? { textTransform: 'none' } : undefined}
          title={ultimo}
          data-testid="stato-sync"
          data-coda={coda}
        >
          {testo}
        </Badge>
      </Tooltip>
      {nonRaggiungibile && (
        <Button size="compact-sm" variant="light" color="orange" onClick={() => window.location.reload()} data-aiuto="ricollega">
          Ricollega
        </Button>
      )}
      {nRespinti > 0 && (
        <Badge
          component={Link}
          to="/respinti"
          color="red"
          variant="filled"
          size={telefono ? 'md' : 'lg'}
          style={{ cursor: 'pointer' }}
          data-aiuto="respinte"
        >
          {telefono ? `${nRespinti} respint${nRespinti === 1 ? 'a' : 'e'}` : nRespinti === 1 ? '1 operazione respinta' : `${nRespinti} operazioni respinte`}
          {!telefono && ' · vedi'}
        </Badge>
      )}
    </Group>
  );
}
