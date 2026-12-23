# POS (working name)

An open-source, offline-first point of sale for small Philippine stores. The cashier types, scans or says one line, such as `2 coke 1 skyflakes 100`, and the till shows the items, the total and the change. Selling never needs the internet, an account or a server.

> **Experimental. Not for official invoices.** This POS is not accredited by the BIR.

## Status

Phase 1 of [plan.md](plan.md) is under way. Phase 0 built the core, which reads sale lines and records sales, voids and closings, with tests for every rule it controls. The till web app sells from one sale line and keeps its sales, prices and customers in the browser, so they survive a reload. [features.md](features.md) lists every planned feature and the gap it fills.

## Try it

You need Node.js 24 or later (26 is recommended), [pnpm](https://pnpm.io/installation) and Git. It works the same on Windows, macOS and Linux.

```sh
git clone <repository URL> pos
cd pos
pnpm install
pnpm start
```

`pnpm start` runs the till web app. Open the address it prints, such as `http://localhost:5173/`, and type sale lines such as these, pressing Enter after each:

| Line | What happens |
|---|---|
| `2 coke 1 skyflakes 100` | Two items, ₱100 received, and the change |
| `1 kandila @15` | Sells a new item at ₱15 and adds it to the products |
| `3 itlog utang Aling Nena` | Puts the total on her credit |
| `2 coke gcash` | Records an e-wallet payment |
| `2 candle` | Asks "How much is one candle?" |

The till starts with no products, so it asks each item's price once. Sales and prices are saved in the browser and survive a reload. `pnpm demo` runs the same core in the terminal, with sample products. [STEPS.md](STEPS.md) has the full setup and test steps, with what you should see at each one.

## Checks

```sh
pnpm test        # every test
pnpm typecheck   # TypeScript
pnpm lint        # ESLint
```

GitHub Actions runs all three on Linux and Windows for every push and pull request.

## Layout

```
apps/till/         the till web app (React), which `pnpm start` runs
packages/core/     line parser and till: pure TypeScript, no screen, storage or network code
packages/storage/  where a till's records are kept: in memory and in the browser (IndexedDB)
demo/              the terminal till that `pnpm demo` runs, and its sample data
docs/              decisions.md: every change to the plan, with the reason
plan.md            the build plan, phase by phase
features.md        every feature, the gap it fills and when it is done
STEPS.md           how to set up and test the project, step by step
AI-USED.md         the AI tools used to build it
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). AI tools used to build the project are listed in [AI-USED.md](AI-USED.md).

## Licence

[Apache-2.0](LICENSE). The server, which arrives in Phase 8, will be AGPL-3.0.
