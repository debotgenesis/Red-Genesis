import { saveMissionRun } from "./economy.js";
import { outpost, sectors } from "./autonomy.js";
import { stages, signal, passed, loadRuns } from "./expedition.js";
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
    `<section class="expedition"><div class="expTop"><strong>Robot Neuroplasticity</strong><span class="micro">Leg failure · Gait recovery</span><a class="btn solid" href="#missions/plasticity">Test recovery</a></div></section><section class="expedition"><div class="expTop"><strong>Robot Intelligence Transfer</strong><span class="micro">64 units · Proof of Robot Learning</span><a class="btn solid" href="#missions/transfer">Run experiment</a></div></section><section class="expedition"><div class="expTop"><strong>Mars Rescue Lab</strong><span class="micro">Fixed vs adaptive squads</span><a class="btn solid" href="#missions/rescue">Compare squads</a></div></section><section class="expedition"><div class="expTop"><strong>Autonomous Robot Manufacturing</strong><span class="micro">4–64 quadrupeds</span><a class="btn solid" href="#missions/manufacturing">Open factory</a></div></section><section class="expedition"><div class="expTop"><strong>Autonomous Robot Evolution</strong><span class="micro">Inherited gaits · Mars trials</span><a class="btn solid" href="#missions/robot-evolution">Start evolution</a></div></section><section class="expedition"><div class="expTop"><strong>Autonomous Robot R&amp;D</strong><span class="micro">Prototype · Test · Manufacture</span><a class="btn solid" href="#missions/robot-rd">Open R&amp;D</a></div></section><section class="expedition">
      <div class="expTop"><strong>Mars Expedition Campaign</strong><a class="btn" href="#missions/civilization">Martian Civilization</a><span id="progress" class="micro"></span>
      <select id="stage" aria-label="Expedition mission"></select>${button("deploy", "Start campaign", "solid")}${button("patrol", "Free patrol")}</div>
      <div id="stages"></div><div id="brief"></div><output id="result" aria-live="polite"></output></section>
      <section class="expedition planetary">
        <div class="expTop"><strong>Planetary Autonomy</strong><span class="tag">Phase 04</span>
        <select id="zone" aria-label="Autonomy sector">${sectors.map(([name], i) => '<option value="' + i + '">' + name + "</option>").join("")}</select>
        ${button("autonomy", "Launch autonomy", "solid")}</div>
        <p>Collect ice and ore, restore four stranded rovers and supply two research stations. Each station needs one load of each material.</p>
        <output id="objectives" aria-live="polite"></output>
        <details id="ledger" hidden><summary>Mission log</summary><pre id="ops"></pre></details>
      </section>
      <div class="lab"><div class="group"><div class="panel group"><div class="between"><span class="tag" id="sector"></span><span class="micro" id="tick"></span></div><div class="swarmBar"><strong id="leader"></strong><label>Formation <select id="formation"><option value="auto">Adaptive</option><option value="spread">Spread</option><option value="compact">Compact</option></select></label><label><input id="links" type="checkbox" checked> Radio links</label></div><div id="space" style="height:clamp(310px,50vh,680px);overflow:hidden"></div><div class="between"><select id="cam" aria-label="Mission camera"><option value="squad">Squad</option><option value="all" selected>Full course</option>${units.map((u, i) => '<option value="' + i + '">Follow ' + u + "</option>").join("")}</select><small id="speedRead"></small><select aria-label="Playback speed" id="rate"><option value="1">1×</option><option value="2" selected>2×</option><option value="4">4×</option><option value="8">8×</option></select></div><small>Drag to orbit · Scroll to zoom · Amber cylinders move across the course</small><div class="between"><small id="coverage"></small><small id="packets"></small></div><details open><summary>Route editor</summary><canvas id="grid" width="1550" height="850" style="width:100%;cursor:crosshair" aria-label="Fleet routes with moving obstacles"></canvas></details><div class="between"><small>Shaded cells = scanned　■ Rock　 ◈ Moving hazard　 ◎ Destination</small><output id="reroutes"></output></div></div><p>Free patrol lets you click a cell to add or remove a rock. Each unit must reach its matching beacon without crossing another robot or a moving hazard.</p></div><aside class="group"><h3>Swarm telemetry</h3><div id="fleet" class="group"></div><div class="panel group"><span class="micro">Radio log</span><output id="radioLog"></output><small>Simulated onboard radios. In free patrol, toggle a radio to test leader handoff. Offline units retain safety routing. Battery estimates assume 100 kJ per robot. Mechanical health estimates use stability, work and falls.</small></div></aside></div><div class="panel group" style="margin-top:22px"><div class="between"><h3>Gait adaptation</h3>${button("train", "Train four robots", "solid")}</div><p id="training">Test six gait variants per unit on this course’s terrain seed. Keep the best fitness and replay the winning gait in the laboratory.</p><small>Four articulated robots share a physics world. Assisted steering and balance track the planned routes. Foot contacts, joints, rocks and moving hazards use 3D physics. Training compares six-second gait trials. Reset after training to apply new gaits.</small></div>`;
  const autonomyMode = -2;
  let campaign = -1,
    mission,
    sync;
  function objectives() {
    $("ledger").hidden = !mission;
    $("ops").textContent =
      mission?.events.join("\n") || "Awaiting first pickup";
    $("objectives").textContent = mission
      ? [
          blocked ? "Tracking lost" : mission.task,
          mission.collected + "/4 supplies",
          mission.powered.filter(Boolean).length + "/4 rovers",
          mission.built.filter(Boolean).length + "/2 stations",
        ].join("   ·   ")
      : "";
    sync?.();
  }
  const runs = loadRuns({ getItem: (k) => localStorage.getItem(k) });
  function menu(selected) {
    $("progress").textContent = runs.length + " / 10 complete · local";
    $("stage").replaceChildren();
    $("stages").replaceChildren();
    stages.forEach((s, i) => {
      const opt = new Option(
        String(i + 1).padStart(2, "0") +
          " / " +
          s.name +
          (runs[i] ? " ✓" : i > runs.length ? " · locked" : ""),
        i,
      );
      opt.disabled = i > runs.length;
      $("stage").add(opt);
      const segment = document.createElement("span");
      segment.className = runs[i] ? "cleared" : i === campaign ? "current" : "";
      segment.title = s.name;
      $("stages").append(segment);
    });
    $("stage").value = selected;
    $("patrol").hidden = campaign === -1;
    preview();
  }
  function preview() {
    const i = Number($("stage").value),
      s = stages[i];
    $("brief").textContent =
      s.brief +
      " Map " +
      s.coverage +
      " of 527 cells. Arrive with all four radios online by T+" +
      s.limit +
      "." +
      (runs[i]
        ? " Saved run · " +
          runs[i].cells +
          " cells in " +
          runs[i].ticks +
          " ticks."
        : "");
    $("deploy").textContent =
      (runs[i] ? "Replay " : campaign >= 0 ? "Launch " : "Start ") +
      String(i + 1).padStart(2, "0");
  }
  $("stage").onchange = preview;
  function launch(i) {
    if (i > runs.length || $("train").disabled) return;
    campaign = i;
    const stage = stages[i];
    const locked = i !== -1;
    seed =
      i === autonomyMode
        ? sectors[Number($("zone").value)][1]
        : (stage?.seed ?? active.seed);
    $("world").value = locked ? "Mars" : active.world;
    $("formation").value = stage?.mode ?? "auto";
    $("cam").value = "all";
    for (const id of ["world", "next", "formation"]) $(id).disabled = locked;
    $("grid").style.cursor = locked ? "default" : "crosshair";
    $("grid").closest("details").querySelector("summary").textContent =
      i === autonomyMode
        ? "Autonomy map · terrain locked"
        : stage
          ? "Campaign map · terrain locked"
          : "Route editor";
    $("training").textContent =
      "Train the squad on this terrain. Reset to apply the new gaits.";
    round = 0;
    squad();
    reset();
    menu(Math.max(0, i));
    toggleRun();
  }
  $("autonomy").onclick = () => launch(autonomyMode);
  $("deploy").onclick = () => launch(Number($("stage").value));
  $("patrol").onclick = () => launch(-1);
  function finishStage() {
    const s = stages[campaign];
    const run = {
      seed,
      ticks: t,
      cells: swarm.shared.size,
      arrivals: paths.filter((_, i) => reached(i)).length,
      online: swarm.stats.filter((x) => x.online).length,
    };
    const summary = run.cells + " cells · " + run.online + "/4 radios · T+" + t;
    if (blocked || !passed(s, run)) {
      $("result").textContent =
        "Retry " +
        s.name +
        " · " +
        summary +
        (blocked ? " · tracking lost" : "");
      return;
    }
    runs[campaign] = run;
    let saved = true;
    try {
      localStorage.setItem("r3d.mars.v1", JSON.stringify(runs));
    } catch {
      saved = false;
    }
    const final = campaign === stages.length - 1;
    if (final) view.colony(true);
    menu(final ? campaign : campaign + 1);
    $("result").textContent =
      (final ? "Genesis colony established" : s.name + " complete") +
      " · " +
      summary +
      (saved ? "" : " · session only");
  }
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
      (units[swarm.leader] || "No leader") +
      " / " +
      (mission ? mission.task : swarm.formation);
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
      !mission &&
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
    view.course(mission?.terrain ?? walls, paths);
  };
  function prepare() {
    sim?.free();
    view?.dispose();
    sim = fleet(bots, walls);
    view = arena($("space"), bots, colors);
    sync = mission ? view.outpost(mission) : null;
    view.course(mission?.terrain ?? walls, paths);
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
    coordinate(campaign >= 0 && signal(stages[campaign], t, swarm));
    blocked = frames.some((r, i) => {
      const p = r.body.position,
        g = coord(points[i]);
      return r.fallen || Math.hypot(p.x - g.x, p.z - g.z) > 0.45;
    });
    if (mission) {
      if (!blocked) {
        const next = mission.update(
          points,
          t,
          paths.map((_, i) => reached(i)),
        );
        if (next) {
          paths = next;
          count++;
        }
      }
      objectives();
      report();
    }
    view.course(mission?.terrain ?? walls, paths);
    if (blocked || paths.every((_, i) => reached(i))) {
      running = false;
      $("go").textContent = "Run again";
      if (campaign >= 0) finishStage();
      if (!blocked && mission?.phase === 3) {
        try {
          saveMissionRun({ sector: sectors.find(([, id]) => id === seed)[0], seed, ticks: t });
          $("ops").textContent += "\nRun saved for local bounty review.";
        } catch {
          note("Mission complete. Local storage could not save the bounty evidence.");
        }
      }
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
    if (mission) {
      c.save();
      c.font = "bold 21px monospace";
      c.textAlign = "center";
      c.textBaseline = "middle";
      const mark = (p, label, color) => {
        c.fillStyle = color;
        c.fillText(label, ...at(p));
      };
      mission.taken.forEach((taken, i) => {
        if (!taken)
          mark(
            mission.sites[i],
            i % 2 ? "ORE" : "ICE",
            i % 2 ? "#ffc843" : "#60e6ff",
          );
      });
      mission.rovers.forEach((p, i) =>
        mark(p, "R" + (i + 1), mission.powered[i] ? "#76ffae" : "#ff8064"),
      );
      mission.stations.forEach((p, i) =>
        mark(p, i ? "S" : "N", mission.built[i] ? "#76ffae" : "white"),
      );
      c.restore();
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
      $("dist" + i).textContent =
        (mission?.cargo[i] ? mission.cargo[i] + " · " : "") +
        (reached(i)
          ? "Arrived"
          : blocked
            ? "Stopped"
            : r.length - 1 + " ticks left");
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
    mission = campaign === autonomyMode ? outpost(seed) : null;
    walls = mission?.walls ?? field(seed);
    paths = mission ? mission.route(points, t) : team(points, t, walls);
    if (!paths) {
      walls.clear();
      paths = team(points, t, walls);
    }
    $("result").textContent = "";
    if (campaign >= 0) menu(campaign);
    $("sector").textContent =
      (mission
        ? "Mars / " + sectors.find((x) => x[1] === seed)[0]
        : campaign >= 0
          ? "Mars / " + stages[campaign].name
          : active.world) +
      " / Seed " +
      seed;
    $("go").textContent = "Run mission";
    swarm = createSwarm();
    prepare();
    objectives();
    coordinate(true);
    view.course(mission?.terrain ?? walls, paths);
    draw(performance.now());
  }
  function squad() {
    bots = units.map((name, i) => ({
      name,
      g: genome(42 + 17 * i),
      generation: 0,
      world: campaign !== -1 ? "Mars" : active.world,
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
      $("radio" + i).disabled = campaign !== -1;
      $("radio" + i).onclick = () => {
        swarm.radios[i] = !swarm.radios[i];
        swarm.log(
          units[i] + (swarm.radios[i] ? " connected" : " disconnected"),
        );
        coordinate(true);
        view.course(mission?.terrain ?? walls, paths);
      };
      $("view" + i).onclick = () => {
        choose(bots[i]);
        location.hash = "laboratory";
      };
    });
  }
  menu(Math.min(runs.length, 9));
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
  if (autoStart === "autonomy") launch(autonomyMode);
  else if (autoStart) toggleRun();
  canvas.onclick = (e) => {
    if (campaign !== -1) return;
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
    view.course(mission?.terrain ?? walls, paths);
    count++;
  };
  function finish(msg) {
    trainer?.terminate();
    trainer = null;
    $("training").textContent = msg;
    $("autonomy").disabled =
      $("train").disabled =
      $("deploy").disabled =
      $("patrol").disabled =
        false;
    $("next").disabled = campaign !== -1;
  }
  $("train").onclick = () => {
    $("autonomy").disabled =
      $("train").disabled =
      $("deploy").disabled =
      $("patrol").disabled =
      $("next").disabled =
        true;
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
