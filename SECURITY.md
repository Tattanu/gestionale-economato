# Sicurezza / Security

## Segnalare un problema di sicurezza

**Non aprite una segnalazione pubblica** per un problema di sicurezza: chiunque potrebbe leggerla prima che sia corretto.

Usate invece la **segnalazione privata di GitHub**: nella scheda **Security** del progetto scegliete
**«Report a vulnerability»** ([collegamento diretto](https://github.com/Tattanu/gestionale-economato/security/advisories/new)).
La segnalazione la vedono solo i responsabili del progetto. Se non potete usarla, scrivete a
**gestionale.economato@gmail.com** con l'oggetto «Sicurezza».

Scrivete, per quanto possibile:
- che cosa si riesce a fare che non si dovrebbe (es. un economo che legge i dati di un'altra struttura);
- i passi per riprodurlo, con **dati inventati**;
- la versione o il commit su cui l'avete visto.

Riceverete una prima risposta appena possibile. Il progetto è curato da volontari: non ci sono tempi garantiti, ma i
problemi di sicurezza hanno sempre la precedenza. A correzione pubblicata, chi ha segnalato viene ringraziato, se lo
desidera.

## Cosa è particolarmente importante

- **Separazione tra strutture**: ogni utente deve vedere e modificare solo i dati delle proprie strutture, anche chiamando
  direttamente il database (regole RLS in `supabase/migrations/`, regole di sincronizzazione in `powersync/`).
- **Ruoli**: nessuno deve poter fare più di quanto il suo ruolo consente (vedi `CLAUDE.md`, «Ruoli»).
- **Storico**: nessun dato deve poter essere cancellato o modificato senza lasciare traccia nel registro.
- **Chiavi**: nessuna chiave segreta deve finire nel codice o nell'app nel browser.

## Versioni supportate

Il progetto è in sviluppo: le correzioni si fanno solo sull'ultima versione del ramo `main`.

---

**English**: please do **not** open public issues for security problems. Use GitHub's private
[«Report a vulnerability»](https://github.com/Tattanu/gestionale-economato/security/advisories/new) form in the
**Security** tab (or email **gestionale.economato@gmail.com**, subject «Security»), with steps to reproduce using made-up data. Only the latest `main` is supported.
