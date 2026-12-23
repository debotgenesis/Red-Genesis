import { terrain } from "./physics.js";
export function surface(course, x, z, seed) {
  const y = terrain(x, z, seed);
  switch (course) {
    case "indoor":
    case "stairs":
      return 0;
    case "ascent":
      return 0.15 * Math.min(9, Math.max(0, x - 0.45)) + y;
    case "rough":
      return y * 2.45 + 0.03 * Math.cos(7 * x + z * 4);
    default:
      return y;
  }
}
export function obstacles(course) {
  if (course === "narrow")
    return [[2.5, -0.74, 5, 0.23, 0.22], [2.5, 0.74, 5, 0.23, 0.22]];
  if (course === "stairs")
    return Array.from({ length: 10 }, (_, i) => [
      1 + i * 0.42,
      0,
      0.42,
      0.033 * (i + 1),
      3,
    ]);
  if (course === "barriers")
    return Array.from({ length: 6 }, (_, i) => [
      1 + i * 0.77,
      i % 2 ? 0.15 : -0.15,
      0.18,
      0.065 + 0.018 * i,
      1.65,
    ]);
  return [];
}

export function crossingObstacle(time, seed) {
  return [1.35, 0.7 * Math.sin(time * 2.1 + seed % 13), 0.24, 0.21, 0.5];
}
