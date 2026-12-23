// The sale line: one line typed, scanned or spoken, such as "2 coke 1 skyflakes 100",
// read into a sale draft or one plain question (plan.md, "The sale line").
//
// The parser tries every way the line could be read. A number can be a quantity, the start
// of a product name ("555 sardines") or, at the end, the amount received. Product names are
// tried longest first ("coke 1.5" before "coke"). Readings whose cash can't pay the total are
// dropped. If one reading is left, that is the sale. If several are left, it asks which.

import { formatPesos, formatQuantity, lineTotal, parsePesos, parseQuantity } from './money.ts';

export interface Product {
  id: string;
  name: string;
  priceCentavos: number;
  barcode?: string;
}

/** Payment words, in lower case. packages/lang provides them for each language. */
export interface Words {
  /** Words that put the sale on a customer's credit, such as "utang". The customer's name follows. */
  credit: readonly string[];
  /** E-wallet names, such as "gcash". Must be the last word of the line. */
  ewallet: readonly string[];
}

export interface DraftLine {
  /** Null for an item that isn't in the product list yet, such as "1 kandila @15". */
  productId: string | null;
  name: string;
  qtyMilli: number;
  unitCentavos: number;
  totalCentavos: number;
}

export type DraftPayment =
  /** Null when no amount received was typed. */
  | { kind: 'cash'; tenderedCentavos: number | null }
  | { kind: 'ewallet'; method: string }
  /** The name as typed. The app finds or adds the customer and sells with their ID. */
  | { kind: 'credit'; customerName: string };

export interface SaleDraft {
  lines: DraftLine[];
  totalCentavos: number;
  payment: DraftPayment;
  /** Only when cash received was typed. */
  changeCentavos: number | null;
}

export type Question =
  | { kind: 'price'; name: string; text: string }
  | { kind: 'unknownBarcode'; barcode: string; text: string }
  | { kind: 'choose'; options: SaleDraft[]; text: string }
  | { kind: 'notEnough'; totalCentavos: number; tenderedCentavos: number; text: string }
  | { kind: 'customer'; text: string }
  | { kind: 'notUnderstood'; text: string };

export type LineResult =
  | { kind: 'empty' }
  | { kind: 'sale'; draft: SaleDraft }
  | { kind: 'question'; question: Question };

/** Products indexed for the parser. Build it once when the product list changes, not on every key press. */
export interface Catalog {
  readonly byName: ReadonlyMap<string, Product>;
  readonly byBarcode: ReadonlyMap<string, Product>;
  /** The most words in any product name. */
  readonly longestName: number;
}

const BARCODE = /^\d{8,14}$/;
const MAX_READINGS = 50;

function nameKey(name: string): string {
  return name.normalize('NFC').toLowerCase().trim().split(/\s+/).join(' ');
}

export function createCatalog(products: readonly Product[]): Catalog {
  const byName = new Map<string, Product>();
  const byBarcode = new Map<string, Product>();
  let longestName = 0;
  for (const product of products) {
    const key = nameKey(product.name);
    if (!key) continue;
    if (!byName.has(key)) byName.set(key, product);
    if (product.barcode && !byBarcode.has(product.barcode)) byBarcode.set(product.barcode, product);
    longestName = Math.max(longestName, key.split(' ').length);
  }
  return { byName, byBarcode, longestName };
}

interface Token {
  raw: string;
  low: string;
}

function tokenize(line: string): Token[] {
  const text = line
    .normalize('NFC')
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1') // 1,000 is one thousand
    .replace(/,/g, ' ') // any other comma separates
    .replace(/@\s+/g, '@'); // "@ 15" is "@15"
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((raw) => ({ raw, low: raw.toLowerCase() }));
}

interface Reading {
  lines: DraftLine[];
  payment?: DraftPayment;
  question?: Question;
}

const ask = {
  price: (name: string): Question => ({ kind: 'price', name, text: `How much is one ${name}?` }),
  barcode: (barcode: string): Question => ({
    kind: 'unknownBarcode',
    barcode,
    text: `What is the item with barcode ${barcode}?`,
  }),
  customer: (): Question => ({ kind: 'customer', text: 'Who is this credit for?' }),
  whatSold: (): Question => ({ kind: 'notUnderstood', text: 'What did you sell?' }),
  word: (raw: string): Question => ({ kind: 'notUnderstood', text: `I didn't understand "${raw}". What did you mean?` }),
};

