import { describe, expect, it } from 'vitest';
import { createCatalog, parseLine } from '../src/line.ts';
import type { Product, Words } from '../src/line.ts';

const products: Product[] = [
  { id: 'p-coke', name: 'Coke', priceCentavos: 2500, barcode: '4800016644290' },
  { id: 'p-coke15', name: 'Coke 1.5', priceCentavos: 7500 },
  { id: 'p-sky', name: 'Skyflakes', priceCentavos: 1000 },
  { id: 'p-itlog', name: 'Itlog', priceCentavos: 900 },
  { id: 'p-555', name: '555 Sardines', priceCentavos: 2800 },
];
const words: Words = { credit: ['utang'], ewallet: ['gcash', 'maya'] };
const catalog = createCatalog(products);
const parse = (line: string) => parseLine(line, catalog, words);

const COKE = { productId: 'p-coke', name: 'Coke', unitCentavos: 2500 };
const COKE15 = { productId: 'p-coke15', name: 'Coke 1.5', unitCentavos: 7500 };
const SKY = { productId: 'p-sky', name: 'Skyflakes', unitCentavos: 1000 };
const ITLOG = { productId: 'p-itlog', name: 'Itlog', unitCentavos: 900 };
const SARDINES = { productId: 'p-555', name: '555 Sardines', unitCentavos: 2800 };

describe('the sale line table in plan.md', () => {
  it('2 coke 1 skyflakes 100: two items, ₱100 received, and the change', () => {
    expect(parse('2 coke 1 skyflakes 100')).toEqual({
      kind: 'sale',
      draft: {
        lines: [
          { ...COKE, qtyMilli: 2000, totalCentavos: 5000 },
          { ...SKY, qtyMilli: 1000, totalCentavos: 1000 },
        ],
        totalCentavos: 6000,
        payment: { kind: 'cash', tenderedCentavos: 10000 },
        changeCentavos: 4000,
      },
    });
  });

  it('1 kandila @15: sells a new item at ₱15, to be added to the product list', () => {
    expect(parse('1 kandila @15')).toEqual({
      kind: 'sale',
      draft: {
        lines: [{ productId: null, name: 'kandila', qtyMilli: 1000, unitCentavos: 1500, totalCentavos: 1500 }],
        totalCentavos: 1500,
        payment: { kind: 'cash', tenderedCentavos: null },
        changeCentavos: null,
      },
    });
  });

  it('3 itlog utang Aling Nena: puts the total on her credit', () => {
    expect(parse('3 itlog utang Aling Nena')).toEqual({
      kind: 'sale',
      draft: {
        lines: [{ ...ITLOG, qtyMilli: 3000, totalCentavos: 2700 }],
        totalCentavos: 2700,
        payment: { kind: 'credit', customerName: 'Aling Nena' },
        changeCentavos: null,
      },
    });
  });

  it('2 coke gcash: records an e-wallet payment', () => {
    expect(parse('2 coke gcash')).toEqual({
      kind: 'sale',
      draft: {
        lines: [{ ...COKE, qtyMilli: 2000, totalCentavos: 5000 }],
        totalCentavos: 5000,
        payment: { kind: 'ewallet', method: 'gcash' },
        changeCentavos: null,
      },
    });
  });

  it('2 candle, an unknown item: asks "How much is one candle?"', () => {
    expect(parse('2 candle')).toEqual({
      kind: 'question',
      question: { kind: 'price', name: 'candle', text: 'How much is one candle?' },
    });
  });
});

describe('problem: scanned barcodes did not sell', () => {
  it('sells one item for a scanned barcode', () => {
    expect(parse('4800016644290')).toMatchObject({
      kind: 'sale',
      draft: { lines: [{ ...COKE, qtyMilli: 1000, totalCentavos: 2500 }] },
    });
  });

  it('sells three items for "3" and a scanned barcode', () => {
    expect(parse('3 4800016644290')).toMatchObject({
      kind: 'sale',
      draft: { lines: [{ ...COKE, qtyMilli: 3000, totalCentavos: 7500 }] },
    });
  });

  it('asks about a barcode it does not know, instead of reading it as a quantity', () => {
    expect(parse('4800000000017')).toEqual({
      kind: 'question',
      question: {
        kind: 'unknownBarcode',
        barcode: '4800000000017',
        text: 'What is the item with barcode 4800000000017?',
      },
    });
  });

  it('asks about an unknown barcode after a quantity too', () => {
    expect(parse('3 4800000000017')).toMatchObject({ kind: 'question', question: { kind: 'unknownBarcode' } });
  });
});

