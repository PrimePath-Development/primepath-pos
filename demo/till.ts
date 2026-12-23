// A till in the terminal, for trying the core before the Phase 1 app exists.
// Run it with `pnpm start`. Sales are kept in memory only and are gone when it stops.

import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import {
  createCatalog,
  firstBroken,
  formatPesos,
  formatQuantity,
  parseLine,
  parsePesos,
  Till,
  TillError,
} from '../packages/core/src/index.ts';
import type { EventLog, Product, SaleDraft, SaleInput, TillEvent } from '../packages/core/src/index.ts';
import { sampleLines, sampleProducts, sampleWords } from './sample-data.ts';

class MemoryLog implements EventLog {
  readonly events: TillEvent[] = [];

  append(event: TillEvent): Promise<void> {
    this.events.push(event);
    return Promise.resolve();
  }

  readAll(): Promise<readonly TillEvent[]> {
    return Promise.resolve(this.events);
  }
}

const products: Product[] = [...sampleProducts];
let catalog = createCatalog(products);
const customers = new Map<string, string>(); // lower-case name -> customer ID
const log = new MemoryLog();
const till = await Till.open(log, { tillNo: '001', userId: 'demo' });
const terminal = createInterface({ input: stdin, output: stdout, terminal: stdin.isTTY });
// Reading lines through the iterator keeps lines that arrive early, such as piped input.
const incoming = terminal[Symbol.asyncIterator]();

/** Shows a prompt and waits for the next line. Empty when the input has ended. */
async function ask(prompt: string): Promise<string> {
  stdout.write(prompt);
  const next = await incoming.next();
  if (next.done) throw new InputEnded();
  return next.value.trim();
}

class InputEnded extends Error {}

function show(text = ''): void {
  stdout.write(`${text}\n`);
}

function showHelp(): void {
  show('Type a sale line and press Enter. Try:');
  for (const line of sampleLines) show(`  ${line}`);
  show();
  show('Other commands:');
  show('  void 001-000000001 wrong item   void a sale, with the reason');
  show('  totals                          totals since the last closing');
  show('  close                           close the day');
  show('  check                           check every saved record');
  show('  products                        list the products');
  show('  help, quit');
}

function showProducts(): void {
  for (const product of products) {
    const barcode = product.barcode ? `  barcode ${product.barcode}` : '';
    show(`  ${product.name.padEnd(16)} ${formatPesos(product.priceCentavos).padStart(9)}${barcode}`);
  }
}

/** Turns a draft into what the till sells: new items join the product list, names become customer IDs. */
function toSale(draft: SaleDraft): SaleInput {
  const lines = draft.lines.map(({ totalCentavos: _total, ...line }) => {
    if (line.productId !== null) return line;
    const product: Product = { id: `p-new-${products.length + 1}`, name: line.name, priceCentavos: line.unitCentavos };
    products.push(product);
    catalog = createCatalog(products);
    show(`  Added ${line.name} to the products at ${formatPesos(line.unitCentavos)}.`);
    return { ...line, productId: product.id };
  });
  const { payment } = draft;
  if (payment.kind === 'credit') {
    const key = payment.customerName.toLowerCase();
    const customerId = customers.get(key) ?? `c-${customers.size + 1}`;
    customers.set(key, customerId);
    return { lines, payment: { kind: 'credit', customerId } };
  }
  if (payment.kind === 'cash') {
    return { lines, payment: payment.tenderedCentavos === null ? { kind: 'cash' } : { kind: 'cash', tenderedCentavos: payment.tenderedCentavos } };
  }
  return { lines, payment };
}

