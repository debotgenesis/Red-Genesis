import { stakeAccounts } from "./stake-addresses.js";
import { genomeMemo } from "./economy-terms.js";
import { Router, json } from "express";
import store from "./storage.js";
import bs58 from "bs58";
import { MEMO_PROGRAM_ADDRESS } from "@solana-program/memo";
import { valid, genome } from "./physics.js";
import { fingerprint } from "./chain.js";
const router = Router();
router.use(json({ limit: "32kb" }));
router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
const shape = (obj, keys) =>
  obj &&
  Object.keys(obj).length === keys.length &&
  keys.every((k) => Object.hasOwn(obj, k));
function check(ok, msg = "Invalid registration details.") {
  if (!ok) throw Object.assign(Error(msg), { validation: true });
}
function encoded(s, length) {
  try {
    return (
      typeof s === "string" &&
      s.length <= 90 &&
      bs58.decode(s).length === length
    );
  } catch {
    return false;
  }
}
function validate(r) {
  check(
    shape(r, [
      "name",
      "g",
      "world",
      "seed",
      "generation",
      "parents",
      "metrics",
    ]),
  );
  check(
    typeof r.name === "string" &&
      /^[\w .-]{1,48}$/.test(r.name) &&
      r.name.trim(),
    "Use a short robot name with letters, numbers, spaces, dashes, underscores or periods.",
  );
  check(
    shape(r.g, Object.keys(genome())) && valid(r.g),
    "Invalid robot genome.",
  );
  check(
    ["Mars", "Earth", "Moon"].includes(r.world) &&
      Number.isSafeInteger(r.seed) &&
      Number.isSafeInteger(r.generation) &&
      r.generation >= 0,
  );
  check(
    Array.isArray(r.parents) &&
      r.parents.length <= 2 &&
      r.parents.every((h) => typeof h === "string" && /^[0-9a-f]{64}$/.test(h)),
    "Invalid parent references.",
  );
  check(
    shape(r.metrics, ["distance", "energy", "stability", "score", "speed"]) &&
      Object.values(r.metrics).every(Number.isFinite),
    "Run an evaluation before registering.",
  );
}
async function rpc(method, ...params) {
  const r = await fetch(
    process.env.SOLANA_RPC || "https://api.mainnet-beta.solana.com",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(7500),
    },
  );
  const data = await r.json();
  if (!r.ok || data.error || !("result" in data))
    throw Error("RPC unavailable");
  return data.result;
}
let verified = 0;
async function mainnet() {
  if (Date.now() - verified > 30000) {
    check(
      (await rpc("getGenesisHash")) ===
        "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d",
      "RPC is not Solana mainnet.",
    );
    verified = Date.now();
  }
}
function handle(fn) {
  return async (req, res) => {
    try {
      await fn(req, res);
    } catch (e) {
      res.status(e.validation ? 400 : 503).json({
        error: e.validation
          ? e.message
          : "Mainnet or registry unavailable. Try again shortly.",
      });
    }
  };
}
router.get(
  "/registry",
  handle(async (req, res) => res.json(await store.all())),
);
router.post(
  "/prepare",
  handle(async ({ body }, res) => {
    check(body);
    if (body.training === true) {
      if (body.record) {
        validate(body.record);
        check((await fingerprint(body.record)) === body.hash);
      }
      check(
        process.env.BLOB_READ_WRITE_TOKEN || !process.env.VERCEL,
        "Receipt storage unavailable.",
      );
      await lookup("health");
    } else if (body.trialReceipt !== undefined) {
      check(typeof body.trialReceipt === "string" &&
        /^[0-9a-f]{64}$/.test(body.trialReceipt), "Invalid trial receipt fingerprint.");
    } else if (body.staking === true) {
      await stakingProgram();
    } else if (body.bounty === true) {
      check(encoded(body.recipient, 32), "Invalid bounty recipient.");
    } else if (body.recipient !== undefined)
      check(
        encoded(body.recipient, 32) &&
          (await store.all()).some((x) => x.address === body.recipient),
        "Author is not registered.",
      );
    else {
      validate(body.record);
      check((await fingerprint(body.record)) === body.hash);
    }
    await mainnet();
    res.json(
      (await rpc("getLatestBlockhash", { commitment: "confirmed" })).value,
    );
  }),
);
router.post(
  "/registry",
  handle(async ({ body }, res) => {
    check(body);
    const { record, signature, address, price } = body;
    validate(record);
    check(encoded(signature, 64) && encoded(address, 32));
    const hash = await fingerprint(record);
    let memo;
    try { memo = genomeMemo(hash, price); }
    catch { check(false, "Invalid genome asking price."); }
    const row = await store.find(signature);
    if (row) {
      check(row.hash === hash && row.address === address && (row.price ?? undefined) === price);
      return res.json({ signature });
    }
    await mainnet();
    const tx = await rpc("getTransaction", signature, {
      encoding: "json",
      commitment: "finalized",
      maxSupportedTransactionVersion: 1,
    });
    if (!tx) return res.status(202).json({ pending: true });
    check(tx.meta?.err === null, "Registration transaction failed.");
    const m = tx.transaction.message;
    check(
      tx.transaction.signatures[0] === signature &&
        m.accountKeys[0] === address &&
        m.header.numRequiredSignatures === 1,
      "Publisher does not match signer.",
    );
    check(
      m.instructions.some(
        (ix) =>
          m.accountKeys[ix.programIdIndex] === MEMO_PROGRAM_ADDRESS &&
          ix.data === bs58.encode(Buffer.from(memo)),
      ),
      "No matching genome memo.",
    );
    await store.add({ signature, address, hash, record, price });
    res.json({ signature });
  }),
);
export default router;

