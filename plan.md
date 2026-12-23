# POS build plan

An open-source, offline-first POS for small Philippine stores. The cashier types, scans or says one line, such as `2 coke 1 skyflakes 100`, and the app shows the items, total and change. One codebase runs on Windows, Android, the web and later iOS.

Based on Part B of the "Projects phase 1" document (BIR rules last checked there on 23 December 2026). Codes such as R5 or L2 refer to `features.md`, which lists every feature, the gap it fills and when it is done.

## How to work through this plan

- Read the `features.md` rows for a phase before starting it.
- Do one phase at a time, in order. Stop at the end of each phase, show the results of its "Done when" checks, and wait for approval.
- Write the tests for a rule before the code that implements it.
- Don't build a feature before its phase, even if it looks easy.
- Tick tasks here as they are finished. Record any change to the plan in `docs/decisions.md`, with the reason.
- If a tax or BIR rule is unclear, ask. Never guess a rate, a report layout or a legal wording.
- Use current stable versions and commit the lockfile. Only add dependencies under MIT, Apache-2.0, BSD or ISC licences.
- There is no legacy code. The prototype was dropped and everything is written from scratch (see `docs/decisions.md`).

## Rules that must never break

1. **Events are append-only.** Sales, voids and closings are never edited or deleted. No screen, command or debug tool may do it.
2. **Totals are calculated from events.** The lifetime sales total can never go down or be reset.
3. **Save first, confirm second.** An event is safely on disk before the screen says the sale is done.
4. **Money is whole centavos.** Quantities may be decimal. Round once per line item.
5. **Each till has its own number series**, such as `001-000000042`, with no gaps or duplicates.
6. **A closed day stays closed**, even if the device clock is turned back. Days use Asia/Manila time.
7. **One action at a time.** Two quick taps can never take the same invoice number.
8. **Selling never needs the internet or a login server.**
9. **Nothing can sell without recording.** There is no training switch or hidden mode.
10. **Mistakes are explained, not erased.** A void needs a reason and keeps the original record.
11. **No real invoices before BIR accreditation.** Until then, a build-time setting prints "THIS IS NOT A SALES INVOICE" on every receipt. It cannot be changed inside the app.

## Stack

| Layer | Choice |
|---|---|
| Screens | React, Vite, TypeScript (strict), Tailwind CSS |
| Android and iOS | Capacitor |
| Windows, macOS, Linux | Tauri |
| Storage in installed apps | SQLite |
| Storage in the web demo | IndexedDB |
| Server | Hono on Node |
| Server database | PostgreSQL |
| Install and hosting | Docker Compose, for x64 and arm64 (Raspberry Pi) |
| Tests | Vitest, Playwright |
| Packages | pnpm workspaces |

**Decisions already made**
- **No Next.js.** Its server features don't run inside an installed app.
- **SQLite instead of IndexedDB in installed apps.** This differs from the original document. Phones can clear web view storage, and sales records must survive. Both sit behind the same `Store` interface.
- **Tauri for desktop**, matching the accounting system and tracker. If it can't print reliably by the end of Phase 2, switch the desktop shell to Electron. The React app stays the same.
- **The older PHP/MySQL POS is not ported.** Products can be brought over by CSV.

## Development machine

Lenovo Legion 5 with an RTX 5050 and Windows 11. It is a personal laptop, so builds must stay small, contained and easy to undo.

**Start with the web app directly on Windows.** Phases 0 and 1 need only Node.js, pnpm, Git and a browser. Don't install WSL tools, Docker, Rust or the Android SDK for them.

### Where each job runs

| Job | Where | From |
|---|---|---|
| Code, tests and web app | Windows, in `C:\dev\pos` | Phase 0 |
| Windows and Android builds | GitHub Actions, then installed on the laptop and a real phone to test. No emulator | Phase 2 |
| Server, PostgreSQL and Docker | WSL2, in a separate clone at `~/projects/pos` | Phase 8 |
| iOS | A GitHub Actions macOS runner. It can't be built on this laptop | Later |

### Setup before Phase 0

1. Install the current Node.js LTS version, pnpm, Git and Claude Code on Windows.
2. Keep the project in `C:\dev\pos`, not in a folder that OneDrive syncs. Syncing thousands of package files causes errors and slowdowns.
3. Use Manual permission mode and read each command before approving it. Claude Code's `/sandbox` doesn't run directly on Windows.

### Setup before Phase 8

