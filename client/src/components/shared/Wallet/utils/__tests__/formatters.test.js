import { formatFiat, formatSats, formatSatsAsFiat } from "../formatters";

describe("formatSats", () => {
  it("formats numbers with thousand separators", () => {
    expect(formatSats(1000)).toBe("1,000");
  });

  it("formats large numbers correctly", () => {
    expect(formatSats(1000000)).toBe("1,000,000");
  });

  it("formats small numbers without separators", () => {
    expect(formatSats(100)).toBe("100");
  });

  it("formats zero correctly", () => {
    expect(formatSats(0)).toBe("0");
  });

  it("handles decimal numbers", () => {
    const result = formatSats(1000.5);
    expect(result).toBe("1,000.5");
  });

  it("handles negative numbers", () => {
    const result = formatSats(-1000);
    expect(result).toBe("-1,000");
  });

  it("handles very large numbers", () => {
    expect(formatSats(1000000000)).toBe("1,000,000,000");
  });

  it("returns a dash when the amount is null", () => {
    expect(formatSats(null)).toBe("—");
  });

  it("returns a dash when the amount is undefined", () => {
    expect(formatSats(undefined)).toBe("—");
  });
});

describe("formatFiat", () => {
  it("formats fiat values using currency and locale", () => {
    expect(formatFiat({
      fiatAmount: 12.5,
      currencyAcronym: "USD",
      locale: "en-US",
    })).toBe("$12.50");
  });

  it("falls back when Intl currency formatting fails", () => {
    expect(formatFiat({
      fiatAmount: 12.5,
      currencyAcronym: "INVALID",
      locale: "en-US",
    })).toBe("INVALID 12.50");
  });
});

describe("formatSatsAsFiat", () => {
  it("converts sats to fiat using the current rate, currency and locale", () => {
    expect(formatSatsAsFiat({
      amountSat: 80000,
      currentRate: 45000,
      currencyAcronym: "USD",
      locale: "en-US",
    })).toBe("$36.00");
  });

  it("reflects a different currency and locale", () => {
    expect(formatSatsAsFiat({
      amountSat: 80000,
      currentRate: 900000,
      currencyAcronym: "MXN",
      locale: "es-MX",
    })).toMatch(/720\.00/);
  });

  it("returns null when the current rate is not available", () => {
    expect(formatSatsAsFiat({
      amountSat: 80000,
      currentRate: null,
      currencyAcronym: "USD",
      locale: "en-US",
    })).toBeNull();
  });

  it("returns null when the amount is null", () => {
    expect(formatSatsAsFiat({
      amountSat: null,
      currentRate: 45000,
      currencyAcronym: "USD",
      locale: "en-US",
    })).toBeNull();
  });
});
