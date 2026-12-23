// Sample products for the terminal demo. The prices are made up.
// The barcodes start with 20, a range kept for in-store use, so they can't match a real product.

import type { Product, Words } from '../packages/core/src/index.ts';

export const sampleProducts: Product[] = [
  { id: 'p-coke', name: 'Coke', priceCentavos: 2500, barcode: '2000000000015' },
  { id: 'p-coke-1-5', name: 'Coke 1.5', priceCentavos: 7500 },
  { id: 'p-skyflakes', name: 'Skyflakes', priceCentavos: 1000, barcode: '2000000000022' },
  { id: 'p-itlog', name: 'Itlog', priceCentavos: 900 },
  { id: 'p-sardines', name: '555 Sardines', priceCentavos: 2800, barcode: '2000000000039' },
  { id: 'p-pancit-canton', name: 'Pancit Canton', priceCentavos: 1800 },
  { id: 'p-bigas', name: 'Bigas', priceCentavos: 5200 },
];

export const sampleWords: Words = {
  credit: ['utang'],
  ewallet: ['gcash', 'maya'],
};

export const sampleLines = [
  '2 coke 1 skyflakes 100',
  '0.5 bigas',
  '2000000000039',
  '3 2000000000022',
  '1 kandila @15',
  '3 itlog utang Aling Nena',
  '2 coke gcash',
  '2 coke 1.5 200',
  '2 candle',
];
