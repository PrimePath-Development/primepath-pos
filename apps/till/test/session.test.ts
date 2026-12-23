import type { Product } from '@pos/core';
import { MemoryStore } from '@pos/storage';
import type { Store } from '@pos/storage';
import { describe, expect, it } from 'vitest';
import { TillSession } from '../src/session.ts';
import { countingIds, draftOf, FailingStore, GatedStore, settle } from './stores.ts';

const words = { credit: ['utang'], ewallet: ['gcash'] };
const coke: Product = { id: 'p-coke', name: 'Coke', priceCentavos: 2500 };
const kandila: Product = { id: 'id-1', name: 'kandila', priceCentavos: 1500 };

/** A store that already has Coke in its product list. */
async function storeWithCoke<T extends Store>(store: T): Promise<T> {
  await store.saveProducts([coke]);
  return store;
}

/** Opens a session. Pass the same `newId` when reopening a store, as random IDs never repeat. */
function open(store: Store, newId = countingIds()) {
  return TillSession.open(store, { tillNo: '001', userId: 'owner', words, newId });
}

describe('TillSession', () => {
  it('saves a sale read from the line', async () => {
    const store = await storeWithCoke(new MemoryStore());
    const session = await open(store);
    const sale = await session.sell(draftOf(session, '2 coke 100'));
    expect(sale).toMatchObject({
      invoice: '001-000000001',
      totalCentavos: 5000,
      payment: { kind: 'cash', tenderedCentavos: 10000, changeCentavos: 5000 },
    });
    expect(await store.readAll()).toEqual([sale]);
  });

  it('records an e-wallet payment', async () => {
    const session = await open(await storeWithCoke(new MemoryStore()));
    const sale = await session.sell(draftOf(session, '2 coke gcash'));
    expect(sale.payment).toEqual({ kind: 'ewallet', method: 'gcash' });
  });

  it('carries on from the saved sales when the till opens again', async () => {
    const store = await storeWithCoke(new MemoryStore());
    const first = await open(store);
    await first.sell(draftOf(first, '1 coke'));
    const reopened = await open(store);
    const sale = await reopened.sell(draftOf(reopened, '2 coke'));
    expect(sale.invoice).toBe('001-000000002');
  });

  it('adds a new item to the products once its sale is saved, and knows it on the next line', async () => {
    const session = await open(await storeWithCoke(new MemoryStore()));
    const sale = await session.sell(draftOf(session, '1 kandila @15'));
    expect(sale.lines[0]?.productId).toBe('id-1');
    expect(session.products).toContainEqual(kandila);
    expect(session.parse('2 kandila')).toMatchObject({
      kind: 'sale',
      draft: { totalCentavos: 3000, lines: [{ productId: 'id-1' }] },
    });
  });

  it('keeps new items for the next time the till opens', async () => {
    const store = await storeWithCoke(new MemoryStore());
    const newId = countingIds();
    const first = await open(store, newId);
    await first.sell(draftOf(first, '1 kandila @15'));
    const reopened = await open(store, newId);
    expect(reopened.parse('2 kandila')).toMatchObject({
      kind: 'sale',
      draft: { totalCentavos: 3000, lines: [{ productId: 'id-1' }] },
    });
  });

  it('saves a new item before its sale, so no saved sale names an item the till does not have', async () => {
    const store = await storeWithCoke(new GatedStore());
    const session = await open(store);
    const selling = session.sell(draftOf(session, '1 kandila @15'));
    await settle();
    expect(store.waiting).toBe(1);
    expect(await store.readProducts()).toContainEqual(kandila);
    store.release();
    await selling;
  });

  it('keeps a new item when its sale fails to save, so trying again does not add it twice', async () => {
    const store = await storeWithCoke(new FailingStore());
    const session = await open(store);
    const draft = draftOf(session, '1 kandila @15');
    store.failNext = 1;
    await expect(session.sell(draft)).rejects.toThrow('disk full');

    const sale = await session.sell(draft);
    expect(sale.lines[0]?.productId).toBe('id-1');
    const products = await store.readProducts();
    expect(products).toHaveLength(2);
    expect(products).toContainEqual(kandila);
  });

  it('records credit under a customer ID, the same one each time, and never the name (T1)', async () => {
    const store = await storeWithCoke(new MemoryStore());
    const session = await open(store);
    const first = await session.sell(draftOf(session, '1 coke utang Aling Nena'));
    const second = await session.sell(draftOf(session, '1 coke utang aling nena'));
    expect(first.payment).toEqual({ kind: 'credit', customerId: 'id-1' });
    expect(second.payment).toEqual({ kind: 'credit', customerId: 'id-1' });
    expect(JSON.stringify(await store.readAll()).toLowerCase()).not.toContain('nena');
  });

  it('keeps the name apart from the sales, in the customer list, before the sale is saved', async () => {
    const store = await storeWithCoke(new GatedStore());
    const session = await open(store);
    const selling = session.sell(draftOf(session, '1 coke utang Aling Nena'));
    await settle();
    expect(store.waiting).toBe(1);
    expect(await store.readCustomers()).toEqual([{ id: 'id-1', name: 'Aling Nena' }]);
    store.release();
    await selling;
  });

  it('knows customers the next time the till opens', async () => {
    const store = await storeWithCoke(new MemoryStore());
    const newId = countingIds();
    const first = await open(store, newId);
    await first.sell(draftOf(first, '1 coke utang Aling Nena'));
    const reopened = await open(store, newId);
    const sale = await reopened.sell(draftOf(reopened, '1 coke utang aling nena'));
    expect(sale.payment).toEqual({ kind: 'credit', customerId: 'id-1' });
  });

  it('gives a different customer a different ID', async () => {
    const session = await open(await storeWithCoke(new MemoryStore()));
    await session.sell(draftOf(session, '1 coke utang Aling Nena'));
    const other = await session.sell(draftOf(session, '1 coke utang Mang Jose'));
    expect(other.payment).toEqual({ kind: 'credit', customerId: 'id-2' });
  });
});
