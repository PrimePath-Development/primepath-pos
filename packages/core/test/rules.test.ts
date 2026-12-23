// One group of tests for each rule in plan.md, "Rules that must never break", that the core controls.
// Rules 8 and 11 are not tested here: rule 8 (no internet or login server) is enforced by the
// core's import guard in `pnpm typecheck` and `pnpm lint`, and rule 11 (the "not a sales invoice"
// notice) belongs to receipt printing in Phase 2.

import { describe, expect, it } from 'vitest';
import { firstBroken } from '../src/chain.ts';
import { clockAt, coke, FailingLog, GatedLog, MemoryLog, MORNING, openTill, problemOf, settle } from './helpers.ts';

describe('Rule 1: events are append-only', () => {
  it('a confirmed sale cannot be changed through the object the till returns', async () => {
    const till = await openTill(new MemoryLog());
    const sale = await till.sell(coke());
    expect(() => {
      (sale as { totalCentavos: number }).totalCentavos = 0;
    }).toThrow(TypeError);
    expect(till.totals.period.salesCentavos).toBe(2500);
  });

  it('a sale changed on disk is found by firstBroken', async () => {
    const log = new MemoryLog();
    const till = await openTill(log);
    await till.sell(coke());
    await till.sell(coke(2000));
    await till.sell(coke());
    log.saved[1] = { ...log.saved[1]!, totalCentavos: 100 } as (typeof log.saved)[number];
    expect(firstBroken(log.saved)).toEqual({ index: 1, problem: 'altered' });
  });

  it('a sale removed from disk is found by firstBroken', async () => {
    const log = new MemoryLog();
    const till = await openTill(log);
    await till.sell(coke());
    await till.sell(coke());
    await till.sell(coke());
    log.saved.splice(1, 1);
    expect(firstBroken(log.saved)).toEqual({ index: 1, problem: 'link' });
  });

  it("the till's own sales, voids and closings form an unbroken chain", async () => {
    const log = new MemoryLog();
    const till = await openTill(log);
    const sale = await till.sell(coke());
    await till.voidSale(sale.invoice, 'wrong item');
    await till.closeDay();
    expect(log.saved.map((event) => event.type)).toEqual(['sale', 'void', 'closing']);
    expect(firstBroken(log.saved)).toBeNull();
  });
});

describe('Rule 2: totals are calculated from events', () => {
  it('reopening the till from its saved events gives the same totals', async () => {
    const log = new MemoryLog();
    const till = await openTill(log);
    const first = await till.sell(coke(2000));
    await till.sell(coke());
    await till.voidSale(first.invoice, 'customer changed mind');

    const reopened = await openTill(log);
    expect(reopened.totals).toEqual({
      lifetimeCentavos: 7500,
      period: { salesCentavos: 7500, voidsCentavos: 5000, netCentavos: 2500, saleCount: 2, voidCount: 1 },
    });
  });

  it('the lifetime total does not go down when a sale is voided', async () => {
    const till = await openTill(new MemoryLog());
    const sale = await till.sell(coke());
    await till.voidSale(sale.invoice, 'wrong item');
    expect(till.totals.lifetimeCentavos).toBe(2500);
  });

  it('closing the day does not reset the lifetime total', async () => {
    const clock = clockAt(MORNING);
    const till = await openTill(new MemoryLog(), clock);
    await till.sell(coke());
    await till.closeDay();
    clock.set('2026-12-24T02:00:00Z');
    await till.sell(coke(2000));
    expect(till.totals.lifetimeCentavos).toBe(7500);
    expect(till.totals.period.salesCentavos).toBe(5000);
  });

  it("a closing records the day's totals and the lifetime total", async () => {
    const till = await openTill(new MemoryLog());
    const sale = await till.sell(coke(2000));
    await till.sell(coke());
    await till.voidSale(sale.invoice, 'wrong item');
    const closing = await till.closeDay();
    expect(closing).toMatchObject({
      type: 'closing',
      day: '2026-12-23',
      salesCentavos: 7500,
      voidsCentavos: 5000,
      netCentavos: 2500,
      saleCount: 2,
      voidCount: 1,
      lifetimeCentavos: 7500,
    });
  });
});

describe('Rule 3: save first, confirm second', () => {
  it('a sale is not confirmed until the log has saved it', async () => {
    const log = new GatedLog();
    const till = await openTill(log);
    let confirmed = false;
    const selling = till.sell(coke()).then(() => {
      confirmed = true;
    });
    await settle();
    expect(log.waiting).toBe(1);
    expect(confirmed).toBe(false);
    expect(till.totals.period.saleCount).toBe(0);

    log.release();
    await selling;
    expect(confirmed).toBe(true);
    expect(till.totals.period.saleCount).toBe(1);
  });

  it('a sale the log fails to save is refused and not counted', async () => {
    const log = new FailingLog();
    const till = await openTill(log);
    log.failNext = 1;
    await expect(till.sell(coke())).rejects.toThrow('disk full');
    expect(till.totals).toEqual({
      lifetimeCentavos: 0,
      period: { salesCentavos: 0, voidsCentavos: 0, netCentavos: 0, saleCount: 0, voidCount: 0 },
    });
  });
});

