# Decisions

Changes to `plan.md` and choices the plan leaves open, newest first. Each entry gives the reason.

## 2026-12-23: Phase 1, feature/store

**`packages/storage` holds the `Store` interface**, with an in-memory version and an IndexedDB version. Both pass one shared test suite, `test/contract.ts`. SQLite in Phase 2 must pass the same suite. A Store keeps one till's events, plus the products and customers that sales refer to. It extends the core's `EventLog`, so the core is unchanged.

**The store refuses an event that doesn't follow the last saved one**, by number and by hash link. The check and the save happen in one write transaction. Two tabs of the web app share one database, and each has its own copy of the till's state, so without this check both could save the same invoice number (rules 5 and 7). The tab that fell behind is told to reload. Allowing only one open tab, for example with the browser's Web Locks, isn't needed to keep the records right. It can be added later if owners find the message confusing.

**Every write asks for strict durability.** Without that option, a browser may report a write as finished before it reaches the disk. The till says "Saved" only after the write finishes (rule 3).

**New items and customers are saved before the sale, not after it.** This changes how the till screen worked. A saved sale must never refer to an item or customer the till doesn't have. An item or customer saved without a sale does no harm. If the sale then fails, trying again reuses them by name instead of adding them twice.

**If the browser won't open its storage, the till doesn't start.** It explains why and shows no sale line. It never falls back to memory, because nothing can sell without recording (rule 9).

**One database, `pos`, holds one till.** An event's number is its key. A restore that gives the till a new number (R5, R6, Phase 2) will need its own database or a new key.

**A newer version of the app can upgrade the database while an older tab is open.** The older tab closes its connection, and its saves fail until it is reloaded.

**IndexedDB is tested in Node with `fake-indexeddb`** (Apache-2.0). Tests in a real browser come with Playwright in `feature/offline-demo`. Until then, this feature was checked once in headless Edge with a script: a sale, a reload, the next invoice number, and a second tab. The script was not kept.

**Not in this feature:** asking the browser for persistent storage, and warning when storage runs low (R2), come with `feature/records`. A private window keeps its sales only until it is closed, and those warnings should cover that case.

## 2026-12-23: Phase 1, feature/till-screen

The first Phase 1 feature is the till web app's sale line. Storage, setup and the other parts of the Phase 1 screen come in their own feature branches. The owner chose the screen first and storage second.

**`pnpm start` now runs the web app.** The terminal till moved to `pnpm demo`, as planned when it was added.

**A question appears only after Enter.** While the cashier types, the screen shows the sale if the line reads as one, and nothing otherwise. Asking as they type would flash questions such as "How much is one c?" on the way to "coke".

**Answering a question rewrites the line.** The price becomes `@15` after the item, the amount received replaces the last amount, and the customer's name follows `utang`. The cashier sees the line the till will save, then presses Enter. `applyAnswer()` in the core does this, so every screen answers questions the same way.

**The till starts with no products** (N1). The first sale of an item asks its price, and the item joins the product list once the sale is saved. Product names that contain numbers, such as "Coke 1.5", can't be added from the sale line while "Coke" exists. The product list feature adds them.

**Temporary until their own features:**
- Sales are kept in memory, until `feature/store` adds IndexedDB.
- The till number `001` and the user `owner` are fixed, until `feature/first-run-setup`.
- The payment words live in `apps/till/src/words.ts`, until `packages/lang` is created.
- Customer names are kept in memory only, until the credit list feature. Sales hold only the customer's ID (T1).

**Screen tests run in jsdom**, with Testing Library, which simulates typing and clicking. Tests in a real browser, including the offline test, come with Playwright in `feature/offline-demo`.

**`@vitejs/plugin-react` is pinned to `~6.3.1`.** pnpm 12 refuses any package released in the last 24 hours, and 6.4.0 was a day old. Installing it added an exception to `pnpm-workspace.yaml`. 6.3.1 does the same job for this app, so the policy stays as it is and there's no exception. The range can go back to `^6.4.0` in a later feature.

## 2026-12-23: How changes reach the repository

The owner set these rules after Phase 0 was pushed. They replace "Phase work goes on a branch" below, and the plan's line "Commit and push at the end of each session".

**Each feature has its own branch, named `feature/<feature-name>`.**
Claude Code builds one feature at a time and stops for review after each, never a whole phase in one go.

**The owner commits and pushes.**
Claude Code leaves its changes uncommitted on the feature branch. This keeps the history consistent and makes a person responsible for every commit.

**No AI co-author lines.**
AI tools are listed in [AI-USED.md](../AI-USED.md) instead. The owner asked for the `Co-Authored-By: Claude` lines to be removed from the first three commits, so their messages were rewritten. Their files are unchanged.

**CI runs on every pushed branch,** not only on `main` and pull requests. A feature branch shows its result on Linux and Windows as soon as it is pushed.

**STEPS.md is the owner's guide** to setting up and testing the app. Every feature that changes setup, commands or testing updates it on the same branch.

## 2026-12-23: How the core works

These are choices the plan leaves open. Those marked **Phase 4** must be checked with the CPA, or against the BIR rules, before accreditation work starts.

**Quantities are whole thousandths.**
1.5 is stored as `1500`, so quantities, like money, are always integers and floating-point errors can't occur. Three decimal places is enough for 1 gram of a kilo. A quantity with more decimals is refused.