export function parseLine(line: string, catalog: Catalog, words: Words): LineResult {
  const tokens = tokenize(line);
  if (tokens.length === 0) return { kind: 'empty' };

  const credit = new Set(words.credit.map((word) => word.toLowerCase()));
  const ewallet = new Set(words.ewallet.map((word) => word.toLowerCase()));
  const n = tokens.length;
  const readings: Reading[] = [];
  let stuckAt = 0;

  const at = (i: number): Token => tokens[i] as Token;
  const isBarcode = (i: number) => BARCODE.test(at(i).low);
  const isPlainWord = (i: number) => {
    const { low } = at(i);
    return (
      !BARCODE.test(low) &&
      parseQuantity(low) === null &&
      parsePesos(low) === null &&
      !low.startsWith('@') &&
      !credit.has(low) &&
      !ewallet.has(low)
    );
  };
  const priceAt = (i: number): number | null => {
    if (i >= n) return null;
    const { low } = at(i);
    return low.startsWith('@') ? parsePesos(low.slice(1)) : null;
  };

  function stuck(i: number): void {
    stuckAt = Math.max(stuckAt, i);
  }

  function addLine(lines: DraftLine[], productId: string | null, name: string, qtyMilli: number, unitCentavos: number) {
    try {
      return [...lines, { productId, name, qtyMilli, unitCentavos, totalCentavos: lineTotal(unitCentavos, qtyMilli) }];
    } catch {
      return null; // an amount too large to be real
    }
  }

  /** Reads from token i onwards, after the items already read. */
  function read(i: number, lines: DraftLine[]): void {
    if (readings.length >= MAX_READINGS) return;
    if (i === n) {
      readings.push({ lines, payment: { kind: 'cash', tenderedCentavos: null } });
      return;
    }
    const token = at(i);

    if (credit.has(token.low)) {
      const customerName = tokens.slice(i + 1).map((t) => t.raw).join(' ');
      if (lines.length === 0) readings.push({ lines, question: ask.whatSold() });
      else if (!customerName) readings.push({ lines, question: ask.customer() });
      else readings.push({ lines, payment: { kind: 'credit', customerName } });
      return;
    }

    if (ewallet.has(token.low) && i === n - 1) {
      if (lines.length === 0) readings.push({ lines, question: ask.whatSold() });
      else readings.push({ lines, payment: { kind: 'ewallet', method: token.low } });
      return;
    }

    if (i === n - 1 && !isBarcode(i)) {
      const tendered = parsePesos(token.low);
      if (tendered !== null) {
        if (lines.length === 0) readings.push({ lines, question: ask.whatSold() });
        else readings.push({ lines, payment: { kind: 'cash', tenderedCentavos: tendered } });
        return;
      }
    }

    // A number before an item is its quantity. It may also start a product name, so try both.
    const qty = isBarcode(i) ? null : parseQuantity(token.low);
    if (qty !== null && i + 1 < n) readItem(i + 1, qty, lines);
    readItem(i, 1000, lines);
  }

  /** Reads one item starting at token j, sold `qtyMilli` times. */
  function readItem(j: number, qtyMilli: number, lines: DraftLine[]): void {
    // Barcodes are matched before anything else.
    if (isBarcode(j)) {
      const product = catalog.byBarcode.get(at(j).low);
      if (product) withPrice(j + 1, product, qtyMilli, lines);
      else readings.push({ lines, question: ask.barcode(at(j).low) });
      return;
    }

    let plainRun = 0;
    while (j + plainRun < n && isPlainWord(j + plainRun)) plainRun += 1;

    // Known product names, longest first.
    let matched = false;
    let coversRun = false;
    for (let length = Math.min(catalog.longestName, n - j); length >= 1; length -= 1) {
      const key = tokens.slice(j, j + length).map((t) => t.low).join(' ');
      const product = catalog.byName.get(key);
      if (!product) continue;
      matched = true;
      if (length >= plainRun) coversRun = true;
      withPrice(j + length, product, qtyMilli, lines);
    }

    // Words that aren't a known product: a new item, which needs a price.
    if (plainRun > 0 && !coversRun) {
      const name = tokens.slice(j, j + plainRun).map((t) => t.raw).join(' ');
      const price = priceAt(j + plainRun);
      if (price === null) {
        readings.push({ lines, question: ask.price(name) });
        return;
      }
      const next = addLine(lines, null, name, qtyMilli, price);
      if (next) read(j + plainRun + 1, next);
      else stuck(j);
      return;
    }

    if (!matched) stuck(j);
  }

  /** Adds a known product, at the price after it if one was typed with @. */
  function withPrice(i: number, product: Product, qtyMilli: number, lines: DraftLine[]): void {
    const price = priceAt(i);
    const next = addLine(lines, product.id, product.name, qtyMilli, price ?? product.priceCentavos);
    if (next) read(price === null ? i : i + 1, next);
    else stuck(i);
  }

  read(0, []);
  return choose(readings, tokens[stuckAt]?.raw ?? '');
}

