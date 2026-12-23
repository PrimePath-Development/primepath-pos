# Steps: set up and test the POS

How to get the project running on this laptop and check that it works. Each feature branch updates this file, so the steps always match the branch you are on.

> **The web app keeps its sales in this browser.** Sales, prices and customers are saved in the browser's own storage (IndexedDB), so they survive a reload or a restart. Each browser keeps a separate till, and clearing the browser's site data deletes it. Export and storage warnings come later in Phase 1.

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
git switch feature/store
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

- `pnpm test` ends with `Test Files 12 passed` and `Tests 219 passed`. The numbers grow as features are added. Any line with `FAIL` means a test failed.
- `pnpm typecheck` and `pnpm lint` print the commands they ran and nothing else. Any `error` line means a problem.

Don't merge a branch unless all three pass.

To run one area's tests, add part of the file name:

```powershell
pnpm test rules   # the plan's "Rules that must never break"
pnpm test line    # the sale line
pnpm test App     # the till screen
pnpm test storage # where sales are kept: in memory and in the browser
```

`pnpm test:watch` runs the tests again every time a file is saved. Stop it with Ctrl+C.

## 5. Try the web app

```powershell
pnpm start
```

When it prints `Local: http://localhost:5173/`, open that address in your browser. If port 5173 is busy, it picks the next one, such as 5174. Use the address it prints.

The till starts with **no products**, like a new store. The first time you sell an item, it asks the price once, then remembers it.

The table below starts from an empty till. If you've tried the app in this browser before, empty it first (see "Start again with an empty till" below), or the invoice numbers carry on from your earlier sales.

Type each line in the **Sale line** box and press Enter:

| Type | What you should see |
|---|---|
| `2 coke 1 skyflakes 100` | It asks "How much is one coke?". Type `25` and press Enter. The line becomes `2 coke @25 1 skyflakes 100` and the cursor goes back to it |
| Enter again | It asks "How much is one skyflakes?". Type `10`, then Enter |
| *(nothing more to type)* | Below the line: 2 coke ₱50.00, 1 skyflakes ₱10.00, Total ₱60.00, Received ₱100.00, Change ₱40.00. The button says **Save sale** |
| Enter again | "Saved 001-000000001", and the line clears for the next sale |
| `2 coke` | Coke is known now, so it shows ₱50.00 while you type, with no question. Enter saves it as `001-000000002` |
| `1 kandila @15` | A new item with its price: ₱15.00 straight away. Enter saves it. After that, `2 kandila` shows ₱30.00 |
| `3 kandila utang Aling Nena` | "On credit for Aling Nena". The saved sale keeps a customer number, not her name |
| `2 coke gcash` | "Paid by gcash" |
| `1 coke 10`, then Enter | "The total is ₱25.00. How much did the customer give?" Type `50` and press Enter. The change shows ₱25.00 |
| `2 candle`, then Enter, then `abc` | "Type an amount, such as 15 or 15.50." Nothing changes until you type a price |

Also check:

- A question never appears while you're still typing, only after Enter.
- Pressing Enter twice quickly saves the sale once. The second invoice number follows the first, with no gap.
- Everything works with the mouse, and with the keyboard alone: Tab moves between the boxes and buttons.

**Sales survive a reload.** After the table above:

1. Reload the page with F5.
2. Type `2 coke`. It shows ₱50.00 with no question, because the price was saved.
3. Press Enter. The invoice number follows the last one before the reload, with no gap.

Closing the browser and opening the address again works the same way.

**Two tabs can't take the same invoice number.**

1. Open the same address in a second tab and save a sale there.
2. Go back to the first tab and save a sale.
3. It says "A sale was saved on this till in another tab or window. Reload this page before selling here.", and keeps your line.
4. Reload that tab and press Enter. The sale saves with the next number.

**Start again with an empty till:** press F12, open the **Application** tab, choose **Storage** on the left, then **Clear site data**. Close the developer tools and reload. This deletes every sale, price and customer the app saved in this browser.

To stop the app, go back to PowerShell and press Ctrl+C.

## 6. Try the core in the terminal

```powershell
pnpm demo
```

The same core in a terminal, with sample products already set up (Coke, Coke 1.5, Skyflakes, 555 Sardines, Bigas and others) and barcodes. It also has `void`, `totals`, `close` and `check` commands, which the web app doesn't have yet. Type `help` to see them and `quit` to leave.

## 7. Check CI on GitHub

After you push a branch, open the [Actions page](https://github.com/Iwop-Mag/primepath-pos/actions). Every push runs the install, typecheck, lint and tests on both Linux and Windows. A green tick on both means the branch passes.

## If something goes wrong

| Problem | Fix |
|---|---|
| `pnpm` is not recognized | Run `npm install -g pnpm`, then open a new terminal |
| Errors about the Node.js version | `node --version` should print v26. If it doesn't, run `nvm use 26` as administrator |
| Tests fail, or the page is blank, right after switching branches | Stop the app with Ctrl+C, run `pnpm install`, then `pnpm start` again |
| `ERR_PNPM_OUTDATED_LOCKFILE` | The branch's lockfile doesn't match its packages. Tell Claude Code which branch |
| The page shows old behaviour | Reload it with Ctrl+F5 |
| "The till can't start, because this browser won't let it save sales" | The browser is blocking site data for `localhost`. Allow it in the browser's privacy settings, or try another browser, then reload |
| Invoice numbers don't start at `001-000000001` | The browser still has sales from an earlier try. Empty the till (step 5) to start again |
| ₱ shows as `?` or odd characters in the terminal | Use Windows Terminal instead of the old console window |