**A line total rounds half up.** **Phase 4**
Price times quantity is rounded once per line to whole centavos. Half a centavo or more rounds up. The sale total adds the rounded lines. Ask the CPA whether the BIR expects another rounding method.

**The lifetime total adds every sale and is never reduced.** **Phase 4**
Voids are counted separately and never subtracted from it, and closings don't reset it (rule 2). Check that this matches the BIR's accumulated grand total.

**Invoice numbers look like `001-000000042`.** **Phase 4**
They use a three-digit till number and a nine-digit count. Only sales take numbers. Voids and closings don't. After `999999999` the till refuses to sell rather than print a wrong number. Check whether voids need their own number series.

**Business days are Asia/Manila calendar days, at a fixed UTC+8.**
The Philippines has had no daylight saving since 1978, so no time zone data is needed.
- A day never goes backwards and never lands on a closed day, whatever the device clock says. A sale after closing belongs to the next day, even on the same date.
- A closing covers everything since the previous closing. It is refused while the clock is on or before the last closed day. This stops a double tap from closing tomorrow, and it shows when the clock was turned back.

**Voids after closing are allowed for now.**
They count in the open day, and the closed day's totals never change. Requiring the owner's approval comes in Phase 3, as the plan says.

**The event chain uses SHA-256 over canonical JSON.**
Keys are sorted and only whole numbers are allowed, so the same event always gives the same hash. The hash comes from `@noble/hashes` (MIT, audited, no dependencies of its own), the core's only dependency, so the core needs no browser or Node.js crypto. `firstBroken()` reports an event that was changed, or one that no longer follows the event before it (an event was removed, added or moved).

The chain can't show that the newest events were cut off the end. The closing code (T2, Phase 3) covers that.

**Events hold only a customer ID, never a name (T1).**
The sale event's format is permanent once real stores use it, so it is right from the first version.

**The till works out its state once, when it opens.**
After that, each action updates the state from the one event it saves. Nothing reads the whole history again. Indexed storage and readings that start from the last closing come in Phase 1.

**The parser tries every reading of the line.**
- A number can be a quantity, the start of a product name ("555 sardines") or, at the end, the amount received. Product names are tried longest first.
- A run of 8 to 14 digits is a barcode, never a quantity. An unknown barcode gets a question. Learning its name and price comes in Phase 5.
- Readings whose cash can't pay the total are dropped. If more than one reading is left, the parser asks which was meant.
- Payment words such as "utang" and "gcash" are passed in, so the core holds no language. `packages/lang` will provide them from Phase 1.

**The one-command start is a terminal till.**
`pnpm start` runs `demo/till.ts` with Node.js, which reads TypeScript directly, so there is no build step. It uses sample products whose barcodes start with 20, a range kept for in-store use. The Phase 1 till app replaces it as the one-command start.

## 2026-12-23: The prototype is dropped

**The core is written from scratch, with no code from the prototype.**
The owner judged the prototype's code completely unreliable. Phase 0 now writes the line parser and the till in `packages/core`, tests first, instead of moving `pos/line.ts` and `pos/till.ts`. `legacy/phase1-core/` will not exist.

The list of the prototype's problems stays in `plan.md`, renamed "Problems the prototype had". The new code must not repeat them, and each is ticked in the phase that builds that part.

Checkpoint A was going to start with the prototype. It now starts once the Phase 1 web demo is published.

## 2026-12-23: Phase 0 setup

**Phases 0 to 7 run directly on Windows, in `C:\dev\pos`.**
The owner changed the plan. The earlier version did all development in WSL2. The plan now says Phases 0 and 1 need only Node.js, pnpm, Git and a browser. WSL2 is set up in Phase 8, for the server and Docker. Claude Code's `/sandbox` doesn't run directly on Windows, so every command goes through Manual permission mode instead.

**TypeScript 6.0, not 7.1.**
TypeScript 7.1.2 is the newest release. typescript-eslint 8.77, the linter for TypeScript, supports only versions below 6.1. `package.json` pins `~6.0.3`. Move to 7 when typescript-eslint supports it.

**Node.js 26 is the target and 24 is the minimum.**
`.nvmrc` and CI use 26, the current LTS. `engines` allows 24 and later, because Node 24 is still a supported LTS and this laptop has it until the owner switches.

**Packages are named `@pos/...` for now.**
The product name isn't chosen yet (plan.md, "Tasks for the team"). Rename the packages when it is.

**Packages have no build step.**
Each package exports its TypeScript source. Vite, Vitest and Node.js all read it directly. `erasableSyntaxOnly` allows only types that can be stripped, so Node.js can run the files with no compiler. Imports between files end in `.ts`.

**The core's isolation is checked by `pnpm typecheck` and `pnpm lint`.**
`packages/core` is checked with no browser and no Node.js type definitions, so any use of `window`, `fetch`, `localStorage`, `indexedDB` or a Node.js module fails the typecheck. A lint rule allows only imports of the core's own files. A temporary file that broke both rules failed both checks.

**Phase work goes on a branch.**
Each phase is built on a branch named `phase-N` and merged into `main` after the owner approves it (plan.md, "How to work through this plan").
