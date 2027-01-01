import { surface, obstacles, crossingObstacle } from "./courses.js";
import R from "@dimforge/rapier3d-compat";
let ready;
export async function init() {
  await (ready ??= R.init());
}
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const random = (seed) => () =>
  (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
export const limits = {
  length: [0.72, 1.2],
  width: [0.32, 0.6],
  leg: [0.28, 0.48],
  mass: [6, 20],
  frequency: [0.6, 2.2],
  stride: [0.16, 0.65],
  lift: [0.12, 0.66],
};
const fits = (n, [a, b]) => Number.isFinite(n) && n >= a && n <= b;
export function valid(g) {
  return (
    !!g &&
    Object.entries(limits).every(([k, b]) => fits(g[k], b)) &&
    Array.isArray(g.weights) &&
    g.weights.length === 48 &&
    Array.from(g.weights).every((v) => fits(v, [-1, 1]))
  );
}
export function genome(seed = 42) {
  const rand = random(seed);
  return {
    length: 0.9 + 0.17 * rand(),
    width: 0.39 + 0.12 * rand(),
    leg: 0.35 + 0.045 * rand(),
    mass: 9 + 4 * rand(),
    frequency: 1.06 + 0.35 * rand(),
    stride: 0.28 + 0.09 * rand(),
    lift: 0.26 + 0.11 * rand(),
    weights: Array.from({ length: 48 }, () => 0.12 * (rand() - 0.5)),
  };
}
export function breed(a, b, seed = 42, mutation = 0.1) {
  if (!valid(a) || !valid(b) || !fits(mutation, [0, 1]))
    throw Error("Invalid parents or mutation");
  const rand = random(seed),
    mix = (x, y, [l, h]) =>
      clamp(
        (rand() < 0.5 ? x : y) + mutation * (rand() - rand()) * (h - l),
        l,
        h,
      );
  return {
    ...Object.fromEntries(
      Object.entries(limits).map(([k, r]) => [k, mix(a[k], b[k], r)]),
    ),
    weights: a.weights.map((v, i) => mix(v, b.weights[i], [-1, 1])),
  };
}
export function terrain(x, z, seed = 42) {
  return (
    0.025 * Math.sin(1.6 * x + seed) * Math.cos(1.9 * z) +
    0.012 * Math.sin(3.7 * x + 0.73 * z + seed * 0.34) +
    0.005 * Math.cos(8 * z + 4 * x + seed)
  );
}
const V = (x, y, z) => ({ x, y, z });
const pose = (b) => ({
  position: { ...b.translation() },
  rotation: { ...b.rotation() },
});
const grav = { Mars: 3.71, Earth: 9.81, Moon: 1.62 };
export function create(g, world = "Mars", seed = 42, fleet, test, hip = 0.4) {
  if (!Number.isFinite(hip) || hip < 0.32 || hip > 0.44) throw Error("Invalid hip offset");
  const ground = (x, z) =>
    test ? surface(test.course, x, z, seed) : terrain(x, z, seed);
  if (!valid(g) || !Object.hasOwn(grav, world) || !Number.isSafeInteger(seed))
    throw Error("Invalid robot or world");
  const sim = fleet?.sim ?? new R.World(V(0, -grav[world], 0));
  sim.timestep = 1 / 60;
  sim.numSolverIterations = 8;
  let floor;
  if (!fleet) {
    const points = [],
      idx = [],
      cols = 161;
    for (let i = 0; i <= 48; i++)
      for (let j = 0; j < cols; j++) {
        const x = j / 4 - 8,
          z = i / 4 - 6;
        points.push(x, ground(x, z), z);
        const k = i * cols + j;
        if (i && j) idx.push(k - cols - 1, k - 1, k, k - cols - 1, k, k - cols);
      }
    floor = sim.createCollider(
      R.ColliderDesc.trimesh(new Float32Array(points), new Uint32Array(idx))
        .setFriction(1.2)
        .setCollisionGroups(0x10002),
    );
  }
  if (test)
    for (const [x, z, w, h, d] of obstacles(test.course)) {
      sim.createCollider(
        R.ColliderDesc.cuboid(w / 2, (h + 0.06) / 2, d / 2)
          .setTranslation(x, (h - 0.06) / 2, z)
          .setFriction(1.2)
          .setCollisionGroups(0x10002),
      );
    }
  let crossing;
  if (test?.course === "crossing") {
    const [x, z, w, h, d] = crossingObstacle(0, seed);
    crossing = sim.createRigidBody(R.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(x, ground(x, z) + h / 2, z));
    sim.createCollider(R.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
      .setCollisionGroups(0x10002), crossing);
  }
  const ox = fleet?.x ?? 0,
    oz = fleet?.z ?? 0,
    groups = fleet?.groups ?? 0x20001;
  const part = (x, y, z, angle, shape, mass) => {
    const b = sim.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(x + ox, y, z + oz)
        .setRotation({
          x: 0,
          y: 0,
          z: Math.sin(angle / 2),
          w: Math.cos(angle / 2),
        })
        .setAngularDamping(0.34)
        .setCanSleep(false),
    );
    sim.createCollider(shape.setMass(mass).setCollisionGroups(groups), b);
    return b;
  };
  const L = g.leg,
    h = L * 0.5,
    bend = 0.48,
    s = Math.sin(bend) * h,
    c = Math.cos(bend) * h,
    y0 = ground(ox, oz) + 4 * c + 0.115;
  const body = part(
    0,
    y0,
    0,
    0,
    R.ColliderDesc.cuboid(g.length / 2, 0.115, g.width / 2),
    g.mass,
  );
  const joints = [],
    legs = [];
  function joint(a, b, anchor, isKnee) {
    const j = sim.createImpulseJoint(
      R.JointData.revolute(anchor, V(0, h, 0), V(0, 0, 1)),
      a,
      b,
      true,
    );
    j.configureMotorModel(R.MotorModel.ForceBased);
    j.setLimits(...(isKnee ? [-2.25, -0.14] : [-0.6, 1.65]));
    joints.push({ a, b, j });
  }
  for (const front of [1, -1])
    for (const side of [1, -1]) {
      const x = front * hip * g.length,
        z = side * (g.width / 2 + 0.068);
      const upper = part(
        x + s,
        y0 - 0.025 - c,
        z,
        bend,
        R.ColliderDesc.capsule(h - 0.04, 0.04),
        0.58,
      );
      const lower = part(
        x + s,
        y0 - 0.025 - 3 * c,
        z,
        -bend,
        R.ColliderDesc.capsule(h - 0.03, 0.03),
        0.39,
      );
      const foot = sim.createCollider(
        R.ColliderDesc.ball(0.055)
          .setTranslation(0, -h, 0)
          .setFriction(1.6)
          .setCollisionGroups(groups)
          .setMass(0.08),
        lower,
      );
      joint(body, upper, V(x, -0.025, z), false);
      joint(upper, lower, V(0, -h, 0), true);
      legs.push({ upper, lower, foot });
    }
  let ticks = 0,
    energy = 0,
    fallen = false,
    stable = 0;
  function step(targetPose) {
    const time = ++ticks / 60,
      phase =
        2 * Math.PI * g.frequency * Math.pow(grav[world] / 8.1, 0.28) * time;
    const q = body.rotation(),
      vel = body.linvel(),
      ang = body.angvel();
    let drive = 1;
    const roll = 2 * (q.w * q.x + q.y * q.z),
      pitch = 2 * (q.w * q.z - q.x * q.y);
    if (fleet) {
      const p = body.translation(),
        yaw = Math.atan2(
          2 * (q.w * q.y - q.x * q.z),
          1 - 2 * (q.y * q.y + q.z * q.z),
        );
      const d = targetPose.yaw - yaw;
      drive = targetPose.walk ? 1 : 0;
      // Assisted trajectory tracking. Leave vertical dynamics and foot contact to Rapier.
      const vx = targetPose.vx + 8 * (targetPose.x - p.x),
        vz = targetPose.vz + 8 * (targetPose.z - p.z);
      body.setLinvel(V(clamp(vx, -2, 2), vel.y, clamp(vz, -2, 2)), true);
      body.setAngvel(
        V(
          -10 * roll,
          clamp(10 * Math.atan2(Math.sin(d), Math.cos(d)), -5, 5),
          -10 * pitch,
        ),
        true,
      );
    }
    const fault = test?.fault;
    if (fault && ticks === fault.tick) floor.setFriction(fault.friction);
    const strength = i => fault && ticks >= fault.tick && (i >> 1) === fault.leg
      ? (fault.mode === "leg" || i % 2 ? 0 : 1) : 1;
    const inputs = [
      Math.sin(phase),
      Math.cos(phase),
      fleet ? 0 : roll,
      fleet ? 0 : 2 * (q.w * q.z - q.x * q.y),
      vel.y,
      fleet ? 0 : ang.z * 0.2,
    ];
    const activations = [],
      targets = [];
    for (let i = 0; i < 8; i++) {
      const a = Math.tanh(
        inputs.reduce((sum, x, k) => sum + x * g.weights[i * 6 + k], 0),
      );
      activations.push(a);
      const side = [1, -1, -1, 1][i >> 1],
        rise = Math.max(0, -inputs[0] * side),
        ramp = drive * clamp((time - 0.1) * 1.8, 0, 1);
      const feedback =
        (i < 4 ? 1 : -1) * (inputs[3] + ang.z * 0.12) -
        (i % 4 < 2 ? 1 : -1) * (inputs[2] + ang.x * 0.12);
      const flex =
        bend +
        ramp * g.lift * 0.64 * rise +
        clamp(feedback * (world === "Earth" ? 0.47 : 0.58), -0.24, 0.24);
      const target =
        (i % 2 ? -2 * flex : flex + ramp * g.stride * inputs[1] * side) +
        a * 0.18;
      targets.push(target);
      joints[i].j.configureMotorPosition(target, 190 * strength(i), 5 * strength(i));
    }
    if (fleet) return read;
    if (test?.impulse && ticks === 120)
      body.applyImpulse(V(0, 0, test.impulse), true);
    if (crossing) {
      const [x, z, , h] = crossingObstacle(time, seed);
      crossing.setNextKinematicTranslation(V(x, ground(x, z) + h / 2, z));
    }
    sim.step();
    return read();
    function read() {
      // Estimate joint work from the force-based PD law at the end of the implicit step.
      const torques = joints.map(({ a, b }, i) => {
        const p = a.rotation(),
          r = b.rotation();
        const angle =
          2 *
          Math.atan2(
            p.w * r.z - p.z * r.w - p.x * r.y + p.y * r.x,
            p.w * r.w + p.x * r.x + p.y * r.y + p.z * r.z,
          );
        const av = a.angvel(),
          bv = b.angvel();
        const omega =
          (bv.x - av.x) * 2 * (p.x * p.z + p.y * p.w) +
          (bv.y - av.y) * 2 * (p.y * p.z - p.x * p.w) +
          (bv.z - av.z) * (1 - 2 * (p.x * p.x + p.y * p.y));
        const torque = strength(i) * (
          190 *
            Math.atan2(
              Math.sin(targets[i] - angle),
              Math.cos(targets[i] - angle),
            ) -
          5 * omega);
        energy += Math.abs(omega * torque) / 60;
        return torque;
      });
      const torso = pose(body),
        p = torso.position,
        r = torso.rotation;
      const up = 1 - 2 * (r.x * r.x + r.z * r.z);
      stable += Math.max(0, up);
      fallen ||= up < 0.45 || p.y - ground(p.x, p.z) < 0.22;
      let diagnostics;
      if (test) {
        const com = V(0, 0, 0);
        let mass = 0;
        for (const b of [body, ...legs.flatMap((l) => [l.upper, l.lower])]) {
          const m = b.mass(),
            center = b.worldCom();
          mass += m;
          for (const key of ["x", "y", "z"]) com[key] += center[key] * m;
        }
        for (const key of ["x", "y", "z"]) com[key] /= mass;
        const contacts = legs.map(({ foot }) => {
          let on = false;
          sim.contactPairsWith(foot, (other) =>
            sim.contactPair(foot, other, (m) => {
              for (let j = 0; j < m.numContacts(); j++)
                if (m.contactDist(j) <= 0.001 || m.contactImpulse(j) > 0)
                  on = true;
            }),
          );
          return on;
        });
        diagnostics = {
          com,
          contacts,
          tilt: (Math.acos(clamp(up, -1, 1)) * 180) / Math.PI,
          inputs,
        };
      }
      return {
        diagnostics,
        g,
        body: torso,
        legs: legs.map(({ upper, lower }) => ({
          upper: pose(upper),
          lower: pose(lower),
        })),
        time,
        distance: p.x,
        speed: body.linvel().x,
        energy,
        stability: (stable * 100) / ticks,
        fallen,
        activations,
        torques,
      };
    }
  }
  return { step, free: () => sim.free() };
}
