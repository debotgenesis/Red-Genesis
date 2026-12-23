import { put, get, list } from "@vercel/blob";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
const prefix = "genomes/";
const cache = new Map();
async function read(path) {
  if (cache.has(path)) return cache.get(path);
  const item = await get(path, { access: "private", useCache: false });
  if (!item) return null;
  const row = await new Response(item.stream).json();
  if (cache.size >= 250) cache.delete(cache.keys().next().value);
  cache.set(path, row);
  return row;
}
const cloud = {
  find: (signature) => read(prefix + signature + ".json"),
  async all() {
    let cursor,
      rows = [];
    do {
      const page = await list({ prefix, cursor, limit: 1000 });
      rows.push(...page.blobs);
      cursor = page.hasMore ? page.cursor : null;
    } while (cursor);
    const selected = rows
      .sort((a, b) => b.uploadedAt - a.uploadedAt)
      .slice(0, 250);
    const records = [];
    for (let i = 0; i < selected.length; i += 12)
      records.push(
        ...(await Promise.all(
          selected.slice(i, i + 12).map((b) => read(b.pathname)),
        )),
      );
    return records.filter(Boolean);
  },
  async add(row) {
    await put(prefix + row.signature + ".json", JSON.stringify(row), {
      access: "private",
      addRandomSuffix: false,
      contentType: "application/json",
    });
  },
};
function local() {
  const directory = process.env.R3D_DATA || join(homedir(), ".r3d");
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(directory, "registry.sqlite"));
  db.exec(
    "CREATE TABLE IF NOT EXISTS genomes(signature TEXT PRIMARY KEY,address TEXT NOT NULL,hash TEXT NOT NULL,record TEXT NOT NULL)",
  );
  if (!db.prepare("PRAGMA table_info(genomes)").all().some((column) => column.name === "price"))
    db.exec("ALTER TABLE genomes ADD COLUMN price TEXT");
  return {
    find: (s) =>
      db.prepare("SELECT address,hash,price FROM genomes WHERE signature=?").get(s),
    all: () =>
      db
        .prepare("SELECT * FROM genomes ORDER BY rowid DESC LIMIT 250")
        .all()
        .map((x) => ({ ...x, record: JSON.parse(x.record) })),
    add: ({ signature, address, hash, record, price }) =>
      db
        .prepare("INSERT OR IGNORE INTO genomes(signature,address,hash,record,price) VALUES(?,?,?,?,?)")
        .run(signature, address, hash, JSON.stringify(record), price ?? null),
  };
}
export default process.env.VERCEL || process.env.BLOB_READ_WRITE_TOKEN
  ? cloud
  : local();

// Immutable receipts live outside the public genome list.
const hosted = process.env.VERCEL || process.env.BLOB_READ_WRITE_TOKEN;
const receipts = new Map();
export async function lookup(key) {
  return hosted ? read("training/" + key + ".json") : receipts.get(key);
}
export async function saveOnce(key, value) {
  if (!hosted) {
    if (!receipts.has(key)) receipts.set(key, value);
    return receipts.get(key);
  }
  try {
    await put("training/" + key + ".json", JSON.stringify(value), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: false,
      contentType: "application/json",
    });
    return value;
  } catch (err) {
    const existing = await lookup(key);
    if (!existing) throw err;
    return existing;
  }
}
export async function recentBatches() {
  const keys = hosted
    ? (await list({ prefix: "training/batch-", limit: 16 })).blobs.map((b) =>
        b.pathname.slice(9, -5),
      )
    : [...receipts.keys()].filter((k) => k.startsWith("batch-")).slice(-16);
  return (
    await Promise.all(
      keys.map(async (k) => {
        const row = await lookup(k);
        if (!row) return null;
        return {
          payment: row.signature,
          slot: row.slot,
          burn: await lookup("burn-" + row.signature),
        };
      }),
    )
  )
    .filter(Boolean)
    .sort((a, b) => b.slot - a.slot);
}
