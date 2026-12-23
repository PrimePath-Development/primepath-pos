import { describe, expect, it } from 'vitest';
import { formatPesos, formatQuantity, lineTotal, parsePesos, parseQuantity } from '../src/money.ts';

describe('parsePesos', () => {
  it.each([
    ['100', 10000],
    ['100.5', 10050],
    ['100.50', 10050],
    ['₱100', 10000],
    ['0.05', 5],
    // 19.99 * 100 is 1998.9999999999998 in floating point.
    ['19.99', 1999],
  ])('reads %s as %i centavos', (text, centavos) => {
    expect(parsePesos(text)).toBe(centavos);
  });

  it.each(['', 'abc', '100.505', '-5', '1e3', '.5', '5.'])('refuses %j', (text) => {
    expect(parsePesos(text)).toBeNull();
  });
});

describe('parseQuantity', () => {
  it.each([
    ['2', 2000],
    ['1.5', 1500],
    ['0.25', 250],
    ['0.001', 1],
    // 1.1 * 1000 is 1100.0000000000002 in floating point.
    ['1.1', 1100],
  ])('reads %s as %i thousandths', (text, milli) => {
    expect(parseQuantity(text)).toBe(milli);
  });

  it.each(['0', '0.000', '1.2345', '', 'two', '-1'])('refuses %j', (text) => {
    expect(parseQuantity(text)).toBeNull();
  });
});

describe('lineTotal rounds once, half up, to whole centavos', () => {
  it.each([
    // unit centavos, quantity in thousandths, expected centavos
    [2500, 2000, 5000],
    [1999, 1500, 2999], // 2998.5 rounds up
    [1999, 1250, 2499], // 2498.75 rounds up
    [1001, 333, 333], // 333.333 rounds down
    [1010, 1100, 1111], // 1111 exactly, no floating-point drift
    [1, 500, 1], // half a centavo rounds up
    [0, 3000, 0],
  ])('%i centavos x %i/1000 = %i centavos', (unit, qty, total) => {
    expect(lineTotal(unit, qty)).toBe(total);
  });

  it('refuses a price that is not whole centavos', () => {
    expect(() => lineTotal(19.99, 1000)).toThrow(RangeError);
  });

  it('refuses a quantity that is not whole thousandths', () => {
    expect(() => lineTotal(100, 1.5)).toThrow(RangeError);
  });
});

describe('formatQuantity', () => {
  it.each([
    [2000, '2'],
    [1500, '1.5'],
    [250, '0.25'],
    [1, '0.001'],
    [12000, '12'],
  ])('shows %i thousandths as %s', (milli, text) => {
    expect(formatQuantity(milli)).toBe(text);
  });
});

describe('formatPesos', () => {
  it.each([
    [123450, '₱1,234.50'],
    [5, '₱0.05'],
    [10000, '₱100.00'],
    [123456789, '₱1,234,567.89'],
    [-2550, '-₱25.50'],
    [-5, '-₱0.05'],
  ])('shows %i centavos as %s', (centavos, text) => {
    expect(formatPesos(centavos)).toBe(text);
  });
});