1. Clone the project again inside WSL2. Don't copy the Windows folder, because installed packages differ between systems.
2. In **WSL Settings**, give WSL at most half the laptop's memory and half its processor threads. Run `wsl --shutdown`, reopen it, and check with `free -h` and `nproc`.
3. Run `/sandbox` in Claude Code inside WSL2. See the [setup guide](https://code.claude.com/docs/en/sandbox-setup.md).

### Limits for Claude Code

- Work only inside the project folder. Never change other files on the laptop.
- Ask before running anything as administrator or with `sudo`, installing anything globally or downloading more than 1 GB.
- Never touch drivers, BIOS, firmware, power or fan settings, partitions, the registry or WSL settings.
- Run one heavy job at a time, with at most 4 workers for tests and builds. No GPU work is needed.
- Give every container a memory limit. PostgreSQL gets 512 MB during development.
- Run the 100,000-event speed test once per phase, not on every change.
- Stop and tell the owner if less than 30 GB is free on the Windows drive.
- Stop every server, watcher and container before ending a task.
- Build each feature on its own branch named `feature/<feature-name>`, one feature at a time, and stop for review after each. Never commit or push: the owner does both, so nothing exists only on this laptop. Never add AI co-author lines; list AI tools in `AI-USED.md`.

## Hosting

The POS runs on each store's own device, so selling needs no hosting. Only these parts do:

| Part | Where | From |
|---|---|---|
| Code, builds and downloads | GitHub | Phase 0 |
| Website and web demo | Cloudflare, as static files | Phase 1 |
| Android app | GitHub Releases first, then Google Play | Phase 2 |
| Server for one store with several tills | A Raspberry Pi or PC inside the store | Phase 8 |
| Server for branches or remote viewing | AWS Lightsail in Singapore, starting with 2 GB of memory | Phase 8 |
| Encrypted backups | Cloudflare R2, separate from the main server | Phase 8 |

- **One business, one server, one database.** Don't run a shared cloud service for many businesses yet. The BIR requires accreditation before a company offers e-invoicing as a service to others.
- Use the same Docker Compose setup everywhere, and nothing that works only on AWS. A store must be able to move.
- Don't put real store data on an AWS Free plan account, which is suspended when the free period or credits end.
- Keep the POS server apart from the n8n server, so a problem in one can't stop the other.

## Repository layout

Create each folder only when its phase starts. Phases 0 and 1 need `apps/till`, `packages/core`, `packages/storage` and `packages/lang`.

```
apps/
  till/        React app, also published as the web demo
  mobile/      Capacitor shell
  desktop/     Tauri shell
  server/      Hono API and sync
packages/
  core/        line parser, till, readings, stock. Pure TypeScript: no screen, storage or network code
  fiscal-ph/   Philippine tax, discounts and BIR reports, behind an interface other countries can implement
  storage/     Store interface with SQLite, IndexedDB and in-memory versions
  printing/    receipt layout and printer drivers
  lang/        one small file per language: item words and payment words such as "utang"
infra/         docker-compose.yml, backup and restore scripts
docs/          decisions.md, bir-checklist.md, printers.md, data-format.md
```

## The sale line

| Line | Result |
|---|---|
| `2 coke 1 skyflakes 100` | Two items, ₱100 received, shows the change |
| `1 kandila @15` | Sells it and adds it to the product list at ₱15 |
| `3 itlog utang Aling Nena` | Adds the total to her credit |
| `2 coke gcash` | Records an e-wallet payment |
| `2 candle` (unknown item) | Asks "How much is one candle?" |

Ask one plain question at a time. Never show an error code.

## Problems the prototype had

The prototype was dropped, but the new code must not repeat these problems. Tick each one when the phase that builds that part handles it.

- [x] **Scanned barcodes don't sell.** `4800016644290` is read as a quantity, so nothing is added. Match barcodes to products before treating a number as a quantity. `3 4800016644290` should sell three.
- [x] **Product names with numbers are misread.** With both "coke" and "coke 1.5" in the list, `2 coke 1.5 200` sells two regular cokes with no warning. Try the longest matching product name first, and ask when it is still unclear.
- [ ] **Credit can't be paid back.** Add a `credit_payment` event so balances go down and cash received is counted in the drawer. Suggested line: `bayad Aling Nena 50`.
- [x] **Customer names are saved inside sales events**, so they can't be deleted when a customer asks. Store only a customer ID in the event (T1).
- [ ] **Cash taken out or added isn't recorded.** Add a `cash_move` event with a reason, and include it in the expected drawer cash.
- [ ] **Every action reads the whole event history.** Add indexed lookups and start readings from the last closing, with the same results.
- [ ] **The till number `001` and user `owner` are fixed in the code.** Make them part of setup.
- [ ] **Voids after closing need no approval.** Require the owner's PIN.
- [ ] **Browser `prompt()` boxes** are used for reasons and cash counts. Replace them with in-app dialogs.

## Phase 0: Foundation

- [x] Check the Node.js, pnpm and Git versions, and the free disk space
- [x] Make every script work on both Windows and Linux: no Bash-only commands, and a `.gitattributes` file that keeps LF line endings
- [x] Create the workspace, TypeScript settings, linting, tests and GitHub Actions
- [x] Write the line parser and the till in `packages/core` from scratch, tests first
- [x] Add tests for every rule above that the core controls, and for every line in the sale line table
- [x] Add a test that alters a saved event and confirms `firstBroken()` finds it
- [x] Handle the two parser problems (barcodes, and product names with numbers), tests first
- [x] Add a one-command start, sample data and a contributor guide (O6)

**Done when:** `pnpm test`, `pnpm typecheck` and `pnpm lint` pass on a clean clone, and the core has no screen, storage or network imports.

## Phase 1: The till app

- [ ] Build the React screen around the sale line (E1, N1): one input, items, total, one question, most-sold buttons, cancel last sale, close the day
- [ ] Write the in-memory and IndexedDB `Store` versions, and one shared test suite for every version
- [ ] Add cash movements and the credit list: balances, partial payments, limits, due dates, shareable statement (L1, T1)
- [ ] Add first-run setup: store name, till number, owner PIN
- [ ] Add a product list with edit, barcode, aliases and CSV import and export. Price changes never affect past sales
- [ ] Add full export, storage warnings and the "Check my records" button (O2, R2, R4)
- [ ] Large text, strong contrast, screen reader labels, no tracking (E2, N6)
- [ ] Show the closing story first, with the formal reading one tap away
- [ ] Make the web demo work offline and survive a reload, then publish it on Cloudflare

**Done when:** a new user can make a sale within 60 seconds of opening the app, everything works with the network off (R1), and a sale still takes under 200 ms with 100,000 saved events.

> **Checkpoint A: store test (people, not code).** The team tests in five small stores for 14 days. Continue only if at least three owners are still using it. Otherwise, change the design first. This starts once the Phase 1 web demo is published.

## Phase 2: Android, Windows and printing

- [ ] Before anything else, print one receipt from Android over Bluetooth and one from Windows over USB on the real printers
- [ ] Set up the Capacitor and Tauri shells with the SQLite `Store`, and pass the shared test suite
- [ ] Build the 58 mm receipt, then 80 mm. Offer a QR code when there is no printer
- [ ] Open the cash drawer through the printer
- [ ] Paperless receipt as a QR code or image (N3)
- [ ] Printer test page and public list of tested printers (H1, H2)
- [ ] Encrypted backup without a server, and a restore that gives the till a new number (R5, R6)
- [ ] Back up before every update, and roll back if it fails (R7)
- [ ] Separate practice app (E4)
- [ ] Mark reprints REPRINT with the date and time, and count them
- [ ] A failed print never loses or repeats a sale. Offer to print again (R8)
- [ ] Build a signed APK for direct installs, an AAB for Google Play and a Windows installer. Meet the low-cost phone targets (N2)

**Done when:** both devices complete 50 sales with printed receipts while offline, and killing the app or cutting power mid-sale never loses a confirmed sale. A restored backup never reuses an invoice number.

> **First public release.** Publish as version 0.1, labelled **experimental, not for official invoices**. Use real feedback to reorder the phases below.

## Phase 3: Users and loss prevention

- [ ] Add owner and cashier roles with PINs, stored only as salted hashes
- [ ] Lock out after repeated wrong PINs
- [ ] Record logins, failed logins, price changes and setting changes in the event chain
- [ ] Require the owner's approval to void after closing, change prices or change settings
- [ ] Blind cash count, shift handover and closing code (T2 to T4)

**Done when:** every event names its user, and a cashier can't perform any owner action.

## Phase 4: Tax, discounts and BIR reports

Keep every rate and formula in `packages/fiscal-ph` (O1).

- [ ] VATable, VAT-exempt, zero-rated and non-VAT sales
- [ ] Senior and PWD discount: remove VAT, then take 20% off. Test case: ₱112.00 becomes ₱100.00, then ₱80.00 to pay. Record the ID number, discount and VAT removed
- [ ] Athlete and solo parent discounts. **Get the rules from a CPA before coding**
- [ ] Returns and refunds as events linked to the original sale (T7)
- [ ] Multi-buy prices such as "3 for ₱10" (L3)
- [ ] Full invoice contents, with the machine number and accreditation number
- [ ] Printed and reprintable X and Z readings
- [ ] Electronic journal as a daily `.txt` file
- [ ] Reports for VAT types, voids and each discount
- [ ] A lifetime total of at least 12 digits, with an overflow counter
- [ ] List every requirement in `docs/bir-checklist.md` with the test that proves it (O4)

**Done when:** every checklist line has a passing test, and a CPA has checked a sample day by hand.

## Phase 5: Scanning, voice and languages

- [ ] Camera scanning with `zxing-wasm` (H3). USB and Bluetooth scanners type into the same line
- [ ] An unknown barcode asks for the name and price once, then remembers it
- [ ] Shared starter product list as a separate download (S7)
- [ ] English and Filipino, with a guide for adding a language in one file (L4)
- [ ] Voice fills the same line and never saves a sale without a tap (E3)

**Done when:** scanning, typing and voice give the same result for the same sale, and a new language needs no code changes.

## Phase 6: Stock and buying

- [ ] Stock calculated from deliveries, counts, waste, returns and sales. A wrong count never blocks a sale (S1, S8)
- [ ] Selling by piece, gram or millilitre from a larger pack (L2)
- [ ] Cost, profit and price helper (S2, S3)
- [ ] Buy list and expiry warnings, worked out on the device (S4, S5)
- [ ] Suppliers, deliveries and unpaid bills (S6)
- [ ] Bottle deposits, owner's own use and barcode labels (L6, L7, H4). **Ask a CPA about the tax on own use**

**Done when:** after 30 simulated days of mixed deliveries and piece sales, every stock number can be explained by its events and matches a hand count.

## Phase 7: Payments and store services

- [ ] Show the store's own QR Ph code beside the amount (L9)
- [ ] E-wallet confirmation with a reference number, and a warning when it repeats (L8)
- [ ] Cash-in, cash-out, load and bills, with the amount and fee recorded separately (L5). **Get the tax treatment from a CPA first**
- [ ] An optional interface for payment providers. Cash and manual e-wallet sales must work without one

**Done when:** a day of mixed services balances for both drawer cash and e-wallet, and sales totals include only the store's own sales and fees.

## Phase 8: Server and several tills

- [ ] Set up WSL2, following "Setup before Phase 8"
- [ ] Hono API and PostgreSQL. Database triggers refuse updates and deletions of events
- [ ] Register each till with its own key. The server refuses a till number already in use
- [ ] Upload events in small batches, in order, and show what is waiting (R3). The server checks the chain, ignores repeats and reports the first gap
- [ ] Share products and credit balances between tills, and show how old a balance is
- [ ] Owner dashboard: sales, voids, cash differences and credit for all tills
- [ ] Owner alerts and the business record PDF (T5, T6)
- [ ] API and signed events for n8n and the shared dashboard (O3)
- [ ] Docker Compose install (N4), nightly encrypted backup and a tested restore
- [ ] Test the same server on a Raspberry Pi and on a cloud server, following "Hosting"

**Done when:** two tills sell offline for a day, reconnect, and the server totals match both exactly. A restore on a clean machine gives the same totals.

> **Checkpoint B: repeat the store test** with the full version. Remove anything owners don't use.

## Phase 9: Accreditation release

- [ ] Freeze the version, sign the release, list its dependencies (O5) and print the version on every receipt and report
- [ ] Generate the sample receipts, readings and reports for the application
- [ ] Write the user guide and the sworn statement's feature list from `docs/bir-checklist.md`
- [ ] Commission an outside security review and fix what it finds

**Done when:** the team has everything it needs to file with the BIR. New functions or database changes after this need a new accreditation, so group them into planned releases.

## Later, not in this plan

See "Later" in `features.md`. Don't build these early, but keep the core free of anything that would block them.

## Tasks for the team, not Claude Code

- [ ] Run the store tests at Checkpoints A and B
- [ ] Choose the exact printer, cash drawer and lowest-spec phone and PC to support
- [ ] Find a CPA to review Phase 4 and the tax questions in Phases 6 and 7
- [ ] Ask the BIR how to register a till that replaces a lost or broken one
- [ ] Ask the BIR whether a sole proprietor can be accredited as a POS supplier, and how long a certificate lasts
- [ ] Choose a product name that is free at IPOPHL and on GitHub

## Licences and references

- Server: AGPL-3.0. Till, mobile and desktop apps, and shared packages: Apache-2.0
- POS accreditation rules: [RMO 24-2023](https://ablola.co/wp-content/uploads/2026/04/RMO-No.-24-2023-Prescribes-the-revised-policies-and-procedures-relative-to-the-accreditation-of-Cash-Register-Machines-CRMs-Point-of-Sale-POS-and.pdf)
- This plan is not legal or tax advice. Check the current BIR rules before Phases 4 and 9
