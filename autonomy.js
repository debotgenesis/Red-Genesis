import { plan, key, field, units } from "./planner.js";
export const sectors = [
  ["Elysium plains", 301],
  ["Gale basin", 418],
  ["Noctis ridge", 587],
];
const phases = [
  "Collect supplies",
  "Restore rovers",
  "Build stations",
  "Stations online",
];
const materials = ["Ice", "Ore", "Ice", "Ore"];
export function outpost(seed) {
  const walls = field(seed);
  const sites = [2, 6, 10, 14].map((y, i) => [9 + ((seed + i * 3) % 4), y]);
  const scouts = [2, 6, 10, 14].map((y, i) => [17 + ((seed + i * 5) % 4), y]);
  const pads = [3, 5, 11, 13].map((y) => [28, y]);
  const stations = [
    [28, 4],
    [28, 12],
  ];
  const rovers = scouts.map(([x, y], i) => [x, y + (i % 2 ? -1 : 1)]);
  for (const p of [...rovers, ...stations]) walls.add(key(p));
  for (const p of [...sites, ...scouts, ...pads]) walls.delete(key(p));
  const terrain = new Set(walls);
  for (const p of [...rovers, ...stations]) terrain.delete(key(p));
  const cargo = units.map(() => null),
    powered = units.map(() => false),
    built = [false, false],
    events = [];
  const destinations = [sites, scouts, pads];
  let phase = 0,
    assigned = [],
    completed = new Set();
  function route(points, tick) {
    // Rank valid allocations by total travel. Each station needs ice and ore.
    let candidates = [];
    function assign(ids, cost) {
      const i = ids.length;
      if (i === 4) {
        candidates.push({ ids, cost });
        return;
      }
      destinations[phase].forEach(([x, y], j) => {
        if (ids.includes(j) || (phase === 2 && cargo[i] !== materials[j]))
          return;
        assign(
          [...ids, j],
          cost + Math.abs(points[i][0] - x) + Math.abs(points[i][1] - y),
        );
      });
    }
    assign([], 0);
    for (const { ids } of candidates.sort((a, b) => a.cost - b.cost)) {
      const paths = [];
      for (const [i, j] of ids.entries()) {
        const goal = destinations[phase][j];
        // Keep all other docking cells clear even after a robot arrives.
        const avoid = new Set(walls);
        for (const p of destinations[phase]) if (p !== goal) avoid.add(key(p));
        const path = plan(points[i], goal, tick, avoid, paths);
        if (!path) break;
        paths.push(path);
      }
      if (paths.length === 4) {
        assigned = ids;
        return paths;
      }
    }
    throw Error("No safe docking routes");
  }
  function update(points, tick, arrived) {
    if (phase === 3) return;
    const log = (text) => events.push("T+" + tick + "  " + text);
    for (const [i, j] of assigned.entries()) {
      if (
        !arrived[i] ||
        completed.has(j) ||
        key(points[i]) !== key(destinations[phase][j])
      )
        continue;
      completed.add(j);
      if (phase === 0) {
        cargo[i] = materials[j];
        log(units[i] + " collected " + cargo[i].toLowerCase());
      }
      if (phase === 1) {
        powered[j] = true;
        log(units[i] + " restored rover 0" + (j + 1));
      }
      if (phase === 2) {
        const k = Math.floor(j / 2);
        log(
          units[i] +
            " delivered " +
            cargo[i].toLowerCase() +
            " to " +
            ["North", "South"][k],
        );
        cargo[i] = null;
        if (completed.has(j ^ 1)) {
          built[k] = true;
          log(["North", "South"][k] + " station online");
        }
      }
    }
    if (completed.size !== 4) return;
    phase++;
    completed = new Set();
    if (phase < 3) return route(points, tick);
  }
  return {
    walls,
    terrain,
    sites,
    scouts,
    rovers,
    stations,
    pads,
    cargo,
    powered,
    built,
    events,
    route,
    update,
    get phase() {
      return phase;
    },
    get task() {
      return phases[phase];
    },
    get assigned() {
      return assigned;
    },
    get collected() {
      return phase ? 4 : completed.size;
    },
    get taken() {
      return phase
        ? [true, true, true, true]
        : sites.map((_, i) => completed.has(i));
    },
    get delivered() {
      return phase === 3
        ? [true, true, true, true]
        : pads.map((_, i) => phase === 2 && completed.has(i));
    },
  };
}
