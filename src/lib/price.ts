import { COIN } from "./units";

const PRICE_DECIMALS = 8;
const PRICE_SCALE = 10n ** BigInt(PRICE_DECIMALS);

/** A price older than this is not shown as current. */
export const MAX_PRICE_AGE_MS = 10 * 60_000;

export interface Price {
  /** US dollars per ZEC, in units of 0.00000001 dollars. */
  scaled: bigint;
  source: "Coinbase Exchange" | "CoinGecko";
  /** Time reported by the source, in milliseconds. */
  time: number;
}

/** Decimal text to a scaled integer. Anything unexpected, or zero, is null. */
export function parsePrice(value: unknown): bigint | null {
  const text = typeof value === "number" ? String(value) : value;
  if (typeof text !== "string") return null;
  const match = /^(\d{1,9})(?:\.(\d{1,18}))?$/.exec(text);
  if (!match) return null;
  const fraction = (match[2] ?? "").slice(0, PRICE_DECIMALS).padEnd(PRICE_DECIMALS, "0");
  const scaled = BigInt(`${match[1]}${fraction}`);
  return scaled > 0n ? scaled : null;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

export function readCoinbase(body: unknown): Price | null {
  if (!isRecord(body) || typeof body.time !== "string") return null;
  const scaled = parsePrice(body.price);
  const time = Date.parse(body.time);
  return scaled === null || Number.isNaN(time) ? null : { scaled, source: "Coinbase Exchange", time };
}

export function readCoinGecko(body: unknown): Price | null {
  if (!isRecord(body) || !isRecord(body.zcash)) return null;
  const scaled = parsePrice(body.zcash.usd);
  const seconds = body.zcash.last_updated_at;
  if (scaled === null || typeof seconds !== "number" || !Number.isFinite(seconds)) return null;
  return { scaled, source: "CoinGecko", time: seconds * 1000 };
}

export const isRecent = (price: Price, now: number) => Math.abs(now - price.time) <= MAX_PRICE_AGE_MS;

const SOURCES: { url: string; read: (body: unknown) => Price | null }[] = [
  { url: "https://api.exchange.coinbase.com/products/ZEC-USD/ticker", read: readCoinbase },
  {
    url: "https://api.coingecko.com/api/v3/simple/price?ids=zcash&vs_currencies=usd&include_last_updated_at=true",
    read: readCoinGecko,
  },
];

/** The first source with a valid, recent price, or null when none has one. */
export async function fetchPrice(): Promise<Price | null> {
  for (const { url, read } of SOURCES) {
    try {
      const response = await fetch(url, {
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) continue;
      const price = read(await response.json());
      if (price && isRecent(price, Date.now())) return price;
    } catch {
      // Offline, blocked, slow or not JSON: try the next source.
    }
  }
  return null;
}

/** Cents with half a cent rounded up, in integer arithmetic. */
function toDollars(numerator: bigint, denominator: bigint): string {
  const cents = (numerator * 100n + denominator / 2n) / denominator;
  const whole = (cents / 100n).toString().replace(/\B(?=(\d{3})+$)/g, ",");
  return `$${whole}.${(cents % 100n).toString().padStart(2, "0")}`;
}

export const formatPrice = (price: Price) => toDollars(price.scaled, PRICE_SCALE);

export function formatUsd(zatoshis: bigint, price: Price): string {
  const numerator = zatoshis * price.scaled;
  const denominator = COIN * PRICE_SCALE;
  if (numerator > 0n && numerator * 100n < denominator) return "Less than $0.01";
  return toDollars(numerator, denominator);
}

export function formatAge(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return seconds < 60 ? "less than a minute old" : `${Math.floor(seconds / 60)} min old`;
}
