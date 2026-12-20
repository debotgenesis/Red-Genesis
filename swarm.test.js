import test from "node:test";
import assert from "node:assert/strict";
import { createSwarm } from "./swarm.js";
import { init, genome } from "./physics.js";
import { field, key, hazards } from "./planner.js";
import { fleet, steps, coord } from "./fleet.js";
const starts = () => [2, 6, 10, 14].map((y) => [0, y]);
const reads = () =>
  starts().map(() => ({ energy: 0, stability: 100, fallen: false }));
test("radio isolation, map recovery, leader succession and battery", () => {
  const s = createSwarm(),
    points = starts(),
    walls = field(42),
    frames = reads();
  s.sense(points, walls, frames, 0);
  assert.equal(s.leader, 0);
  assert.equal(s.links.length, 3);
  const cells = s.shared.size;
  s.radios.fill(false);
  points[1] = [10, 5];
  s.sense(points, walls, frames, 1);
  assert.equal(s.leader, -1);
  assert.equal(s.shared.size, cells);
  s.radios[1] = s.radios[2] = true;
  s.sense(points, walls, frames, 2);
  assert.ok(s.shared.size > cells);
  assert.equal(s.leader, 1);
  frames[1].energy = 100000;
  s.sense(points, walls, frames, 3);
  assert.equal(s.leader, 2);
  assert.equal(s.stats[1].charge, 0);
});
test("formation commands change paths while preserving reservations", () => {
  const s = createSwarm(),
    points = starts(),
    walls = field(42);
  s.sense(points, walls, reads(), 0);
  const routes = ["spread", "compact"].map((mode) => {
    s.mode = mode;
    s.sense(points, walls, reads(), 0);
    return s.routes(points, 0, walls);
  });
  assert.notDeepEqual(...routes);
  for (const paths of routes)
    for (let t = 1; t < 60; t++) {
      const at = (r, i) => key(r[i] || r.at(-1));
      const now = paths.map((r) => at(r, t)),
        prev = paths.map((r) => at(r, t - 1));
      assert.equal(new Set(now).size, 4);
      now.forEach((p, i) => {
        assert.ok(!walls.has(p) && !hazards(t).map(key).includes(p));
        assert.ok(
          !prev.some((q, j) => i !== j && q === p && now[j] === prev[i]),
        );
      });
    }
});
test("adaptive squad completes Mars after loss of leader and new rock", async () => {
  await init();
  const s = createSwarm(),
    walls = field(42),
    points = starts(),
    sim = fleet(
      points.map((_, i) => ({
        g: genome(42 + i * 17),
        world: "Mars",
        seed: 42,
      })),
      walls,
    );
  let frames = reads(),
    paths,
    changes = new Set();
  try {
    for (let t = 0; t < 70; t++) {
      if (t === 2) {
        walls.add(key([5, 2]));
        sim.edit(walls);
      }
      if (t === 6) s.radios[s.leader] = false;
      const prev = s.formation,
        old = s.leader;
      s.sense(points, walls, frames, t);
      changes.add(s.formation);
      if (t % 6 === 0 || t === 2 || prev !== s.formation || old !== s.leader)
        paths = s.routes(points, t, walls) || paths;
      for (let n = 1; n <= steps; n++) frames = sim.step(paths, t, n);
      paths.forEach((r, i) => {
        if (r.length > 1) r.shift();
        points[i] = r[0];
        const goal = coord(points[i]),
          p = frames[i].body.position;
        assert.ok(
          !frames[i].fallen && Math.hypot(p.x - goal.x, p.z - goal.z) < 0.45,
        );
      });
      if (paths.every((r) => r.length === 1)) break;
    }
    assert.ok(changes.has("compact") && changes.has("spread"));
    assert.ok(paths.every((r) => r.length === 1));
  } finally {
    sim.free();
  }
});
