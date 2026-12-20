import { createSwarm } from "./swarm.js";
import { arena } from "./fleet-view.js";
import { fleet, steps, coord, cell } from "./fleet.js";
import { team, units, key, hazards, field, width, height } from "./planner.js";
import { genome } from "./physics.js";
const colors = ["#ff4928", "#60e6ff", "#ffc843", "#ce9fff"];
export function missions({
  autoStart = false,
  box,
  active,
  choose,
  save,
  top,
  select,
  button,
  route,
  note,
}) {
  const $ = (id) => document.getElementById(id);
  box.innerHTML =
    top(
      "05 / Swarm intelligence",
      "Mission control",
      select() +
        button("next", "New course") +
        button("reset", "Reset") +
        button("go", "Run mission", "solid"),
    ) +
    `<div class="lab"><div class="group"><div class="panel group"><div class="between"><span class="tag" id="sector"></span><span class="micro" id="tick"></span></div><div class="swarmBar"><strong id="leader"></strong><label>Formation <select id="formation"><option value="auto">Adaptive</option><option value="spread">Spread</option><option value="compact">Compact</option></select></label><label><input id="links" type="checkbox" checked> Radio links</label></div><div id="space" style="height:clamp(310px,50vh,680px);overflow:hidden"></div><div class="between"><select id="cam" aria-label="Mission camera"><option value="squad">Squad</option><option value="all" selected>Full course</option>${units.map((u, i) => '<option value="' + i + '">Follow ' + u + "</option>").join("")}</select><small id="speedRead"></small><select aria-label="Playback speed" id="rate"><option value="1">1×</option><option value="2" selected>2×</option><option value="4">4×</option><option value="8">8×</option></select></div><small>Drag to orbit · Scroll to zoom · Amber cylinders move across the course</small><div class="between"><small id="coverage"></small><small id="packets"></small></div><details open><summary>Route editor</summary><canvas id="grid" width="1550" height="850" style="width:100%;cursor:crosshair" aria-label="Fleet routes with moving obstacles"></canvas></details><div class="between"><small>Shaded cells = scanned　■ Rock　 ◈ Moving hazard　 ◎ Destination</small><output id="reroutes"></output></div></div><p>Click a cell to add or remove a rock. Each unit must reach its matching beacon without crossing another robot or a moving hazard.</p></div><aside class="group"><h3>Swarm telemetry</h3><div id="fleet" class="group"></div><div class="panel group"><span class="micro">Radio log</span><output id="radioLog"></output><small>Simulated onboard radios. Toggle a radio to test leader handoff. Offline units retain safety routing. Battery estimates assume 100 kJ per robot. Mechanical health estimates use stability, work and falls.</small></div></aside></div><div class="panel group" style="margin-top:22px"><div class="between"><h3>Gait adaptation</h3>${button("train", "Train four robots", "solid")}</div><p id="training">Test six gait variants per unit on this course’s terrain seed. Keep the best fitness and replay the winning gait in the laboratory.</p><small>Four articulated robots share a physics world. Assisted steering and balance track the planned routes. Foot contacts, joints, rocks and moving hazards use 3D physics. Training compares six-second gait trials. Reset after training to apply new gaits.</small></div>`;
  let seed = active.seed,
    t,
    points,
    paths,
    walls,
    running = false,
    count,
    trail,
    raf,
    last,
    trainer,
    index,
    dead = false,
    bots,
    round = 0;
  const canvas = $("grid"),
    c = canvas.getContext("2d");
  let sim,
    view,
    frames,
    n = 0,
    acc = 0,
    queued = null,
    blocked = false;
  let swarm;
  function report() {
    $("leader").textContent =
      (units[swarm.leader] || "No leader") + " / " + swarm.formation;
    $("coverage").textContent =
      "Shared map · " + swarm.shared.size + " / " + width * height + " cells";
    $("packets").textContent = swarm.packets + " map messages";
    $("radioLog").textContent = swarm.events.join("\n");
    swarm.stats.forEach((r, i) => {
      $("health" + i).textContent =
        "Battery " +
        r.charge.toFixed(1) +
        "% · Health " +
        r.health.toFixed(1) +
        "%";
      $("radio" + i).textContent = swarm.radios[i]
        ? swarm.leader === i
          ? "Leader · on"
          : "Radio on"
        : "Radio off";
      $("radio" + i).setAttribute("aria-pressed", swarm.radios[i]);
    });
  }
  function coordinate(force = false) {
    const prev = swarm.formation,
      old = swarm.leader;
    swarm.mode = $("formation").value;
    swarm.sense(points, walls, frames, t);
    if (
      !blocked &&
      (force || prev !== swarm.formation || old !== swarm.leader || t % 6 === 0)
    ) {
      const from = n ? paths.map((r) => r[1] || r[0]) : points;
      const proposed = swarm.routes(from, t + (n ? 1 : 0), walls);
      if (!proposed) swarm.log("Holding last safe routes");
      else if (n) queued = proposed;
      else paths = proposed;
    }
    report();
  }
  $("formation").onchange = () => {
    coordinate(true);
    view.course(walls, paths);
  };
  function prepare() {
    sim?.free();
    view?.dispose();
    sim = fleet(bots, walls);
    view = arena($("space"), bots, colors);
    view.course(walls, paths);
    frames = sim.step(paths, 0, 0);
    n = 0;
    acc = 0;
    queued = null;
    blocked = false;
  }
  function reached(i) {
    const goal = coord(paths[i].at(-1)),
      p = frames[i].body.position;
    return (
      paths[i].length === 1 &&
      !frames[i].fallen &&
      Math.hypot(goal.x - p.x, goal.z - p.z) < 0.45
    );
  }
  function advance() {
    frames = sim.step(paths, t, ++n);
    if (n < steps) return;
    n = 0;
    t++;
    paths.forEach((r, i) => {
      if (r.length > 1) r.shift();
      points[i] = r[0];
      trail[i].push(r[0]);
    });
    if (queued) {
      paths = queued;
      queued = null;
    }
    coordinate();
    view.course(walls, paths);
    blocked = frames.some((r, i) => {
      const p = r.body.position,
        g = coord(points[i]);
      return r.fallen || Math.hypot(p.x - g.x, p.z - g.z) > 0.45;
    });
    if (blocked || paths.every((_, i) => reached(i))) {
      running = false;
      $("go").textContent = "Run again";
      if (blocked) note("Tracking lost. Reset or try a different gait.");
    }
  }
  const draw = (stamp) => {
    if (dead) return;
    if (running) {
      acc +=
        Math.min(0.12, (stamp - last) / 1000) * 60 * Number($("rate").value);
      while (acc >= 1 && running) {
        advance();
        acc--;
      }
    }
    last = stamp;
    view.render(
      frames,
      t + n / steps,
      $("cam").value,
      $("links").checked ? swarm : null,
    );
    $("speedRead").textContent =
      frames[0].time.toFixed(1) +
      " s · " +
      (frames.reduce((v, r) => v + r.energy, 0) / 1000).toFixed(2) +
      " kJ estimated";
    const at = ([x, y]) => [(x + 0.5) * 50, (y + 0.5) * 50];
    c.fillStyle = "#090909";
    c.fillRect(0, 0, 1550, 850);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        c.fillStyle = walls.has(key([x, y]))
          ? "#564942"
          : "rgba(172,94,65," +
            (0.11 + 0.06 * Math.sin(x * 0.62 + y * 0.77)) +
            ")";
        if (swarm.shared.has(key([x, y])))
          c.fillStyle = walls.has(key([x, y])) ? "#ae6950" : "#193332";
        c.fillRect(50 * x + 1, 50 * y + 1, 48, 48);
      }
    paths.forEach((r, i) => {
      c.strokeStyle = colors[i];
      c.lineWidth = 4;
      for (const line of [trail[i], r]) {
        c.setLineDash(line === r ? [9, 8] : []);
        c.beginPath();
        line.forEach((p) => c.lineTo(...at(p)));
        c.stroke();
      }
      c.setLineDash([]);
      c.beginPath();
      c.arc(...at(r.at(-1)), 19, 0, 7);
      c.stroke();
      const pos = frames[i].body.position,
        p = at([pos.x / cell + 15, pos.z / cell + 8]);
      c.fillStyle = colors[i];
      c.fillRect(p[0] - 18, p[1] - 16, 36, 32);
      c.fillStyle = "#000";
      c.font = "bold 24px monospace";
      c.fillText(units[i][0], p[0] - 7, p[1] + 8);
      $("dist" + i).textContent = reached(i)
        ? "Arrived"
        : blocked
          ? "Stopped"
          : r.length - 1 + " ticks left";
    });
    hazards(t + n / steps).forEach((p, i) => {
      c.save();
      c.translate(...at(p));
      c.rotate(Math.PI / 4);
      c.strokeStyle = "white";
      c.lineWidth = 3;
      c.strokeRect(-14, -14, 28, 28);
      c.fillStyle = "white";
      c.fillRect(-6, -6, 12, 12);
      c.restore();
    });
    $("tick").textContent =
      "T + " +
      t +
      " / " +
      paths.filter((_, i) => reached(i)).length +
      " of 4 arrived";
    $("reroutes").textContent =
      count +
      (count === 1 ? " replan" : " replans") +
      (queued ? " · queued" : "");
    raf = requestAnimationFrame(draw);
  };
  function reset() {
    cancelAnimationFrame(raf);
    running = false;
    t = count = 0;
    points = [2, 6, 10, 14].map((y) => [0, y]);
    trail = points.map((p) => [p]);
    walls = field(seed);
    paths = team(points, t, walls);
    if (!paths) {
      walls.clear();
      paths = team(points, t, walls);
    }
    $("sector").textContent = active.world + " / Seed " + seed;
    $("go").textContent = "Run mission";
    swarm = createSwarm();
    prepare();
    coordinate(true);
    view.course(walls, paths);
    draw(performance.now());
  }
  function squad() {
    bots = units.map((name, i) => ({
      name,
      g: genome(42 + 17 * i),
      generation: 0,
      world: active.world,
      parents: [],
      seed,
    }));
    $("fleet").innerHTML = units
      .map(
        (name, i) =>
          `<div class="panel group"><div class="between"><h3 style="color:${colors[i]}">${name}</h3><small id="dist${i}"></small></div><div class="between"><small id="fit${i}">Gait 00</small>${button("view" + i, "Open lab")}</div><small id="health${i}"></small><button class="btn radio" id="radio${i}" aria-label="Toggle ${name} radio"></button></div>`,
      )
      .join("");
    bots.forEach((b, i) => {
      $("radio" + i).onclick = () => {
        swarm.radios[i] = !swarm.radios[i];
        swarm.log(
          units[i] + (swarm.radios[i] ? " connected" : " disconnected"),
        );
        coordinate(true);
        view.course(walls, paths);
      };
      $("view" + i).onclick = () => {
        choose(bots[i]);
        location.hash = "laboratory";
      };
    });
  }
  squad();
  reset();
  $("world").onchange = (e) => {
    choose({ ...active, world: e.target.value });
    route();
  };
  $("reset").onclick = reset;
  $("next").onclick = () => {
    seed = (seed + 1) % 1000000;
    round = 0;
    squad();
    reset();
    $("training").textContent =
      "New terrain selected. Train the squad to compare gait fitness.";
  };
  function toggleRun() {
    if (blocked || paths.every((r) => r.length === 1)) reset();
    running = !running;
    cancelAnimationFrame(raf);
    last = performance.now();
    $("go").textContent = running ? "Pause" : "Resume";
    draw(last);
  }
  $("go").onclick = toggleRun;
  if (autoStart) toggleRun();
  canvas.onclick = (e) => {
    const p = [
        Math.floor((e.offsetX * width) / canvas.clientWidth),
        Math.floor((e.offsetY * height) / canvas.clientHeight),
      ],
      k = key(p);
    if ([0, 7, 15, 23, 30].includes(p[0]) || points.some((v) => key(v) === k))
      return note("Keep gates, moving tracks and occupied cells clear.");
    if (paths.some((r) => r[1] && key(r[1]) === k))
      return note("This cell is reserved for the current step.");
    const changed = new Set(walls);
    if (changed.has(k)) changed.delete(k);
    else changed.add(k);
    const plan = n
      ? swarm.routes(
          paths.map((r) => r[1] || r[0]),
          t + 1,
          changed,
        )
      : swarm.routes(points, t, changed);
    if (!plan) return note("No safe route found. Course unchanged.");
    if (n) queued = plan;
    else paths = plan;
    walls = changed;
    sim.edit(walls);
    swarm.log("Operator edited terrain");
    coordinate(true);
    view.course(walls, paths);
    count++;
  };
  function finish(msg) {
    trainer?.terminate();
    trainer = null;
    $("training").textContent = msg;
    $("train").disabled = $("next").disabled = false;
  }
  $("train").onclick = () => {
    $("train").disabled = $("next").disabled = true;
    index = 0;
    trainer = new Worker(new URL("./evolve.js", import.meta.url), {
      type: "module",
    });
    function run() {
      $("training").textContent =
        "Testing " + units[index] + " · " + (index + 1) + " / 4";
      trainer.postMessage({ ...bots[index], population: 6, mutation: 0.14 });
    }
    trainer.onerror = () => finish("Training worker unavailable");
    trainer.onmessage = async ({ data }) => {
      if (data.error) return finish(data.error);
      try {
        const b = bots[index],
          hash = await save(b);
        if (dead) return;
        const winner = {
          ...b,
          g: data.g,
          generation: b.generation + 1,
          parents: [hash],
        };
        await save(winner);
        if (dead) return;
        bots[index] = winner;
        $("fit" + index).textContent =
          "G" +
          winner.generation +
          " · " +
          data.scores[0].toFixed(2) +
          " → " +
          data.score.toFixed(2);
        if (++index < 4) run();
        else
          finish(
            "Round " +
              ++round +
              " complete. Fitness before and after selection is shown for each unit. All four winners are saved in Genomes.",
          );
      } catch (err) {
        if (!dead) finish(err.message);
      }
    };
    run();
  };
  return () => {
    dead = true;
    sim.free();
    view.dispose();
    cancelAnimationFrame(raf);
    trainer?.terminate();
  };
}
