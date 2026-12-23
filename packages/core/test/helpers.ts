import type { EventLog, SaleInput, TillEvent } from '../src/till.ts';
import { Till, TillError } from '../src/till.ts';

/** The `problem` of the TillError an action was refused with. Fails the test if it wasn't refused. */
export async function problemOf(action: Promise<unknown>): Promise<string> {
  try {
    await action;
  } catch (error) {
    if (error instanceof TillError) return error.problem;
    throw error;
  }
  throw new Error('expected the action to be refused');
}

/** Stands in for storage. Keeps a JSON copy of each event, the way a disk would. */
export class MemoryLog implements EventLog {
  saved: TillEvent[] = [];

  append(event: TillEvent): Promise<void> {
    this.saved.push(JSON.parse(JSON.stringify(event)) as TillEvent);
    return Promise.resolve();
  }

  readAll(): Promise<readonly TillEvent[]> {
    return Promise.resolve(this.saved);
  }
}

/** A log that fails the next `failNext` saves, like a full or broken disk. */
export class FailingLog extends MemoryLog {
  failNext = 0;

  override append(event: TillEvent): Promise<void> {
    if (this.failNext > 0) {
      this.failNext -= 1;
      return Promise.reject(new Error('disk full'));
    }
    return super.append(event);
  }
}

/** A log that holds each save until the test releases it, like a slow disk. */
export class GatedLog extends MemoryLog {
  readonly #waiting: (() => void)[] = [];

  get waiting(): number {
    return this.#waiting.length;
  }

  override append(event: TillEvent): Promise<void> {
    return new Promise((resolve) => {
      this.#waiting.push(() => {
        void super.append(event).then(resolve);
      });
    });
  }

  release(): void {
    this.#waiting.shift()?.();
  }
}

/** A device clock the test can set, including backwards. */
export function clockAt(iso: string) {
  let now = Date.parse(iso);
  return {
    now: () => now,
    set(next: string) {
      now = Date.parse(next);
    },
  };
}

/** Lets every pending promise callback run. */
export async function settle(): Promise<void> {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
}

// 10:00 on 23 December 2026 in Manila.
export const MORNING = '2026-12-23T02:00:00Z';

export function openTill(log: EventLog, clock = clockAt(MORNING), tillNo = '001'): Promise<Till> {
  return Till.open(log, { tillNo, userId: 'u-owner', clock: clock.now });
}

/** A cash sale of `qtyMilli` cokes at ₱25.00 each. */
export function coke(qtyMilli = 1000, tenderedCentavos?: number): SaleInput {
  return {
    lines: [{ productId: 'p-coke', name: 'coke', qtyMilli, unitCentavos: 2500 }],
    payment: tenderedCentavos === undefined ? { kind: 'cash' } : { kind: 'cash', tenderedCentavos },
  };
}
