import { test } from "node:test";
import assert from "node:assert/strict";
import {
  paid,
  fee,
  tag,
  allocation,
  treasury,
  burned,
  burnTag,
  mint,
  purchaseOutput,
} from "./train.js";
import express from "express";
import { genome } from "./physics.js";
import { fingerprint } from "./chain.js";
import bs58 from "bs58";
import { randomBytes } from "node:crypto";
const address = bs58.encode(randomBytes(32)),
  signature = bs58.encode(randomBytes(64));
function tx(hash) {
  return {
    slot: 42,
    meta: { err: null },
    transaction: {
      signatures: [signature],
      message: {
        accountKeys: [{ pubkey: address, signer: true }],
        instructions: [
          {
            programId: "11111111111111111111111111111111",
            parsed: {
              type: "transfer",
              info: { source: address, destination: treasury, lamports: fee },
            },
          },
          {
            programId: "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr",
            parsed: tag(hash),
          },
        ],
      },
    },
  };
}
test("batch requires exact recipient, signer, amount and one memo", () => {
  assert.equal(
    Object.values(allocation).reduce((a, b) => a + b),
    fee,
  );
  assert.ok(paid(tx("a"), address, "a"));
  for (const patch of [
    { destination: address },
    { source: treasury },
    { lamports: 1 },
  ]) {
    const t = tx("a");
    Object.assign(t.transaction.message.instructions[0].parsed.info, patch);
    assert.ok(!paid(t, address, "a"));
  }
  assert.ok(!paid(tx("a"), address, "b"));
  const t = tx("a");
  t.transaction.message.instructions.push(
    t.transaction.message.instructions[1],
  );
  assert.ok(!paid(t, address, "a"));
  assert.equal(purchaseOutput(tx("a")), null);
});
test("checked burn requires the correct token, units and purchase", () => {
  const t = tx("a"),
    m = t.transaction.message;
  m.accountKeys[0].pubkey = treasury;
  m.instructions[1].parsed = burnTag(signature);
  m.instructions[0] = {
    programId: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
    parsed: {
      type: "burnChecked",
      info: {
        mint,
        account: address,
        authority: treasury,
        tokenAmount: { amount: "100", decimals: 6 },
      },
    },
  };
  assert.ok(burned(t, signature, { amount: "100", account: address }));
  assert.ok(!burned(t, signature, { amount: "99", account: address }));
});
test("finalized payment runs real physics and retries return the same batch", async (t) => {
  const router = (await import("./registry.js")).default;
  const server = express().use("/api", router).listen(0, "127.0.0.1");
  const orig = global.fetch;
  t.after(() => {
    server.close();
    global.fetch = orig;
  });
  const record = {
    name: "R3D",
    world: "Mars",
    seed: 42,
    g: genome(),
    parents: [],
    generation: 0,
    metrics: { distance: 0, energy: 0, stability: 0, score: 0, speed: 0 },
  };
  const hash = await fingerprint(record);
  let calls = 0;
  global.fetch = async (url, opts) => {
    const { method } = JSON.parse(opts.body);
    calls++;
    return Response.json({
      result:
        method === "getGenesisHash"
          ? "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d"
          : tx(hash),
    });
  };
  const run = () =>
    orig("http://127.0.0.1:" + server.address().port + "/api/training", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ address, signature, record }),
    });
  const data = await (await run()).json();
  assert.equal(data.results?.length, 3, JSON.stringify(data.error));
  for (const r of data.results) assert.equal(r.scores.length, 3);
  assert.deepEqual(await (await run()).json(), data);
  record.seed++;
  assert.equal((await run()).status, 400);
  assert.equal(calls, 2);
});
