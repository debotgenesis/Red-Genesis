import { init, genome } from "./physics.js";
import { team, field } from "./planner.js";
import { fleet, steps, coord } from "./fleet.js";
import { test } from "node:test";
import assert from "node:assert/strict";
test("four controllers track a replanned course in each gravity", async () => {
  await init();
  for (const world of ["Mars", "Moon", "Earth"]) {
    const walls = field(42);
    let paths = team(
      [2, 6, 10, 14].map((y) => [0, y]),
      0,
      walls,
    );
    const f = fleet(
      paths.map((_, i) => ({ g: genome(42 + i * 17), world, seed: 42 })),
      walls,
    );
    let frames,
      max = 0;

    for (let t = 0; t < 70 && paths.some((r) => r.length > 1); t++) {
      if (t === 2) {
        walls.add(2 * 31 + 5);
        f.edit(walls);
        paths = team(
          paths.map((r) => r[0]),
          t,
          walls,
        );
      }
      for (let n = 1; n <= steps; n++) frames = f.step(paths, t, n);
      paths.forEach((r, i) => {
        if (r.length > 1) r.shift();
        const { x, z } = coord(r[0]),
          p = frames[i].body.position;
        max = Math.max(max, Math.hypot(x - p.x, z - p.z));
      });
    }
    assert.ok(max < 0.45, world);
    assert.ok(frames.every((r) => !r.fallen));
    assert.ok(paths.every((r) => r.length === 1));
    f.free();
  }
});
