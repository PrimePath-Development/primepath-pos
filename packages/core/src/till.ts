// The till: sells, voids and closes the day by appending events to a log.
// Every total is worked out from those events (plan.md, "Rules that must never break").

import { GENESIS, seal } from './chain.ts';
import { manilaDay, nextDay } from './days.ts';
import { formatPesos, lineTotal } from './money.ts';

// ---------------------------------------------------------------------------
// What the till is asked to do

export interface SaleLineInput {
  /** The product's ID, or null for an item that isn't in the product list. */
  productId: string | null;
  name: string;
  /** Quantity in thousandths: 1.5 is 1500. */
  qtyMilli: number;
  unitCentavos: number;
}

export type PaymentInput =
  /** With no amount received, the customer paid the exact total. */
  | { kind: 'cash'; tenderedCentavos?: number }
  | { kind: 'ewallet'; method: string }
  /** Only the customer's ID, never a name, so the name can be deleted later (T1). */
  | { kind: 'credit'; customerId: string };

export interface SaleInput {
  lines: readonly SaleLineInput[];
  payment: PaymentInput;
}

// ---------------------------------------------------------------------------
// Events. Version 1 of the format. Events are never changed once saved.

export interface SaleLine extends SaleLineInput {
  totalCentavos: number;
}

export type Payment =
  | { kind: 'cash'; tenderedCentavos: number; changeCentavos: number }
  | { kind: 'ewallet'; method: string }
  | { kind: 'credit'; customerId: string };

interface EventMeta {
  /** Event format version. */
  v: 1;
  /** Position in this till's log, from 1. */
  seq: number;
  /** The device clock when the event was made, in UTC. */
  at: string;
  /** The business day, YYYY-MM-DD in Asia/Manila. Never a day that is already closed. */
  day: string;
  till: string;
  user: string;
  /** Hash of the event before, or GENESIS for the first. */
  prev: string;
  hash: string;
}

export interface SaleEvent extends EventMeta {
  type: 'sale';
  /** Till number and sequence, such as 001-000000042. */
  invoice: string;
  lines: readonly SaleLine[];
  totalCentavos: number;
  payment: Payment;
}

export interface VoidEvent extends EventMeta {
  type: 'void';
  invoice: string;
  reason: string;
  totalCentavos: number;
}

export interface PeriodTotals {
  salesCentavos: number;
  voidsCentavos: number;
  netCentavos: number;
  saleCount: number;
  voidCount: number;
}

/** Closes every event since the previous closing. */
export interface ClosingEvent extends EventMeta, PeriodTotals {
  type: 'closing';
  lifetimeCentavos: number;
}

export type TillEvent = SaleEvent | VoidEvent | ClosingEvent;

// ---------------------------------------------------------------------------
// Where events are kept. packages/storage provides the real versions.

export interface EventLog {
  /** Resolves only once the event is safely stored. */
  append(event: TillEvent): Promise<void>;
  /** Every event, in the order it was appended. */
  readAll(): Promise<readonly TillEvent[]>;
}

export interface TillSetup {
  /** Three digits, such as "001". */
  tillNo: string;
  userId: string;
  /** Milliseconds since 1970. Defaults to the device clock. */
  clock?: () => number;
}

export type TillProblem =
  | 'bad-till-number'
  | 'wrong-till'
  | 'no-items'
  | 'bad-line'
  | 'not-enough-cash'
  | 'no-ewallet'
  | 'no-customer'
  | 'unknown-invoice'
  | 'already-voided'
  | 'no-reason'
  | 'day-closed'
  | 'invoice-limit';

/** An action the till refused. `message` is plain words that can be shown to the cashier. */
export class TillError extends Error {
  readonly problem: TillProblem;

  constructor(problem: TillProblem, message: string) {
    super(message);
    this.name = 'TillError';
    this.problem = problem;
  }
}

// ---------------------------------------------------------------------------
// State worked out from the events

const TILL_NUMBER = /^\d{3}$/;
const LAST_INVOICE = 999_999_999;

