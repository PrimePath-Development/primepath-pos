// Real, sealed events for the store tests, made by a till.

import { Till } from '@pos/core';
import type { EventLog, Product, SaleEvent, TillEvent } from '@pos/core';
import type { Customer } from '../src/index.ts';

/** 8:00 in the morning of 23 December 2026, Manila time. */
export const MORNING = Date.UTC(2026, 11, 23, 0, 0);

/** Keeps what the till appends, with no checks. */
class Recorder implements EventLog {
  readonly events: TillEvent[] = [];

  append(event: TillEvent): Promise<void> {
    this.events.push(event);
    return Promise.resolve();
  }

  readAll(): Promise<readonly TillEvent[]> {
    return Promise.resolve(this.events);
  }
}

/**
 * Three linked sales from till 001. A different `startMs` gives a different chain:
 * its second sale has the same number as this one's, but links to a different first sale.
 */
export async function threeSales(startMs = MORNING): Promise<[SaleEvent, SaleEvent, SaleEvent]> {
  let now = startMs;
  const till = await Till.open(new Recorder(), { tillNo: '001', userId: 'owner', clock: () => now });
  const sell = async (qty: number): Promise<SaleEvent> => {
    const sale = await till.sell({
      lines: [{ productId: 'coke', name: 'Coke', qtyMilli: qty * 1000, unitCentavos: 2500 }],
      payment: { kind: 'cash' },
    });
    now += 60_000;
    return sale;
  };
  return [await sell(1), await sell(2), await sell(3)];
}

export const coke: Product = { id: 'coke', name: 'Coke', priceCentavos: 2500 };
export const candle: Product = { id: 'candle', name: 'Candle', priceCentavos: 1000 };
export const juan: Customer = { id: 'c-1', name: 'Juan' };
export const maria: Customer = { id: 'c-2', name: 'Maria' };

/** Sorted by ID, for comparing lists that come back in no particular order. */
export function byId<T extends { id: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
