import { formatPlain, UNITS, type Unit } from "./units";

export interface Entry {
  unit: Unit;
  text: string;
}

/** The amount in a query string such as ?zec=1.5, ?mzec=1500 or ?zat=150000000. */
export function readEntry(search: string): Entry | null {
  const params = new URLSearchParams(search);
  for (const unit of UNITS) {
    const text = params.get(unit);
    // Kept as typed: parseAmount explains what is wrong with a bad link.
    if (text !== null && text.trim() !== "") return { unit, text: text.slice(0, 100) };
  }
  return null;
}

/** The query string for an amount, or an empty string when there is none. */
export function writeEntry(unit: Unit, zatoshis: bigint | null): string {
  return zatoshis === null ? "" : `?${unit}=${formatPlain(zatoshis, unit)}`;
}
