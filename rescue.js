import { field, units, width, height, key } from "./planner.js";
export const lanes = [2, 6, 10, 14],
  deadline = 50;
const directions = [
  [1, 0],
  [0, 1],
  [0, -1],
  [-1, 0],
];
// Find a shortest unobstructed path to a delivery or service cell.
function route(start, target, blocked, reach) {
  const queue = [[start]],
    seen = new Set([key(start)]);
  for (const path of queue) {
    const [x, y] = path.at(-1);
    if (Math.abs(target[0] - x) + Math.abs(target[1] - y) <= reach) return path;
    for (const [dx, dy] of directions) {
      const q = [x + dx, y + dy],
        id = key(q);
      if (
        q[0] < 0 ||
        q[1] < 0 ||
        q[0] >= width ||
        q[1] >= height ||
        blocked.has(id) ||
        seen.has(id)
      )
        continue;
      seen.add(id);
      queue.push([...path, q]);
    }
  }
  return null;
}
export function simulate(seed, adaptive) {
  const walls = field(seed),
    bots = lanes.map((y) => ({ p: [1, y], task: "Deliver", work: 0 }));
  const events = [],
    frames = [];
  let rescued = null,
    blocked = false;
  const log = (t, message) => events.push({ t, message });
  function path(i, target, reach = 0) {
    const occupied = new Set(walls);
    bots.forEach((b, j) => {
      if (j !== i) occupied.add(key(b.p));
    });
    return route(bots[i].p, target, occupied, reach);
  }
  function assign(t, task, target, fixed) {
    const options = bots.map((b, i) => ({
      i,
      cost:
        b.task === "Deliver"
          ? (path(i, target, 1)?.length ?? Infinity)
          : Infinity,
    }));
    const id = adaptive ? options.sort((a, b) => a.cost - b.cost)[0].i : fixed;
    bots[id].task = task;
    log(t, units[id] + " assigned to " + task.toLowerCase());
  }
  for (let t = 0; t <= deadline; t++) {
    if (t === 8) {
      bots[0].task = "Disabled";
      log(t, "Atlas lost drive power");
      assign(t, "Repair", bots[0].p, 3);
    }
    if (t === 11) {
      blocked = true;
      for (let y = 0; y < height; y++) walls.add(key([17, y]));
      log(t, "Rockslide closed the pass");
      assign(t, "Clear", [17, 10], 1);
    }
    const previous = bots.map((b) => b.p);
    // Reserve the start and destination cells for the full tick.
    for (const [i, b] of bots.entries()) {
      if (!t || b.task === "Disabled" || b.task === "Delivered") continue;
      const service = b.task !== "Deliver";
      const goal =
        b.task === "Repair"
          ? bots[0].p
          : b.task === "Clear"
            ? [17, 10]
            : [29, lanes[i]];
      const track = path(i, goal, service ? 1 : 0);
      if (
        track?.length > 1 &&
        !previous.some((p) => key(p) === key(track[1]))
      ) {
        b.p = track[1];
        b.work += 1;
      } else if (track?.length === 1 && service) {
        b.work += 2;
        if (b.task === "Repair") {
          rescued = t - 8;
          bots[0].task = "Deliver";
          log(t, units[i] + " restored Atlas");
        } else {
          blocked = false;
          for (const y of lanes) walls.delete(key([17, y]));
          log(t, units[i] + " reopened four lanes");
        }
        b.task = "Deliver";
        log(t, units[i] + " resumed delivery");
      } else b.work += 0.1;
      if (b.task === "Deliver" && key(b.p) === key([29, lanes[i]])) {
        b.task = "Delivered";
        log(t, units[i] + " delivered supplies");
      }
    }
    const deliveries = bots.filter((b) => b.task === "Delivered").length;
    frames.push({
      t,
      bots: bots.map((b) => ({ ...b })),
      blocked,
      rescued,
      deliveries,
      energy: bots.reduce((s, b) => s + b.work, 0),
    });
    if (deliveries === 4 || t === deadline) {
      log(t, deliveries === 4 ? "Mission complete" : "Deadline reached");
      break;
    }
  }
  return { frames, events, terrain: field(seed) };
}
