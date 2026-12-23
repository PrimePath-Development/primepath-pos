// Till behaviour that isn't one of the numbered rules.

import { describe, expect, it } from 'vitest';
import { GENESIS, seal } from '../src/chain.ts';
import type { SaleEvent } from '../src/till.ts';
import { coke, MemoryLog, openTill, problemOf } from './helpers.ts';

describe('Till.sell', () => {
  it('records who sold it, on which till, when and in which order', async () => {
    const till = await openTill(new MemoryLog());
    await till.sell(coke());
    const sale = await till.sell(coke());
    expect(sale).toMatchObject({
      type: 'sale',
      v: 1,
      seq: 2,
      till: '001',
      user: 'u-owner',
      at: '2026-12-23T02:00:00.000Z',
      day: '2026-12-23',
    });
  });

  it('takes exact cash when no amount received is given', async () => {
    const till = await openTill(new MemoryLog());
    const sale = await till.sell(coke(2000));
    expect(sale.payment).toEqual({ kind: 'cash', tenderedCentavos: 5000, changeCentavos: 0 });
  });

  it('records an e-wallet payment', async () => {
    const till = await openTill(new MemoryLog());
    const sale = await till.sell({ ...coke(), payment: { kind: 'ewallet', method: 'gcash' } });
    expect(sale.payment).toEqual({ kind: 'ewallet', method: 'gcash' });
  });

  it('records only the customer ID for a credit sale, never a name (T1)', async () => {
    const till = await openTill(new MemoryLog());
    const sale = await till.sell({ ...coke(), payment: { kind: 'credit', customerId: 'c-1' } });
    expect(sale.payment).toEqual({ kind: 'credit', customerId: 'c-1' });
  });

  it('refuses a sale with no items', async () => {
    const till = await openTill(new MemoryLog());
    expect(await problemOf(till.sell({ lines: [], payment: { kind: 'cash' } }))).toBe('no-items');
  });

  it('refuses cash that is less than the total', async () => {
    const till = await openTill(new MemoryLog());
    expect(await problemOf(till.sell(coke(2000, 4000)))).toBe('not-enough-cash');
  });

  it('refuses an e-wallet payment with no e-wallet named', async () => {
    const till = await openTill(new MemoryLog());
    expect(await problemOf(till.sell({ ...coke(), payment: { kind: 'ewallet', method: '' } }))).toBe('no-ewallet');
  });

  it('refuses to sell once the last invoice number, 999999999, is used', async () => {
    const log = new MemoryLog();
    const last = seal(
      {
        type: 'sale',
        v: 1,
        seq: 1,
        at: '2026-12-23T02:00:00.000Z',
        day: '2026-12-23',
        till: '001',
        user: 'u-owner',
        invoice: '001-999999999',
        lines: [{ productId: 'p-coke', name: 'coke', qtyMilli: 1000, unitCentavos: 2500, totalCentavos: 2500 }],
        totalCentavos: 2500,
        payment: { kind: 'cash', tenderedCentavos: 2500, changeCentavos: 0 },
      },
      GENESIS,
    );
    log.saved.push(last as SaleEvent);
    const till = await openTill(log);
    expect(await problemOf(till.sell(coke()))).toBe('invoice-limit');
  });

  it('refuses a credit sale with no customer', async () => {
    const till = await openTill(new MemoryLog());
    expect(await problemOf(till.sell({ ...coke(), payment: { kind: 'credit', customerId: ' ' } }))).toBe(
      'no-customer',
    );
  });

  it.each([0, -1000, 1.5])('refuses the quantity %s', async (qtyMilli) => {
    const till = await openTill(new MemoryLog());
    expect(await problemOf(till.sell(coke(qtyMilli)))).toBe('bad-line');
  });

  it('refuses an item with no name', async () => {
    const till = await openTill(new MemoryLog());
    const sale = till.sell({
      lines: [{ productId: null, name: ' ', qtyMilli: 1000, unitCentavos: 100 }],
      payment: { kind: 'cash' },
    });
    expect(await problemOf(sale)).toBe('bad-line');
  });
});
