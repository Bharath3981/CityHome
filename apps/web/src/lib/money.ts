export const formatMoney = (minor: number, currency = "USD"): string =>
  new Intl.NumberFormat("en-US", { style: "currency", currency }).format(minor / 100);

export const percentOff = (priceMinor: number, compareAtMinor: number | null): number | null =>
  compareAtMinor && compareAtMinor > priceMinor ? Math.round((1 - priceMinor / compareAtMinor) * 100) : null;

// An EXAMPLE line only: equal parts without interest. Real financing terms come from the payment provider.
export const monthlyExample = (priceMinor: number, months = 12): number => Math.ceil(priceMinor / months);
