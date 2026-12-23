import { describe, expect, it } from 'vitest';
import { canonicalJson, firstBroken, GENESIS, seal, sha256Hex } from '../src/chain.ts';

type Note = { seq: number; note: string; items?: { qty: number }[] };

function chainOf(bodies: Note[]) {
  const events = [];
  let prev = GENESIS;
  for (const body of bodies) {
    const event = seal(body, prev);
    events.push(event);
    prev = event.hash;
  }
  return events;
}

const three = () => chainOf([
  { seq: 1, note: 'first' },
  { seq: 2, note: 'second' },
  { seq: 3, note: 'third' },
]);

describe('canonicalJson', () => {
  it('sorts keys at every level, so the same event always gives the same hash', () => {
    expect(canonicalJson({ b: 1, a: { d: [{ f: 1, e: 2 }], c: 'x' } })).toBe(
      '{"a":{"c":"x","d":[{"e":2,"f":1}]},"b":1}',
    );
  });

  it('leaves out properties that are undefined', () => {
    expect(canonicalJson({ a: undefined, b: 1 })).toBe('{"b":1}');
  });

  it.each([1.5, Number.NaN, Number.POSITIVE_INFINITY])('refuses the number %s', (value) => {
    expect(() => canonicalJson({ a: value })).toThrow(RangeError);
  });
});

describe('sha256Hex', () => {
  it('matches the published SHA-256 test vector for "abc"', () => {
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

describe('seal', () => {
  it('links each event to the one before it', () => {
    const [first, second] = three();
    expect(first?.prev).toBe(GENESIS);
    expect(second?.prev).toBe(first?.hash);
  });

  it('gives different hashes to events that differ in one field', () => {
    expect(seal({ seq: 1, note: 'a' }, GENESIS).hash).not.toBe(seal({ seq: 1, note: 'b' }, GENESIS).hash);
  });

  it('returns an event that cannot be changed, down to nested lists', () => {
    const event = seal({ seq: 1, note: 'x', items: [{ qty: 1 }] }, GENESIS);
    expect(() => {
      (event as { note: string }).note = 'changed';
    }).toThrow(TypeError);
    expect(() => {
      (event.items?.[0] as { qty: number }).qty = 99;
    }).toThrow(TypeError);
  });
});

describe('firstBroken', () => {
  it('finds nothing wrong in an untouched chain', () => {
    expect(firstBroken(three())).toBeNull();
  });

  it('finds nothing wrong in an empty chain', () => {
    expect(firstBroken([])).toBeNull();
  });

  it('finds an event whose contents were changed', () => {
    const events = three();
    events[1] = { ...events[1]!, note: 'changed' };
    expect(firstBroken(events)).toEqual({ index: 1, problem: 'altered' });
  });

  it('finds the next event when a changed event was given a fresh hash', () => {
    const events = three();
    events[1] = seal({ seq: 2, note: 'changed' }, events[0]!.hash);
    expect(firstBroken(events)).toEqual({ index: 2, problem: 'link' });
  });

  it('finds a removed event', () => {
    const events = three();
    events.splice(1, 1);
    expect(firstBroken(events)).toEqual({ index: 1, problem: 'link' });
  });

  it('finds events that were swapped', () => {
    const [a, b, c] = three();
    expect(firstBroken([a!, c!, b!])).toEqual({ index: 1, problem: 'link' });
  });

  it('finds a first event that does not start the chain', () => {
    expect(firstBroken(three().slice(1))).toEqual({ index: 0, problem: 'link' });
  });
});
