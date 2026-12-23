export function rewardLamports(value) {
  if (!/^0\.\d{1,9}$/.test(value)) throw Error("Enter an amount between 0 and 0.1 SOL.");
  const units = BigInt(value.slice(2).padEnd(9, "0"));
  if (units <= 0n || units > 100_000_000n) throw Error("Enter an amount up to 0.1 SOL.");
  return units;
}

export function genomeMemo(hash, price) {
  return "R3D:1:" + hash + (price === undefined ? "" : ":PRICE:" + rewardLamports(price));
}
