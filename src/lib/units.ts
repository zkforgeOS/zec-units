/**
 * Exact conversion between ZEC denominations. Every amount is a BigInt number of
 * zatoshis; no value passes through floating point.
 *
 * Constants: zcash/zcash src/amount.h (COIN, MAX_MONEY) and ZIP 321 (8 decimals).
 */
export type Unit = "zec" | "mzec" | "zat";

export const UNITS: readonly Unit[] = ["zec", "mzec", "zat"];

/** Decimal places that separate each unit from one zatoshi. */
export const DECIMALS: Record<Unit, number> = { zec: 8, mzec: 5, zat: 0 };

export const COIN = 100_000_000n;
export const MAX_ZATOSHIS = 21_000_000n * COIN;

const MAX_INPUT_LENGTH = 80;

export type Parsed =
  | { kind: "empty" }
  | { kind: "valid"; zatoshis: bigint }
  | { kind: "error"; message: string };

export const MESSAGES = {
  negative: "Negative amounts are not valid. Enter zero or more.",
  characters: "Use only digits and a decimal point. Leave out units and symbols.",
  points: "Use only one decimal point. Group thousands with commas or spaces.",
  grouping: "Separators must group digits in threes, like 1,234,567. Use a point for decimals.",
  digits: "Enter at least one digit.",
  length: "This is too long to be a ZEC amount.",
  decimals: {
    zec: "ZEC has at most 8 decimals. The smallest amount is 0.00000001 ZEC.",
    mzec: "mZEC has at most 5 decimals. The smallest amount is 0.00001 mZEC.",
    zat: "Zatoshis are whole numbers. One zatoshi cannot be divided.",
  },
  maximum: {
    zec: "Above the maximum of 21,000,000 ZEC.",
    mzec: "Above the maximum of 21,000,000 ZEC, which is 21,000,000,000 mZEC.",
    zat: "Above the maximum of 21,000,000 ZEC, which is 2,100,000,000,000,000 zatoshis.",
  },
} as const;

const error = (message: string): Parsed => ({ kind: "error", message });

/** Read what a person typed or pasted into the field for `unit`. */
export function parseAmount(raw: string, unit: Unit): Parsed {
  const text = raw.trim().replace(/\s/g, " ").replace(/\u2019/g, "'");
  if (text === "") return { kind: "empty" };
  if (/^[-\u2212\u2013]/.test(text)) return error(MESSAGES.negative);
  if (text.length > MAX_INPUT_LENGTH) return error(MESSAGES.length);
  if (!/^[\d.,'_ ]+$/.test(text)) return error(MESSAGES.characters);

  const parts = text.split(".");
  if (parts.length > 2) return error(MESSAGES.points);
  const whole = parts[0] ?? "";
  const fraction = parts[1] ?? "";
  if (!/\d/.test(text)) return error(MESSAGES.digits);

  // One kind of separator per number, always in groups of three.
  if (!/^\d*$/.test(whole) && !/^\d{1,3}([, '_])\d{3}(?:\1\d{3})*$/.test(whole)) {
    return error(MESSAGES.grouping);
  }
  if (!/^\d*$/.test(fraction) && !/^\d{3}([ _])(?:\d{3}\1)*\d{1,3}$/.test(fraction)) {
    return error(MESSAGES.grouping);
  }

  const wholeDigits = whole.replace(/\D/g, "");
  const fractionDigits = fraction.replace(/\D/g, "");
  const decimals = DECIMALS[unit];
  if (fractionDigits.length > decimals || (decimals === 0 && parts.length === 2)) {
    return error(MESSAGES.decimals[unit]);
  }

  // Shifting the point is string work, so the integer below is exact.
  const zatoshis = BigInt((wholeDigits || "0") + fractionDigits.padEnd(decimals, "0"));
  if (zatoshis > MAX_ZATOSHIS) return error(MESSAGES.maximum[unit]);
  return { kind: "valid", zatoshis };
}

/** Plain digits without separators or trailing zeros, safe to paste anywhere. */
export function formatPlain(zatoshis: bigint, unit: Unit): string {
  const decimals = DECIMALS[unit];
  if (decimals === 0) return zatoshis.toString();
  const digits = zatoshis.toString().padStart(decimals + 1, "0");
  const fraction = digits.slice(-decimals).replace(/0+$/, "");
  const whole = digits.slice(0, -decimals);
  return fraction ? `${whole}.${fraction}` : whole;
}

/** Same value with commas between thousands, for reading. */
export function formatGrouped(zatoshis: bigint, unit: Unit): string {
  const [whole = "0", fraction] = formatPlain(zatoshis, unit).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, ",");
  return fraction ? `${grouped}.${fraction}` : grouped;
}
