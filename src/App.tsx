import { Alert, Center, Loader, Stack, Text } from '@mantine/core';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { useSessione } from './lib/sessione';
import { Accesso } from './pages/Accesso';
import { Articoli } from './pages/Articoli';
import { Budget } from './pages/Budget';
import { Fattura } from './pages/fatture/Fattura';
import { Listini } from './pages/listini/Listini';
import { Listino } from './pages/listini/Listino';
import { Fatture } from './pages/fatture/Fatture';
import { Documenti } from './pages/magazzino/Documenti';
import { Documento } from './pages/magazzino/Documento';
import { Giacenze } from './pages/magazzino/Giacenze';
import { StoriaArticolo } from './pages/magazzino/StoriaArticolo';
import { Presenze } from './pages/Presenze';
import { Principale } from './pages/Principale';
import { PaginaArea } from './pages/PaginaArea';
import { Report } from './pages/Report';
import { ConsumoReparti } from './pages/ConsumoReparti';
import { Categorie } from './pages/Categorie';
import { Categoria } from './pages/Categoria';
import { Registro } from './pages/Registro';
import { Reparti } from './pages/Reparti';
import { Respinti } from './pages/Respinti';
import { Manuale } from './pages/Manuale';
import { Strutture } from './pages/Strutture';
import { Utenti } from './pages/Utenti';
import { Allergeni } from './pages/Allergeni';
import { Ingredienti } from './pages/Ingredienti';
import { LibroAllergeni } from './pages/LibroAllergeni';
import { Cartellini } from './pages/Cartellini';
import { Ricetta } from './pages/Ricetta';
import { Ricette } from './pages/Ricette';
import { RicettarioComune } from './pages/RicettarioComune';

// Fase 5a: pagine di gestione (costi, magazzino, fatture…) solo per chi vede i costi; chef e ricevimento tornano alla
// pagina principale anche se scrivono l'indirizzo a mano
function SoloCosti() {
  const { vedeCosti } = useSessione();
  return vedeCosti ? <Outlet /> : <Navigate to="/" replace />;
}
function Solo({ se }: { se: boolean }) {
  return se ? <Outlet /> : <Navigate to="/" replace />;
}

export function App() {
  const { pronto, utenteId, profilo, vedeRicette } = useSessione();

  if (!pronto) {
    return (
      <Center mih="100vh">
        <Loader />
      </Center>
    );
  }
  if (!utenteId) return <Accesso />;
  if (!profilo) {
    // Primo collegamento: il profilo arriva con la prima sincronizzazione.
    return (
      <Center mih="100vh" p="md">
        <Stack align="center" maw={420}>
          <Loader />
          <Text ta="center">Primo allineamento con il cloud in corso…</Text>
          <Alert color="gray">
            Se resta qui a lungo: controlla la connessione, oppure l'utente non ha ancora un profilo (chiedi
            all'amministratore).
          </Alert>
        </Stack>
      </Center>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Principale />} />
          <Route element={<SoloCosti />}>
          <Route path="/report" element={<Report />} />
          <Route path="/consumo-reparti" element={<ConsumoReparti />} />
          <Route path="/magazzino" element={<Documenti />} />
          <Route path="/magazzino/nuovo/:tipo" element={<Documento />} />
          <Route path="/magazzino/:id" element={<Documento />} />
          <Route path="/fatture" element={<Fatture />} />
          <Route path="/fatture/:id" element={<Fattura />} />
          <Route path="/listini" element={<Listini />} />
          <Route path="/listini/:id" element={<Listino />} />
          <Route path="/giacenze" element={<Giacenze />} />
          <Route path="/storia" element={<StoriaArticolo />} />
          <Route path="/storia/:id" element={<StoriaArticolo />} />
          <Route path="/presenze" element={<Presenze />} />
          <Route path="/budget" element={<Budget />} />
          <Route path="/articoli" element={<Articoli />} />
          <Route path="/categorie" element={<Categorie />} />
          <Route path="/categorie/:id" element={<Categoria />} />
          <Route path="/reparti" element={<Reparti />} />
          <Route path="/strutture" element={<Strutture />} />
          <Route path="/utenti" element={<Utenti />} />
          <Route path="/registro" element={<Registro />} />
          </Route>
          <Route element={<Solo se={vedeRicette} />}>
            <Route path="/allergeni" element={<Allergeni />} />
            <Route path="/ingredienti" element={<Ingredienti />} />
            {/* Fase 5b: ricettario della struttura per stagione */}
            <Route path="/ricette" element={<Ricette />} />
            <Route path="/libro-allergeni" element={<LibroAllergeni />} />
            <Route path="/cartellini" element={<Cartellini />} />
            <Route path="/ricette/comune" element={<RicettarioComune />} />
            <Route path="/ricette/:id" element={<Ricetta />} />
          </Route>
          {/* prototipo del menu in aree (05/12/2026): la pagina mostra solo ciò che il ruolo può fare */}
          <Route path="/area/:id" element={<PaginaArea />} />
          <Route path="/respinti" element={<Respinti />} />
          <Route path="/manuale" element={<Manuale />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
