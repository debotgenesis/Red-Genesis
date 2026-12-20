import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { validate } from "./format.js";
const path = process.argv[2];
const r = validate(JSON.parse(readFileSync(join(path, "run.json"))));
for (const [name, hash] of [
  ["training.mp4", r.videoHash],
  ["policy.pt", r.policyHash],
]) {
  if (
    createHash("sha256")
      .update(readFileSync(join(path, name)))
      .digest("hex") !== hash
  )
    throw Error("Digest mismatch: " + name);
}
const folder = "public/arena/" + r.videoHash;
mkdirSync(folder, { recursive: true });
for (const name of ["training.mp4", "run.json"])
  copyFileSync(join(path, name), join(folder, name));
const index = "public/arena/index.json";
writeFileSync(
  index,
  JSON.stringify([
    ...new Set([r.videoHash, ...JSON.parse(readFileSync(index))]),
  ]) + "\n",
);
