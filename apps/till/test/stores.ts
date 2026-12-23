import type { SaleDraft, SaleEvent, TillEvent } from '@pos/core';
import { MemoryStore } from '@pos/storage';
import type { Store } from '@pos/storage';
import type { TillSession } from '../src/session.ts';

/** A store that fails the next `failNext` sales, like a full or broken disk. */
export class FailingStore extends MemoryStore {
  failNext = 0;

  override append(event: TillEvent): Promise<void> {
    if (this.failNext > 0) {
      this.failNext -= 1;
      return Promise.reject(new Error('disk full'));
    }
    return super.append(event);
  }
}

/** A store that holds each sale until the test releases it, like a slow disk. */
export class GatedStore extends MemoryStore {
  readonly #waiting: (() => void)[] = [];

  get waiting(): number {
    return this.#waiting.length;
  }

  override append(event: TillEvent): Promise<void> {
    return new Promise((resolve, reject) => {
      this.#waiting.push(() => {
        super.append(event).then(resolve, reject);
      });
    });
  }

  release(): void {
    this.#waiting.shift()?.();
  }
}

/** The first saved event, which the test expects to be a sale. */
export async function firstSale(store: Store): Promise<SaleEvent> {
  const [event] = await store.readAll();
  if (event?.type !== 'sale') throw new Error('expected a saved sale');
  return event;
}

/** The sale a line reads as, which the test expects to need no question. */
export function draftOf(session: TillSession, line: string): SaleDraft {
  const result = session.parse(line);
  if (result.kind !== 'sale') throw new Error(`"${line}" did not read as a sale`);
  return result.draft;
}

/** Lets every pending promise callback run. */
export async function settle(): Promise<void> {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
}

/** IDs id-1, id-2 and so on, so tests know which ID a new product or customer gets. */
export function countingIds(): () => string {
  let count = 0;
  return () => {
    count += 1;
    return `id-${count}`;
  };
}
