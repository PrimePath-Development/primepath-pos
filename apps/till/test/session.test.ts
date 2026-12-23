import type { EventLog, Product, SaleDraft } from '@pos/core';
import { describe, expect, it } from 'vitest';
import { MemoryLog } from '../src/memory-log.ts';
import { TillSession } from '../src/session.ts';
import { countingIds, FailingLog } from './logs.ts';

const words = { credit: ['utang'], ewallet: ['gcash'] };
const coke: Product = { id: 'p-coke', name: 'Coke', priceCentavos: 2500 };

function open(log: EventLog = new MemoryLog()) {
  return TillSession.open(log, { tillNo: '001', userId: 'owner', words, products: [coke], newId: countingIds() });
}

function draftOf(session: TillSession, line: string): SaleDraft {
  const result = session.parse(line);
  if (result.kind !== 'sale') throw new Error(`"${line}" did not read as a sale`);
  return result.draft;
}

describe('TillSession', () => {
  it('saves a sale read from the line', async () => {
    const log = new MemoryLog();
    const session = await open(log);
    const sale = await session.sell(draftOf(session, '2 coke 100'));
    expect(sale).toMatchObject({
      invoice: '001-000000001',
      totalCentavos: 5000,
      payment: { kind: 'cash', tenderedCentavos: 10000, changeCentavos: 5000 },
    });
    expect(log.saved).toEqual([sale]);
  });

  it('records an e-wallet payment', async () => {
    const session = await open();
    const sale = await session.sell(draftOf(session, '2 coke gcash'));
    expect(sale.payment).toEqual({ kind: 'ewallet', method: 'gcash' });
  });

  it('adds a new item to the products once its sale is saved, and knows it on the next line', async () => {
    const session = await open();
    const sale = await session.sell(draftOf(session, '1 kandila @15'));
    expect(sale.lines[0]?.productId).toBe('id-1');
    expect(session.products).toContainEqual({ id: 'id-1', name: 'kandila', priceCentavos: 1500 });
    expect(session.parse('2 kandila')).toMatchObject({
      kind: 'sale',
      draft: { totalCentavos: 3000, lines: [{ productId: 'id-1' }] },
    });
  });

  it('does not add a new item when its sale fails to save', async () => {
    const log = new FailingLog();
    const session = await open(log);
    log.failNext = 1;
    await expect(session.sell(draftOf(session, '1 kandila @15'))).rejects.toThrow('disk full');
    expect(session.products).toEqual([coke]);
  });

  it('records credit under a customer ID, the same one each time, and never the name (T1)', async () => {
    const log = new MemoryLog();
    const session = await open(log);
    const first = await session.sell(draftOf(session, '1 coke utang Aling Nena'));
    const second = await session.sell(draftOf(session, '1 coke utang aling nena'));
    expect(first.payment).toEqual({ kind: 'credit', customerId: 'id-1' });
    expect(second.payment).toEqual({ kind: 'credit', customerId: 'id-1' });
    expect(JSON.stringify(log.saved).toLowerCase()).not.toContain('nena');
  });

  it('gives a different customer a different ID', async () => {
    const session = await open();
    await session.sell(draftOf(session, '1 coke utang Aling Nena'));
    const other = await session.sell(draftOf(session, '1 coke utang Mang Jose'));
    expect(other.payment).toEqual({ kind: 'credit', customerId: 'id-2' });
  });
});
