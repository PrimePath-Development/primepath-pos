// Opens the till's records, then shows the till. Nothing can sell without recording (rule 9): if
// the records can't be opened, the page says why and shows no sale line.

import type { Store } from '@pos/storage';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { App } from './App.tsx';
import { TillSession } from './session.ts';
import { saleWords } from './words.ts';

export async function start(container: Element, openStore: () => Promise<Store>): Promise<Root> {
  const root = createRoot(container);
  let session: TillSession;
  try {
    // Till 001 and user "owner" are fixed until first-run setup (feature/first-run-setup).
    session = await TillSession.open(await openStore(), { tillNo: '001', userId: 'owner', words: saleWords });
  } catch (error) {
    // Kept for whoever opens the browser's developer tools to find out why.
    console.error(error);
    root.render(<CannotStart />);
    return root;
  }
  root.render(
    <StrictMode>
      <App session={session} />
    </StrictMode>,
  );
  return root;
}

function CannotStart() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 p-4 text-lg text-neutral-950">
      <h1 className="text-xl font-semibold">Till</h1>
      <p role="alert" className="rounded-lg border-2 border-red-800 bg-red-50 p-4 font-medium text-red-900">
        The till can't start, because this browser won't let it save sales. Check that this site is allowed to
        store data, then reload the page.
      </p>
    </main>
  );
}
