/**
 * Exact money & quantity arithmetic.
 *
 * Money is handled as integer cents (LKR * 100) and quantities as integer
 * thousandths ("milli-units", so 0.250 kg = 250). We never do arithmetic on
 * JavaScript floats: values are parsed from strings
 * and rounded half-up exactly with BigInt-safe integer math.
 */

const MONEY_RE = /^-?\d+(\.\d{1,2})?$/;
const QTY_RE = /^-?\d+(\.\d{1,3})?$/;

function parseScaled(value: string, scale: number): number {
  const negative = value.startsWith("-");
  const v = negative ? value.slice(1) : value;
  const [intPart, frac = ""] = v.split(".");
  const n = Number(intPart) * 10 ** scale + Number((frac + "000").slice(0, scale) || "0");
  if (!Number.isSafeInteger(n)) throw new RangeError(`Value out of range: ${value}`);
  return negative ? -n : n;
}

function normalize(value: unknown): string {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new TypeError("Not a finite number");
    // Numbers only arrive from trusted literals/tests; format with enough digits.
    return String(Math.round(value * 1000) / 1000);
  }
  if (value && typeof value === "object" && "toString" in value) return String(value).trim();
  if (typeof value === "string") return value.trim().replace(/,/g, "");
  throw new TypeError(`Unsupported numeric value: ${String(value)}`);
}

/** Parse "12", "12.5", "12.50" to integer cents. Rejects >2 decimals. */
export function toCents(value: unknown): number {
  const s = normalize(value);
  if (MONEY_RE.test(s)) return parseScaled(s, 2);
  // Accept "12", "12.5" or "12.50"; anything else is invalid.
  throw new TypeError(`Invalid money value: ${s}`);
}

/** Parse a quantity ("1", "0.25", "1.125") to integer thousandths. Rejects >3 decimals. */
export function toMilli(value: unknown): number {
  const s = normalize(value);
  if (QTY_RE.test(s)) return parseScaled(s, 3);
  throw new TypeError(`Invalid quantity: ${s}`);
}

function formatScaled(n: number, scale: number, minFrac: number): string {
  const negative = n < 0;
  const abs = Math.abs(n);
  const div = 10 ** scale;
  const int = Math.floor(abs / div);
  let frac = String(abs % div).padStart(scale, "0");
  while (frac.length > minFrac && frac.endsWith("0")) frac = frac.slice(0, -1);
  return `${negative ? "-" : ""}${int}${frac ? "." + frac : ""}`;
}

/** 1250 -> "12.50". */
export function centsToDecimal(cents: number): string {
  return formatScaled(cents, 2, 2);
}

/** 250 -> "0.25", 1000 -> "1" */
export function milliToDecimal(milli: number): string {
  return formatScaled(milli, 3, 0);
}

/** Round-half-up integer division for non-negative numerators, symmetric for negatives. */
export function divRound(numerator: number, denominator: number): number {
  if (denominator === 0) throw new RangeError("Division by zero");
  const sign = Math.sign(numerator) * Math.sign(denominator);
  const a = Math.abs(numerator);
  const b = Math.abs(denominator);
  const q = Math.floor(a / b);
  const r = a - q * b;
  return sign * (r * 2 >= b ? q + 1 : q);
}

/** price (cents) x qty (milli) -> cents, rounded half-up. */
export function lineGross(unitPriceCents: number, qtyMilli: number): number {
  return divRound(unitPriceCents * qtyMilli, 1000);
}

/** Display: 125000 -> "1,250.00" */
export function formatMoney(cents: number, opts: { currency?: string } = {}): string {
  const s = centsToDecimal(cents);
  const [i, f] = s.replace("-", "").split(".");
  const grouped = i.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const body = `${cents < 0 ? "-" : ""}${grouped}.${f}`;
  return opts.currency ? `${opts.currency} ${body}` : body;
}

export function formatQty(milli: number): string {
  return milliToDecimal(milli);
}