interface State {
  seq: number;
  lastHash: string;
  invoiceCount: number;
  lastEventDay: string | null;
  lastClosedDay: string | null;
  lifetimeCentavos: number;
  period: PeriodTotals;
  /** Total and void status of every sale, by invoice. */
  sales: Map<string, { totalCentavos: number; voided: boolean }>;
}

function emptyPeriod(): PeriodTotals {
  return { salesCentavos: 0, voidsCentavos: 0, netCentavos: 0, saleCount: 0, voidCount: 0 };
}

function apply(state: State, event: TillEvent): void {
  state.seq = event.seq;
  state.lastHash = event.hash;
  state.lastEventDay = event.day;
  switch (event.type) {
    case 'sale':
      // The number after the till number, such as 42 in 001-000000042.
      state.invoiceCount = Number(event.invoice.slice(event.invoice.indexOf('-') + 1));
      state.lifetimeCentavos += event.totalCentavos;
      state.period.salesCentavos += event.totalCentavos;
      state.period.netCentavos += event.totalCentavos;
      state.period.saleCount += 1;
      state.sales.set(event.invoice, { totalCentavos: event.totalCentavos, voided: false });
      break;
    case 'void': {
      const sale = state.sales.get(event.invoice);
      if (sale) sale.voided = true;
      state.period.voidsCentavos += event.totalCentavos;
      state.period.netCentavos -= event.totalCentavos;
      state.period.voidCount += 1;
      break;
    }
    case 'closing':
      state.lastClosedDay = event.day;
      state.period = emptyPeriod();
      break;
  }
}

function later(a: string, b: string | null): string {
  return b !== null && b > a ? b : a;
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function spokenDay(day: string): string {
  const [year, month, date] = day.split('-');
  return `${Number(date)} ${MONTHS[Number(month) - 1] ?? ''} ${year ?? ''}`;
}

// ---------------------------------------------------------------------------

export class Till {
  readonly #log: EventLog;
  readonly #tillNo: string;
  readonly #userId: string;
  readonly #clock: () => number;
  readonly #state: State;
  /** Actions run one at a time, in the order they were asked for (rule 7). */
  #queue: Promise<unknown> = Promise.resolve();

  private constructor(log: EventLog, setup: TillSetup, state: State) {
    this.#log = log;
    this.#tillNo = setup.tillNo;
    this.#userId = setup.userId;
    this.#clock = setup.clock ?? (() => Date.now());
    this.#state = state;
  }

  /** Opens a till over its log, working out its state from the saved events. */
  static async open(log: EventLog, setup: TillSetup): Promise<Till> {
    if (!TILL_NUMBER.test(setup.tillNo)) {
      throw new TillError('bad-till-number', 'A till number has three digits, such as 001.');
    }
    const state: State = {
      seq: 0,
      lastHash: GENESIS,
      invoiceCount: 0,
      lastEventDay: null,
      lastClosedDay: null,
      lifetimeCentavos: 0,
      period: emptyPeriod(),
      sales: new Map(),
    };
    for (const event of await log.readAll()) {
      if (event.till !== setup.tillNo) {
        throw new TillError('wrong-till', `These records belong to till ${event.till}, not till ${setup.tillNo}.`);
      }
      apply(state, event);
    }
    return new Till(log, setup, state);
  }

  /** The lifetime sales total, which never goes down, and the totals since the last closing. */
  get totals(): { lifetimeCentavos: number; period: PeriodTotals } {
    return { lifetimeCentavos: this.#state.lifetimeCentavos, period: { ...this.#state.period } };
  }

  sell(sale: SaleInput): Promise<SaleEvent> {
    return this.#oneAtATime(() => {
      const lines = checkLines(sale.lines);
      const totalCentavos = lines.reduce((sum, line) => sum + line.totalCentavos, 0);
      const payment = checkPayment(sale.payment, totalCentavos);
      if (this.#state.invoiceCount >= LAST_INVOICE) {
        throw new TillError('invoice-limit', 'This till has used every invoice number. Set up a new till number.');
      }
      const invoice = `${this.#tillNo}-${String(this.#state.invoiceCount + 1).padStart(9, '0')}`;
      return this.#record({ type: 'sale', invoice, lines, totalCentavos, payment });
    });
  }

  voidSale(invoice: string, reason: string): Promise<VoidEvent> {
    return this.#oneAtATime(() => {
      const why = reason.trim();
      if (!why) throw new TillError('no-reason', 'Say why this sale is being voided.');
      const sale = this.#state.sales.get(invoice);
      if (!sale) throw new TillError('unknown-invoice', `There is no sale ${invoice} on this till.`);
      if (sale.voided) throw new TillError('already-voided', `Sale ${invoice} is already voided.`);
      return this.#record({ type: 'void', invoice, reason: why, totalCentavos: sale.totalCentavos });
    });
  }

  /** Closes every sale and void since the last closing. */
  closeDay(): Promise<ClosingEvent> {
    return this.#oneAtATime(() => {
      const { lastClosedDay } = this.#state;
      if (lastClosedDay !== null && manilaDay(this.#clock()) <= lastClosedDay) {
        throw new TillError(
          'day-closed',
          `${spokenDay(lastClosedDay)} is already closed. If today is a later day, check the device clock.`,
        );
      }
      return this.#record({ type: 'closing', ...this.#state.period, lifetimeCentavos: this.#state.lifetimeCentavos });
    });
  }

  #oneAtATime<T>(action: () => Promise<T>): Promise<T> {
    const result = this.#queue.then(action);
    this.#queue = result.catch(() => undefined);
    return result;
  }

  /** Seals an event, saves it, and only then counts it (rule 3). */
  async #record<T extends TillEvent>(body: Omit<T, keyof EventMeta>): Promise<T> {
    const now = this.#clock();
    const { lastClosedDay, lastEventDay } = this.#state;
    // The day never goes backwards and never lands on a closed day, whatever the clock says (rule 6).
    let day = later(manilaDay(now), lastEventDay);
    if (lastClosedDay !== null) day = later(day, nextDay(lastClosedDay));
    const event = seal(
      {
        ...body,
        v: 1,
        seq: this.#state.seq + 1,
        at: new Date(now).toISOString(),
        day,
        till: this.#tillNo,
        user: this.#userId,
      },
      this.#state.lastHash,
    ) as unknown as T;
    await this.#log.append(event);
    apply(this.#state, event);
    return event;
  }
}

