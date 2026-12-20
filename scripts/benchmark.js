import { init, genome } from "../physics.js";
import { evolve, evaluate } from "../evolve.js";
await init();
const seed = 42;
const rows = [];
for (const world of ["Mars", "Moon", "Earth"]) {
  let g = genome(seed);
  const base = evaluate(g, world, seed);
  let trial = base;
  for (let generation = 0; generation < 5; generation++) {
    trial = evolve({
      world,
      g,
      seed,
      generation,
      population: 8,
      mutation: 0.1,
    });
    g = trial.g;
  }
  rows.push({
    world,
    seed,
    initial: base.score,
    final: trial.score,
    distanceM: trial.metrics.distance,
    estimatedJ: trial.metrics.energy,
    fallen: trial.metrics.fallen,
  });
}
console.log(JSON.stringify(rows, null, 2));
