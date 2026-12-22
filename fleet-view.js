import * as T from "three";
import { scene, robot, release } from "./scene.js";
import { tile, coord } from "./fleet.js";
import { hazards } from "./planner.js";
export function arena(container, bots, colors) {
  const base = scene(container, bots[0].world, bots[0].seed, true);
  const { root } = base;
  const walls = new T.Group(),
    lines = new T.Group();
  root.add(walls, lines);
  const v = (...a) => new T.Vector3(...a);
  function mesh(geometry, color, lit = false, parent = root) {
    const m = new T.Mesh(
      geometry,
      lit
        ? new T.MeshStandardMaterial({ color, flatShading: true })
        : new T.MeshBasicMaterial({ color }),
    );
    m.castShadow = lit;
    parent.add(m);
    return m;
  }
  const ring = (radius, color) =>
    mesh(
      new T.RingGeometry(radius - 0.045, radius, 48).rotateX(-Math.PI / 2),
      color,
    );
  function colony() {
    for (let i = 0; i < 4; i++) {
      const { x, z } = coord([30, 14 - i * 4]);
      const dome = mesh(
        new T.SphereGeometry(1.85, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2),
        0xefe4d5,
        true,
      );
      dome.position.set(x + 3, 0, z);
      mesh(
        new T.CylinderGeometry(1.86, 1.86, 0.28, 12),
        colors[i],
      ).position.set(x + 3, 0.35, z);
      mesh(new T.CylinderGeometry(0.07, 0.07, 3), 0xaaaaaa, true).position.set(
        x + 3,
        1.5,
        z,
      );
      mesh(new T.SphereGeometry(0.21), colors[i]).position.set(x + 3, 3, z);
      if (i < 3)
        mesh(new T.BoxGeometry(0.85, 0.65, 9.2), 0xaaa29b, true).position.set(
          x + 3,
          0.3,
          z - 4.6,
        );
    }
  }
  const team = bots.map(({ g, name }, i) => {
    const b = robot(g);
    root.add(b.body, ...b.legs.flat());
    const beacon = ring(0.97, colors[i]);
    const { x, z } = coord([30, 14 - i * 4]);
    beacon.position.set(x, 0.07, z);
    const mast = mesh(new T.CylinderGeometry(0.06, 0.06, 2), colors[i]);
    mast.position.set(x, 1, z);
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#090909";
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = colors[i];
    ctx.fillRect(0, 0, 10, 64);
    ctx.font = "bold 41px monospace";
    ctx.textAlign = "center";
    ctx.fillText(name.toUpperCase(), 128, 47);
    const label = new T.Sprite(
      new T.SpriteMaterial({
        map: new T.CanvasTexture(canvas),
        depthTest: false,
        depthWrite: false,
      }),
    );
    label.renderOrder = 10;
    root.add(label);
    return { ...b, beacon, mast, label, halo: ring(0.81, colors[i]) };
  });
  function outpost(m) {
    const green = 0x66ffad;
    const place = (p) => {
      const group = new T.Group(),
        { x, z } = coord(p);
      root.add(group);
      group.position.set(x, 0, z);
      return group;
    };
    const loads = m.sites.map((p, i) => {
      const group = place(p);
      const color = i % 2 ? 0xffbd4d : 0x5ceaff;
      mesh(
        new T.BoxGeometry(1.1, 0.72, 0.94),
        0x22262e,
        true,
        group,
      ).position.y = 0.38;
      for (const x of [-0.36, 0.36])
        mesh(
          new T.BoxGeometry(0.13, 0.78, 1),
          color,
          false,
          group,
        ).position.set(x, 0.4, 0);
      return group;
    });
    const lamps = m.rovers.map((p) => {
      const group = place(p);
      mesh(new T.BoxGeometry(1.45, 0.56, 1), 0xb1afa8, true, group).position.y =
        0.52;
      for (const x of [-0.5, 0, 0.5])
        for (const z of [-0.58, 0.58])
          mesh(
            new T.CylinderGeometry(0.24, 0.24, 0.22, 12).rotateX(Math.PI / 2),
            0x191b21,
            true,
            group,
          ).position.set(x, 0.25, z);
      mesh(
        new T.CylinderGeometry(0.05, 0.05, 1),
        0xdbdad4,
        true,
        group,
      ).position.y = 1;
      const lamp = mesh(new T.SphereGeometry(0.25), 0xff4225, false, group);
      lamp.position.y = 1.5;
      return lamp;
    });
    const domes = m.stations.map((p) => {
      const group = place(p);
      mesh(
        new T.CylinderGeometry(1, 1, 0.23, 12),
        0x687680,
        true,
        group,
      ).position.y = 0.12;
      const dome = mesh(
        new T.SphereGeometry(0.98, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2),
        0xece9df,
        true,
        group,
      );
      dome.position.y = 0.22;
      mesh(
        new T.CylinderGeometry(0.99, 0.99, 0.12, 12),
        green,
        false,
        dome,
      ).position.y = 0.15;
      mesh(
        new T.CylinderGeometry(0.04, 0.04, 1.8),
        0xffffff,
        true,
        dome,
      ).position.y = 0.9;
      mesh(new T.SphereGeometry(0.18), green, false, dome).position.y = 1.8;
      return dome;
    });
    return () => {
      const taken = m.taken;
      team.forEach(({ beacon, mast }, i) => {
        loads[i].visible = !taken[i];
        lamps[i].material.color.set(m.powered[i] ? green : 0xff4225);
        mast.visible = false;
        beacon.visible = m.phase < 3;
        if (beacon.visible) {
          const { x, z } = coord(
            [m.sites, m.scouts, m.pads][m.phase][m.assigned[i]],
          );
          beacon.position.set(x, 0.07, z);
        }
      });
      domes.forEach((d, i) => (d.visible = m.built[i]));
    };
  }
  const moving = hazards(0).map(() => {
    const m = mesh(new T.CylinderGeometry(0.5, 0.54, 1.25, 12), 0x21222a, true);
    for (const y of [-0.42, 0, 0.42])
      mesh(
        new T.CylinderGeometry(0.55, 0.55, 0.09, 16),
        0xffcc44,
        false,
        m,
      ).position.y = y;
    return m;
  });
  function course(set, paths) {
    for (const g of [walls, lines]) {
      release(g);
      g.clear();
    }
    for (const k of set) {
      const { x, z } = tile(k),
        r = mesh(new T.DodecahedronGeometry(1), 0x49342e, true, walls);
      r.position.set(x, 0.44, z);
      r.scale.set(0.91, 0.82, 0.92);
      r.rotation.y = k;
    }
    paths.forEach((r, i) => {
      if (r.length < 2) return;
      const line = new T.Line(
        new T.BufferGeometry().setFromPoints(
          r.map((p) => {
            const { x, z } = coord(p);
            return v(x, 0.06, z);
          }),
        ),
        new T.LineDashedMaterial({
          color: colors[i],
          dashSize: 0.38,
          gapSize: 0.18,
        }),
      );
      line.computeLineDistances();
      lines.add(line);
    });
  }
  let previous = "",
    priorSize = 0;
  const radios = team.map(() => {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.BufferAttribute(new Float32Array(6), 3));
    const line = new T.Line(
      geo,
      new T.LineDashedMaterial({
        color: 0x86ebff,
        transparent: true,
        opacity: 0.9,
        dashSize: 0.6,
        gapSize: 0.32,
      }),
    );
    line.frustumCulled = false;
    root.add(line);
    return line;
  });
  function render(frames, time, mode, swarm) {
    radios.forEach((line, i) => {
      line.visible = !!swarm?.links.includes(i);
      if (!line.visible) return;
      const pos = line.geometry.attributes.position;
      [swarm.leader, i].forEach((j, k) => {
        const p = frames[j].body.position;
        pos.setXYZ(k, p.x, p.y + 0.32, p.z);
      });
      pos.needsUpdate = true;
      line.computeLineDistances();
    });
    const center = v();
    const sync = (mesh, p) => {
      mesh.position.copy(p.position);
      mesh.quaternion.copy(p.rotation);
    };
    frames.forEach(({ body, legs, time }, i) => {
      const b = team[i];
      sync(b.body, body);
      b.lidar.rotation.y = time * 5;
      legs.forEach(({ upper, lower }, j) => {
        sync(b.legs[j][0], upper);
        sync(b.legs[j][1], lower);
      });
      const p = b.body.position;
      center.addScaledVector(p, 0.25);
      b.halo.position.set(p.x, 0.061, p.z);
      b.label.position.set(p.x, p.y + (Number(mode) >= 0 ? 0.67 : 1.15), p.z);
    });
    hazards(time).forEach((p, i) => {
      const { x, z } = coord(p);
      moving[i].position.set(x, 0.62, z);
    });
    const wide = mode === "all",
      follow = Number(mode) >= 0;
    const spread = Math.max(
      ...team.map((b) => center.distanceTo(b.body.position)),
    );
    const ratio = Math.max(1, 1.55 / base.camera.aspect);
    const dir = wide
      ? v(0, 68, 35).multiplyScalar(ratio)
      : follow
        ? v(3.2, 1.8, 3.4)
        : v(-1, 0.57, 0.19)
            .normalize()
            .multiplyScalar((spread * 1.46 + 3) * ratio);
    if (wide) center.set(0, 0, 0);
    if (follow) center.copy(team[+mode].body.position);
    team.forEach((b, i) => {
      b.label.visible = !follow || i === +mode;
      const size = Math.min(
        5,
        Math.max(1, base.camera.position.distanceTo(b.label.position) * 0.084),
      );
      b.label.scale.set(size, size / 4, 1);
    });
    if (mode === "squad" && previous === mode)
      base.camera.position.addScaledVector(
        base.camera.getWorldDirection(v()),
        priorSize - dir.length(),
      );
    priorSize = dir.length();
    base.display(center, previous === mode ? null : dir);
    previous = mode;
  }
  return { render, course, colony, outpost, dispose: () => base.dispose() };
}
