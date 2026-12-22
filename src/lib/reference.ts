import { COIN, MAX_ZATOSHIS, type Unit } from "./units";

export interface ReferenceRow {
  name: string;
  zatoshis: bigint;
  /** The field that receives the amount when the row is chosen. */
  unit: Unit;
}

/** ZIP 317 revision 2: conventional fee = marginal fee * max(grace actions, logical actions). */
const MARGINAL_FEE = 1000n;
const GRACE_ACTIONS = 2n;

/** Date on which the fee parameters were read from ZIP 317. */
export const REFERENCE_DATE = "2026-12-22";

export const REFERENCE: readonly ReferenceRow[] = [
  { name: "One zatoshi, the smallest unit", zatoshis: 1n, unit: "zat" },
  { name: "ZIP 317 fee per logical action", zatoshis: MARGINAL_FEE, unit: "zat" },
  { name: "ZIP 317 minimum fee", zatoshis: MARGINAL_FEE * GRACE_ACTIONS, unit: "zat" },
  { name: "One millizec", zatoshis: COIN / 1000n, unit: "mzec" },
  { name: "One hundredth of a ZEC", zatoshis: COIN / 100n, unit: "zec" },
  { name: "One tenth of a ZEC", zatoshis: COIN / 10n, unit: "zec" },
  { name: "One ZEC", zatoshis: COIN, unit: "zec" },
  { name: "Maximum valid amount", zatoshis: MAX_ZATOSHIS, unit: "zec" },
];
