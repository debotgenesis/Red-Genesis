import { test } from "node:test";
import assert from "node:assert/strict";
import { outpost, sectors } from "./autonomy.js";
import { key, hazards } from "./planner.js";
import { fleet, steps, coord } from "./fleet.js";
import { genome, init } from "./physics.js";
const start = () => [2, 6, 10, 14].map((y) => [0, y]);
test("standing at the wrong coordinates cannot claim supplies", () => {
  const s = outpost(301),
    p = start();
  s.route(p, 0);
  s.update(
    p,
    1,
    p.map(() => true),
  );
  assert.equal(s.collected, 0);
  assert.equal(s.events.length, 0);
});
for (const [name, seed] of sectors)
  test(name + " completes the logistics chain in Mars physics", async () => {
    await init();
    const s = outpost(seed);
    let points = start(),
      paths = s.route(points, 0);
    const sim = fleet(
      points.map((_, i) => ({ g: genome(42 + i * 17), world: "Mars", seed })),
      s.walls,
    );
    try {
      for (let t = 1; t <= 65 && s.phase < 3; t++) {
        let f;
        for (let n = 1; n <= steps; n++) f = sim.step(paths, t - 1, n);
        paths.forEach((r) => {
          if (r.length > 1) r.shift();
        });
        points = paths.map((r) => r[0]);
        assert.equal(new Set(points.map(key)).size, 4);
        points.forEach((p, i) => {
          const g = coord(p),
            v = f[i].body.position;
          assert.ok(
            !f[i].fallen && Math.hypot(v.x - g.x, v.z - g.z) < 0.45,
            "tracking " + t + " unit " + i,
          );
          assert.ok(
            !s.walls.has(key(p)) && !hazards(t).some((h) => key(h) === key(p)),
          );
        });
        paths =
          s.update(
            points,
            t,
            paths.map((r) => r.length === 1),
          ) || paths;
      }
      assert.equal(s.phase, 3);
      assert.ok(s.powered.every(Boolean) && s.built.every(Boolean));
      assert.deepEqual(s.cargo, [null, null, null, null]);
      assert.equal(s.events.length, 14);
    } finally {
      sim.free();
    }
  });
