import R from "@dimforge/rapier3d-compat";
import { create, terrain } from "./physics.js";
import { hazards, width } from "./planner.js";
export const cell = 2.3,
  steps = 120;
export const coord = ([x, y]) => ({ x: (x - 15) * cell, z: (y - 8) * cell });
export const tile = (k) => coord([k % width, Math.floor(k / width)]);
export function fleet(bots, walls) {
  const { world, seed } = bots[0];
  const sim = new R.World({
    x: 0,
    y: -{ Mars: 3.71, Earth: 9.81, Moon: 1.62 }[world],
    z: 0,
  });
  const vertices = [],
    indices = [];
  for (let j = 0; j <= 88; j++)
    for (let i = 0; i <= 152; i++) {
      const x = i / 2 - 38,
        z = j / 2 - 22,
        k = j * 153 + i;
      vertices.push(x, terrain(x, z, seed), z);
      if (i && j) indices.push(k - 154, k - 1, k, k - 154, k, k - 153);
    }
  sim.createCollider(
    R.ColliderDesc.trimesh(new Float32Array(vertices), new Uint32Array(indices))
      .setFriction(1.2)
      .setCollisionGroups(0x1001e),
  );
  const robots = bots.map(({ g }, i) => {
    const mask = 2 << i;
    return create(g, world, seed, {
      sim,
      ...coord([0, 2 + 4 * i]),
      groups: (mask << 16) | (31 ^ mask),
    });
  });
  const rocks = new Map();
  function edit(set) {
    for (const [k, r] of rocks)
      if (!set.has(k)) {
        sim.removeCollider(r, true);
        rocks.delete(k);
      }
    for (const k of set)
      if (!rocks.has(k)) {
        const { x, z } = tile(k);
        rocks.set(
          k,
          sim.createCollider(
            R.ColliderDesc.cuboid(0.78, 0.63, 0.78)
              .setTranslation(x, 0.58, z)
              .setCollisionGroups(0x1001e),
          ),
        );
      }
  }
  edit(walls);
  const moving = hazards(0).map((p) => {
    const { x, z } = coord(p);
    const b = sim.createRigidBody(
      R.RigidBodyDesc.kinematicPositionBased().setTranslation(x, 0.62, z),
    );
    sim.createCollider(
      R.ColliderDesc.cylinder(0.65, 0.54).setCollisionGroups(0x1001e),
      b,
    );
    return b;
  });
  const headings = [0, 0, 0, 0];
  function step(routes, t, n) {
    const f = n / steps;
    moving.forEach((b, i) => {
      const { x, z } = coord(hazards(t + f)[i]);
      b.setNextKinematicTranslation({ x, y: 0.62, z });
    });
    const reads = robots.map((r, i) => {
      const [a, b = a] = routes[i],
        { x, z } = coord(a),
        end = coord(b),
        dx = end.x - x,
        dz = end.z - z;
      const walk = !!(dx || dz);
      if (walk) headings[i] = Math.atan2(-dz, dx);
      return r.step({
        x: x + dx * f,
        z: z + dz * f,
        vx: (dx * 60) / steps,
        vz: (dz * 60) / steps,
        yaw: headings[i],
        walk,
      });
    });
    sim.step();
    return reads.map((read) => read());
  }
  return { step, edit, free: () => sim.free() };
}
