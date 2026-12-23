# Contributing

Thank you for helping. This POS will hold real stores' sales records, so it has a few strict rules. Please read this page before you open a pull request.

## Start here

1. Read "Rules that must never break" in [plan.md](plan.md). Every change must keep all eleven.
2. Install Node.js 24 or later (26 is recommended), [pnpm](https://pnpm.io/installation) and Git.
3. Clone the repository, then run:

   ```sh
   pnpm install
   pnpm start      # the till web app, at the address it prints
   pnpm demo       # the core in the terminal, with sample products
   pnpm test
   ```

## How work is done

- **One phase at a time.** The project follows [plan.md](plan.md) phase by phase. Please don't build a feature before its phase, even a small one. If you think the order is wrong, open an issue.
- **Tests first.** Write the test, watch it fail, then write the code that makes it pass. A test should name the bug it catches and compare against values worked out by hand, not by the code under test.
- **All three checks pass.** `pnpm test`, `pnpm typecheck` and `pnpm lint` must pass. CI runs them on Linux and Windows.
- **Record decisions.** A change to the plan, or a choice the plan leaves open, goes in [docs/decisions.md](docs/decisions.md) with the reason.
- **One feature per branch.** Name it `feature/<feature-name>`, such as `feature/credit-list`.
- **AI tools are listed, not credited as authors.** If an AI tool helped, add it to [AI-USED.md](AI-USED.md) and leave AI co-author lines out of your commits.
- **Tax and BIR rules are never guessed.** If a rate, a report layout or a legal wording is unclear, open an issue and ask. Don't pick one.

## Rules for code

- **The core stays pure.** `packages/core` has no screen, storage or network code. Its typecheck has no browser or Node.js types, and lint allows only imports of its own files and `@noble/hashes`. Storage, screens and printers live in other packages and use the core.
- **Money is whole centavos.** Prices and totals are integers in centavos. Quantities are integers in thousandths, so 1.5 is `1500`. Never do money arithmetic with decimal numbers. Use `lineTotal()`, which rounds once per line.
- **Events are never changed.** Sales, voids and closings are only ever appended. No code, screen or debug tool may edit or delete one, not even in a demo.
- **Every store passes the same tests.** A new place to keep records, such as SQLite in Phase 2, implements the `Store` interface in `packages/storage` and runs the shared tests in `packages/storage/test/contract.ts`. A store that only passes its own tests isn't finished.
- **Plain words for people.** Questions and messages that a cashier sees are short and plain, one question at a time, and never show an error code.
- **TypeScript that Node.js can run directly.** Imports between files end in `.ts`. Only use TypeScript that can be stripped: no `enum`, `namespace` or constructor parameter properties. The compiler settings enforce this.
- **Works on Windows and Linux.** Scripts in `package.json` must run in both, so use Node.js scripts, not Bash-only commands. Files use LF line endings. `.gitattributes` handles this, so don't change it.
- **Dependencies.** Add one only if it's really needed, and only under the MIT, Apache-2.0, BSD or ISC licences. Commit `pnpm-lock.yaml` with it.

## Good first contributions

- **Sale lines from real stores.** How do cashiers near you write a sale? Add the line and what it should mean as a test in `packages/core/test/line.test.ts`. If the parser gets it wrong, the failing test is already a useful pull request.
- **A line the till misreads.** Open an issue with the line, the products involved and what it should have meant.
- **Languages and printers.** Starter tasks for these open when their packages are created: words for each language in `packages/lang` (Phase 1) and printer drivers in `packages/printing` (Phase 2).

## Licence

By contributing, you agree that your work is released under the [Apache-2.0 licence](LICENSE), like the rest of the project.
