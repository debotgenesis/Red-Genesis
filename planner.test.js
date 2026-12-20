import test from "node:test";
import assert from "node:assert/strict";
import { field, team, plan, hazards, width, height, key } from "./planner.js";

test("squad reservations prevent collisions and reverse-edge swaps over 32 courses", () => {
  const start = [2, 6, 10, 14].map((y) => [0, y]);
  for (let seed = 1; seed <= 32; seed++) {
    const walls = field(seed),
      paths = team(start, seed, walls);
    assert.ok(paths, "no schedule for seed " + seed);
    paths.forEach((p, i) => {
      assert.deepEqual(p[0], start[i]);
      assert.deepEqual(p.at(-1), [30, 14 - 4 * i]);
    });
    const at = (t) => [
      ...paths.map((p) => p[t] ?? p.at(-1)),
      ...hazards(seed + t),
    ];
    let prev = at(0);
    for (let t = 1; t < Math.max(...paths.map((p) => p.length)); t++) {
      const now = at(t);
      assert.equal(new Set(now.map(key)).size, now.length);
      now.slice(0, 4).forEach(([x, y], i) => {
        assert.ok(x >= 0 && x < width && y >= 0 && y < height);
        assert.ok(!walls.has(key([x, y])));
        assert.ok(Math.abs(x - prev[i][0]) + Math.abs(y - prev[i][1]) <= 1);
        assert.ok(
          !now.some(
            (p, j) =>
              j !== i &&
              key(prev[j]) === key(now[i]) &&
              key(p) === key(prev[i]),
          ),
        );
      });
      prev = now;
    }
  }
});
test("enclosed robot returns no path", () => {
  assert.equal(plan([0, 0], [30, 14], 0, new Set([1, width]), []), null);
});
