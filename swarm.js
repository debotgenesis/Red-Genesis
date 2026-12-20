import { width, height, key, units, plan } from "./planner.js";

// Local radio simulation. The safety planner always knows the course geometry.
// Only received sensor reports influence formation selection and clearance costs.
export function createSwarm() {
  const radios = units.map(() => true),
    maps = units.map(() => new Map()),
    shared = new Map(),
    events = [];
  let leader = -1,
    mode = "auto",
    formation = "spread",
    packets = 0,
    stats = [],
    links = [],
    tick = 0;
  function log(message) {
    events.unshift("T+" + tick + "  " + message);
    events.length = Math.min(5, events.length);
  }
  function sense(points, walls, frames, time) {
    tick = time;
    stats = frames.map((r, i) => {
      const charge = Math.max(0, 100 - r.energy / 1000);
      const health = r.fallen
        ? 0
        : Math.max(0, Math.min(100, r.stability) - r.energy / 600);
      const [x, y] = points[i];
      for (let dx = -4; dx <= 4; dx++)
        for (let dy = -4; dy <= 4; dy++) {
          if (
            dx * dx + dy * dy > 16 ||
            x + dx < 0 ||
            x + dx >= width ||
            y + dy < 0 ||
            y + dy >= height
          )
            continue;
          const id = key([x + dx, y + dy]);
          maps[i].set(id, { rock: walls.has(id), time });
        }
      return {
        charge,
        health,
        score: charge * 0.45 + health * 0.45 + x / 3,
        online: radios[i] && charge > 0 && health > 0,
      };
    });
    const candidates = units
      .map((_, i) => i)
      .filter((i) => stats[i].online)
      .sort((a, b) => stats[b].score - stats[a].score);
    const eligible = candidates.filter((i) => points[i][0] < 30);
    if (!eligible.length) eligible.push(...candidates);
    const best = eligible[0] ?? -1;
    if (
      !eligible.includes(leader) ||
      (best >= 0 && stats[best].score > stats[leader].score + 3)
    ) {
      leader = best;
      log(best < 0 ? "No active leader" : units[best] + " elected leader");
    }
    links = candidates.filter((i) => i !== leader);
    for (const i of candidates) {
      let changed = 0;
      for (const [id, report] of maps[i]) {
        const prior = shared.get(id);
        if (!prior || prior.time <= report.time) {
          if (prior?.rock !== report.rock) changed++;
          shared.set(id, report);
        }
      }
      if (changed && links.length) {
        packets += links.length;
        log(units[i] + " shared " + changed + " cell updates");
      }
    }
    const x = points[leader]?.[0] ?? 0;
    let rocks = 0;
    for (const [id, r] of shared)
      if (r.rock && id % width >= x && id % width <= x + 4) rocks++;
    const next =
      leader < 0
        ? "independent"
        : mode !== "auto"
          ? mode
          : rocks >= 5
            ? "compact"
            : "spread";
    if (next !== formation) {
      formation = next;
      log("Formation: " + formation);
    }
  }
  function routes(points, time, walls) {
    const out = [],
      reserved = [];
    const order = units.map((_, i) => i);
    if (leader >= 0) order.unshift(...order.splice(leader, 1));
    for (const i of order) {
      const lane = (formation === "compact" ? [11, 9, 7, 5] : [14, 10, 6, 2])[
        i
      ];
      const cost = stats[i]?.online
        ? (x, y) => {
            const id = key([x, y]);
            const near = [id - width, id + width].some(
              (k) => shared.get(k)?.rock,
            );
            return (
              (near ? 0.22 : 0) +
              (x >= 6 && x <= 24 ? Math.min(8, Math.abs(y - lane)) * 0.12 : 0)
            );
          }
        : undefined;
      const path = plan(
        points[i],
        [30, 14 - i * 4],
        time,
        walls,
        reserved,
        i * 0.11,
        cost,
      );
      if (!path) return null;
      out[i] = path;
      reserved.push(path);
    }
    return out;
  }
  return {
    sense,
    routes,
    radios,
    shared,
    events,
    log,
    get leader() {
      return leader;
    },
    get links() {
      return links;
    },
    get packets() {
      return packets;
    },
    get stats() {
      return stats;
    },
    get formation() {
      return formation;
    },
    set mode(value) {
      mode = value;
    },
  };
}
