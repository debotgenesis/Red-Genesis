import { test } from "node:test";
import assert from "node:assert/strict";
import { stages, signal, passed, loadRuns } from "./expedition.js";
import { createSwarm } from "./swarm.js";
import { field, team } from "./planner.js";
import { init, genome } from "./physics.js";
import { fleet, steps, coord } from "./fleet.js";
test("campaign progress requires consecutive qualifying results", () => {
  const runs = stages.map((s) => ({
    seed: s.seed,
    ticks: s.limit,
    cells: s.coverage,
    arrivals: 4,
    online: 4,
  }));
  const load = () => loadRuns({ getItem: () => JSON.stringify(runs) });
  assert.equal(load().length, 10);
  for (const change of [
    { ticks: 100 },
    { cells: 2 },
    { arrivals: 3 },
    { online: 0 },
    { seed: 0 },
  ]) {
    const old = runs[3];
    runs[3] = { ...old, ...change };
    assert.equal(load().length, 3);
    runs[3] = old;
  }
});
test("Mars expedition routes with four assisted physics controllers", async () => {
  await init();
  const failed = [];
  for (const s of stages) {
    const walls = field(s.seed),
      sw = createSwarm();
    sw.mode = s.mode;
    const points = [2, 6, 10, 14].map((y) => [0, y]);
    let paths = team(points, 0, walls);
    assert.ok(paths);
    const sim = fleet(
      points.map((_, i) => ({
        world: "Mars",
        seed: s.seed,
        g: genome(42 + 17 * i),
      })),
      walls,
    );
    try {
      let frames = sim.step(paths, 0, 0);
      for (let t = 0; t <= s.limit; t++) {
        const force = signal(s, t, sw),
          prev = sw.formation,
          old = sw.leader;
        sw.sense(points, walls, frames, t);
        if (force || prev !== sw.formation || old !== sw.leader || t % 6 === 0)
          paths = sw.routes(points, t, walls) || paths;
        const drift = frames.some((f, i) => {
          const g = coord(points[i]),
            p = f.body.position;
          return f.fallen || Math.hypot(p.x - g.x, p.z - g.z) > 0.45;
        });
        const result = {
          ticks: t,
          seed: s.seed,
          cells: sw.shared.size,
          online: sw.stats.filter((x) => x.online).length,
          arrivals: paths.filter((p) => p.length === 1).length,
        };
        if ((t && drift) || result.arrivals === 4 || t === s.limit) {
          console.log(s.name, t, result.cells, result.arrivals, drift);
          if (drift || !passed(s, result)) failed.push(s.name);
          break;
        }
        for (let n = 1; n <= steps; n++) frames = sim.step(paths, t, n);
        paths.forEach((p, i) => {
          if (p.length > 1) p.shift();
          points[i] = p[0];
        });
      }
    } finally {
      sim.free();
    }
  }
  assert.deepEqual(failed, []);
});
