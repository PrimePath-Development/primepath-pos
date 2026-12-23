// Days use Asia/Manila time (plan.md, rule 6). The Philippines has used UTC+8 all year,
// with no daylight saving, since 1978, so a fixed offset is exact and needs no time zone data.

const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The Asia/Manila calendar day, as YYYY-MM-DD, of a moment given in milliseconds since 1970. */
export function manilaDay(epochMs: number): string {
  return new Date(epochMs + MANILA_OFFSET_MS).toISOString().slice(0, 10);
}

/** The calendar day after a YYYY-MM-DD day. */
export function nextDay(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10);
}
