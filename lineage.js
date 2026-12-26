import { factory } from "./factory.js";
import { cycle } from "./civilization.js";
import { genome, breed } from "./physics.js";

export function advance(previous, evaluate) {
  const generation = (previous?.generation ?? 0) + 1;
  const line = factory((generation - 1) * cycle + 20);
  const fleet = previous?.fleet.slice() ?? [];
  const ranked = fleet.slice().sort((a, b) => b.score - a.score);
  const vacancies = Array.from(
    { length: 4 + line.births.length - fleet.length },
    (_, i) => fleet.length + i,
  );
  // Keep chassis assignments stable. Retrain the weakest slots even after the factory fills.
  if (fleet.length)
    vacancies.push(
      ...ranked.slice(-Math.ceil(fleet.length / 16)).map((r) => r.slot),
    );
  let count = previous?.count ?? 0;
  for (const slot of vacancies) {
    const id = ++count;
    const pool = Math.max(2, Math.ceil(ranked.length / 3));
    const a = ranked[id % pool],
      b = ranked[(id + 1) % pool];
    const g = a
      ? breed(a.g, b.g, Math.imul(id, 2654435761) >>> 0, 0.09)
      : genome(40 + slot);
    const { score, metrics } = evaluate(g, "Mars", 42);
    if (!Number.isFinite(score)) throw Error("Invalid trial score");
    fleet[slot] = {
      slot,
      id,
      g,
      generation,
      score,
      parents: a ? [a.id, b.id] : [],
      distance: metrics.distance,
      energy: metrics.energy,
      stability: metrics.stability,
      fallen: metrics.fallen,
    };
  }
  const best = fleet.reduce((a, b) => (a.score >= b.score ? a : b));
  return { generation, line, fleet, count, best };
}
