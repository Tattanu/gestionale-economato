// Legge il file .env.prova (chiavi e password dell'ambiente di prova).
// Il file non va mai nel repository (è in .gitignore).
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export function leggiEnvProva() {
  const percorso = resolve(import.meta.dirname, '..', '.env.prova');
  if (!existsSync(percorso)) return null;
  const valori = {};
  for (const riga of readFileSync(percorso, 'utf8').split(/\r?\n/)) {
    const m = riga.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) valori[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return valori;
}

export function richiedi(env, nome) {
  if (!env?.[nome]) throw new Error(`Manca ${nome} nel file .env.prova (vedi README).`);
  return env[nome];
}

// Utenti di prova (email inventate, dominio riservato agli esempi).
export const UTENTI_PROVA = [
  { chiave: 'economoAlfa', email: 'economo.alfa@example.com', nome: 'Economo Alfa (prova)', ruolo: 'economo', strutture: ['ALFA'] },
  { chiave: 'magazziniereAlfa', email: 'magazziniere.alfa@example.com', nome: 'Magazziniere Alfa (prova)', ruolo: 'magazziniere', strutture: ['ALFA'] },
  { chiave: 'economoBeta', email: 'economo.beta@example.com', nome: 'Economo Beta (prova)', ruolo: 'economo', strutture: ['BETA'] },
  { chiave: 'controlloreAlfa', email: 'controllore.alfa@example.com', nome: 'Controllore Alfa (prova)', ruolo: 'controllore', strutture: ['ALFA'] },
  // Fase 5a: ruoli senza costi
  { chiave: 'chefAlfa', email: 'chef.alfa@example.com', nome: 'Chef Alfa (prova)', ruolo: 'chef', strutture: ['ALFA'] },
  { chiave: 'ricevimentoAlfa', email: 'ricevimento.alfa@example.com', nome: 'Ricevimento Alfa (prova)', ruolo: 'ricevimento', strutture: ['ALFA'] },
  { chiave: 'direzione', email: 'direzione@example.com', nome: 'Direzione (prova)', ruolo: 'direzione', strutture: [] },
];
