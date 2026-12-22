import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchPrice, formatAge, formatUsd, parsePrice, readCoinbase, readCoinGecko, type Price } from "./price";

const price = (scaled: bigint): Price => ({ scaled, source: "Coinbase Exchange", time: 0 });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

afterEach(() => vi.unstubAllGlobals());

describe("price", () => {
  it("reads decimal text without floating point", () => {
    expect(parsePrice("806.49")).toBe(80_649_000_000n);
    expect(parsePrice(810.43)).toBe(81_043_000_000n);
    for (const bad of ["0", "-1", "1e3", "", null, NaN, {}, "12,5"]) expect(parsePrice(bad)).toBeNull();
  });

  it("rejects responses of the wrong shape", () => {
    expect(readCoinbase({ price: "806.49" })).toBeNull();
    expect(readCoinbase({ price: "x", time: "2026-12-22T22:41:44Z" })).toBeNull();
    expect(readCoinGecko({ zcash: { usd: 5 } })).toBeNull();
    expect(readCoinGecko(null)).toBeNull();
  });

  it("rounds to cents and does not call a small amount zero", () => {
    expect(formatUsd(100_000_000n, price(80_649_000_000n))).toBe("$806.49");
    expect(formatUsd(2_100_000_000_000_000n, price(80_649_000_000n))).toBe("$16,936,290,000.00");
    expect(formatUsd(1n, price(80_649_000_000n))).toBe("Less than $0.01");
    expect(formatUsd(0n, price(80_649_000_000n))).toBe("$0.00");
  });

  it("[A7] falls back to the second source, then to nothing", async () => {
    const seconds = Math.floor(Date.now() / 1000);
    const fetcher = vi.fn()
      .mockResolvedValueOnce(json({}, 503))
      .mockResolvedValueOnce(json({ zcash: { usd: 700.5, last_updated_at: seconds } }));
    vi.stubGlobal("fetch", fetcher);
    expect(await fetchPrice()).toEqual({ scaled: 70_050_000_000n, source: "CoinGecko", time: seconds * 1000 });

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    expect(await fetchPrice()).toBeNull();
  });

  it("[A7] does not present an old price as current", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => json({ price: "806.49", time: "2020-01-01T00:00:00Z" })));
    expect(await fetchPrice()).toBeNull();
    expect(formatAge(5_000)).toBe("less than a minute old");
    expect(formatAge(185_000)).toBe("3 min old");
  });
});
