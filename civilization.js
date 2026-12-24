export const cycle = 30;
export const names = ["North", "East", "South", "West"];
// Four crews deliver two ore and two ice per complete circuit.
// The depot fabricates one station kit per crew after two circuits.
export function colony(seconds) {
  const t = Math.max(0, seconds),
    rounds = Math.floor(t / cycle),
    phase = t % cycle;
  const level = Math.min(3, Math.floor(rounds / 3));
  const building = level < 3 && rounds % 3 === 2;
  const deployed = level + Number(building && phase >= 13);
  const stored = level === 3 ? rounds - 9 : building ? 0 : rounds % 3;
  const crews = names.map((name, i) => {
    const a = (i * Math.PI) / 2 - Math.PI / 2;
    const home = 2 + level * 3;
    const end = building ? home + 3 : 14;
    const f = Math.max(
      0,
      Math.min(1, phase / 11, building ? 1 : (26 - phase) / 11),
    );
    const d = home + (end - home) * f;
    const bend = Math.sin(f * Math.PI) * (building ? 0.55 : 1.6);
    const x = Math.cos(a) * d - Math.sin(a) * bend,
      z = Math.sin(a) * d + Math.cos(a) * bend;
    const resource = i % 2 ? "Ice" : "Ore";
    const task =
      phase >= 26
        ? "Charging"
        : building
          ? phase < 11
            ? "Deliver kit"
            : phase < 13
              ? "Construct"
              : "Commission"
          : phase < 11
            ? "Survey"
            : phase < 15
              ? "Extract " + resource.toLowerCase()
              : "Haul " + resource.toLowerCase();
    return {
      name,
      x,
      z,
      resource,
      task,
      walking: phase < 11 || (!building && phase >= 15 && phase < 26),
      heading:
        -a -
        Math.atan2(
          Math.PI * (building ? 0.55 : 1.6) * Math.cos(f * Math.PI),
          end - home,
        ) +
        (!building && phase >= 15 ? Math.PI : 0),
      battery: Math.round(
        phase < 26 ? 100 - phase * 3 : 22 + (phase - 26) * 19.5,
      ),
    };
  });
  return {
    crews,
    rounds,
    phase,
    stations: deployed * 4,
    stock: stored * 2,
    building,
    level,
  };
}
