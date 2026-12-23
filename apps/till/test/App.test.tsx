import type { Product } from '@pos/core';
import { MemoryStore } from '@pos/storage';
import type { Store } from '@pos/storage';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../src/App.tsx';
import { TillSession } from '../src/session.ts';
import { countingIds, draftOf, FailingStore, firstSale, GatedStore, settle } from './stores.ts';

const words = { credit: ['utang'], ewallet: ['gcash'] };
const products: Product[] = [
  { id: 'p-coke', name: 'Coke', priceCentavos: 2500 },
  { id: 'p-coke15', name: 'Coke 1.5', priceCentavos: 7500 },
  { id: 'p-sky', name: 'Skyflakes', priceCentavos: 1000 },
];

function openSession(store: Store, newId = countingIds()) {
  return TillSession.open(store, { tillNo: '001', userId: 'owner', words, newId });
}

/** Shows the till over a store that has Coke, Coke 1.5 and Skyflakes. */
async function setUp(store: Store = new MemoryStore()) {
  await store.saveProducts(products);
  const session = await openSession(store);
  const user = userEvent.setup();
  render(<App session={session} />);
  const line = screen.getByLabelText<HTMLInputElement>('Sale line');
  return { user, line };
}

const preview = () => screen.getByRole('region', { name: 'This sale' }).textContent ?? '';

describe('the till screen', () => {
  it('shows the items, total and change while the line is typed', async () => {
    const { user, line } = await setUp();
    await user.type(line, '2 coke 1 skyflakes 100');
    for (const text of ['2', 'Coke', '₱50.00', 'Skyflakes', '₱10.00', 'Total', '₱60.00', 'Change', '₱40.00']) {
      expect(preview()).toContain(text);
    }
  });

  it('does not ask a question while the line is still being typed', async () => {
    const { user, line } = await setUp();
    await user.type(line, '2 c');
    expect(screen.queryByText(/How much/)).toBeNull();
  });

  it('says a sale is saved only after it is stored, then clears the line', async () => {
    const store = new GatedStore();
    const { user, line } = await setUp(store);
    await user.type(line, '2 coke{Enter}');
    await settle();
    expect(store.waiting).toBe(1);
    expect(screen.queryByText(/Saved/)).toBeNull();

    store.release();
    expect(await screen.findByText('Saved 001-000000001')).toBeTruthy();
    expect(line.value).toBe('');
  });

  it('saves one sale when Enter is pressed twice quickly', async () => {
    const store = new GatedStore();
    const { user, line } = await setUp(store);
    await user.type(line, '2 coke{Enter}{Enter}');
    store.release();
    await screen.findByText('Saved 001-000000001');
    await settle();
    expect(store.waiting).toBe(0);
    expect(await store.readAll()).toHaveLength(1);
  });

  it('asks the price of an unknown item, puts the answer in the line, and returns to the line', async () => {
    const store = new MemoryStore();
    const { user, line } = await setUp(store);
    await user.type(line, '2 candle{Enter}');
    const answer = screen.getByLabelText('How much is one candle?');
    expect(document.activeElement).toBe(answer);

    await user.type(answer, '15{Enter}');
    expect(line.value).toBe('2 candle @15');
    expect(document.activeElement).toBe(line);
    expect(preview()).toContain('₱30.00');

    await user.keyboard('{Enter}');
    await screen.findByText('Saved 001-000000001');
    expect((await firstSale(store)).lines[0]).toMatchObject({ name: 'candle', unitCentavos: 1500 });
  });

  it('asks again in plain words when the price typed is not an amount', async () => {
    const { user, line } = await setUp();
    await user.type(line, '2 candle{Enter}');
    await user.type(screen.getByLabelText('How much is one candle?'), 'abc{Enter}');
    expect(screen.getByText('Type an amount, such as 15 or 15.50.')).toBeTruthy();
    expect(line.value).toBe('2 candle');
  });

  it('asks which reading was meant, and saves the one picked', async () => {
    const store = new MemoryStore();
    const { user, line } = await setUp(store);
    await user.type(line, '2 coke 1.5 skyflakes{Enter}');
    expect(screen.getByText('Did you mean 2 Coke 1.5 and 1 Skyflakes, or 2 Coke and 1.5 Skyflakes?')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: '2 Coke and 1.5 Skyflakes' }));
    expect(preview()).toContain('₱15.00');
    expect(document.activeElement).toBe(line);

    await user.keyboard('{Enter}');
    await screen.findByText('Saved 001-000000001');
    expect((await firstSale(store)).lines.map((item) => [item.name, item.qtyMilli])).toEqual([
      ['Coke', 2000],
      ['Skyflakes', 1500],
    ]);
  });

  it('keeps the line and says so in plain words when the sale cannot be saved', async () => {
    const store = new FailingStore();
    store.failNext = 1;
    const { user, line } = await setUp(store);
    await user.type(line, '2 coke{Enter}');
    expect((await screen.findByRole('alert')).textContent).toBe('This sale was not saved. Try again.');
    expect(line.value).toBe('2 coke');
  });

  it('starts with no products, asks each new price once, and remembers it (the STEPS.md walkthrough)', async () => {
    const session = await openSession(new MemoryStore());
    const user = userEvent.setup();
    render(<App session={session} />);
    const line = screen.getByLabelText<HTMLInputElement>('Sale line');

    await user.type(line, '2 coke 1 skyflakes 100{Enter}');
    await user.type(screen.getByLabelText('How much is one coke?'), '25{Enter}');
    expect(line.value).toBe('2 coke @25 1 skyflakes 100');
    await user.keyboard('{Enter}');
    await user.type(screen.getByLabelText('How much is one skyflakes?'), '10{Enter}');
    for (const text of ['₱50.00', '₱10.00', '₱60.00', '₱100.00', '₱40.00']) expect(preview()).toContain(text);
    await user.keyboard('{Enter}');
    await screen.findByText('Saved 001-000000001');

    await user.type(line, '2 coke');
    expect(preview()).toContain('₱50.00');
    await user.keyboard('{Enter}');
    expect(await screen.findByText('Saved 001-000000002')).toBeTruthy();
  });

  it('carries on after a reload: the next invoice number, and the prices already typed', async () => {
    const store = new MemoryStore();
    const newId = countingIds();
    const user = userEvent.setup();
    const before = render(<App session={await openSession(store, newId)} />);
    await user.type(screen.getByLabelText('Sale line'), '1 candle @15{Enter}');
    await screen.findByText('Saved 001-000000001');
    before.unmount();

    render(<App session={await openSession(store, newId)} />);
    await user.type(screen.getByLabelText('Sale line'), '2 candle');
    expect(preview()).toContain('₱30.00');
    await user.keyboard('{Enter}');
    expect(await screen.findByText('Saved 001-000000002')).toBeTruthy();
  });

  it('says to reload when another tab or window saved a sale on this till first', async () => {
    const store = new MemoryStore();
    const { user, line } = await setUp(store);
    const otherTab = await openSession(store);
    await otherTab.sell(draftOf(otherTab, '1 coke'));

    await user.type(line, '2 coke{Enter}');
    expect((await screen.findByRole('alert')).textContent).toBe(
      'A sale was saved on this till in another tab or window. Reload this page before selling here.',
    );
    expect(line.value).toBe('2 coke');
    expect(await store.readAll()).toHaveLength(1);
  });

  it('does nothing when Enter is pressed on an empty line', async () => {
    const store = new MemoryStore();
    const { user, line } = await setUp(store);
    await user.type(line, '{Enter}');
    await settle();
    expect(await store.readAll()).toHaveLength(0);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