describe('Rule 4: money is whole centavos, rounded once per line', () => {
  it('rounds each line once, then adds the rounded lines', async () => {
    const till = await openTill(new MemoryLog());
    // Each line is half a centavo, which rounds up to 1. Rounding the sum instead would give 1.
    const sale = await till.sell({
      lines: [
        { productId: 'p-a', name: 'a', qtyMilli: 500, unitCentavos: 1 },
        { productId: 'p-b', name: 'b', qtyMilli: 500, unitCentavos: 1 },
      ],
      payment: { kind: 'cash' },
    });
    expect(sale.lines.map((line) => line.totalCentavos)).toEqual([1, 1]);
    expect(sale.totalCentavos).toBe(2);
  });

  it('sells a decimal quantity', async () => {
    const till = await openTill(new MemoryLog());
    const sale = await till.sell(coke(1500));
    expect(sale.totalCentavos).toBe(3750);
  });

  it('works out the change in centavos', async () => {
    const till = await openTill(new MemoryLog());
    const sale = await till.sell(coke(3000, 10000));
    expect(sale.payment).toEqual({ kind: 'cash', tenderedCentavos: 10000, changeCentavos: 2500 });
  });

  it('refuses a price that is not whole centavos', async () => {
    const log = new MemoryLog();
    const till = await openTill(log);
    const sale = till.sell({
      lines: [{ productId: 'p-x', name: 'x', qtyMilli: 1000, unitCentavos: 19.99 }],
      payment: { kind: 'cash' },
    });
    expect(await problemOf(sale)).toBe('bad-line');
    expect(log.saved).toHaveLength(0);
  });
});

describe('Rule 5: each till has its own number series', () => {
  it('numbers sales one after another with no gaps', async () => {
    const till = await openTill(new MemoryLog());
    const invoices = [];
    for (let i = 0; i < 3; i += 1) invoices.push((await till.sell(coke())).invoice);
    expect(invoices).toEqual(['001-000000001', '001-000000002', '001-000000003']);
  });

  it('gives a second till its own series', async () => {
    const first = await openTill(new MemoryLog(), clockAt(MORNING), '001');
    const second = await openTill(new MemoryLog(), clockAt(MORNING), '002');
    await first.sell(coke());
    expect((await second.sell(coke())).invoice).toBe('002-000000001');
  });

  it('does not use up a number when a save fails', async () => {
    const log = new FailingLog();
    const till = await openTill(log);
    log.failNext = 1;
    await expect(till.sell(coke())).rejects.toThrow();
    expect((await till.sell(coke())).invoice).toBe('001-000000001');
    expect(log.saved).toHaveLength(1);
  });

  it('continues the series after the till is reopened', async () => {
    const log = new MemoryLog();
    const till = await openTill(log);
    await till.sell(coke());
    await till.sell(coke());
    const reopened = await openTill(log);
    expect((await reopened.sell(coke())).invoice).toBe('001-000000003');
  });

  it('does not give invoice numbers to voids or closings', async () => {
    const clock = clockAt(MORNING);
    const till = await openTill(new MemoryLog(), clock);
    const sale = await till.sell(coke());
    await till.voidSale(sale.invoice, 'wrong item');
    await till.closeDay();
    clock.set('2026-12-24T02:00:00Z');
    expect((await till.sell(coke())).invoice).toBe('001-000000002');
  });

  it("refuses to open another till's records", async () => {
    const log = new MemoryLog();
    const till = await openTill(log, clockAt(MORNING), '001');
    await till.sell(coke());
    expect(await problemOf(openTill(log, clockAt(MORNING), '002'))).toBe('wrong-till');
  });

  it.each(['1', '0001', 'ab1', ''])('refuses the till number %j', async (tillNo) => {
    expect(await problemOf(openTill(new MemoryLog(), clockAt(MORNING), tillNo))).toBe('bad-till-number');
  });
});

