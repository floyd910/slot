const balanceFormatter = new Intl.NumberFormat("en-US", {
  useGrouping: false,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  roundingMode: "trunc",
});

export function formatBalance(value) {
  return balanceFormatter.format(Number(value ?? 0));
}
