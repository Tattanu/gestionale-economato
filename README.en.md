# Gestionale economato — hotel stores & food cost manager

**Free software for the stores department ("economato") of hotels and hotel groups**: central storeroom, e-invoices,
daily meal-cost budget and reports, for one or many properties. It runs in the browser on PCs and tablets, **works
offline**, and syncs by itself when the connection comes back.

[![License: AGPL v3](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](LICENSE)
[![Italiano](https://img.shields.io/badge/lingua-Italiano-lightgrey.svg)](README.md)

> **Status**: actively developed, usable for testing. Phases 1–3 are done (foundation, stock and budgets, invoices).
> Next: stocktaking and returns from departments, allergens and recipes, production deployment. See
> [`docs/ROADMAP.md`](docs/ROADMAP.md) (in Italian).
>
> **Language**: the user interface, code and most documents are in **Italian**, and invoice import supports the Italian
> **FatturaPA** e-invoice format. Translations and other invoice formats are very welcome contributions.

---

## Why it exists

In a hotel or holiday resort, the **stores department** buys, receives, keeps and hands out goods to the outlets:
kitchen, pastry, restaurant, bars, staff canteen, minibars, entertainment. Every day management asks one question:
**how much did yesterday's meals cost, compared with the budget?**

Answering it properly is hard. Goods arrive with invoices and delivery notes, sometimes without prices; prices change;
batches have different costs and expiry dates; the storeroom is used where Wi-Fi does not reach; properties are seasonal
and each has its own budgets. Generic ERPs don't know these rules, and spreadsheets break.

This program was born **from the daily work of a hotel storekeeper ("economo")**, who decided every rule in it. It answers
that question to the cent, every day, for every property.

## Features

- **Multi-property group**: one shared item catalogue; each property has its own storeroom, outlets, budgets, guest
  counts and documents. Roles: group administrator, management, auditor (read-only on assigned properties), stores
  manager, storekeeper. Separation between properties is enforced **by the database** (row-level security).
- **Offline-first**: each device keeps a local copy of its property's data; changes queue up and sync automatically,
  without duplicates. Document numbers are assigned by the server; rejected operations are never lost.
- **Stock valuation**: a batch for every receipt; **FIFO** or **FEFO** (first expired, first out) per item, computed on the
  server to the cent. Transfers to outlets count as **consumed** that day, on the budget of their destination
  (breakfast, lunch, dinner, all-inclusive bar, minibar…). Corrections are always possible and logged; reports recompute.
- **Supplier documents**: Italian **FatturaPA** e-invoices (`.xml`, signed `.p7m`, `.zip`) with checks and duplicate
  blocking; item matching with approval of new items; cost **net of VAT**, reconciled to the cent; delivery notes
  received before the invoice; credit notes (price discounts lower batch costs and recompute past consumption);
  returns to suppliers and documented disposal of goods.
- **Price lists** from Excel/CSV with price history; each invoice line is compared with the price valid on its date and
  lines outside the tolerance (default ±2 %) are highlighted.
- **Budgets and meal cost**: per-season unit amounts × guest counts of that meal (breakfast, lunch, dinner, all
  inclusive…), plus custom budgets and guest types. Daily **meal cost = breakfast + lunch + dinner budgets**, compared
  with actual consumption. Period averages are always weighted.
- **Reports, tables and printing**: daily and period reports per property and for the group, drill-down to documents;
  every table sorts, filters and exports to Excel and PDF; PDF printouts of every document.
- **Built for non-experts**: role-based guided home page, contextual help, a full user manual, a global search bar
  (Ctrl+K), ready-made prompts for the user's own AI assistant to convert external files.
- **Nothing is ever deleted**: documents and items are cancelled or deactivated, with a full change log.

## Tech stack

React 19 · TypeScript · Vite · PWA · Mantine · Supabase (PostgreSQL, Auth, RLS, Edge Functions) · PowerSync (SQLite in the
browser) · `big.js` for money · Vitest · Playwright.

Architecture and business rules: [`CLAUDE.md`](CLAUDE.md). Every decision, dated: [`docs/DECISIONI.md`](docs/DECISIONI.md).

## Try it

You need Node.js 24, Git and free [Supabase](https://supabase.com) and [PowerSync](https://powersync.com) accounts.
Use **made-up data only**.

```bash
git clone https://github.com/Tattanu/gestionale-economato.git
cd gestionale-economato
npm install
```

1. **Supabase**: create a project, run every file in `supabase/migrations/` in name order in the SQL Editor, set a password
   for `powersync_role`, copy URL, publishable and secret keys.
2. **PowerSync**: create an instance, connect it to Supabase, enable Supabase Auth with JWT audience `authenticated`,
   deploy `powersync/sync-streams.yaml`.
3. Create `.env.local` and `.env.prova` from `.env.example` (never commit them).
4. Deploy the user-creation function: `npx supabase functions deploy crea-utente --project-ref <ref> --use-api --no-verify-jwt`.
5. `npm run prepara-prova` creates two made-up properties, ~190 items and one test user per role;
   `npm run prova-movimenti` adds 30 days of activity.
6. `npm run dev` and open http://localhost:5173.

Tests: `npm test` (unit and database), `npm run test:offline` (browser, including offline), `npm run build`.
Step-by-step instructions are in the [Italian README](README.md#provarlo-sul-proprio-pc).

## Get involved

Hotel storekeepers, F&B managers and general managers are as welcome as developers: people who know the job know which
rules are missing.

- 💬 Questions and ideas: [Discussions](https://github.com/Tattanu/gestionale-economato/discussions) (English is fine)
- 🐞 Bugs and feature requests: [guided forms](https://github.com/Tattanu/gestionale-economato/issues/new/choose)
- 🛠️ Code, translations, docs: [`CONTRIBUTING.md`](CONTRIBUTING.md)
- 🔒 Security issues: privately, see [`SECURITY.md`](SECURITY.md)

Please follow the [Code of Conduct](CODE_OF_CONDUCT.en.md).

## Author

Designed and developed by **Sebastiano Loi**, a hotel stores manager who defined every rule of the program. The code was
written with the help of [Claude Code](https://claude.com/claude-code), Anthropic's coding assistant.

## License

Copyright © 2026 Sebastiano Loi and contributors.

Free software under the **GNU Affero General Public License v3.0 or later** (AGPL-3.0-or-later). If you modify it and
make it available to others, including over a network, you must publish your changes under the same license. It comes
**with no warranty**. Full text: [`LICENSE`](LICENSE).
