import { genome, breed } from "./physics.js";
import { factory } from "./factory.js";
import { cycle } from "./civilization.js";

export const seeds = [42, 73];
const modules = ["Chassis", "Legs", "Hip spacing", "Gait"];
export function prototypeOf(parent, id) {
  const module = modules[(id - 5) % modules.length];
  const child = breed(
    parent.g,
    parent.g,
    Math.imul(id, 2654435761) >>> 0,
    0.19,
  );
  const g = { ...parent.g };
  let hip = parent.hip;
  if (module === "Chassis")
    Object.assign(g, {
      length: child.length,
      width: child.width,
      mass: child.mass,
    });
  if (module === "Legs") g.leg = child.leg;
  if (module === "Hip spacing") hip = 0.32 + 0.12 * ((id * 0.61803398875) % 1);
  if (module === "Gait")
    Object.assign(g, {
      frequency: child.frequency,
      stride: child.stride,
      lift: child.lift,
      weights: child.weights,
    });
  return { id, parent: parent.id, module, g, hip };
}

export function testDesign(design, evaluate) {
  const trials = seeds.map((seed) => {
    const {
      score,
      metrics: { distance, energy, stability, fallen },
    } = evaluate(design.g, "Mars", seed, design.hip);
    if (![score, distance, energy, stability].every(Number.isFinite))
      throw Error("Invalid trial metrics");
    return { seed, score, distance, energy, stability, fallen };
  });
  const mean = (k) => trials.reduce((n, t) => n + t[k], 0) / trials.length;
  const distance = mean("distance"),
    energy = mean("energy");
  return {
    ...design,
    trials,
    score: mean("score"),
    distance,
    energy,
    stability: mean("stability"),
    efficiency: distance > 0 ? energy / distance : null,
    passed: trials.every((t) => !t.fallen && t.distance > 0),
  };
}

export function researchStep(prev, evaluate) {
  const generation = (prev?.generation ?? 0) + 1;
  const line = factory((generation - 1) * cycle + 20);
  const fleet = prev?.fleet.slice() ?? [];
  const records = [];
  let best = prev?.best;
  if (!prev) {
    for (let i = 0; i < 4; i++) {
      const r = testDesign(
        {
          id: i + 1,
          parent: null,
          module: "Founder",
          hip: 0.4,
          g: genome(40 + i),
        },
        evaluate,
      );
      fleet.push(r);
      records.push(r);
    }
    best = fleet.filter((r) => r.passed).sort((a, b) => b.score - a.score)[0];
    if (!best) throw Error("No founder completed both trials");
  } else {
    for (let i = 0; i < 2; i++) {
      const r = testDesign(prototypeOf(best, prev.count + i + 1), evaluate);
      r.accepted = r.passed && r.score > best.score;
      records.push(r);
      if (r.accepted) best = r;
    }
    while (fleet.length < line.births.length + 4) fleet.push(best);
    // At capacity refit one legacy chassis per cycle, leaving the founders intact.
    if (prev.fleet.length === 64) {
      const index = fleet.findIndex((r, i) => i >= 4 && r.id !== best.id);
      if (index >= 0) fleet[index] = best;
    }
  }
  return {
    generation,
    line,
    fleet,
    records,
    best,
    count: (prev?.count ?? 0) + records.length,
  };
}
