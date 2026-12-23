import type { EventLog, TillEvent } from '@pos/core';

/**
 * Keeps events in memory only: they are gone when the page reloads.
 * Stands in until feature/store adds IndexedDB storage.
 */
export class MemoryLog implements EventLog {
  readonly saved: TillEvent[] = [];

  append(event: TillEvent): Promise<void> {
    this.saved.push(event);
    return Promise.resolve();
  }

  readAll(): Promise<readonly TillEvent[]> {
    return Promise.resolve(this.saved);
  }
}
