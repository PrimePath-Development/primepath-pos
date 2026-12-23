// A Store kept in the browser's IndexedDB. Used by the web demo.

import type { Product, TillEvent } from '@pos/core';
import { outOfOrder } from './store.ts';
import type { Customer, Store } from './store.ts';

/** Raise this, and add the change to `upgrade`, whenever the database layout changes. */
const VERSION = 1;

type Table = 'events' | 'products' | 'customers';

export class IndexedDbStore implements Store {
  readonly #db: IDBDatabase;

  private constructor(db: IDBDatabase) {
    this.#db = db;
  }

  /** Opens the named database, creating it the first time. */
  static open(name: string, browser: IDBFactory = indexedDB): Promise<IndexedDbStore> {
    return new Promise((resolve, reject) => {
      const request = browser.open(name, VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        // One database holds one till's records, so an event's number is its key.
        db.createObjectStore('events', { keyPath: 'seq' });
        db.createObjectStore('products', { keyPath: 'id' });
        db.createObjectStore('customers', { keyPath: 'id' });
      };
      request.onsuccess = () => {
        const db = request.result;
        // A newer version of the app, open in another tab, needs this connection closed to
        // upgrade the database. Saves on this page fail from then on, until it is reloaded.
        db.onversionchange = () => {
          db.close();
        };
        resolve(new IndexedDbStore(db));
      };
      request.onerror = () => {
        reject(request.error ?? new Error(`Could not open the ${name} database.`));
      };
    });
  }

  append(event: TillEvent): Promise<void> {
    return this.#write('events', (events, refuse) => {
      // Reading the last event and adding the next happen in one transaction, and the browser
      // runs one write transaction on a table at a time, even across tabs (rule 7).
      const last = events.openCursor(null, 'prev');
      last.onsuccess = () => {
        const refusal = outOfOrder(event, last.result?.value as TillEvent | undefined);
        if (refusal) refuse(refusal);
        else events.add(event);
      };
    });
  }

  readAll(): Promise<readonly TillEvent[]> {
    return this.#readAll<TillEvent>('events');
  }

  readProducts(): Promise<readonly Product[]> {
    return this.#readAll<Product>('products');
  }

  saveProducts(products: readonly Product[]): Promise<void> {
    return this.#write('products', (table) => {
      for (const product of products) table.put(product);
    });
  }

  readCustomers(): Promise<readonly Customer[]> {
    return this.#readAll<Customer>('customers');
  }

  saveCustomers(customers: readonly Customer[]): Promise<void> {
    return this.#write('customers', (table) => {
      for (const customer of customers) table.put(customer);
    });
  }

  /** Every record in a table, in key order. For events, that is the order they were appended. */
  #readAll<T>(name: Table): Promise<T[]> {
    return new Promise((resolve, reject) => {
      const request = this.#db.transaction(name, 'readonly').objectStore(name).getAll();
      request.onsuccess = () => {
        resolve(request.result as T[]);
      };
      request.onerror = () => {
        reject(request.error ?? new Error(`Could not read ${name}.`));
      };
    });
  }

  /**
   * Runs `work` in a write transaction. Resolves only once the browser reports the transaction
   * complete, and asks it to finish writing to disk first (rule 3). `refuse` cancels the
   * transaction, so nothing in it is saved.
   */
  #write(name: Table, work: (table: IDBObjectStore, refuse: (reason: Error) => void) => void): Promise<void> {
    return new Promise((resolve, reject) => {
      const transaction = this.#db.transaction(name, 'readwrite', { durability: 'strict' });
      let refusal: Error | null = null;
      transaction.oncomplete = () => {
        resolve();
      };
      transaction.onabort = () => {
        reject(refusal ?? transaction.error ?? new Error(`Could not save to ${name}.`));
      };
      work(transaction.objectStore(name), (reason) => {
        refusal = reason;
        transaction.abort();
      });
    });
  }
}
