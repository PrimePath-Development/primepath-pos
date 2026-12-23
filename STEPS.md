# Steps: set up and test the POS

How to get the project running on this laptop and check that it works. Each feature branch updates this file, so the steps always match the branch you are on.

> **There is no web app yet.** Phase 1 builds it. Until then, you test the core with the checks in step 4 and the terminal till in step 5. Step 6 will describe the web app once it exists.

## 1. One-time setup

You need Node.js 26, pnpm and Git. Check them in PowerShell:

```powershell
node --version   # should print v26.x
pnpm --version   # should print 12.x
git --version
```

- Wrong Node.js version: open PowerShell as administrator and run `nvm install 26`, then `nvm use 26`.
- pnpm missing: run `npm install -g pnpm`, then open a new terminal.

Keep the project in `C:\dev\pos`, not in a folder that OneDrive syncs.

## 2. Get the code

The first time:

```powershell
cd C:\dev
git clone https://github.com/Iwop-Mag/primepath-pos.git pos
cd pos
```

If you already have it: `cd C:\dev\pos`, then `git pull`.

To try a branch, such as a feature that Claude Code built:

```powershell
git fetch
git switch feature/steps-guide
```

Use `git switch main` to go back.

## 3. Initialize

```powershell
pnpm install
```

Run it again after every `git pull` or `git switch`, in case the packages changed. It takes a few seconds.

## 4. Run the checks

```powershell
pnpm test
pnpm typecheck
pnpm lint
```

What passing looks like:

- `pnpm test` ends with `Test Files 6 passed` and `Tests 148 passed`. The numbers grow as features are added. Any line with `FAIL` means a test failed.
- `pnpm typecheck` and `pnpm lint` print the command they ran and nothing else. Any `error` line means a problem.

Don't merge a branch unless all three pass.

To run one area's tests, add part of the file name:

```powershell
pnpm test rules   # the plan's "Rules that must never break"
pnpm test line    # the sale line
```

`pnpm test:watch` runs the tests again every time a file is saved. Stop it with Ctrl+C.

## 5. Try the till in the terminal

```powershell
pnpm start
```

It opens a till with sample products. Type these lines, pressing Enter after each:

| Type | What you should see |
|---|---|
| `2 coke 1 skyflakes 100` | 2 Coke ₱50.00, 1 Skyflakes ₱10.00, total ₱60.00, change ₱40.00, saved as `001-000000001` |
| `2 candle`, then `15` | It asks "How much is one candle?", adds candle at ₱15.00 and sells two for ₱30.00 |
| `2 coke 1.5 skyflakes`, then `1` | It asks which you meant, lists both, and sells the one you pick |
| `1 coke 10`, then `50` | It says the total is ₱25.00 and asks how much the customer gave. Change ₱25.00 |
| `3 itlog utang Aling Nena` | ₱27.00 on credit, with a customer number instead of her name |
| `2 coke gcash` | ₱50.00, paid by gcash |
| `0.5 bigas` | Half a kilo of rice, ₱26.00 |
| `3 2000000000022` | A scanned barcode: 3 Skyflakes, ₱30.00 |

Then try these commands:

| Type | What you should see |
|---|---|
| `void 001-000000001 wrong item` | Voided, with the reason |
| `void 001-000000002` | It asks why the sale is being voided, and doesn't void it |
| `totals` | Sales, voids and net since the last closing, and the lifetime total |
| `check` | "All … records check out." |
| `close` | The day's totals. Typing `close` again is refused, because the day is already closed |
| `quit` | Leaves the till |

Sales are kept in memory only, and are gone when you quit.

## 6. The web app

Not built yet. When Phase 1 adds it, this step will explain how to start it, open it in the browser, make a sale and test it with the network off.

## 7. Check CI on GitHub

After you push a branch, open the [Actions page](https://github.com/Iwop-Mag/primepath-pos/actions). Every push runs the install, typecheck, lint and tests on both Linux and Windows. A green tick on both means the branch passes.

## If something goes wrong

| Problem | Fix |
|---|---|
| `pnpm` is not recognized | Run `npm install -g pnpm`, then open a new terminal |
| Errors about the Node.js version | `node --version` should print v26. If it doesn't, run `nvm use 26` as administrator |
| Tests fail right after switching branches | Run `pnpm install` again |
| `ERR_PNPM_OUTDATED_LOCKFILE` | The branch's lockfile doesn't match its packages. Tell Claude Code which branch |
| ₱ shows as `?` or odd characters | Use Windows Terminal instead of the old console window |
