import { cycle } from "./civilization.js";

// Each sector gets a miner, a hauler and an assembler, in rotation.
// Only robots active for the whole circuit contribute to that delivery.
export function factory(seconds) {
  const turns = Math.floor(Math.max(0, seconds) / cycle);
  const phase = Math.max(0, seconds) % cycle;
  const births = [];
  let ore = 0,
    ice = 0,
    spent = 0,
    capacity = 0,
    queue = 0;
  function counts() {
    const miners = Math.floor((births.length + 2) / 3),
      haulers = Math.floor((births.length + 1) / 3),
      assemblers = Math.floor(births.length / 3);
    return { miners, haulers, assemblers, teams: Math.min(miners, haulers) };
  }
  let turn = 0;
  for (; turn <= turns; turn++) {
    const { teams, assemblers } = counts();
    if (births.length === 60) {
      const extra = (turns - turn + 1) * (2 + teams);
      ore += extra;
      ice += extra;
      queue = 0;
      break;
    }
    if (turn > 0) {
      ore += 2 + teams;
      ice += 2 + teams;
    }
    capacity = Math.min(4, 1 + Math.floor(assemblers / 2));
    queue = Math.min(
      capacity,
      60 - births.length,
      Math.floor(ore / 2),
      Math.floor(ice / 2),
    );
    ore -= 2 * queue;
    ice -= 2 * queue;
    spent += 2 * queue;
    if (turn === turns && phase < 20) break;
    for (let j = 0; j < queue; j++) {
      const id = births.length;
      births.push({ id, bay: id % 4, role: id % 3, born: turn * cycle + 20 });
    }
    queue = 0;
  }
  return { births, ore, ice, spent, capacity, queue, phase, ...counts() };
}