function checkLines(lines: readonly SaleLineInput[]): SaleLine[] {
  if (lines.length === 0) throw new TillError('no-items', 'Add at least one item.');
  return lines.map((line) => {
    const name = line.name.trim();
    if (!name) throw new TillError('bad-line', 'Every item needs a name.');
    let totalCentavos: number;
    try {
      totalCentavos = lineTotal(line.unitCentavos, line.qtyMilli);
    } catch {
      throw new TillError('bad-line', `Check the price and quantity of ${name}.`);
    }
    return { productId: line.productId, name, qtyMilli: line.qtyMilli, unitCentavos: line.unitCentavos, totalCentavos };
  });
}

function checkPayment(payment: PaymentInput, totalCentavos: number): Payment {
  switch (payment.kind) {
    case 'cash': {
      const tendered = payment.tenderedCentavos ?? totalCentavos;
      if (!Number.isSafeInteger(tendered) || tendered < totalCentavos) {
        throw new TillError(
          'not-enough-cash',
          `The total is ${formatPesos(totalCentavos)}. How much did the customer give?`,
        );
      }
      return { kind: 'cash', tenderedCentavos: tendered, changeCentavos: tendered - totalCentavos };
    }
    case 'ewallet': {
      const method = payment.method.trim();
      if (!method) throw new TillError('no-ewallet', 'Which e-wallet was used?');
      return { kind: 'ewallet', method };
    }
    case 'credit': {
      const customerId = payment.customerId.trim();
      if (!customerId) throw new TillError('no-customer', 'Who is this credit for?');
      return { kind: 'credit', customerId };
    }
  }
}