import { paid, purchaseOutput, burned, treasury, allocation } from "./train.js";
import { lookup, saveOnce } from "./storage.js";
import { init } from "./physics.js";
import { evolve } from "./evolve.js";
async function finalized(sig) {
  check(encoded(sig, 64), "Invalid transaction signature.");
  await mainnet();
  const tx = await rpc("getTransaction", sig, {
    commitment: "finalized",
    encoding: "jsonParsed",
    maxSupportedTransactionVersion: 0,
  });
  if (tx) check(tx.transaction.signatures[0] === sig, "Unexpected signature.");
  return tx;
}
router.post(
  "/training",
  handle(async ({ body }, res) => {
    const { signature, record, address } = body;
    validate(record);
    check(encoded(address, 32) && encoded(signature, 64));
    const hash = await fingerprint(record);
    const saved = await lookup("batch-" + signature);
    if (saved) {
      check(saved.hash === hash && saved.address === address);
      return res.json(saved);
    }
    const tx = await finalized(signature);
    if (!tx) return res.status(202).json({ pending: true });
    check(
      paid(tx, address, hash),
      "Payment does not match this robot or payer.",
    );
    await init();
    const results = [];
    for (const world of ["Mars", "Earth", "Moon"]) {
      let g = record.g;
      const scores = [];
      for (let j = 0; j < 3; j++) {
        const result = evolve({
          world,
          g,
          seed: record.seed,
          generation: record.generation + j,
          population: 8,
          mutation: 0.1,
        });
        scores.push(result.score);
        g = result.g;
      }
      results.push({ world, g, scores });
    }
    res.json(
      await saveOnce("batch-" + signature, {
        signature,
        address,
        hash,
        results,
        allocation,
        slot: tx.slot,
      }),
    );
  }),
);
router.post(
  "/burn",
  handle(async ({ body }, res) => {
    const { payment, purchase, signature } = body;
    check(encoded(payment, 64) && encoded(purchase, 64));
    const receipt = await lookup("batch-" + payment);
    check(receipt, "Complete the paid batch first.");
    const done = await lookup("burn-" + payment);
    if (done) return res.json(done);
    const buy = await finalized(purchase);
    const output = purchaseOutput(buy);
    check(
      output && buy.slot >= receipt.slot,
      "Expected a finalized reserve wallet purchase after payment.",
    );
    const used = await lookup("buy-" + purchase);
    check(!used || used.payment === payment, "Purchase already assigned.");
    if (!signature) return res.json(output);
    const tx = await finalized(signature);
    if (!tx) return res.status(202).json({ pending: true });
    check(
      tx.slot >= buy.slot && burned(tx, purchase, output),
      "Burn does not match the received R3D.",
    );
    check((await saveOnce("buy-" + purchase, { payment })).payment === payment);
    res.json(
      await saveOnce("burn-" + payment, {
        payment,
        purchase,
        signature,
        ...output,
      }),
    );
  }),
);
import { recentBatches } from "./storage.js";
router.get(
  "/training",
  handle(async (req, res) => res.json(await recentBatches())),
);

async function stakingProgram() {
  const program = process.env.R3D_STAKING_PROGRAM;
  check(encoded(program, 32), "R3D staking deployment is pending.");
  await mainnet();
  const account = (await rpc("getAccountInfo", program, { commitment: "finalized" })).value;
  check(account?.executable, "Staking program is unavailable.");
  return program;
}

router.get("/staking", handle(async (req, res) => {
  if (!process.env.R3D_STAKING_PROGRAM) return res.json({ program: null });
  const program = await stakingProgram();
  const wallet = req.query.wallet;
  if (wallet === undefined) return res.json({ program });
  check(encoded(wallet, 32), "Invalid wallet.");
  const { position } = await stakeAccounts(program, wallet);
  const account = (await rpc("getAccountInfo", position, {
    commitment: "confirmed", encoding: "base64",
  })).value;
  let units = 0n, unlock = 0;
  if (account?.owner === program) {
    const data = Buffer.from(account.data[0], "base64");
    check(data.length === 16, "Invalid stake position.");
    units = data.readBigUInt64LE();
    unlock = Number(data.readBigInt64LE(8));
  }
  res.json({ program, units: units.toString(), unlock });
}));
