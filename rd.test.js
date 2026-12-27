import test from "node:test";
import assert from "node:assert/strict";
import { init, genome } from "./physics.js";
import { evaluate } from "./evolve.js";
import { prototypeOf, researchStep } from "./rd.js";

test("each prototype isolates a single design subsystem", () => {
  const base = { id: 1, g: genome(40), hip: 0.4 };
  for (const [i, keys] of [
    ["length", "width", "mass"],
    ["leg"],
    [],
    ["frequency", "stride", "lift", "weights"],
  ].entries()) {
    const r = prototypeOf(base, i + 5);
    assert.deepEqual(
      Object.keys(r.g)
        .filter((k) => r.g[k] !== base.g[k])
        .sort(),
      keys.sort(),
    );
    assert.equal(r.hip !== base.hip, i === 2);
  }
});
test("one fall blocks production even with a higher score, and fleet caps at 64", () => {
  const sim = (score, fall) => (g, world, seed) => ({
    score,
    metrics: {
      distance: 1,
      energy: 100,
      stability: 99,
      fallen: fall && seed === 73,
    },
  });
  let s = researchStep(null, sim(1, false));
  s = researchStep(s, sim(100, true));
  assert.equal(s.best.score, 1);
  assert.equal(s.fleet[4].id, s.best.id);
  while (s.fleet.length < 64 && s.generation < 50)
    s = researchStep(s, sim(0, false));
  assert.equal(s.fleet.length, 64);
  s = researchStep(s, sim(5, false));
  assert.equal(s.fleet.length, 64);
  assert.equal(s.fleet.filter((r) => r.id === s.best.id).length, 1);
  assert.deepEqual(
    s.fleet.slice(0, 4).map((r) => r.id),
    [1, 2, 3, 4],
  );
});
test("real Mars trials promote a reproducible chassis and test hip placement", async () => {
  await init();
  const s = researchStep(researchStep(null, evaluate), evaluate);
  assert.equal(s.best.id, 5);
  assert.equal(s.fleet[4].id, 5);
  for (const t of s.best.trials)
    assert.equal(t.score, evaluate(s.best.g, "Mars", t.seed, s.best.hip).score);
  assert.notEqual(
    evaluate(s.best.g, "Mars", 42, 0.34).score,
    s.best.trials[0].score,
  );
});
