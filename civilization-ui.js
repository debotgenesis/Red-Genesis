import { transferRun } from "./transfer-ui.js";
import { researchRun } from "./rd-ui.js";
import { training } from "./lineage-ui.js";
import * as T from "three";
import { robot, release } from "./scene.js";
import { genome } from "./physics.js";
import { colony, cycle } from "./civilization.js";

import { factory } from "./factory.js";
import { foundry } from "./factory-view.js";
export function civilization(
  box,
  top,
  manufacturing = false,
  evolving = false,
  research = false,
  transfer = null,
) {
  const key = manufacturing ? "r3d.factory.v1" : "r3d.civilization.v1";
  let start = Date.now(),
    saved = false;
  if (!evolving)
    try {
      const previous = Number(localStorage.getItem(key));
      if (previous > 0 && previous <= start) start = previous;
      localStorage.setItem(key, String(start));
      saved = true;
    } catch {}
  box.innerHTML =
    top(
      "Mission control / Mars",
      transfer ? "Robot Intelligence Transfer" : research
        ? "Autonomous Robot R&D"
        : evolving
          ? "Autonomous Robot Evolution"
          : manufacturing
            ? "Robot Manufacturing"
            : "Martian Civilization",
      (evolving
        ? '<a class="btn" href="#missions/manufacturing">Factory</a>'
        : manufacturing
          ? '<a class="btn" href="#missions/civilization">Civilization</a><a class="btn" href="#missions/robot-evolution">Start evolution</a>'
          : '<a class="btn" href="#missions/manufacturing">Open factory</a>') +
        '<a class="btn" href="#missions">Back to missions</a>',
    ) +
    `<div class="lab"><section class="panel group"><div class="between"><span class="tag">Ares basin / Fixed orbit</span><span class="mono" id="sol"></span></div>
 <div id="basin" style="width:min(100%,76vh);margin:auto;aspect-ratio:1.22;background:#21120e;overflow:hidden"></div>
 <div class="between"><span class="micro">Amber · Ore / Cyan · Ice</span><button id="speed" class="btn">Watch at 4×</button></div></section>
 <aside class="panel group">${manufacturing ? '<span class="tag">Assembly telemetry</span><h3 id="pop"></h3><progress id="population" max="64" style="width:100%;accent-color:#ff5522"></progress><div id="roles" class="mono"></div><div id="production"></div>' : '<span class="tag">Settlement telemetry</span>'}<h3 id="power"></h3><div id="inventory" class="mono"></div><p id="plan"></p><div class="group" id="crew"></div>
 ${manufacturing ? "<p>Four founders start with 12 charging stations. Each circuit delivers two ore and two ice, enough for one robot. Miner and hauler pairs add one of each per circuit. Every two assemblers open another bay, up to four.</p>" : "<p>Four robots share a depot. Two harvests supply four charging stations. Each new ring shortens the next supply route. After three rings, crews stockpile resources.</p>"}
 <small>Autonomous simulation · ${saved ? "Saved on this browser. Elapsed time counts while away." : "Session only. Storage unavailable."}</small></aside></div>`;
  const find = (id) => box.querySelector("#" + id);
  const host = find("basin"),
    renderer = new T.WebGLRenderer({ antialias: true });
  host.append(renderer.domElement);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-20, 20, 16.4, -16.4, 0.1, 120);
  camera.position.set(0, 52, 31);
  camera.lookAt(0, 0, 0);
  const resize = new ResizeObserver(() =>
    renderer.setSize(host.clientWidth, host.clientHeight),
  );
  resize.observe(host);
  const light = new T.DirectionalLight(0xffe3cb, 2.4);
  light.position.set(-9, 13, 4);
  scene.add(light, new T.HemisphereLight(0xffede1, 0x843929, 1.85));
  function mesh(geometry, color, x, y, z, lit = true) {
    const obj = new T.Mesh(
      geometry,
      lit
        ? new T.MeshStandardMaterial({ color, flatShading: true })
        : new T.MeshBasicMaterial({ color }),
    );
    obj.position.set(x, y, z);
    scene.add(obj);
    return obj;
  }
  const ground = new T.PlaneGeometry(54, 54, 90, 90).rotateX(-Math.PI / 2);
  const p = ground.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i);
    p.setY(
      i,
      -0.06 +
        Math.min(
          1,
          Math.max(
            0,
            (manufacturing
              ? (Math.hypot(x, z) - 14.8) * 16
              : Math.abs(x * z) - 38) / 40,
          ),
        ) *
          (0.55 +
            0.35 * Math.sin(x + z) +
            0.36 * Math.cos(z * 0.7) +
            0.3 * Math.sin(i * 32)),
    );
  }
  ground.computeVertexNormals();
  mesh(ground, 0xa85438, 0, 0, 0);
  const ring = (r, c, x, z) =>
    mesh(
      new T.RingGeometry(r - 0.055, r, 100).rotateX(-Math.PI / 2),
      c,
      x,
      0.01,
      z,
      false,
    );
  const rings = [5, 8, 11].map((r) => ring(r, 0xffb57d, 0, 0));
  for (let i = 0; i < 100; i++) {
    const x = Math.sin(i * 43) * 19,
      z = Math.cos(i * 13) * 17;
    if (manufacturing ? Math.hypot(x, z) > 15.6 : Math.abs(x * z) > 60)
      mesh(
        new T.DodecahedronGeometry(0.15 + (i % 7) * 0.095),
        0x58372e,
        x,
        0.6,
        z,
      );
  }
  mesh(new T.CylinderGeometry(1.2, 1.45, 0.42, 8), 0x312520, 0, 0.2, 0);
  mesh(new T.SphereGeometry(1.05, 12, 6), 0xffe2c4, 0, 0.39, 0);
  ring(1.6, 0xff5522, 0, 0);
  const colors = ["#ff7046", "#70eaff", "#ffd260", "#cca5ff"];
  const bots = colors.map((color, i) => {
    const a = (i * Math.PI) / 2 - Math.PI / 2,
      x = Math.cos(a),
      z = Math.sin(a);
    for (let k = 0; k < 9; k++)
      mesh(
        new T.OctahedronGeometry(0.36 + (k % 3) * 0.12),
        i % 2 ? 0x7bedff : 0xffac33,
        x * 14 + Math.sin(k * 5),
        0.26,
        z * 14 + Math.cos(k * 5),
      );
    const pads = [5, 8, 11].map((r) => [
      ring(1, color, x * r, z * r),
      mesh(
        new T.CylinderGeometry(0.73, 0.85, 0.15, 8),
        0x252427,
        x * r,
        0.03,
        z * r,
      ),
      mesh(
        new T.BoxGeometry(0.36, 0.85, 0.36),
        0xe0d6c2,
        x * r + 0.92,
        0.4,
        z * r,
      ),
      mesh(new T.SphereGeometry(0.16), color, x * r + 0.92, 0.92, z * r, false),
    ]);
    const g = genome(40 + i),
      b = robot(g),
      unit = new T.Group();
    scene.add(unit);
    unit.add(b.body, ...b.legs.flat());
    return { unit, b, g, pads, halo: ring(0.94, color, 0, 0) };
  });
  const assemble = manufacturing ? foundry(scene, mesh) : null;
  const run = transfer ? transferRun(box,transfer) : research
    ? researchRun(box)
    : evolving
      ? training(box.querySelector("aside.panel"))
      : null;
  if (run) find("speed").hidden = true;
  let speed = 1,
    last = Date.now(),
    elapsed = (last - start) / 1000,
    frame,
    prev = -1;
  find("speed").onclick = () => {
    speed = speed === 1 ? 4 : manufacturing && speed === 4 ? 16 : 1;
    find("speed").textContent =
      speed === 1
        ? "Watch at 4×"
        : manufacturing && speed === 4
          ? "Watch at 16×"
          : "Return to 1×";
  };
  function draw() {
    const now = Date.now();
    if (!run?.paused) elapsed += Math.max(0, now - last) * 0.001 * speed;
    last = now;
    const s = colony(elapsed + (manufacturing ? 9 * cycle : 0));
    const active = run?.state;
    const line = run
      ? (active?.line ?? factory(0))
      : manufacturing
        ? factory(elapsed)
        : null;
    if (run) {
      for (const birth of line.births)
        birth.born = run.births[birth.id] ??= elapsed;
      find("sol").textContent = active
        ? (transfer ? "Batch " : "Generation ") +
          active.generation +
          " / " +
          active.fleet.length +
          " units"
        : "Founders";
    }
    if (line) assemble(line, elapsed, active?.fleet);
    rings.forEach((r, i) => (r.visible = i < s.stations / 4));
    s.crews.forEach(({ x, z, heading, walking }, i) => {
      const { unit, b, g, pads, halo } = bots[i];
      pads.forEach((pad, j) =>
        pad.forEach((m) => (m.visible = j < s.stations / 4)),
      );
      halo.position.set(x, 0.13, z);
      unit.position.set(x, 0.05 + g.leg * 1.83, z);
      unit.rotation.y = heading;
      b.lidar.rotation.y = elapsed * 4;
      b.legs.forEach((pair, j) => {
        let u = j < 2 ? g.length * 0.39 : -g.length * 0.39,
          v = 0;
        const controller = active?.fleet[i].g;
        const step = walking
          ? Math.sin(
              elapsed * (controller ? controller.frequency * 2 * Math.PI : 13) +
                (j === 0 || j === 3 ? 0 : Math.PI),
            ) * (controller?.stride ?? 0.4)
          : 0;
        pair.forEach((leg, k) => {
          const angle = step + (k ? -0.42 : 0.42);
          const dx = Math.sin(angle) * g.leg,
            dy = -Math.cos(angle) * g.leg;
          leg.rotation.z = angle;
          leg.position.set(
            u + dx / 2,
            v + dy / 2,
            (j % 2 ? -1 : 1) * (g.width / 2 + 0.05),
          );
          u += dx;
          v += dy;
        });
      });
    });
    if (!run && prev !== Math.floor(elapsed)) {
      prev = Math.floor(elapsed);
      if (saved)
        try {
          const origin = Math.min(
            Number(localStorage.getItem(key)) || now,
            now - elapsed * 1000,
          );
          elapsed = (now - origin) / 1000;
          localStorage.setItem(key, String(origin));
        } catch {}
      find("sol").textContent =
        "Circuit " + (s.rounds + 1) + " / " + Math.ceil(cycle - s.phase) + "s";
      find("power").textContent = s.stations + " / 12 charging stations";
      find("inventory").textContent = s.stock + " ore · " + s.stock + " ice";
      find("plan").textContent =
        s.level === 3
          ? "All sectors powered. Building reserves."
          : s.building
            ? "Deploying ring " + (s.level + 1)
            : "Collecting supplies for ring " + (s.level + 1);
      if (line) {
        const total = 4 + line.births.length;
        find("pop").textContent = total + " / 64 robots";
        find("population").value = total;
        find("roles").innerHTML =
          '<span style="color:#ffb238">' +
          line.miners +
          ' miners</span> · <span style="color:#61eaff">' +
          line.haulers +
          ' haulers</span> · <span style="color:#bd94ff">' +
          line.assemblers +
          " assemblers</span>";
        find("inventory").textContent =
          line.ore + " ore · " + line.ice + " ice in reserve";
        find("production").textContent =
          line.births.length +
          " built · " +
          line.capacity +
          " / 4 bays online · " +
          speed +
          "×";
        find("plan").textContent =
          total === 64
            ? "Fleet complete · Stockpiling resources"
            : line.queue
              ? "Assembling " +
                line.queue +
                " · " +
                Math.ceil(20 - line.phase) +
                "s until deployment"
              : "Next delivery · +" +
                (2 + line.teams) +
                " ore / +" +
                (2 + line.teams) +
                " ice";
      }
      find("crew").innerHTML = s.crews
        .map(
          (b, i) =>
            `<div class="between"><strong style="color:${colors[i]}">${b.name}</strong><span>${b.task}</span><small>${b.battery}%</small></div>`,
        )
        .join("");
    }
    renderer.render(scene, camera);
    frame = requestAnimationFrame(draw);
  }
  draw();
  return () => {
    run?.stop();
    cancelAnimationFrame(frame);
    resize.disconnect();
    release(scene);
    renderer.dispose();
  };
}
