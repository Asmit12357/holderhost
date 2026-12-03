export function formatAmount(value: string) {
  if (!/^\d+(\.\d+)?$/.test(value)) return value;
  const [whole, fraction = ""] = value.split(".");
  const cents = BigInt(whole) * 100n + BigInt((fraction + "00").slice(0, 2)) +
    (Number(fraction[2] || "0") >= 5 ? 1n : 0n);
  const integer = (cents / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const remainder = (cents % 100n).toString().padStart(2, "0").replace(/0+$/, "");
  return integer + (remainder ? "." + remainder : "");
}
