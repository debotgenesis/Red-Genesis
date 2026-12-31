import { genome, breed } from "./physics.js";
import { testDesign, seeds } from "./rd.js";
export function challenge(base, donor) {
  const { frequency, stride, lift, weights } = donor.g;
  return {
    ...base,
    g: { ...base.g, frequency, stride, lift, weights: [...weights] },
  };
}
export function experiment(evaluate, progress = () => {}) {
  const fleet = [],
    events = [];
  for (let id = 1; id <= 4; id++)
    fleet.push(testDesign({ id, g: genome(39 + id), hip: 0.4 }, evaluate));
  const best = () =>
    fleet.filter((x) => x.passed).sort((a, b) => b.score - a.score)[0];
  const founders = fleet.slice();
  if (!best()) throw Error("No qualifying founder");
  for (let id = 5; id <= 64; id++) {
    const donor = best(),
      base = { id, g: genome(39 + id), hip: 0.4 };
    const original = testDesign(base, evaluate);
    const mutated = testDesign(
      {
        ...base,
        g: challenge(base, { g: breed(base.g, base.g, 731 + id, 0.16) }).g,
      },
      evaluate,
    );
    const independent =
      mutated.passed && (!original.passed || mutated.score > original.score)
        ? mutated
        : original;
    const shared = testDesign(challenge(base, donor), evaluate);
    const accepted = shared.passed && shared.score > independent.score;
    fleet.push(accepted ? shared : independent);
    events.push({
      id,
      from: donor.id,
      original,
      mutated,
      independent,
      shared,
      accepted,
    });
    if (id % 4 === 0) progress({ fleet, events });
  }
  return {
    format: "r3d-transfer-v1",
    world: "Mars",
    steps: 360,
    seeds,
    founders,
    events,
  };
}
