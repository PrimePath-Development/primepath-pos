import { IDBDatabase, IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { IndexedDbStore } from '../src/index.ts';
import { storeContract } from './contract.ts';
import { coke, juan, threeSales } from './events.ts';

// Each test gets its own empty browser database.
storeContract('IndexedDbStore', () => {
  const browser = new IDBFactory();
  return () => IndexedDbStore.open('pos', browser);
});

describe('IndexedDbStore', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('asks the browser to finish writing to disk before any save counts (rule 3)', async () => {
    const transaction = vi.spyOn(IDBDatabase.prototype, 'transaction');
    const store = await IndexedDbStore.open('pos', new IDBFactory());
    const [first] = await threeSales();

    await store.append(first);
    await store.saveProducts([coke]);
    await store.saveCustomers([juan]);

    const writes = transaction.mock.results
      .map((result) => result.value as IDBTransaction)
      .filter((made) => made.mode === 'readwrite');
    expect(writes).toHaveLength(3);
    expect(writes.map((made) => made.durability)).toEqual(['strict', 'strict', 'strict']);
  });

  test('lets a newer version of the app upgrade the database while this one is open', async () => {
    const browser = new IDBFactory();
    await IndexedDbStore.open('pos', browser);

    const upgrade = await new Promise<string>((resolve) => {
      const request = browser.open('pos', 2);
      request.onblocked = () => resolve('blocked');
      request.onsuccess = () => {
        request.result.close();
        resolve('upgraded');
      };
      request.onerror = () => resolve('failed');
    });

    expect(upgrade).toBe('upgraded');
  });
});
