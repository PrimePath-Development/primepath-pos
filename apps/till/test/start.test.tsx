import { MemoryStore } from '@pos/storage';
import type { Root } from 'react-dom/client';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { start } from '../src/start.tsx';

describe('starting the till', () => {
  let root: Root | null = null;

  afterEach(() => {
    act(() => root?.unmount());
    root = null;
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  function page(): HTMLElement {
    const container = document.createElement('div');
    document.body.append(container);
    return container;
  }

  it('shows the sale line once the records are open', async () => {
    root = await act(() => start(page(), () => Promise.resolve(new MemoryStore())));
    expect(await screen.findByLabelText('Sale line')).toBeTruthy();
  });

  it('saves sales in the records it opened', async () => {
    const store = new MemoryStore();
    root = await act(() => start(page(), () => Promise.resolve(store)));
    await userEvent.setup().type(await screen.findByLabelText('Sale line'), '1 candle @15{Enter}');
    await screen.findByText('Saved 001-000000001');
    expect(await store.readAll()).toHaveLength(1);
  });

  it('says why and offers no sale line when this browser cannot keep records (rule 9)', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const blocked = new Error('storage blocked');
    root = await act(() => start(page(), () => Promise.reject(blocked)));
    expect((await screen.findByRole('alert')).textContent).toBe(
      "The till can't start, because this browser won't let it save sales. " +
        'Check that this site is allowed to store data, then reload the page.',
    );
    expect(screen.queryByLabelText('Sale line')).toBeNull();
    expect(log).toHaveBeenCalledWith(blocked);
  });
});
