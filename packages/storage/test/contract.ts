// The tests every Store version must pass: in memory, IndexedDB, and SQLite in Phase 2.

import { firstBroken } from '@pos/core';
import { beforeEach, describe, expect, test } from 'vitest';
import { StoreError } from '../src/index.ts';
import type { Store } from '../src/index.ts';
import { byId, candle, coke, juan, maria, MORNING, threeSales } from './events.ts';

/** Opens a connection to one place where records are kept. Opening it again is like a reload or a second tab. */
export type OpenStore = () => Promise<Store>;

async function expectOutOfOrder(saving: Promise<void>): Promise<void> {
  await expect(saving).rejects.toThrow(StoreError);
  await expect(saving).rejects.toMatchObject({ problem: 'out-of-order' });
}

/** Runs the shared tests. `newPlace` gives a fresh, empty place for each test. */
export function storeContract(name: string, newPlace: () => OpenStore): void {
  describe(`${name} (shared Store tests)`, () => {
    let open: OpenStore;

    beforeEach(() => {
      open = newPlace();
    });

    test('a new store has no events, products or customers', async () => {
      const store = await open();
      expect(await store.readAll()).toEqual([]);
      expect(await store.readProducts()).toEqual([]);
      expect(await store.readCustomers()).toEqual([]);
    });

    test('gives back events in the order they were appended', async () => {
      const store = await open();
      const [first, second, third] = await threeSales();
      await store.append(first);
      await store.append(second);
      await store.append(third);
      expect(await store.readAll()).toEqual([first, second, third]);
    });

    test('events read back still pass the record check', async () => {
      const store = await open();
      for (const sale of await threeSales()) await store.append(sale);
      const events = await store.readAll();
      expect(events).toHaveLength(3);
      expect(firstBroken(events)).toBeNull();
    });

    test('a saved event is there when the store is opened again', async () => {
      const [first] = await threeSales();
      await (await open()).append(first);
      expect(await (await open()).readAll()).toEqual([first]);
    });

    test('refuses an event that skips or repeats a number, and keeps what it had', async () => {
      const store = await open();
      const [first, , third] = await threeSales();
      await store.append(first);
      await expectOutOfOrder(store.append(third));
      await expectOutOfOrder(store.append(first));
      expect(await store.readAll()).toEqual([first]);
    });

    test('refuses an event that does not link to the last saved one', async () => {
      const store = await open();
      const [first] = await threeSales();
      const [, otherSecond] = await threeSales(MORNING + 1000);
      await store.append(first);
      await expectOutOfOrder(store.append(otherSecond));
      expect(await store.readAll()).toEqual([first]);
    });

    test('refuses a first event that does not start the log', async () => {
      const store = await open();
      const [, second] = await threeSales();
      await expectOutOfOrder(store.append(second));
      expect(await store.readAll()).toEqual([]);
    });

    test('when two tabs save the next event at the same time, only one is kept', async () => {
      const tabA = await open();
      const tabB = await open();
      const [fromA] = await threeSales();
      const [fromB] = await threeSales(MORNING + 1000);

      const results = await Promise.allSettled([tabA.append(fromA), tabB.append(fromB)]);

      expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
      const refused = results.find((result) => result.status === 'rejected');
      expect(refused?.reason).toBeInstanceOf(StoreError);
      expect(refused?.reason).toMatchObject({ problem: 'out-of-order' });
      expect(await (await open()).readAll()).toHaveLength(1);
    });

    test('changing an event after saving or reading it leaves the saved one as it was', async () => {
      const store = await open();
      const [first] = await threeSales();
      const copy = structuredClone(first);
      await store.append(copy);
      copy.totalCentavos = 1;
      const [read] = await store.readAll();
      if (read?.type !== 'sale') throw new Error('Expected the sale back.');
      (read as { totalCentavos: number }).totalCentavos = 2;
      expect(await store.readAll()).toEqual([first]);
    });

    test('keeps products, and a product saved again with the same ID replaces the old one', async () => {
      const store = await open();
      await store.saveProducts([coke, candle]);
      const dearerCoke = { ...coke, priceCentavos: 2800, barcode: '4800016123456' };
      await store.saveProducts([dearerCoke]);
      expect(byId(await (await open()).readProducts())).toEqual([candle, dearerCoke]);
    });

    test('keeps customers, and a customer saved again with the same ID replaces the old one', async () => {
      const store = await open();
      await store.saveCustomers([juan, maria]);
      const renamed = { ...juan, name: 'Juan Cruz' };
      await store.saveCustomers([renamed]);
      expect(byId(await (await open()).readCustomers())).toEqual([renamed, maria]);
    });

    test('changing a product or customer after saving it leaves the saved one as it was', async () => {
      const store = await open();
      const product = { ...coke };
      const customer = { ...juan };
      await store.saveProducts([product]);
      await store.saveCustomers([customer]);
      product.priceCentavos = 1;
      customer.name = 'Someone else';
      expect(await store.readProducts()).toEqual([coke]);
      expect(await store.readCustomers()).toEqual([juan]);
    });
  });
}
