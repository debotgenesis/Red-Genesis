import { create, genome } from "./physics.js";
export function trial(config, weights, healthy = false) {
  const g = genome(43),
    fault = healthy ? null : { ...config, tick: 181 };
  const sim = create(g, "Mars", 42, null, { course: "mars", fault });
  const frames = [];
  try {
    for (let i = 1; i <= 480; i++) {
      if (i === 193 && weights) g.weights = weights;
      const { body, legs, time, distance, fallen, torques } = sim.step();
      if (i % 3 === 0)
        frames.push({ body, legs, time, distance, fallen, torques });
    }
  } finally {
    sim.free();
  }
  const end = frames.at(-1),
    speed = (end.distance - frames[79].distance) / 4;
  return {
    frames,
    speed,
    score:
      speed -
      Math.abs(end.body.position.z - frames[79].body.position.z) * 0.08 -
      (end.fallen ? 2 : 0),
    weights: g.weights,
  };
}
export function calibrate(config) {
  const ref = trial(config, null, true),
    fixed = trial(config);
  return { ref, fixed };
}
export function train(config, emit, fixed) {
  let best = fixed,
    seed = 531;
  const random = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;

  for (let i = 1; i <= 24; i++) {
    const w = best.weights.map((x, j) =>
      Math.floor(j / 12) === config.leg &&
      (config.mode === "leg" || j % 12 >= 6)
        ? x
        : Math.max(
            -1,
            Math.min(1, x + (random() - 0.5) * (i <= 12 ? 0.95 : 0.42)),
          ),
    );
    const next = trial(config, w);
    const improved = next.score > best.score;
    if (improved) best = next;
    emit({ i, score: next.score, best: improved ? best : null });
  }
  return best;
}
export function recovery(run, ref) {
  const mobility = (r) => (r.frames.at(-1).fallen ? 0 : Math.max(0, r.speed));
  const baseline = mobility(ref);
  const start = run.frames.findIndex(
    (f, i) =>
      i >= 83 &&
      !f.fallen &&
      f.distance - run.frames[i - 20].distance >= baseline * 0.8,
  );
  return {
    percent: baseline ? (100 * mobility(run)) / baseline : null,
    seconds:
      baseline && start >= 0 && !run.frames.at(-1).fallen
        ? run.frames[start].time - 3
        : null,
  };
}
