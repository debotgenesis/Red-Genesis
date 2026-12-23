import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { tmpdir } from "node:os";
import { mkdtempSync, rmSync } from "node:fs";
import { getWallets } from "@wallet-standard/app";
import {
  getTransactionDecoder,
  getCompiledTransactionMessageDecoder,
} from "@solana/kit";
import { MEMO_PROGRAM_ADDRESS } from "@solana-program/memo";
import { genome } from "./physics.js";
import bs58 from "bs58";
const dir = mkdtempSync(tmpdir() + "/r3d-check-");
process.env.R3D_DATA = dir;
const { default: router } = await import("./registry.js");
const { connect, fingerprint, register, list, support, payMissionReward, payGenome } =
  await import("./chain.js");
const record = {
  name: "R3D-01",
  g: genome(),
  world: "Mars",
  seed: 42,
  generation: 0,
  parents: [],
  metrics: { distance: 1, energy: 1, stability: 100, speed: 1, score: 1 },
};
const hash = await fingerprint(record);
test("registry and wallet wire tests", async (t) => {
  const server = express().use("/api", router).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const site = "http://127.0.0.1:" + server.address().port;
  const orig = global.fetch;
  t.after(() => {
    global.fetch = orig;
    server.close();
    rmSync(dir, { recursive: true, force: true });
  });
  let signature = bs58.encode(new Uint8Array(64).fill(4));
  let memo = "R3D:1:" + hash;
  const address = bs58.encode(new Uint8Array(32).fill(9));
  const blockhash = bs58.encode(new Uint8Array(32).fill(7));
  let msg;
  global.fetch = (path, opts) => {
    if (path.startsWith("/")) return orig(site + path, opts);
    const { method } = JSON.parse(opts.body);
    assert(
      ["getGenesisHash", "getLatestBlockhash", "getTransaction"].includes(
        method,
      ),
    );
    return Response.json({
      result: {
        getGenesisHash: "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d",
        getLatestBlockhash: { value: { blockhash, lastValidBlockHeight: 300 } },
        getTransaction: {
          transaction: {
            signatures: [signature],
            message: {
              accountKeys: [address, MEMO_PROGRAM_ADDRESS],
              header: { numRequiredSignatures: 1 },
              instructions: [
                {
                  programIdIndex: 1,
                  data: bs58.encode(Buffer.from(memo)),
                },
              ],
            },
          },
          meta: { err: null },
        },
      }[method],
    });
  };
  const key = "solana:signAndSendTransaction",
    chains = ["solana:mainnet"],
    account = { chains, address, features: [key] },
    accounts = [account];
  getWallets().register({
    name: "Phantom",
    accounts,
    chains,
    features: {
      "standard:connect": { connect: () => ({ accounts }) },
      [key]: {
        signAndSendTransaction: ({ transaction }) => {
          msg = getCompiledTransactionMessageDecoder().decode(
            getTransactionDecoder().decode(transaction).messageBytes,
          );
          return [{ signature: bs58.decode(signature) }];
        },
      },
    },
  });
  await connect();
  const result = await register(record);
  assert.equal(signature, result);
  assert.equal(msg.instructions.length, 1);
  assert.equal(
    msg.staticAccounts[msg.instructions[0].programAddressIndex],
    MEMO_PROGRAM_ADDRESS,
  );
  assert.equal(
    new TextDecoder().decode(msg.instructions[0].data),
    "R3D:1:" + hash,
  );
  assert.equal((await list())[0].hash, hash);
  signature = bs58.encode(new Uint8Array(64).fill(5));
  memo += ":PRICE:10000000";
  assert.equal(await register(record, undefined, "0.01"), signature);
  assert.equal(new TextDecoder().decode(msg.instructions[0].data), memo);
  assert.equal((await list())[0].price, "0.01");
  account.address = blockhash;
  await payGenome(address, "0.01", hash);
  assert.equal(new TextDecoder().decode(msg.instructions[1].data), "R3D:GENOME:" + hash);
  const runId = "00000000-0000-4000-8000-000000000001";
  await payMissionReward(address, 10000000n, runId);
  assert.equal(new TextDecoder().decode(msg.instructions[1].data), "r3d:mission-reward:" + runId);
  await assert.rejects(support(address, 1));
  await support(address, 0.01);
  assert.equal(msg.instructions.length, 1);
  assert.equal(
    new DataView(
      msg.instructions[0].data.buffer,
      msg.instructions[0].data.byteOffset,
    ).getBigUint64(4, true),
    10000000n,
  );
  const bad = await fetch("/api/registry", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      record: { ...record, seed: 444 },
      address,
      signature: bs58.encode(new Uint8Array(64).fill(2)),
    }),
  });
  assert.equal(bad.status, 400);
});
