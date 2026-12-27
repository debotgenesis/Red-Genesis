import { init, create, breed } from "./physics.js";
export function evaluate(g, world, seed, hip) {
  const sim = create(g, world, seed, undefined, undefined, hip);
  try {
    let metrics;
    for (let i = 0; i < 360; i++) metrics = sim.step();
    const { distance, energy, stability, fallen, body } = metrics;
    const score =
      distance -
      0.002 * energy -
      (100 - stability) * 0.025 -
      Math.abs(body.position.z) * 0.3 -
      (fallen ? 8 : 0);
    return { g, metrics, score };
  } finally {
    sim.free();
  }
}
export function evolve({
  g,
  world = "Mars",
  seed = 42,
  population = 8,
  mutation = 0.1,
  generation = 0,
}) {
  if (!Number.isInteger(population) || population < 1 || population > 64)
    throw Error("Invalid population");
  let best = evaluate(g, world, seed);
  const scores = [best.score];
  for (let i = 1; i < population; i++) {
    const candidate = evaluate(
      breed(
        g,
        g,
        seed + Math.imul(i, 2654435761) + Math.imul(generation, 54321),
        mutation,
      ),
      world,
      seed,
    );
    scores.push(candidate.score);
    if (candidate.score > best.score) best = candidate;
  }
  return { ...best, scores };
}
if (typeof self !== "undefined" && typeof document === "undefined")
  self.onmessage = async ({ data }) => {
    try {
      await init();
      self.postMessage(evolve(data));
    } catch (e) {
      self.postMessage({ error: e.message });
    }
  };
