import test from "node:test";
import assert from "node:assert/strict";
import { advance } from "./lineage.js";
import { init } from "./physics.js";
import { evaluate } from "./evolve.js";

test("factory fills and selection keeps the champion through 100 generations", () => {
  let state;
  const seen = new Set();
  for (let i = 1; i <= 100; i++) {
    const next = advance(state, (g) => ({ score: g.stride, metrics: {} }));
    assert.equal(next.generation, i);
    assert.ok(next.best.score >= (state?.best.score ?? -Infinity));
    assert.equal(
      new Set(next.fleet.map((r) => r.slot)).size,
      next.fleet.length,
    );
    for (const r of next.fleet.filter((r) => r.generation === i)) {
      assert.equal(r.parents.length, i === 1 ? 0 : 2);
      for (const id of r.parents) assert.ok(seen.has(id));
      seen.add(r.id);
    }
    assert.equal(seen.size, next.count);
    state = next;
  }
  assert.equal(state.fleet.length, 64);
  assert.ok(state.count > 64);
});
test("Mars founders and children have reproducible physics scores", async () => {
  await init();
  const first = advance(null, evaluate);
  assert.equal(first.fleet.length, 4);
  const second = advance(first, evaluate);
  assert.equal(second.fleet.length, 5);
  const child = second.fleet[4];
  assert.equal(evaluate(child.g, "Mars", 42).score, child.score);
});
