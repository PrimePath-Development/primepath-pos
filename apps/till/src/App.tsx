// The till screen: one sale line, the sale as it reads so far, and one question at a time.

import { applyAnswer, formatPesos, formatQuantity, TillError } from '@pos/core';
import type { Question, SaleDraft, SaleEvent } from '@pos/core';
import { StoreError } from '@pos/storage';
import { useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { TillSession } from './session.ts';

function describe(draft: SaleDraft): string {
  return draft.lines.map((line) => `${formatQuantity(line.qtyMilli)} ${line.name}`).join(' and ');
}

/** Why a sale wasn't saved, in plain words. */
function notSaved(error: unknown): string {
  if (error instanceof TillError) return error.message;
  if (error instanceof StoreError && error.problem === 'out-of-order') {
    // This page's till is behind: trying again would fail again until it re-reads the records.
    return 'A sale was saved on this till in another tab or window. Reload this page before selling here.';
  }
  return 'This sale was not saved. Try again.';
}

export function App({ session }: { session: TillSession }) {
  const [line, setLine] = useState('');
  /** The question shown after Enter. Questions never appear while the line is still being typed. */
  const [asking, setAsking] = useState<Question | null>(null);
  const [answer, setAnswer] = useState('');
  const [hint, setHint] = useState<string | null>(null);
  /** The reading picked when the line could be read more than one way. */
  const [chosen, setChosen] = useState<SaleDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<SaleEvent | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // Set at once, before React re-renders, so a second quick Enter can't start a second sale (rule 7).
  const savingNow = useRef(false);
  const lineInput = useRef<HTMLInputElement>(null);

  const result = useMemo(() => session.parse(line), [session, line]);
  const draft = chosen ?? (result.kind === 'sale' ? result.draft : null);

  function changeLine(next: string) {
    setLine(next);
    setAsking(null);
    setChosen(null);
    setHint(null);
    setProblem(null);
  }

  async function save(sale: SaleDraft) {
    savingNow.current = true;
    setSaving(true);
    setProblem(null);
    try {
      // The screen says "Saved" only after the till has stored the sale (rule 3).
      setSaved(await session.sell(sale));
      setLine('');
      setChosen(null);
      setAsking(null);
    } catch (error) {
      setProblem(notSaved(error));
    } finally {
      savingNow.current = false;
      setSaving(false);
      lineInput.current?.focus();
    }
  }

  function submitLine(event: FormEvent) {
    event.preventDefault();
    if (savingNow.current) return;
    if (draft) {
      void save(draft);
    } else if (result.kind === 'question') {
      setAsking(result.question);
      setAnswer('');
      setHint(null);
    }
  }

  function submitAnswer(event: FormEvent) {
    event.preventDefault();
    if (!asking) return;
    const next = applyAnswer(line, asking, answer);
    if (next === null) {
      setHint(asking.kind === 'customer' ? "Type the customer's name." : 'Type an amount, such as 15 or 15.50.');
      return;
    }
    changeLine(next);
    setAnswer('');
    lineInput.current?.focus();
  }

  function choose(option: SaleDraft) {
    setChosen(option);
    setAsking(null);
    lineInput.current?.focus();
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 p-4 text-lg text-neutral-950">
      <h1 className="text-xl font-semibold">Till</h1>

      <form onSubmit={submitLine} className="flex flex-col gap-2">
        <label htmlFor="line" className="font-medium">
          Sale line
        </label>
        <div className="flex gap-2">
          <input
            id="line"
            ref={lineInput}
            value={line}
            onChange={(event) => changeLine(event.target.value)}
            readOnly={saving}
            placeholder="2 coke 1 skyflakes 100"
            autoFocus
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="done"
            className="min-w-0 flex-1 rounded-lg border-2 border-neutral-950 px-4 py-3 text-2xl placeholder:text-neutral-500 focus:outline-4 focus:outline-offset-2 focus:outline-blue-700"
          />
          <button
            type="submit"
            aria-disabled={saving}
            className="rounded-lg bg-neutral-950 px-5 font-semibold text-white focus:outline-4 focus:outline-offset-2 focus:outline-blue-700"
          >
            {saving ? 'Saving…' : draft ? 'Save sale' : 'OK'}
          </button>
        </div>
      </form>

      {asking && (
        <section aria-label="Question" className="flex flex-col gap-3 rounded-lg border-2 border-amber-600 bg-amber-50 p-4">
          {asking.kind === 'price' || asking.kind === 'notEnough' || asking.kind === 'customer' ? (
            <form onSubmit={submitAnswer} className="flex flex-col gap-2">
              <label htmlFor="answer" className="font-medium">
                {asking.text}
              </label>
              <div className="flex gap-2">
                <input
                  id="answer"
                  value={answer}
                  onChange={(event) => setAnswer(event.target.value)}
                  autoFocus
                  autoComplete="off"
                  inputMode={asking.kind === 'customer' ? 'text' : 'decimal'}
                  enterKeyHint="done"
                  aria-describedby={hint ? 'answer-hint' : undefined}
                  className="min-w-0 flex-1 rounded-lg border-2 border-neutral-950 bg-white px-4 py-2 text-xl focus:outline-4 focus:outline-offset-2 focus:outline-blue-700"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-neutral-950 px-5 font-semibold text-white focus:outline-4 focus:outline-offset-2 focus:outline-blue-700"
                >
                  OK
                </button>
              </div>
              {hint && (
                <p id="answer-hint" className="font-medium text-red-800">
                  {hint}
                </p>
              )}
            </form>
          ) : asking.kind === 'choose' ? (
            <>
              <p className="font-medium">{asking.text}</p>
              <div className="flex flex-col gap-2">
                {asking.options.map((option, index) => (
                  <button
                    key={describe(option)}
                    type="button"
                    autoFocus={index === 0}
                    onClick={() => choose(option)}
                    className="rounded-lg border-2 border-neutral-950 bg-white px-4 py-2 text-left focus:outline-4 focus:outline-offset-2 focus:outline-blue-700"
                  >
                    {describe(option)}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <p className="font-medium">{asking.text}</p>
              <p>Change the line, then press Enter.</p>
            </>
          )}
        </section>
      )}

      {draft && (
        <section aria-label="This sale" className="flex flex-col gap-1">
          <ul className="flex flex-col gap-1">
            {draft.lines.map((item, index) => (
              <li key={index} className="flex justify-between gap-4">
                <span>
                  {formatQuantity(item.qtyMilli)} {item.name}
                </span>
                <span className="tabular-nums">{formatPesos(item.totalCentavos)}</span>
              </li>
            ))}
          </ul>
          <p className="flex justify-between gap-4 border-t-2 border-neutral-950 pt-1 text-2xl font-bold">
            <span>Total</span>
            <span className="tabular-nums">{formatPesos(draft.totalCentavos)}</span>
          </p>
          {draft.payment.kind === 'cash' && draft.payment.tenderedCentavos !== null && draft.changeCentavos !== null && (
            <>
              <p className="flex justify-between gap-4">
                <span>Received</span>
                <span className="tabular-nums">{formatPesos(draft.payment.tenderedCentavos)}</span>
              </p>
              <p className="flex justify-between gap-4 text-2xl font-bold">
                <span>Change</span>
                <span className="tabular-nums">{formatPesos(draft.changeCentavos)}</span>
              </p>
            </>
          )}
          {draft.payment.kind === 'ewallet' && <p>Paid by {draft.payment.method}</p>}
          {draft.payment.kind === 'credit' && <p>On credit for {draft.payment.customerName}</p>}
        </section>
      )}

      {problem && (
        <p role="alert" className="rounded-lg border-2 border-red-800 bg-red-50 p-4 font-medium text-red-900">
          {problem}
        </p>
      )}

      <div role="status" className="flex flex-col gap-1">
        {saved && (
          <>
            <p className="font-semibold text-green-900">Saved {saved.invoice}</p>
            <p>
              Total {formatPesos(saved.totalCentavos)}
              {saved.payment.kind === 'cash' && saved.payment.changeCentavos > 0
                ? `, change ${formatPesos(saved.payment.changeCentavos)}`
                : ''}
            </p>
          </>
        )}
      </div>
    </main>
  );
}
