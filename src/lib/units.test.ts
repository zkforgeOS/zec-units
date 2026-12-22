import { describe, expect, it } from "vitest";
import { readEntry, writeEntry } from "./link";
import { REFERENCE } from "./reference";
import { formatGrouped, formatPlain, MAX_ZATOSHIS, MESSAGES, parseAmount, UNITS, type Unit } from "./units";

const zat = (text: string, unit: Unit) => {
  const parsed = parseAmount(text, unit);
  if (parsed.kind !== "valid") throw new Error(`${text}: ${parsed.kind}`);
  return parsed.zatoshis;
};
const refusal = (text: string, unit: Unit) => {
  const parsed = parseAmount(text, unit);
  return parsed.kind === "error" ? parsed.message : parsed.kind;
};

describe("conversion", () => {
  it("[A1] relates the three units exactly", () => {
    expect(zat("1", "zec")).toBe(100_000_000n);
    expect(zat("1000", "mzec")).toBe(100_000_000n);
    expect(zat("0.00000001", "zec")).toBe(1n);
    expect(zat("0.00001", "mzec")).toBe(1n);
    expect(zat("21000000", "zec")).toBe(2_100_000_000_000_000n);
  });

  it("[A1] keeps the last digit where floating point would not", () => {
    expect(zat("0.29", "zec")).toBe(29_000_000n);
    expect(zat("20999999.99999999", "zec")).toBe(2_099_999_999_999_999n);
    expect(formatPlain(2_099_999_999_999_999n, "mzec")).toBe("20999999999.99999");
  });

  it("[A1] survives a round trip through every unit", () => {
    let amount = 1n;
    while (amount <= MAX_ZATOSHIS) {
      for (const unit of UNITS) {
        expect(zat(formatPlain(amount, unit), unit)).toBe(amount);
        expect(zat(formatGrouped(amount, unit), unit)).toBe(amount);
      }
      amount = amount * 7n + 3n;
    }
  });

  it("formats zero, small and grouped values", () => {
    expect(formatPlain(0n, "zec")).toBe("0");
    expect(formatPlain(1n, "zec")).toBe("0.00000001");
    expect(formatGrouped(MAX_ZATOSHIS, "zat")).toBe("2,100,000,000,000,000");
  });
});

describe("refusals", () => {
  it("[A2] refuses too many decimals with a message for the unit", () => {
    expect(refusal("0.123456789", "zec")).toBe(MESSAGES.decimals.zec);
    expect(refusal("1.000000000", "zec")).toBe(MESSAGES.decimals.zec);
    expect(refusal("0.123456", "mzec")).toBe(MESSAGES.decimals.mzec);
    expect(refusal("1.5", "zat")).toBe(MESSAGES.decimals.zat);
    expect(refusal("1.", "zat")).toBe(MESSAGES.decimals.zat);
  });

  it("[A3] refuses negatives and amounts above the maximum", () => {
    expect(refusal("-1", "zec")).toBe(MESSAGES.negative);
    expect(refusal("\u22121", "zat")).toBe(MESSAGES.negative);
    expect(refusal("21000000.00000001", "zec")).toBe(MESSAGES.maximum.zec);
    expect(refusal("21000000000.00001", "mzec")).toBe(MESSAGES.maximum.mzec);
    expect(refusal("2100000000000001", "zat")).toBe(MESSAGES.maximum.zat);
  });

  it("refuses anything that is not a plain decimal number", () => {
    for (const text of ["1e8", "abc", "$5", "1 ZEC", "0x10", "Infinity"]) {
      expect(refusal(text, "zec")).toBe(MESSAGES.characters);
    }
    expect(refusal("1.234.567", "zec")).toBe(MESSAGES.points);
    expect(refusal(".", "zec")).toBe(MESSAGES.digits);
    expect(refusal("9".repeat(500), "zec")).toBe(MESSAGES.length);
    expect(refusal("  ", "zec")).toBe("empty");
  });
});

describe("pasted values", () => {
  it("[A4] accepts spaces and thousands separators", () => {
    for (const text of ["1,234,567.5", " 1 234 567.5\n", "1\u00a0234\u00a0567.5", "1\u202f234\u202f567.5", "1'234'567.5", "1_234_567.5"]) {
      expect(zat(text, "zec")).toBe(123_456_750_000_000n);
    }
    expect(zat("0.000 000 01", "zec")).toBe(1n);
    expect(zat(".5", "zec")).toBe(50_000_000n);
  });

  it("[A4] refuses grouping that could mean something else", () => {
    for (const text of ["1,5", "1,2345", "12 5", "1,234 567", ",5", "1.5,0", "1.5 2"]) {
      expect(refusal(text, "zec")).toBe(MESSAGES.grouping);
    }
  });
});

describe("links and reference", () => {
  it("[A5] writes and reads the same amount and unit", () => {
    for (const unit of UNITS) {
      const entry = readEntry(writeEntry(unit, 123_456_789n));
      expect(entry?.unit).toBe(unit);
      expect(zat(entry?.text ?? "", unit)).toBe(123_456_789n);
    }
    expect(writeEntry("zec", null)).toBe("");
    expect(readEntry("?foo=1&zec=")).toBeNull();
  });

  it("[A6] lists valid amounts in ascending order", () => {
    for (const [index, row] of REFERENCE.entries()) {
      expect(row.zatoshis).toBeGreaterThan(REFERENCE[index - 1]?.zatoshis ?? 0n);
      expect(row.zatoshis).toBeLessThanOrEqual(MAX_ZATOSHIS);
    }
  });
});
