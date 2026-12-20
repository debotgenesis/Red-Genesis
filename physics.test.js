import { test } from "node:test";
import assert from "node:assert/strict";
import { init, genome, breed, valid } from "./physics.js";
import { evaluate, evolve } from "./evolve.js";
test("seeded rollout, elite retention and bounded offspring", async () => {
  await init();
  const g = genome();
  for (const world of ["Mars", "Moon", "Earth"]) {
    const trial = evaluate(g, world, 42);
    assert.equal(trial.metrics.time, 6);
    assert.equal(trial.metrics.activations.length, 8);
    assert.ok(Number.isFinite(trial.score));
    assert.equal(evaluate(g, world, 42).score, trial.score);
    const best = evolve({ g, world, population: 4 });
    assert.ok(best.score >= trial.score);
    assert.ok(valid(breed(best.g, g, 37)));
  }
});