describe('problem: product names with numbers were misread', () => {
  it('2 coke 1.5 200 sells two Coke 1.5 with ₱200 received', () => {
    expect(parse('2 coke 1.5 200')).toEqual({
      kind: 'sale',
      draft: {
        lines: [{ ...COKE15, qtyMilli: 2000, totalCentavos: 15000 }],
        totalCentavos: 15000,
        payment: { kind: 'cash', tenderedCentavos: 20000 },
        changeCentavos: 5000,
      },
    });
  });

  it('2 coke 1.5 sells two Coke 1.5, since ₱1.50 could not pay for two Coke', () => {
    expect(parse('2 coke 1.5')).toMatchObject({
      kind: 'sale',
      draft: { lines: [{ ...COKE15, qtyMilli: 2000 }], payment: { kind: 'cash', tenderedCentavos: null } },
    });
  });

  it('asks which was meant when two readings both make sense', () => {
    expect(parse('2 coke 1.5 skyflakes')).toEqual({
      kind: 'question',
      question: {
        kind: 'choose',
        text: 'Did you mean 2 Coke 1.5 and 1 Skyflakes, or 2 Coke and 1.5 Skyflakes?',
        options: [
          {
            lines: [
              { ...COKE15, qtyMilli: 2000, totalCentavos: 15000 },
              { ...SKY, qtyMilli: 1000, totalCentavos: 1000 },
            ],
            totalCentavos: 16000,
            payment: { kind: 'cash', tenderedCentavos: null },
            changeCentavos: null,
          },
          {
            lines: [
              { ...COKE, qtyMilli: 2000, totalCentavos: 5000 },
              { ...SKY, qtyMilli: 1500, totalCentavos: 1500 },
            ],
            totalCentavos: 6500,
            payment: { kind: 'cash', tenderedCentavos: null },
            changeCentavos: null,
          },
        ],
      },
    });
  });

  it('sells a product whose name starts with a number', () => {
    expect(parse('555 sardines')).toMatchObject({
      kind: 'sale',
      draft: { lines: [{ ...SARDINES, qtyMilli: 1000 }] },
    });
  });

  it('sells a quantity of a product whose name starts with a number', () => {
    expect(parse('2 555 sardines')).toMatchObject({
      kind: 'sale',
      draft: { lines: [{ ...SARDINES, qtyMilli: 2000 }] },
    });
  });
});

describe('parseLine', () => {
  it('ignores upper and lower case', () => {
    expect(parse('2 COKE')).toMatchObject({ kind: 'sale', draft: { lines: [{ ...COKE, qtyMilli: 2000 }] } });
  });

  it('sells one when no quantity is given', () => {
    expect(parse('coke')).toMatchObject({ kind: 'sale', draft: { lines: [{ ...COKE, qtyMilli: 1000 }] } });
  });

  it('sells a known product at the price given with @', () => {
    expect(parse('2 coke @30')).toMatchObject({
      kind: 'sale',
      draft: { lines: [{ ...COKE, unitCentavos: 3000, qtyMilli: 2000, totalCentavos: 6000 }] },
    });
  });

  it('accepts a space after @', () => {
    expect(parse('1 kandila @ 15')).toMatchObject({
      kind: 'sale',
      draft: { lines: [{ productId: null, name: 'kandila', unitCentavos: 1500 }] },
    });
  });

  it('reads a thousands comma in the amount received', () => {
    expect(parse('1 coke 1,000')).toMatchObject({
      kind: 'sale',
      draft: { payment: { kind: 'cash', tenderedCentavos: 100000 }, changeCentavos: 97500 },
    });
  });

  it('asks for the amount again when it is less than the total', () => {
    expect(parse('1 coke 10')).toEqual({
      kind: 'question',
      question: {
        kind: 'notEnough',
        totalCentavos: 2500,
        tenderedCentavos: 1000,
        text: 'The total is ₱25.00. How much did the customer give?',
      },
    });
  });

  it('asks whose credit it is when no name follows utang', () => {
    expect(parse('3 itlog utang')).toEqual({
      kind: 'question',
      question: { kind: 'customer', text: 'Who is this credit for?' },
    });
  });

  it('asks about the whole unknown name, not just the part after a known product', () => {
    expect(parse('2 coke zero')).toMatchObject({
      kind: 'question',
      question: { kind: 'price', name: 'coke zero', text: 'How much is one coke zero?' },
    });
  });

  it('asks about the first unknown item only', () => {
    expect(parse('2 candle 3 posporo')).toMatchObject({ kind: 'question', question: { name: 'candle' } });
  });

  it('asks what was sold when the line is only an amount', () => {
    expect(parse('100')).toEqual({
      kind: 'question',
      question: { kind: 'notUnderstood', text: 'What did you sell?' },
    });
  });

  it('names the word it could not read', () => {
    expect(parse('coke 2 3')).toEqual({
      kind: 'question',
      question: { kind: 'notUnderstood', text: 'I didn\'t understand "3". What did you mean?' },
    });
  });

  it.each(['', '   '])('treats %j as an empty line', (line) => {
    expect(parse(line)).toEqual({ kind: 'empty' });
  });
});
