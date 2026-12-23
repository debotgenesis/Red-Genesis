import { create, genome, valid } from "./physics.js";

export const format = "r3d-controller-trials-v1";
export const physicsVersion = "Rapier 0.21.0 / R3D trial rules v1";
export const limit = 480;
export const goal = 2.5;
export const courses = [
  { type: "rough", label: "Loose terrain" },
  { type: "narrow", label: "Narrow crossing" },
  { type: "crossing", label: "Moving obstacle" },
];

export function trialPlan(firstSeed) {
  if (!Number.isSafeInteger(firstSeed) || firstSeed < 0 || firstSeed > 999999)
    throw Error("Use a whole-number seed from 0 to 999999.");
  return courses.flatMap(({ type, label }, i) =>
    Array.from({ length: 3 }, (_, j) => ({
      type, label, seed: firstSeed + 101 * i + 17 * j,
    })),
  );
}

function simulate(controller, task) {
  const sim = create(controller, "Mars", task.seed, null, { course: task.type });
  const frames = [];
  let finish = null, fall = null;
  try {
    for (let i = 1; i <= limit; i++) {
      const { body, legs, time, energy, fallen, distance } = sim.step();
      if (fallen && fall === null) fall = time;
      if (finish === null && fall === null && distance >= goal &&
          Math.abs(body.position.z) <= 0.68) finish = time;
      if (i % 3 === 0) frames.push({ body, legs, time, energy, fallen, distance });
    }
    const last = frames.at(-1);
    return { frames, result: { finish, fall, distance: last.distance, energy: last.energy } };
  } finally { sim.free(); }
}

export function runTrials(candidate, firstSeed, progress = () => {}) {
  if (!valid(candidate)) throw Error("Invalid candidate genome.");
  const baseline = genome(42);
  return trialPlan(firstSeed).map((task, i) => {
    const pair = { ...task, candidate: simulate(candidate, task), baseline: simulate(baseline, task) };
    progress(i + 1);
    return pair;
  });
}

export function summarize(results) {
  const median = (values) => {
    const sorted = [...values].sort((a, b) => a - b);
    const midpoint = Math.floor(sorted.length / 2);
    return sorted.length === 0 ? null : sorted.length % 2
      ? sorted[midpoint] : (sorted[midpoint - 1] + sorted[midpoint]) / 2;
  };
  return {
    finished: results.filter(({ finish }) => finish !== null).length,
    falls: results.filter(({ fall }) => fall !== null).length,
    medianFinish: median(results.map(({ finish }) => finish).filter((value) => value !== null)),
    worstDistance: Math.min(...results.map(({ distance }) => distance)),
    medianEnergy: median(results.map(({ energy }) => energy)),
  };
}
