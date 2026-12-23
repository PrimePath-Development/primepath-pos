# POS (working name)

An open-source, offline-first point of sale for small Philippine stores. The cashier types, scans or says one line, such as `2 coke 1 skyflakes 100`, and the till shows the items, the total and the change. Selling never needs the internet, an account or a server.

> **Experimental. Not for official invoices.** This POS is not accredited by the BIR.

## Status

Phase 0 of [plan.md](plan.md) is done: the core, which reads sale lines and records sales, voids and closings, with tests for every rule it controls. There is no app yet. The till app comes in Phase 1. [features.md](features.md) lists every planned feature and the gap it fills.

## Try it

You need Node.js 24 or later (26 is recommended), [pnpm](https://pnpm.io/installation) and Git. It works the same on Windows, macOS and Linux.

```sh
git clone <repository URL> pos
cd pos
pnpm install
pnpm start
```

`pnpm start` opens a till in the terminal with some sample products. Type sale lines such as these:

| Line | What happens |
|---|---|
| `2 coke 1 skyflakes 100` | Two items, ₱100 received, and the change |
| `1 kandila @15` | Sells a new item at ₱15 and adds it to the products |
| `3 itlog utang Aling Nena` | Puts the total on her credit |
| `2 coke gcash` | Records an e-wallet payment |
| `2 candle` | Asks "How much is one candle?" |

Sales stay in memory and are gone when you quit.

## Checks

```sh
pnpm test        # every test
pnpm typecheck   # TypeScript
pnpm lint        # ESLint
```

GitHub Actions runs all three on Linux and Windows for every push and pull request.

## Layout

```
packages/core/   line parser and till: pure TypeScript, no screen, storage or network code
demo/            the terminal till that `pnpm start` runs, and its sample data
docs/            decisions.md: every change to the plan, with the reason
plan.md          the build plan, phase by phase
features.md      every feature, the gap it fills and when it is done
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

[Apache-2.0](LICENSE). The server, which arrives in Phase 8, will be AGPL-3.0.
