import * as T from "three";
const colors = [0xffb238, 0x61eaff, 0xbd94ff];
export function foundry(scene, mesh) {
  const bays = Array.from({ length: 4 }, (_, i) => {
    const x = i === 0 || i === 3 ? 3.3 : -3.3,
      z = i < 2 ? 3.3 : -3.3;
    mesh(new T.CylinderGeometry(1.2, 1.35, 0.24, 8), 0x332e30, x, 0.09, z);
    for (const side of [-1, 1])
      mesh(new T.BoxGeometry(0.18, 1.2, 0.48), 0xff7438, x + side, 0.65, z);
    const beam = mesh(
      new T.BoxGeometry(2.2, 0.16, 0.2),
      0xff7438,
      x,
      1.3,
      z,
      false,
    );
    const core = mesh(new T.BoxGeometry(0.86, 1, 0.58), 0xfcead1, x, 0.6, z);
    return { x, z, beam, core };
  });
  // Share a single draw call across all manufactured bodies and joints.
  const parts = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshStandardMaterial(),
    60 * 11,
  );
  parts.frustumCulled = false;
  scene.add(parts);
  const pose = new T.Object3D(),
    piece = new T.Object3D(),
    matrix = new T.Matrix4(),
    color = new T.Color();
  let count;
  function part(x, y, z, w, h, d, c, rotation = 0) {
    piece.position.set(x, y, z);
    piece.scale.set(w, h, d);
    piece.rotation.z = rotation;
    piece.updateMatrix();
    parts.setMatrixAt(
      count,
      matrix.multiplyMatrices(pose.matrix, piece.matrix),
    );
    parts.setColorAt(count++, color.setHex(c));
  }
  return (state, time, fleet) => {
    count = 0;
    bays.forEach(({ beam, core }, i) => {
      const active = (i - (state.births.length % 4) + 4) % 4 < state.queue;
      core.visible = active;
      core.scale.y = 0.1 + (0.8 * state.phase) / 20;
      core.position.y = 0.22 + core.scale.y / 2;
      beam.material.color.setHex(active ? 0x82ffcb : 0xff7438);
      beam.position.z =
        core.position.z + (active ? 0.65 * Math.sin(time * 4) : 0);
    });
    for (const { id, role, bay, born } of state.births) {
      const { x, z } = bays[bay],
        age = time - born;
      const lane = Math.floor(id / 12),
        k = ((age + lane * 5 + bay * 2) % 30) / 30;
      const progress = Math.min(1, age / 4);
      const run = (1 - Math.cos(2 * Math.PI * k)) / 2;
      // Separate radial lanes for extraction, transport and assembly.
      const angle = Math.PI / 4 + (lane - 2) * 0.266;
      const radius =
        role === 0
          ? 11.6 + 2.6 * run
          : role === 1
            ? 7.4 + 3 * run
            : 4.6 + 1.6 * run;
      const u = radius * Math.cos(angle),
        v = radius * Math.sin(angle);
      const sx = Math.sign(x),
        sz = Math.sign(z);
      const design = fleet?.[id + 4];
      const shape = design?.hip ? design.g : null;
      const height = shape ? shape.leg / 0.36 : 1;
      pose.scale.set(
        shape ? shape.length : 1,
        height,
        shape ? shape.width / 0.45 : 1,
      );
      const mount = (0.28 * (design?.hip ?? 0.4)) / 0.4;
      pose.position.set(
        x + (sx * u - x) * progress,
        0.38 * height,
        z + (sz * v - z) * progress,
      );
      pose.rotation.y =
        Math.atan2(-sz * Math.sin(angle), sx * Math.cos(angle)) +
        (k > 0.5 ? Math.PI : 0);
      pose.updateMatrix();
      part(0, 0, 0, 0.82, 0.26, 0.42, 0xf3e7d5);
      part(0.4, 0.02, 0, 0.22, 0.18, 0.34, 0x151820);
      part(0, 0.17, 0, 0.57, 0.09, 0.37, colors[role]);
      for (const a of [-1, 1])
        for (const b of [-1, 1]) {
          const g = fleet?.[id + 4].g;
          const step =
            (g?.stride ?? 0.48) *
            a *
            b *
            Math.sin((g ? 2 * Math.PI * g.frequency : 12) * time);
          part(
            a * mount,
            -0.08,
            b * 0.24,
            0.105,
            0.26,
            0.1,
            0x292223,
            0.55 + step,
          );
          part(
            a * mount + 0.06 + step * 0.24,
            -0.26,
            b * 0.24,
            0.09,
            0.24,
            0.09,
            0x211f20,
            -0.55 + step,
          );
        }
    }
    parts.count = count;
    parts.instanceMatrix.needsUpdate = true;
    if (parts.instanceColor) parts.instanceColor.needsUpdate = true;
  };
}