/** Reads a sale line, asking one question at a time, and returns the draft to sell. */
async function draftFrom(firstLine: string): Promise<SaleDraft | null> {
  let line = firstLine;
  for (;;) {
    const result = parseLine(line, catalog, sampleWords);
    if (result.kind === 'empty') return null;
    if (result.kind === 'sale') return result.draft;

    const { question } = result;
    switch (question.kind) {
      case 'price': {
        const answer = await ask(`${question.text} `);
        if (parsePesos(answer) === null) {
          show('Type an amount, such as 15 or 15.50.');
          return null;
        }
        const at = line.toLowerCase().indexOf(question.name.toLowerCase()) + question.name.length;
        line = `${line.slice(0, at)} @${answer}${line.slice(at)}`;
        break;
      }
      case 'choose': {
        show(question.text);
        question.options.forEach((option, index) => {
          const items = option.lines.map((l) => `${formatQuantity(l.qtyMilli)} ${l.name}`).join(' and ');
          show(`  ${index + 1}. ${items}`);
        });
        const picked = question.options[Number(await ask('Type its number: ')) - 1];
        if (!picked) return null;
        return picked;
      }
      case 'notEnough': {
        const answer = await ask(`${question.text} `);
        line = `${line.trim().split(/\s+/).slice(0, -1).join(' ')} ${answer}`;
        break;
      }
      case 'customer': {
        const answer = await ask(`${question.text} `);
        if (!answer) return null;
        line = `${line} ${answer}`;
        break;
      }
      case 'unknownBarcode':
      case 'notUnderstood':
        show(question.text);
        return null;
    }
  }
}

async function sell(line: string): Promise<void> {
  const draft = await draftFrom(line);
  if (!draft) return;
  const sale = await till.sell(toSale(draft));
  for (const item of sale.lines) {
    show(`  ${formatQuantity(item.qtyMilli).padStart(5)} ${item.name.padEnd(16)} ${formatPesos(item.totalCentavos).padStart(10)}`);
  }
  show(`  Total ${formatPesos(sale.totalCentavos)}`);
  if (sale.payment.kind === 'cash') {
    show(`  Received ${formatPesos(sale.payment.tenderedCentavos)}, change ${formatPesos(sale.payment.changeCentavos)}`);
  } else if (sale.payment.kind === 'ewallet') {
    show(`  Paid by ${sale.payment.method}`);
  } else {
    show(`  On credit, customer ${sale.payment.customerId}`);
  }
  show(`  Saved as ${sale.invoice}, day ${sale.day}.`);
}

function showTotals(): void {
  const { lifetimeCentavos, period } = till.totals;
  show(`  Sales ${formatPesos(period.salesCentavos)} (${period.saleCount})`);
  show(`  Voids ${formatPesos(period.voidsCentavos)} (${period.voidCount})`);
  show(`  Net   ${formatPesos(period.netCentavos)}`);
  show(`  Lifetime sales ${formatPesos(lifetimeCentavos)}`);
}

show('POS core demo. Sales stay in memory and are gone when you quit.');
show();
showProducts();
show();
showHelp();

for (;;) {
  let input: string;
  try {
    input = await ask('\n> ');
  } catch (error) {
    if (error instanceof InputEnded) break;
    throw error;
  }
  const [command = '', ...rest] = input.split(/\s+/);
  try {
    if (command === 'quit' || command === 'exit') break;
    else if (command === 'help') showHelp();
    else if (command === 'products') showProducts();
    else if (command === 'totals') showTotals();
    else if (command === 'void') {
      const [invoice = '', ...reason] = rest;
      const voided = await till.voidSale(invoice, reason.join(' '));
      show(`  Voided ${voided.invoice} (${formatPesos(voided.totalCentavos)}): ${voided.reason}`);
    } else if (command === 'close') {
      const closing = await till.closeDay();
      show(`  Closed ${closing.day}.`);
      show(`  Sales ${formatPesos(closing.salesCentavos)} (${closing.saleCount})`);
      show(`  Voids ${formatPesos(closing.voidsCentavos)} (${closing.voidCount})`);
      show(`  Net   ${formatPesos(closing.netCentavos)}`);
      show(`  Lifetime sales ${formatPesos(closing.lifetimeCentavos)}`);
    } else if (command === 'check') {
      const broken = firstBroken(log.events);
      show(broken === null
        ? `  All ${log.events.length} records check out.`
        : `  Record ${broken.index + 1} ${broken.problem === 'altered' ? 'was changed' : 'does not follow the one before it'}.`);
    } else await sell(input);
  } catch (error) {
    if (error instanceof InputEnded) break;
    if (error instanceof TillError) show(`  ${error.message}`);
    else throw error;
  }
}

terminal.close();
