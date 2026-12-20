export const width = 31,
  height = 17;
export const units = ["Atlas", "Vega", "Rook", "Nova"];
export const key = ([x, y]) => y * width + x;
export function hazards(t) {
  return [7, 15, 23].map((x, i) => [x, Math.abs(((t + i * 8) % 28) - 14) + 1]);
}
export function field(seed) {
  const walls = new Set();
  for (let x = 3; x < 29; x++) {
    if ([7, 15, 23].includes(x)) continue;
    for (let y = 0; y < height; y++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      if (seed % 100 < 17 && ![2, 6, 10, 14].includes(y))
        walls.add(key([x, y]));
    }
  }
  return walls;
}
// A* on (cell, tick). Waiting is legal. Reserve each previous route, including reverse edges.
export function plan(start, goal, tick, walls, paths, roughness = 0, penalty) {
  const estimate = ([x, y]) => Math.abs(goal[0] - x) + Math.abs(goal[1] - y);
  const open = [{ p: start, t: 0, c: 0, f: estimate(start) }],
    seen = new Map();
  while (open.length) {
    let idx = 0;
    for (let i = 1; i < open.length; i++) if (open[i].f <= open[idx].f) idx = i;
    let node = open[idx];
    open[idx] = open.at(-1);
    open.pop();
    const { p, t, c } = node,
      k = key(p) + t * width * height;
    if (seen.get(k) <= c) continue;
    seen.set(k, c);
    if (!estimate(p)) {
      const out = [];
      while (node) {
        out.push(node.p);
        node = node.prev;
      }
      return out.reverse();
    }
    if (t >= 70) continue;
    const moving = hazards(tick + t + 1),
      old = hazards(tick + t);
    for (const [dx, dy] of [
      [0, 0],
      [0, 1],
      [0, -1],
      [-1, 0],
      [1, 0],
    ]) {
      const x = p[0] + dx,
        y = p[1] + dy,
        q = [x, y],
        id = key(q);
      if (
        x < 0 ||
        y < 0 ||
        x >= width ||
        y >= height ||
        walls.has(id) ||
        (x === 30 && y !== goal[1])
      )
        continue;
      const conflict = (a, b) =>
        key(b) === id || (key(a) === id && key(b) === key(p));
      if (
        moving.some((b, i) => conflict(old[i], b)) ||
        paths.some((r) => conflict(r[t] || r.at(-1), r[t + 1] || r.at(-1)))
      )
        continue;
      const cost =
        c +
        1 +
        (penalty ? penalty(x, y) : 0) +
        roughness * (Math.sin(x * 0.62 + y * 0.77) + 1) * 0.5;
      open.push({ p: q, t: t + 1, c: cost, f: cost + estimate(q), prev: node });
    }
  }
  return null;
}
export function team(points, time, walls) {
  const routes = [];
  for (const [i, p] of points.entries()) {
    const path = plan(p, [30, 14 - i * 4], time, walls, routes, i * 0.11);
    if (!path) return null;
    routes.push(path);
  }
  return routes;
}
