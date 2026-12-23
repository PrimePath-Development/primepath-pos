// The Store: where one till keeps its records. Every version (in memory, IndexedDB, and SQLite
// in Phase 2) passes the same tests, in test/contract.ts.

import { GENESIS } from '@pos/core';
import type { EventLog, Product, TillEvent } from '@pos/core';

/** A customer on the credit list. Sales hold only the ID, so the name can be deleted later (T1). */
export interface Customer {
  id: string;
  name: string;
}

/**
 * One till's records. Events can only be added: there is no way to change or delete one (rule 1).
 * Products and customers can be saved again, because prices and names change.
 */
export interface Store extends EventLog {
  /**
   * Resolves only once the event is safely stored (rule 3). Refuses an event that doesn't follow
   * the last saved one, so two tabs or windows can never save the same invoice number (rule 7).
   */
  append(event: TillEvent): Promise<void>;
  /** Every event, in the order it was appended. */
  readAll(): Promise<readonly TillEvent[]>;
  /** Every product, in no particular order. */
  readProducts(): Promise<readonly Product[]>;
  /** Adds the products, replacing any saved before with the same ID. */
  saveProducts(products: readonly Product[]): Promise<void>;
  /** Every customer, in no particular order. */
  readCustomers(): Promise<readonly Customer[]>;
  /** Adds the customers, replacing any saved before with the same ID. */
  saveCustomers(customers: readonly Customer[]): Promise<void>;
}

export type StoreProblem = 'out-of-order';

/** A save the store refused. */
export class StoreError extends Error {
  readonly problem: StoreProblem;

  constructor(problem: StoreProblem, message: string) {
    super(message);
    this.name = 'StoreError';
    this.problem = problem;
  }
}

/** The reason to refuse `event`, or null if it is the one that follows `last`, the last saved event. */
export function outOfOrder(event: TillEvent, last: TillEvent | undefined): StoreError | null {
  const seq = last ? last.seq + 1 : 1;
  const prev = last ? last.hash : GENESIS;
  if (event.seq === seq && event.prev === prev) return null;
  return new StoreError('out-of-order', `Event ${event.seq} doesn't follow the last saved event, so it wasn't saved.`);
}