describe('Rule 6: a closed day stays closed', () => {
  it('uses Asia/Manila time for the day', async () => {
    // 00:30 on 24 December in Manila, still 23 December in UTC.
    const till = await openTill(new MemoryLog(), clockAt('2026-12-23T16:30:00Z'));
    expect((await till.sell(coke())).day).toBe('2026-12-24');
  });

  it('puts a sale made after closing on the next day, even on the same date', async () => {
    const till = await openTill(new MemoryLog());
    expect((await till.closeDay()).day).toBe('2026-12-23');
    expect((await till.sell(coke())).day).toBe('2026-12-24');
  });

  it('does not reopen a closed day when the clock is turned back', async () => {
    const clock = clockAt(MORNING);
    const till = await openTill(new MemoryLog(), clock);
    await till.closeDay();
    clock.set('2026-12-20T02:00:00Z');
    expect((await till.sell(coke())).day).toBe('2026-12-24');
  });

  it('keeps a closed day closed after the till is reopened', async () => {
    const log = new MemoryLog();
    const clock = clockAt(MORNING);
    await (await openTill(log, clock)).closeDay();
    clock.set('2026-12-20T02:00:00Z');
    const reopened = await openTill(log, clock);
    expect((await reopened.sell(coke())).day).toBe('2026-12-24');
  });

  it('refuses to close the same day twice', async () => {
    const till = await openTill(new MemoryLog());
    await till.closeDay();
    expect(await problemOf(till.closeDay())).toBe('day-closed');
  });

  it('refuses to close a day while the clock is behind the last closed day', async () => {
    const clock = clockAt(MORNING);
    const till = await openTill(new MemoryLog(), clock);
    await till.closeDay();
    clock.set('2026-12-22T02:00:00Z');
    expect(await problemOf(till.closeDay())).toBe('day-closed');
  });

  it('never moves the day backwards before the day is closed', async () => {
    const clock = clockAt('2026-12-24T02:00:00Z');
    const till = await openTill(new MemoryLog(), clock);
    await till.sell(coke());
    clock.set(MORNING);
    expect((await till.sell(coke())).day).toBe('2026-12-24');
    expect((await till.closeDay()).day).toBe('2026-12-24');
  });

  it("leaves a closed day's totals alone when one of its sales is voided later", async () => {
    const log = new MemoryLog();
    const till = await openTill(log);
    const sale = await till.sell(coke());
    const closing = await till.closeDay();
    await till.voidSale(sale.invoice, 'returned after closing');
    expect(log.saved[1]).toEqual(closing);
    expect(till.totals.period).toEqual({
      salesCentavos: 0,
      voidsCentavos: 2500,
      netCentavos: -2500,
      saleCount: 0,
      voidCount: 1,
    });
  });
});

describe('Rule 7: one action at a time', () => {
  it('gives two quick sales different numbers, one after the other', async () => {
    const log = new GatedLog();
    const till = await openTill(log);
    const first = till.sell(coke());
    const second = till.sell(coke());
    await settle();
    expect(log.waiting).toBe(1);
    log.release();
    await settle();
    log.release();
    expect([(await first).invoice, (await second).invoice]).toEqual(['001-000000001', '001-000000002']);
    expect(firstBroken(log.saved)).toBeNull();
  });

  it('lets the next action run when the one before it fails', async () => {
    const log = new FailingLog();
    const till = await openTill(log);
    log.failNext = 1;
    const first = till.sell(coke());
    const second = till.sell(coke());
    await expect(first).rejects.toThrow('disk full');
    expect((await second).invoice).toBe('001-000000001');
  });
});

describe('Rule 9: nothing can sell without recording', () => {
  it('saves every confirmed sale exactly as the till returned it', async () => {
    const log = new MemoryLog();
    const till = await openTill(log);
    const sales = [await till.sell(coke()), await till.sell(coke(2000)), await till.sell(coke())];
    expect(log.saved).toEqual(sales);
  });
});

describe('Rule 10: mistakes are explained, not erased', () => {
  it.each(['', '   '])('refuses a void with the reason %j', async (reason) => {
    const log = new MemoryLog();
    const till = await openTill(log);
    const sale = await till.sell(coke());
    expect(await problemOf(till.voidSale(sale.invoice, reason))).toBe('no-reason');
    expect(log.saved).toHaveLength(1);
  });

  it('keeps the original sale and records the void beside it', async () => {
    const log = new MemoryLog();
    const till = await openTill(log);
    const sale = await till.sell(coke());
    const voided = await till.voidSale(sale.invoice, '  wrong item  ');
    expect(log.saved[0]).toEqual(sale);
    expect(voided).toMatchObject({ type: 'void', invoice: '001-000000001', reason: 'wrong item', totalCentavos: 2500 });
  });

  it('refuses to void the same sale twice', async () => {
    const till = await openTill(new MemoryLog());
    const sale = await till.sell(coke());
    await till.voidSale(sale.invoice, 'wrong item');
    expect(await problemOf(till.voidSale(sale.invoice, 'again'))).toBe('already-voided');
  });

  it('refuses to void a sale that does not exist', async () => {
    const till = await openTill(new MemoryLog());
    expect(await problemOf(till.voidSale('001-000000099', 'wrong item'))).toBe('unknown-invoice');
  });
});
