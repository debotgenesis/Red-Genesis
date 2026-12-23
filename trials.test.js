import { test } from "node:test";
import assert from "node:assert/strict";
import { genome, init } from "./physics.js";
import { runTrials, summarize, trialPlan } from "./trials.js";

test("matched trials use reproducible courses and report finite measurements", async () => {
  await init();
  assert.throws(() => trialPlan(-1));
  const results = runTrials(genome(42), 704);
  assert.equal(results.length, 9);
  assert.equal(new Set(results.map(({ seed }) => seed)).size, 9);
  for (const { candidate, baseline } of results) {
    assert.deepEqual(candidate, baseline);
    assert.ok(Number.isFinite(candidate.result.energy));
    assert.equal(candidate.frames.at(-1).time, 8);
  }
  const summary = summarize(results.map(({ candidate }) => candidate.result));
  assert.ok(Number.isFinite(summary.worstDistance));
});
