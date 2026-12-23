// The event chain. Each event stores the hash of the event before it, so changing,
// removing or reordering any saved event is found by firstBroken() (plan.md, rule 1).

import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';

/** The `prev` of the first event in a chain. */
export const GENESIS = '0'.repeat(64);

/**
 * JSON with keys sorted at every level and undefined properties left out, so equal
 * events always give equal text. Only whole numbers are allowed: money is whole
 * centavos and quantities are whole thousandths.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return JSON.stringify(value);
  }
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) {
      throw new RangeError(`Events may hold only whole numbers, not ${value}.`);
    }
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`);
    return `{${entries.join(',')}}`;
  }
  throw new TypeError(`Events cannot hold a ${typeof value}.`);
}

export function sha256Hex(text: string): string {
  return bytesToHex(sha256(utf8ToBytes(text)));
}

function hashOf(event: object): string {
  const { hash, ...rest } = event as { hash?: string };
  return sha256Hex(canonicalJson(rest));
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const item of Object.values(value)) deepFreeze(item);
  }
  return value;
}

/** Adds `prev` and `hash` to an event and freezes it, so it can't be changed afterwards. */
export function seal<T extends object>(body: T, prev: string): Readonly<T & { prev: string; hash: string }> {
  const linked = { ...structuredCopy(body), prev };
  return deepFreeze({ ...linked, hash: hashOf(linked) });
}

// A plain copy, so freezing the sealed event never freezes the caller's own objects.
function structuredCopy<T>(value: T): T {
  return JSON.parse(canonicalJson(value)) as T;
}

export interface BrokenLink {
  /** Position of the first event that is wrong. */
  index: number;
  /** `altered`: the event itself was changed. `link`: an event before it was removed, added or moved. */
  problem: 'altered' | 'link';
}

/** The first event in the list that was changed, or that doesn't follow the one before it. Null if every event checks out. */
export function firstBroken(events: readonly { prev: string; hash: string }[]): BrokenLink | null {
  let expectedPrev = GENESIS;
  for (const [index, event] of events.entries()) {
    if (event.prev !== expectedPrev) return { index, problem: 'link' };
    if (hashOf(event) !== event.hash) return { index, problem: 'altered' };
    expectedPrev = event.hash;
  }
  return null;
}
