import { describe, expect, it } from 'vitest';
import { applyAnswer, createCatalog, parseLine } from '../src/line.ts';
import type { Question } from '../src/line.ts';

const price = (name: string): Question => ({ kind: 'price', name, text: `How much is one ${name}?` });
const notEnough: Question = { kind: 'notEnough', totalCentavos: 2500, tenderedCentavos: 1000, text: '' };
const customer: Question = { kind: 'customer', text: 'Who is this credit for?' };

describe('applyAnswer', () => {
  it.each([
    ['2 candle', 'candle', '15', '2 candle @15'],
    ['2 candle 1 coke 100', 'candle', '15', '2 candle @15 1 coke 100'],
    ['2 coke zero', 'coke zero', '30', '2 coke zero @30'],
    ['2 candle, 1 coke', 'candle', '15', '2 candle @15, 1 coke'],
    ['2  coke   zero 100', 'coke zero', '30', '2  coke   zero @30 100'],
    ['2 candle', 'candle', '15.50', '2 candle @15.50'],
    // "candle" inside "candles" is not the item asked about.
    ['2 candles 1 candle', 'candle', '15', '2 candles 1 candle @15'],
  ])('puts the price after the item: %j, %s costs %s', (line, name, answer, expected) => {
    expect(applyAnswer(line, price(name), answer)).toBe(expected);
  });

  it.each(['', 'abc', '15.505', '-3'])('refuses the price %j', (answer) => {
    expect(applyAnswer('2 candle', price('candle'), answer)).toBeNull();
  });

  it('replaces the amount received when it was too little', () => {
    expect(applyAnswer('1 coke 10', notEnough, '50')).toBe('1 coke 50');
  });

  it('refuses an amount received that is not an amount', () => {
    expect(applyAnswer('1 coke 10', notEnough, 'fifty')).toBeNull();
  });

  it('adds the customer name after utang', () => {
    expect(applyAnswer('3 itlog utang', customer, ' Aling Nena ')).toBe('3 itlog utang Aling Nena');
  });

  it('refuses a blank customer name', () => {
    expect(applyAnswer('3 itlog utang', customer, '  ')).toBeNull();
  });

  it.each<Question>([
    { kind: 'choose', options: [], text: '' },
    { kind: 'unknownBarcode', barcode: '4800000000017', text: '' },
    { kind: 'notUnderstood', text: '' },
  ])('has no typed answer for a $kind question', (question) => {
    expect(applyAnswer('anything', question, '1')).toBeNull();
  });

  it('turns "2 candle" and the answer 15 into a sale of two candles at ₱15', () => {
    const catalog = createCatalog([]);
    const words = { credit: ['utang'], ewallet: ['gcash'] };
    const first = parseLine('2 candle', catalog, words);
    if (first.kind !== 'question') throw new Error('expected a question');
    const answered = applyAnswer('2 candle', first.question, '15');
    expect(parseLine(answered ?? '', catalog, words)).toMatchObject({
      kind: 'sale',
      draft: { lines: [{ productId: null, name: 'candle', qtyMilli: 2000, unitCentavos: 1500 }], totalCentavos: 3000 },
    });
  });
});
