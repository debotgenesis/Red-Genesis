export const treasury = "EkN8FrGwiV7VixZ4D9BKuQhyHzPFZ4n6vGeKmSVQgtaD";
export const mint = "CNizo6kSPGojsZhMbP5rVkPCRvwRW3ZEzFhzWtUuR3D";
export const fee = 10000000;
export const allocation = {
  buyback: 5000000,
  compute: 2500000,
  research: 1500000,
  treasury: 1000000,
};
export const tag = (hash) => "R3D:TRAIN:1:" + hash;
export const burnTag = (purchase) => "R3D:BURN:1:" + purchase;
const memo = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";
const system = "11111111111111111111111111111111";
const token = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export function matches(tx, payer, note, check) {
  const msg = tx?.transaction?.message;
  if (
    !msg ||
    tx.meta?.err !== null ||
    msg.accountKeys[0]?.pubkey !== payer ||
    !msg.accountKeys[0].signer
  )
    return false;
  const ops = msg.instructions.filter(
    (i) => i.programId !== "ComputeBudget111111111111111111111111111111",
  );
  return (
    ops.length === 2 &&
    ops.some((i) => i.programId === memo && i.parsed === note) &&
    ops.some(check)
  );
}
export function paid(tx, payer, hash) {
  return (
    payer !== treasury &&
    matches(tx, payer, tag(hash), (i) => {
      const p = i.parsed;
      return (
        i.programId === system &&
        p.type === "transfer" &&
        p.info.source === payer &&
        p.info.destination === treasury &&
        p.info.lamports === fee
      );
    })
  );
}
export function purchaseOutput(tx) {
  if (
    tx?.meta?.err !== null ||
    tx.transaction.message.accountKeys[0].pubkey !== treasury
  )
    return null;
  const {
    preTokenBalances: before,
    postTokenBalances: after,
    preBalances,
    postBalances,
    fee: gas,
  } = tx.meta;
  if (preBalances[0] - postBalances[0] - gas < allocation.buyback) return null;
  // Restrict attribution to the mainnet R3D/WSOL pool. Ignore unrelated token deposits.
  const keys = tx.transaction.message.accountKeys;
  const delta = (address) => {
    const index = keys.findIndex((k) => k.pubkey === address);
    const amount = (rows) =>
      BigInt(
        rows.find((b) => b.accountIndex === index)?.uiTokenAmount.amount || 0,
      );
    return amount(after) - amount(before);
  };
  const instructions = [
    ...tx.transaction.message.instructions,
    ...(tx.meta.innerInstructions || []).flatMap((group) => group.instructions),
  ];
  if (
    !instructions.some(
      (i) =>
        i.programId === "CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C" &&
        i.accounts?.includes("GTSi7T37BfqShknNPUezbG5nz8inL41VQbxPdCbRbMUa"),
    )
  )
    return null;
  if (
    delta("GzkGjuiuHF5hLfyjKjXhdrBgWeTqU97NLTNa82NMCwHG") !==
    BigInt(allocation.buyback)
  )
    return null;
  const gains = after
    .filter((b) => b.owner === treasury && b.mint === mint)
    .map((b) => {
      const prior = before.find((a) => a.accountIndex === b.accountIndex);
      return {
        account: tx.transaction.message.accountKeys[b.accountIndex].pubkey,
        amount: String(
          BigInt(b.uiTokenAmount.amount) -
            BigInt(prior?.uiTokenAmount.amount || 0),
        ),
      };
    })
    .filter((b) => BigInt(b.amount) > 0n);
  return gains.length === 1 &&
    delta("A11A3aUQARNbXAZ5hbDku9Btyo5Q6e15Uiu3HDHkG8Sb") ===
      -BigInt(gains[0].amount)
    ? gains[0]
    : null;
}
export function burned(tx, purchase, output) {
  return matches(tx, treasury, burnTag(purchase), (i) => {
    const p = i.parsed,
      a = p?.info;
    return (
      i.programId === token &&
      p.type === "burnChecked" &&
      a.account === output.account &&
      a.mint === mint &&
      a.authority === treasury &&
      a.tokenAmount.amount === output.amount &&
      a.tokenAmount.decimals === 6
    );
  });
}
