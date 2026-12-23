// A Store kept in memory. Used by tests, and anywhere records don't need to outlive the page.

import type { Product, TillEvent } from '@pos/core';
import { outOfOrder } from './store.ts';
import type { Customer, Store } from './store.ts';

/**
 * Works like the stores on disk: each call finishes later, not at once, and records are copied
 * in and out, so changing an object never changes what is saved.
 */
export class MemoryStore implements Store {
  readonly #events: TillEvent[] = [];
  readonly #products = new Map<string, Product>();
  readonly #customers = new Map<string, Customer>();

  append(event: TillEvent): Promise<void> {
    return later(() => {
      const refusal = outOfOrder(event, this.#events.at(-1));
      if (refusal) throw refusal;
      this.#events.push(structuredClone(event));
    });
  }

  readAll(): Promise<readonly TillEvent[]> {
    return later(() => structuredClone(this.#events));
  }

  readProducts(): Promise<readonly Product[]> {
    return later(() => structuredClone([...this.#products.values()]));
  }

  saveProducts(products: readonly Product[]): Promise<void> {
    return later(() => {
      for (const product of products) this.#products.set(product.id, structuredClone(product));
    });
  }

  readCustomers(): Promise<readonly Customer[]> {
    return later(() => structuredClone([...this.#customers.values()]));
  }

  saveCustomers(customers: readonly Customer[]): Promise<void> {
    return later(() => {
      for (const customer of customers) this.#customers.set(customer.id, structuredClone(customer));
    });
  }
}

function later<T>(work: () => T): Promise<T> {
  return Promise.resolve().then(work);
}