function toDraft(reading: Reading): SaleDraft {
  const { lines } = reading;
  const payment = reading.payment as DraftPayment;
  const totalCentavos = lines.reduce((sum, line) => sum + line.totalCentavos, 0);
  const changeCentavos =
    payment.kind === 'cash' && payment.tenderedCentavos !== null ? payment.tenderedCentavos - totalCentavos : null;
  return { lines, totalCentavos, payment, changeCentavos };
}

function describe(draft: SaleDraft): string {
  return draft.lines.map((line) => `${formatQuantity(line.qtyMilli)} ${line.name}`).join(' and ');
}

/** Picks the result from every reading of the line. */
function choose(readings: Reading[], stuckWord: string): LineResult {
  const drafts = readings.filter((reading) => reading.payment).map(toDraft);
  const paid = drafts.filter((draft) => draft.changeCentavos === null || draft.changeCentavos >= 0);

  const unique = [...new Map(paid.map((draft) => [JSON.stringify(draft), draft])).values()];
  const [only] = unique;
  if (unique.length === 1 && only) return { kind: 'sale', draft: only };
  if (unique.length > 1) {
    return {
      kind: 'question',
      question: { kind: 'choose', options: unique, text: `Did you mean ${unique.map(describe).join(', or ')}?` },
    };
  }

  const short = drafts.find((draft) => draft.changeCentavos !== null && draft.changeCentavos < 0);
  if (short && short.payment.kind === 'cash' && short.payment.tenderedCentavos !== null) {
    return {
      kind: 'question',
      question: {
        kind: 'notEnough',
        totalCentavos: short.totalCentavos,
        tenderedCentavos: short.payment.tenderedCentavos,
        text: `The total is ${formatPesos(short.totalCentavos)}. How much did the customer give?`,
      },
    };
  }

  // One question at a time: the one that comes earliest in the line.
  const asking = readings.filter((reading) => reading.question);
  asking.sort((a, b) => a.lines.length - b.lines.length);
  const first = asking[0]?.question;
  if (first) return { kind: 'question', question: first };

  return { kind: 'question', question: ask.word(stuckWord) };
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * The sale line after the cashier answers a question, ready to be read again. Null if the
 * answer doesn't fit the question, or if the question isn't answered by typing (choose,
 * an unknown barcode or a word not understood).
 */
export function applyAnswer(line: string, question: Question, answer: string): string | null {
  const typed = answer.trim();
  switch (question.kind) {
    case 'price': {
      if (parsePesos(typed) === null) return null;
      // The item's words as whole words, with any spacing between them.
      const words = question.name.trim().split(/\s+/).map(escapeRegExp).join('\\s+');
      const item = new RegExp(`(^|[\\s,])(${words})(?=[\\s,]|$)`, 'i').exec(line);
      if (!item) return null;
      const end = item.index + item[0].length;
      return `${line.slice(0, end)} @${typed}${line.slice(end)}`;
    }
    case 'notEnough':
      if (parsePesos(typed) === null) return null;
      return `${line.trimEnd().replace(/\S+$/, '')}${typed}`;
    case 'customer':
      return typed ? `${line.trimEnd()} ${typed}` : null;
    case 'choose':
    case 'unknownBarcode':
    case 'notUnderstood':
      return null;
  }
}
