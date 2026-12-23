import { getWallets } from "@wallet-standard/app";
import {
  AccountRole,
  appendTransactionMessageInstruction,
  compileTransaction,
  createTransactionMessage,
  createNoopSigner,
  getTransactionEncoder,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
  address,
} from "@solana/kit";
import { getTransferSolInstruction } from "@solana-program/system";
import { getAddMemoInstruction } from "@solana-program/memo";
import { genomeMemo, rewardLamports } from "./economy-terms.js";
import bs58 from "bs58";

const chain = "solana:mainnet",
  key = "solana:signAndSendTransaction";
let selected,
  off,
  busy = false;
const wallets = getWallets();
function clear() {
  off?.();
  off = null;
  selected = null;
  window.dispatchEvent(new Event("r3d-disconnect"));
}
export async function disconnect() {
  const w = selected?.wallet;
  clear();
  await w?.features["standard:disconnect"]?.disconnect();
}
export async function connect() {
  if (selected) return selected.account.address;
  const options = wallets
    .get()
    .filter(
      (w) =>
        w.chains.includes(chain) &&
        w.features["standard:connect"] &&
        w.features[key],
    );
  const wallet = options.find((w) => /phantom/i.test(w.name)) || options[0];
  if (!wallet)
    throw Error(
      "Open in Phantom or install a Solana Wallet Standard browser extension.",
    );
  const { accounts } = await wallet.features["standard:connect"].connect();
  const account = accounts.find(
    (a) => a.chains.includes(chain) && a.features.includes(key),
  );
  if (!account)
    throw Error(
      "Choose a Solana mainnet account with transaction signing enabled.",
    );
  selected = { wallet, account };
  off = wallet.features["standard:events"]?.on("change", (e) => {
    if (
      (e.accounts && e.accounts[0]?.address !== account.address) ||
      (e.chains && !e.chains.includes(chain))
    )
      clear();
  });
  return account.address;
}

