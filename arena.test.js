import test from "node:test";
import assert from "node:assert/strict";
import { validate } from "./arena/format.js";
test("reject incomplete, wrong-size and non-overhead runs", () => {
  const h = "f".repeat(64);
  const run = {
    schema: 1,
    task: "Isaac-Velocity-Flat-Anymal-C-v0",
    gpu: "NVIDIA RTX 6000 Ada Generation",
    count: 256,
    iterations: 1,
    dt: 0.02,
    seed: 42,
    camera: "fixed-overhead",
    runtime: 3,
    videoHash: h,
    policyHash: h,
    trainerHash: h,
    samples: Array(24).fill([0, 0]),
  };
  assert.equal(validate(run), run);
  for (const bad of [
    { count: 255 },
    { camera: "orbit" },
    { videoHash: "bad" },
    { samples: [] },
    { samples: Array(24).fill([NaN, 0]) },
    { samples: Array(24).fill([1, 257]) },
  ])
    assert.throws(() => validate({ ...run, ...bad }));
});
