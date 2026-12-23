import { describe, expect, it } from 'vitest';
import { manilaDay, nextDay } from '../src/days.ts';

describe('manilaDay uses Asia/Manila time (UTC+8)', () => {
  it.each([
    ['2026-12-23T15:59:59.999Z', '2026-12-23'], // 23:59:59 in Manila
    ['2026-12-23T16:00:00.000Z', '2026-12-24'], // midnight in Manila
    ['2026-12-23T00:00:00.000Z', '2026-12-23'], // 08:00 in Manila
    ['2026-12-31T16:00:00.000Z', '2027-01-01'],
  ])('%s is %s', (iso, day) => {
    expect(manilaDay(Date.parse(iso))).toBe(day);
  });
});

describe('nextDay', () => {
  it.each([
    ['2026-12-23', '2026-12-24'],
    ['2026-12-31', '2027-01-01'],
    ['2028-02-28', '2028-02-29'],
    ['2027-02-28', '2027-03-01'],
  ])('after %s comes %s', (day, next) => {
    expect(nextDay(day)).toBe(next);
  });
});
