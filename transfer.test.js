import test from "node:test";
import assert from "node:assert/strict";
import { experiment, challenge } from "./transfer.js";
import { genome } from "./physics.js";
test("sharing preserves the receiving chassis and copies controller weights", () => {
  const base = { g: genome(40) },
    donor = { g: genome(41) };
  const g = challenge(base, donor).g;
  for (const k of ["mass", "length", "width", "leg"])
    assert.equal(g[k], base.g[k]);
  assert.deepEqual(g.weights, donor.g.weights);
  assert.notEqual(g.weights, donor.g.weights);
});
test("ties and failed candidates cannot replace the independent gait", () => {
  let n = 0;
  const { events } = experiment(() => {
    const j = n++;
    const sharing = j >= 8 && (j - 8) % 6 >= 4;
    return {
      score: sharing ? 5 : 1,
      metrics: {
        distance: 1,
        energy: 1,
        stability: 99,
        fallen: sharing && j % 2 === 0,
      },
    };
  });
  assert.equal(events.length, 60);
  assert(
    events.every(
      (e) => !e.accepted && e.from < e.id && e.independent === e.original,
    ),
  );
});