function canonical(x) {
  if (Array.isArray(x)) return x.map(canonical);
  if (x && typeof x === "object")
    return Object.fromEntries(
      Object.keys(x)
        .sort()
        .map((k) => [k, canonical(x[k])]),
    );
  return x;
}
export async function fingerprint(record) {
  const bytes = new TextEncoder().encode(JSON.stringify(canonical(record)));
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
}
export async function api(path, body) {
  const r = await fetch("/api/" + path, {
    cache: "no-store",
    signal: AbortSignal.timeout(18000),
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const result = await r.json();
  if (!r.ok) throw Error(result.error || "Registry unavailable");
  return result;
}
export const list = () => api("registry");
async function execute(makeInstruction, data) {
  if (!selected) throw Error("Connect a Solana wallet first.");
  if (busy) throw Error("A wallet approval is already in progress.");
  const active = selected,
    { wallet, account } = active;
  busy = true;
  try {
    const { blockhash, lastValidBlockHeight } = await api("prepare", data);
    const payer = address(account.address);
    const msg = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayer(payer, m),
      (m) =>
        setTransactionMessageLifetimeUsingBlockhash(
          { blockhash, lastValidBlockHeight: BigInt(lastValidBlockHeight) },
          m,
        ),
      (m) =>
        [makeInstruction(payer)]
          .flat()
          .reduce((msg, ix) => appendTransactionMessageInstruction(ix, msg), m),
    );
    const transaction = Uint8Array.from(
      getTransactionEncoder().encode(compileTransaction(msg)),
    );
    if (
      active !== selected ||
      !wallet.accounts.some((a) => a.address === payer)
    )
      throw Error("Wallet changed. Reconnect and try again.");
    const [result] = await wallet.features[key].signAndSendTransaction({
      account,
      chain,
      transaction,
      options: { preflightCommitment: "confirmed" },
    });
    if (result?.signature?.length !== 64)
      throw Error(
        "Wallet did not return a transaction signature. Check wallet activity before retrying.",
      );
    return bs58.encode(result.signature);
  } finally {
    busy = false;
  }
}
export async function support(recipient, solAmount) {
  const value = Number(solAmount);
  if (
    !Number.isFinite(value) ||
    value <= 0 ||
    value > 0.1 ||
    !/^0(?:\.\d{1,9})?$/.test(String(solAmount)) ||
    selected?.account.address === recipient
  )
    throw Error("Choose another author and a tip up to 0.1 SOL.");
  const amount = BigInt(Math.round(value * 1e9));
  return execute(
    (payer) =>
      getTransferSolInstruction({
        source: createNoopSigner(payer),
        destination: address(recipient),
        amount,
      }),
    { recipient },
  );
}
export async function register(record, onSubmitted, price) {
  const snapshot = JSON.parse(JSON.stringify(record)),
    hash = await fingerprint(snapshot);
  const sender = selected?.account.address;
  const sig = await execute(
    () => getAddMemoInstruction({ memo: genomeMemo(hash, price) }),
    { record: snapshot, hash },
  );
  const pending = { record: snapshot, signature: sig, address: sender, price };
  try {
    localStorage.setItem("r3d-pending:" + sig, JSON.stringify(pending));
  } catch {}
  if (typeof onSubmitted === "function") onSubmitted(sig);
  return resume(sig, pending);
}
export async function resume(sig, data) {
  const pending =
    data || JSON.parse(localStorage.getItem("r3d-pending:" + sig) || "null");
  if (!pending) throw Error("No pending registration in this browser.");
  try {
    for (let i = 0; i < 16; i++) {
      await new Promise((resolve) => setTimeout(resolve, 3000));
      const result = await api("registry", pending);
      if (!result.pending) {
        try {
          localStorage.removeItem("r3d-pending:" + sig);
        } catch {}
        return sig;
      }
    }
    throw Error(
      "Awaiting finalization. Retry verification without signing again.",
    );
  } catch (e) {
    e.signature = sig;
    throw e;
  }
}

import { fee, treasury, mint, tag, burnTag } from "./train.js";
import { stakeAccounts, stakeMint } from "./stake-addresses.js";
import { getBurnCheckedInstruction, getCreateAssociatedTokenIdempotentInstruction, TOKEN_PROGRAM_ADDRESS } from "@solana-program/token";
export function payBatch(payer, hash, record) {
  if (!selected || selected.account.address !== payer || payer === treasury)
    throw Error("Connect a buyer wallet.");
  return execute(
    (source) => [
      getTransferSolInstruction({
        source: createNoopSigner(source),
        destination: address(treasury),
        amount: BigInt(fee),
      }),
      getAddMemoInstruction({ memo: tag(hash) }),
    ],
    { training: true, record, hash },
  );
}
export function burnPurchase(purchase, output) {
  if (selected?.account.address !== treasury)
    throw Error("Connect the reserve wallet.");
  return execute(
    (source) => [
      getBurnCheckedInstruction({
        account: address(output.account),
        mint: address(mint),
        authority: createNoopSigner(source),
        amount: BigInt(output.amount),
        decimals: 6,
      }),
      getAddMemoInstruction({ memo: burnTag(purchase) }),
    ],
    { training: true },
  );
}

export function payMissionReward(recipient, lamports, runId) {
  const destination = address(recipient);
  if (destination === selected?.account.address)
    throw Error("Choose a recipient other than the paying wallet.");
  if (lamports < 1n || lamports > 100_000_000n ||
      !/^[0-9a-f-]{36}$/.test(runId))
    throw Error("Invalid mission reward.");
  return execute(
    (payer) => [
      getTransferSolInstruction({
        source: createNoopSigner(payer),
        destination,
        amount: lamports,
      }),
      getAddMemoInstruction({ memo: "r3d:mission-reward:" + runId }),
    ],
    { bounty: true, recipient: destination },
  );
}

export function payGenome(recipient, price, hash) {
  if (recipient === selected?.account.address) throw Error("Choose another author.");
  const amount = rewardLamports(price);
  return execute(
    (payer) => [
      getTransferSolInstruction({
        source: createNoopSigner(payer),
        destination: address(recipient),
        amount,
      }),
      getAddMemoInstruction({ memo: "R3D:GENOME:" + hash }),
    ],
    { recipient },
  );
}

export async function stakeAction(programAddress, operation, units = 0n) {
  if (!selected) throw Error("Connect a Solana wallet first.");
  const active = selected;
  const { owner, program, position, vault, tokens } = await stakeAccounts(
    programAddress, active.account.address,
  );
  if (active !== selected) throw Error("Wallet changed. Reconnect.");
  const systemProgram = address("11111111111111111111111111111111");
  const data = new Uint8Array(9);
  data[0] = operation;
  new DataView(data.buffer).setBigUint64(1, units, true);
  return execute((payer) => {
    const ata = (account, holder) => getCreateAssociatedTokenIdempotentInstruction({
      payer: createNoopSigner(payer), ata: account, owner: holder,
      mint: stakeMint, systemProgram, tokenProgram: TOKEN_PROGRAM_ADDRESS,
    });
    const accounts = [
      { address: owner, role: AccountRole.WRITABLE_SIGNER },
      { address: position, role: AccountRole.WRITABLE },
      { address: vault, role: AccountRole.WRITABLE },
      { address: tokens, role: AccountRole.WRITABLE },
      { address: TOKEN_PROGRAM_ADDRESS, role: AccountRole.READONLY },
      { address: systemProgram, role: AccountRole.READONLY },
    ];
    return [
      ...(operation === 0 ? [ata(vault, position)] : []),
      ...(operation === 2 ? [ata(tokens, owner)] : []),
      { programAddress: program, accounts, data },
    ];
  }, { staking: true });
}

export function anchorTrial(hash) {
  return execute(
    () => getAddMemoInstruction({ memo: "R3D:TRIAL:1:" + hash }),
    { trialReceipt: hash },
  );
}
