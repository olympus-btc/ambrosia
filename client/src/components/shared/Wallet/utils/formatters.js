export const formatSats = (amountSat) => (amountSat == null ? "—" : new Intl.NumberFormat().format(amountSat));

export function formatFiat({
  fiatAmount,
  currencyAcronym,
  locale,
}) {
  try {
    return new Intl.NumberFormat(locale || "en-US", {
      style: "currency",
      currency: currencyAcronym || "USD",
    }).format(fiatAmount);
  } catch {
    return `${currencyAcronym || "USD"} ${fiatAmount.toFixed(2)}`;
  }
}

const SATOSHIS_PER_BTC = 100_000_000;

export function formatSatsAsFiat({
  amountSat,
  currentRate,
  currencyAcronym,
  locale,
}) {
  if (amountSat == null || currentRate == null) return null;

  return formatFiat({
    fiatAmount: (amountSat / SATOSHIS_PER_BTC) * currentRate,
    currencyAcronym,
    locale,
  });
}
