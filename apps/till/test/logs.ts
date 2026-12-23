import type { TillEvent } from '@pos/core';
import { MemoryLog } from '../src/memory-log.ts';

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
