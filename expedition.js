// Each blackout is [start tick, recovery tick, affected robot indices].
export const stages = [
  ["First light", 42, 460, 60, "Survey the landing zone."],
  ["Crater rim", 57, 480, 54, "Map the rim before the relay closes."],
  [
    "Silent ridge",
    73,
    450,
    56,
    "Nova loses radio contact from T+8 to T+18.",
    [8, 18, [3]],
  ],
  [
    "Relay pass",
    91,
    470,
    55,
    "Atlas and Vega go offline from T+12 to T+22.",
    [12, 22, [0, 1]],
  ],
  [
    "Narrow crossing",
    118,
    460,
    54,
    "Stay in compact formation through the pass.",
    null,
    "compact",
  ],
  [
    "Wide survey",
    137,
    490,
    54,
    "Spread out to survey the basin.",
    null,
    "spread",
  ],
  [
    "Dust front",
    163,
    475,
    55,
    "Three radios drop from T+9 to T+20.",
    [9, 20, [1, 2, 3]],
  ],
  [
    "Black valley",
    184,
    470,
    54,
    "All radios fall silent from T+10 to T+23.",
    [10, 23, [0, 1, 2, 3]],
  ],
  [
    "Supply run",
    205,
    475,
    52,
    "Cross in compact formation. Two radios drop from T+6 to T+19.",
    [6, 19, [0, 2]],
    "compact",
  ],
  [
    "Genesis colony",
    240,
    480,
    52,
    "Restore communications and deliver four habitat modules. Blackout at T+10–24.",
    [10, 24, [0, 1, 2, 3]],
  ],
].map(([name, seed, coverage, limit, brief, outage, mode = "auto"]) => ({
  name,
  seed,
  coverage,
  limit,
  brief,
  outage,
  mode,
}));

export function signal(stage, t, swarm) {
  const e = stage.outage;
  if (!e || (t !== e[0] && t !== e[1])) return false;
  const connected = t === e[1];
  for (const i of e[2]) swarm.radios[i] = connected;
  swarm.log(
    connected
      ? "Radio contact restored"
      : "Radio blackout · " + e[2].length + " offline",
  );
  return true;
}
export function passed(stage, result) {
  return (
    result?.arrivals === 4 &&
    result.cells >= stage.coverage &&
    result.cells <= 527 &&
    result.ticks > 0 &&
    result.ticks <= stage.limit &&
    result.online === 4 &&
    result.seed === stage.seed
  );
}
export function loadRuns(storage) {
  try {
    const records = JSON.parse(storage.getItem("r3d.mars.v1") || "[]");
    const valid = [];
    for (const stage of stages) {
      const run = records[valid.length];
      if (!passed(stage, run)) break;
      valid.push(run);
    }
    return valid;
  } catch {
    return [];
  }
}
