import { test } from "node:test";
import assert from "node:assert/strict";
import { create, init, genome } from "./physics.js";
test("lab terrain, contacts and lateral impulse", async () => {
  await init();
  function trial(course, impulse = 0) {
    const sim = create(genome(), "Mars", 42, null, { course, impulse });
    try {
      return Array.from({ length: 360 }, () => sim.step());
    } finally {
      sim.free();
    }
  }
  const control = trial("terrain");
  for (const course of ["indoor", "stairs", "barriers", "rough", "ascent"]) {
    const frames = trial(course);
    assert.notEqual(frames.at(-1).distance, control.at(-1).distance);
    assert.ok(frames.some((f) => f.diagnostics.contacts.includes(true)));
    assert.ok(
      frames.every(
        (f) =>
          Number.isFinite(f.diagnostics.com.x) &&
          Number.isFinite(f.diagnostics.tilt),
      ),
    );
  }
  const pushed = trial("terrain", 4);
  assert.deepEqual(control[118], pushed[118]);
  assert.notEqual(control[130].body.position.z, pushed[130].body.position.z);
});
