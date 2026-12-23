// Money is whole centavos. Quantities are whole thousandths ("milli"), so 1.5 is 1500.
// Both are integers, so no floating-point arithmetic ever touches an amount (plan.md, rule 4).

const PESOS = /^₱?(\d+)(?:\.(\d{1,2}))?$/;
const QUANTITY = /^(\d+)(?:\.(\d{1,3}))?$/;

/** Reads an amount such as "100", "19.99" or "₱100" as centavos. Returns null if it isn't one. */
export function parsePesos(text: string): number | null {
  const match = PESOS.exec(text);
  if (!match) return null;
  const whole = match[1] ?? '0';
  const fraction = (match[2] ?? '').padEnd(2, '0');
  const centavos = Number(whole) * 100 + Number(fraction);
  return Number.isSafeInteger(centavos) ? centavos : null;
}

/** Reads a quantity such as "2" or "1.5" as thousandths. Returns null if it isn't a positive quantity. */
export function parseQuantity(text: string): number | null {
  const match = QUANTITY.exec(text);
  if (!match) return null;
  const whole = match[1] ?? '0';
  const fraction = (match[2] ?? '').padEnd(3, '0');
  const milli = Number(whole) * 1000 + Number(fraction);
  return milli > 0 && Number.isSafeInteger(milli) ? milli : null;
}

/**
 * The total of one sale line: unit price times quantity, rounded once to whole centavos.
 * Half a centavo or more rounds up.
 */
export function lineTotal(unitCentavos: number, qtyMilli: number): number {
  if (!Number.isSafeInteger(unitCentavos) || unitCentavos < 0) {
    throw new RangeError(`A price must be whole centavos, not ${unitCentavos}.`);
  }
  if (!Number.isSafeInteger(qtyMilli) || qtyMilli <= 0) {
    throw new RangeError(`A quantity must be whole thousandths above zero, not ${qtyMilli}.`);
  }
  const thousandths = unitCentavos * qtyMilli;
  if (!Number.isSafeInteger(thousandths)) {
    throw new RangeError('This line total is too large.');
  }
  return Math.floor((thousandths + 500) / 1000);
}

/** Shows thousandths as a quantity, such as "2" or "1.5". */
export function formatQuantity(qtyMilli: number): string {
  const whole = Math.floor(qtyMilli / 1000).toString();
  const fraction = (qtyMilli % 1000).toString().padStart(3, '0').replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole;
}

/** Shows centavos as pesos, such as "₱1,234.50" or "-₱25.50". */
export function formatPesos(centavos: number): string {
  const sign = centavos < 0 ? '-' : '';
  const size = Math.abs(centavos);
  const whole = Math.floor(size / 100).toString();
  const fraction = (size % 100).toString().padStart(2, '0');
  return `${sign}₱${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${fraction}`;
}
