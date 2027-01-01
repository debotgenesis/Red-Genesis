import {arena} from "./arena/view.js";
import { premium } from "./premium.js";
import "./style.css";
import { init, create, limits, valid, genome, breed } from "./physics.js";
import { evaluate } from "./evolve.js";
import * as chain from "./chain.js";
const $ = (id) => document.getElementById(id),
  html = (id, v) => ($(id).innerHTML = v),
  txt = (id, v) => ($(id).textContent = v);
const times = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join(""),
  fmt = (v) => v.toFixed(2),
  short = (s) => s.slice(0, 6) + "…" + s.slice(-4);
const worlds = ["Mars", "Moon", "Earth"],
  box = $("workspace");
let timer,
  user,
  cleanup = () => {},
  version = 0;
function note(v) {
  txt("notice", v);
  $("notice").hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => ($("notice").hidden = true), 5500);
}
function bind(id, fn) {
  $(id).onclick = async (e) => {
    try {
      await fn(e);
    } catch (err) {
      note(err.message);
    }
  };
}
function modal(s) {
  html("modal", '<div class="group">' + s + "</div>");
  $("dialog").showModal();
}
const close = () => $("dialog").close();
bind("close", close);
bind("hamb", () => $("nav").classList.toggle("open"));
window.addEventListener("r3d-disconnect", () => {
  user = null;
  txtWallet("Connect wallet");
});
function txtWallet(s) {
  document.querySelector("#wallet span").textContent = s;
}
async function connect() {
  user = await chain.connect();
  txtWallet(short(user));
}
bind("wallet", async () => {
  if (!user) return connect();
  modal(
    `<h3>Solana mainnet</h3><code>${user}</code><button class="btn" id="disconnect">Disconnect</button>`,
  );
  bind("disconnect", () => {
    close();
    return chain.disconnect();
  });
});
const fresh = () => ({
  name: "R3D-01",
  g: genome(),
  world: "Mars",
  seed: 42,
  generation: 0,
  parents: [],
});
let active = JSON.parse(localStorage.getItem("robot") || "null") || fresh(),
  library = JSON.parse(localStorage.getItem("library") || "{}");
function persist() {
  localStorage.setItem("robot", JSON.stringify(active));
}
function record(a) {
  const { metrics: m, score } = evaluate(a.g, a.world, a.seed);
  return {
    ...a,
    metrics: {
      distance: m.distance,
      energy: m.energy,
      stability: m.stability,
      score,
      speed: m.speed,
    },
  };
}
async function save(a = active) {
  const r = record(a),
    h = await chain.fingerprint(r);
  library[h] = r;
  localStorage.setItem("library", JSON.stringify(library));
  return h;
}
function choose(a) {
  active = structuredClone(a);
  delete active.metrics;
  persist();
}
const link = (s) =>
  `<a class="link" target="_blank" rel="noopener" href="https://explorer.solana.com/tx/${s}">View transaction</a>`;
html(
  "globe",
  `<g transform="rotate(27)"><circle r="48"/>${times(5, (i) => `<ellipse rx="${i * 10 + 5}" ry="48"/>`)}${times(9, (i) => `<ellipse cy="${(i - 4) * 10}" rx="${Math.sqrt(2304 - 100 * (i - 4) ** 2)}" ry="4"/>`)}</g>`,
);
html(
  "slides",
  worlds
    .map((w) => `<button aria-label="${w}" title="${w}"></button>`)
    .join(""),
);
[...$("slides").children].forEach(
  (b, i) =>
    (b.onclick = () => {
      active.world = worlds[i];
      persist();
      home();
    }),
);
function home() {
  const i = worlds.indexOf(active.world),
    img = $("planet");
  img.classList.remove("show");
  img.onload = () => img.classList.add("show");
  img.src = "/" + active.world + ".png";
  document.querySelector(".annotation").style.visibility = i
    ? "hidden"
    : "visible";
  Object.assign($("lens").style, {
    left: [52.52, 65, 50.8][i] + "%",
    top: [28.6, 30, 28.4][i] + "%",
  });
  txt(
    "where",
    ["the Martian frontier.", "the lunar surface.", "Earth’s rocky terrain."][
      i
    ],
  );
  txt("gravity", [3.71, 1.62, 9.81][i] + " m/s²");
  txt("slideLabel", "0" + (i + 1) + " / 03");
  [...$("slides").children].forEach((b, k) =>
    b.classList.toggle("active", k === i),
  );
  txt("generation", String(active.generation).padStart(4, "0"));
  txt(
    "robotId",
    active.name.length > 9 ? active.name.slice(0, 8) + "…" : active.name,
  );
  const sim = create(active.g, active.world, active.seed),
    fs = Array.from({ length: 360 }, () => sim.step());
  sim.free();
  txt("stability", fs.at(-1).stability.toFixed(1) + "%");
  html(
    "bars",
    times(18, (j) => {
      const h =
        4 +
        Math.min(55, (fs[19 + j * 20].energy / (fs.at(-1).energy || 1)) * 55);
      return `<rect x="${6 * j}" width="4" height="${h}" y="${60 - h}" fill="#ff3016"/>`;
    }),
  );
  html(
    "wave",
    `<polyline fill="none" stroke="#ff3016" stroke-width="2" points="${times(160, (j) => j + "," + (30 - 28 * fs[j * 2].activations[0]) + " ")}"/>`,
  );
  const d = $("dust");
  d.width = 1600;
  d.height = 700;
  const c = d.getContext("2d");
  let raf;
  function draw(t) {
    c.clearRect(0, 0, 1600, 700);
    c.fillStyle = i ? "#ffffff88" : "#ffb48988";
    for (let n = 1; n < 130; n++) {
      c.beginPath();
      c.arc(
        (n ** 3 + t * 0.01 * ((n % 6) + 1)) % 1600,
        330 + ((n * 71) % 370) + 10 * Math.sin(t / 1300 + n),
        0.4 + (n % 4) * 0.37,
        0,
        7,
      );
      c.fill();
    }
    raf = requestAnimationFrame(draw);
  }
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) draw(0);
  cleanup = () => cancelAnimationFrame(raf);
}
const top = (tag, title, buttons = "") =>
  `<div class="topline between"><div><div class="tag">${tag}</div><h2>${title}</h2></div><div class="row">${buttons}</div></div>`;
const button = (id, label, cls = "btn") =>
  `<button id="${id}" class="${cls}">${label}</button>`;
function select() {
  return `<select aria-label="Environment" id="world">${worlds.map((w) => `<option ${w === active.world ? "selected" : ""}>${w}</option>`).join("")}</select>`;
}
function plot(values) {
  const lo = Math.min(...values),
    hi = Math.max(...values);
  return `<svg viewBox="0 0 320 100" preserveAspectRatio="none" class="chart">${times(5, (i) => `<path stroke="#333" d="M0 ${10 + i * 20}h320"/>`)}<polyline stroke="#ff452b" stroke-width="2" fill="none" points="${values.map((v, i) => [(i * 320) / Math.max(1, values.length - 1), 90 - (80 * (v - lo)) / (hi - lo || 1)].join(",")).join(" ")}"/></svg>`;
}

async function lab(evo, v, auto) {
  const { scene } = await import("./scene.js");
  if (v !== version) return;
  const heading = top(
    "R3D / " + (evo ? "02   Selection" : "01   Mechanics"),
    evo ? "Evolution" : "Laboratory",
    select() +
      button("save", "Save genome") +
      `<a class="solid" href="#${evo ? "laboratory" : "evolution"}">${evo ? "Edit robot" : "Evolve genome"}</a>`,
  );
  const menu = (id, title, items) =>
    `<select id="${id}" aria-label="${title}">${items.map(([key, name]) => `<option value="${key}">${name}</option>`).join("")}</select>`;
  const joints = [
    "Front left",
    "Front right",
    "Rear left",
    "Rear right",
  ].flatMap((side) => [side + " hip", side + " knee"]);
  const toolbar = `<div class="row instrument">${menu("course", "Test course", [
    ["terrain", "Open terrain"],
    ["barriers", "Obstacle course"],
    ["ascent", "Rocky ascent"],
    ["stairs", "Stair climb"],
    ["rough", "Uneven terrain"],
    ["indoor", "Indoor facility"],
  ])}${menu("mode", "Diagnostic view", [
    ["standard", "Chassis"],
    ["xray", "X-ray"],
    ["heat", "Torque heatmap"],
    ["balance", "Balance & contacts"],
  ])}${menu("slow", "Playback speed", [
    [1, "1× speed"],
    [0.5, "0.5× speed"],
    [0.25, "0.25× speed"],
    [0.1, "0.1× speed"],
  ])}</div>`;
  const instruments = `<div class="panel group"><div class="between"><h3>Joint inspector</h3>${menu(
    "joint",
    "Actuator",
    joints.map((s, i) => [i, s]),
  )}</div><div class="between"><output id="torque"></output><small id="contact"></small></div><small id="legend"></small></div><div class="panel group"><div class="between"><h3>Disturbance test</h3><output id="strength">4 N·s</output></div><input type="range" id="force" aria-label="Lateral impulse" min="1" max="20" value="4"><div class="row">${button("push", "Apply lateral impulse", "solid")}${button("clearTest", "Clear")}</div><p id="recovery"></p><small>Impulse at 2 s. Recovery requires 0.5 s continuously within 8° of upright after exceeding 8°. Genome scores use undisturbed open terrain.</small></div>`;
  const editor = `<h3>Robot design</h3><label>Terrain seed <input id="seed" type="number" min="0" max="999999" value="${active.seed}"></label>${Object.entries(
    limits,
  )
    .map(
      ([key, [min, max]], i) =>
        `<label><span class="between">${["Body length", "Body width", "Leg segment", "Body mass", "Frequency", "Stride", "Lift"][i]}<output id="o${key}">${fmt(active.g[key])}</output></span><input type="range" min="${min}" max="${max}" step=".01" value="${active.g[key]}" id="${key}"></label>`,
    )
    .join(
      "",
    )}${button("random", "Generate new robot")}${button("reset", "Restore R3D-01")}`;
  const settings = `<a class="btn" href="#train">Train-to-Burn · 0.01 SOL</a><h3>Natural selection</h3>${["Population", "Generations", "Mutation %"].map((s, i) => `<label class="between">${s}<input style="width:88px" id="p${i}" type="number" min="${[2, 1, 0][i]}" max="${[64, 50, 100][i]}" required value="${[8, 5, 10][i]}"></label>`).join("")}${button("run", "Start evolution", "solid")}<p id="status">The highest scoring robot seeds the next generation.</p><div class="micro">Best fitness</div><div id="fitness"></div><div class="list scroll" id="history"></div>`;
  box.innerHTML =
    heading +
    `<div class="lab"><div class="group">${evo ? "" : toolbar}<div class="view"><div id="model"></div><div class="hud"><div class="between"><span class="micro" id="id"></span><select id="angle" aria-label="View"><option>front</option><option>side</option><option>overhead</option><option>orbit</option>${evo ? "" : '<option value="track">Cinematic</option><option value="optic">Robot camera</option><option value="joint">Joint close-up</option>'}</select></div><div class="between">${button("pause", "Pause")}<span id="clock" class="mono"></span></div></div></div><input aria-label="Replay" type="range" id="seek" min="0" max="359"><div class="stats">${["Distance", "Speed", "Stability", "Est. work"].map((s, i) => `<div><span class="micro">${s}</span><strong id="m${i}"></strong></div>`).join("")}</div>${evo ? "" : instruments}<div class="split"><div class="panel group"><h3>Neural drive</h3>${evo ? "" : '<canvas id="net" width="520" height="210" style="width:100%"></canvas>'}<div class="bars">${times(8, (i) => `<i id="a${i}"></i>`)}</div><small>Absolute activation / 8 motor channels</small></div><div class="panel group"><div class="between"><h3>Displacement</h3><output id="result"></output></div><div id="trace"></div></div></div></div><aside class="panel group">${evo ? settings : editor}<small>Rapier physics · 60 Hz · 6 s per trial<br>Drag to rotate the camera. Scroll to zoom.</small></aside></div>`;
  let frames,
    pos = 0,
    playing = true,
    raf,
    last = performance.now(),
    worker,
    remaining,
    history = [];
  let impulse = 0;
  const newScene = () =>
    scene(
      $("model"),
      active.world,
      active.seed,
      false,
      evo ? null : $("course").value,
    );
  let renderer = newScene();
  const ctx = evo ? null : $("net").getContext("2d");
  function telemetry(f) {
    const { tilt, contacts, inputs } = f.diagnostics;
    txt(
      "contact",
      contacts.filter(Boolean).length +
        " / 4 feet grounded · " +
        tilt.toFixed(1) +
        "° tilt",
    );
    txt("torque", fmt(f.torques[+$("joint").value]) + " N·m estimated");
    const key = $("mode").value;
    txt(
      "legend",
      {
        heat: "Estimated load · Blue 0 to red 25+ N·m",
        balance: "Cyan center of mass · Green contact · Red airborne",
        xray: "Cyan markers indicate the eight joint axes.",
        standard: "Select a joint to see it up close.",
      }[key],
    );
    ctx.clearRect(0, 0, 520, 210);
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < 6; j++) {
        const signal = inputs[j] * f.g.weights[i * 6 + j];
        ctx.strokeStyle = signal > 0 ? "#ff5937" : "#6cb9ff";
        ctx.globalAlpha = Math.min(1, 0.08 + Math.abs(signal) * 12);
        ctx.beginPath();
        ctx.moveTo(28, 15 + j * 36);
        ctx.lineTo(490, 14 + i * 26);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    [inputs, f.activations].forEach((arr, k) =>
      arr.forEach((a, j) => {
        ctx.fillStyle = a > 0 ? "#ff5937" : "#6cb9ff";
        ctx.beginPath();
        ctx.arc(
          k ? 490 : 28,
          k ? 14 + j * 26 : 15 + j * 36,
          4 + Math.min(7, Math.abs(a) * 8),
          0,
          7,
        );
        ctx.fill();
      }),
    );
  }
  cleanup = () => {
    cancelAnimationFrame(raf);
    worker?.terminate();
    renderer.dispose();
  };
  function replay() {
    const sim = create(
      active.g,
      active.world,
      active.seed,
      null,
      evo ? null : { course: $("course").value, impulse },
    );
    frames = Array.from({ length: 360 }, () => sim.step());
    sim.free();
    if (!evo) {
      const after = frames.slice(119);
      const peak = Math.max(...after.map((f) => f.diagnostics.tilt));
      let first = after.findIndex((f) => f.diagnostics.tilt > 8),
        settled = -1,
        stable = 0;
      if (first >= 0)
        for (let i = first; i < after.length; i++) {
          stable = after[i].diagnostics.tilt <= 8 ? stable + 1 : 0;
          if (stable >= 30) {
            settled = i;
            break;
          }
        }
      txt(
        "recovery",
        impulse
          ? impulse +
              " N·s · Peak tilt " +
              peak.toFixed(1) +
              "° · " +
              (frames.at(-1).fallen
                ? "Fall recorded"
                : first < 0
                  ? "Stayed upright"
                  : settled < 0
                    ? "No recovery within trial"
                    : "Recovered after " + fmt(settled / 60) + " s")
          : "Run a controlled sideways push against the torso.",
      );
    }
    pos = 0;
    last = performance.now();
    txt("id", active.name + " / GEN " + active.generation);
    html("trace", plot(frames.map((f) => f.distance)));
    txt("result", fmt(frames[359].distance) + " m");
    persist();
  }
  replay();
  function tick(t) {
    if (playing)
      pos =
        (pos + Math.max(0, t - last) * 0.06 * (evo ? 1 : +$("slow").value)) %
        360;
    last = t;
    const f = frames[Math.floor(pos)];
    if (!evo) telemetry(f);
    renderer.update(
      f,
      evo ? "standard" : $("mode").value,
      evo ? 0 : +$("joint").value,
    );
    $("seek").value = Math.floor(pos);
    txt("clock", fmt(f.time) + " / 6.00 s");
    [
      fmt(f.distance) + " m",
      fmt(f.speed) + " m/s",
      fmt(f.stability) + "%",
      fmt(f.energy) + " J",
    ].forEach((s, i) => txt("m" + i, s));
    f.activations.forEach(
      (x, i) => ($("a" + i).style.height = Math.abs(x) * 100 + "%"),
    );
    raf = requestAnimationFrame(tick);
  }
  tick(last);
  $("angle").onchange = (e) => renderer.view(e.target.value);
  function play(b) {
    playing = b;
    txt("pause", b ? "Pause" : "Play");
  }
  bind("pause", () => play(!playing));
  $("seek").oninput = (e) => {
    play(false);
    pos = +e.target.value;
  };
  $("world").onchange = (e) => {
    active.world = e.target.value;
    persist();
    route();
  };
  bind("save", async () => {
    await save();
    note("Saved in Genomes");
  });
  if (!evo) {
    $("course").onchange = () => {
      renderer.dispose();
      renderer = newScene();
      renderer.view($("angle").value);
      replay();
      play(true);
    };
    $("joint").onchange = () => {
      $("angle").value = "joint";
      renderer.view("joint");
    };
    $("force").oninput = (e) => txt("strength", e.target.value + " N·s");
    bind("push", () => {
      impulse = +$("force").value;
      replay();
      pos = 84;
      play(true);
    });
    bind("clearTest", () => {
      impulse = 0;
      replay();
      play(true);
    });
    $("seed").onchange = (e) => {
      if (e.target.value && e.target.checkValidity()) {
        active.seed = +e.target.value;
        route();
      } else e.target.value = active.seed;
    };
    for (const key in limits) {
      $(key).oninput = (e) => txt("o" + key, fmt(+e.target.value));
      $(key).onchange = (e) => {
        active.g[key] = +e.target.value;
        replay();
      };
    }
    bind("random", () => {
      const n = crypto.getRandomValues(new Uint32Array(1))[0];
      choose({
        ...fresh(),
        world: active.world,
        seed: active.seed,
        g: genome(n),
        name: "R3D-" + n.toString(16).slice(0, 5),
      });
      route();
    });
    bind("reset", () => {
      choose(fresh());
      route();
    });
    return;
  }
  const inputs = [0, 1, 2].map((i) => $("p" + i));
  function stop(message) {
    worker?.terminate();
    worker = null;
    inputs.forEach((el) => (el.disabled = false));
    txt("run", "Start evolution");
    txt("status", message);
  }
  function log(score) {
    history.push(score);
    html("fitness", plot(history));
    $("history").insertAdjacentHTML(
      "afterbegin",
      `<div class="entry between">Gen ${active.generation}<output>${fmt(score)}</output></div>`,
    );
  }
  async function start() {
    if (worker) return stop("Stopped. Best completed generation retained.");
    if (!inputs.every((i) => i.reportValidity())) return;
    const [population, n, m] = inputs.map((el) => +el.value);
    remaining = n;
    inputs.forEach((i) => (i.disabled = true));
    const w = (worker = new Worker(new URL("./evolve.js", import.meta.url), {
      type: "module",
    }));
    txt("run", "Stop evolution");
    if (!history.length) log(record(active).metrics.score);
    const next = () => {
      txt(
        "status",
        "Evaluating " +
          population +
          " robots · " +
          (n - remaining + 1) +
          " / " +
          n,
      );
      w.postMessage({ ...active, population, mutation: m / 100 });
    };
    w.onerror = (e) => stop(e.message || "Worker unavailable");
    w.onmessage = async ({ data }) => {
      if (data.error) return stop(data.error);
      try {
        const hash = await save();
        if (w !== worker) return;
        choose({
          ...active,
          g: data.g,
          parents: [hash],
          generation: active.generation + 1,
        });
        replay();
        log(data.score);
        await save();
        if (w !== worker) return;
        if (--remaining) next();
        else stop("Complete. Best genomes saved in Genomes.");
      } catch (e) {
        if (worker === w) stop(e.message);
      }
    };
    next();
  }
  bind("run", start);
  if (auto) start();
}
async function receipt(task) {
  try {
    const sig = await task();
    modal("<h3>Registration finalized</h3>" + link(sig));
    if (location.hash === "#genomes") route();
  } catch (e) {
    modal(
      '<h3>Registration status</h3><p id="err"></p>' +
        (e.signature
          ? link(e.signature) + button("retry", "Verify again")
          : ""),
    );
    txt("err", e.message);
    if (e.signature)
      bind("retry", () => receipt(() => chain.resume(e.signature)));
  }
}
function publish(r, h) {
  modal(
    `<h3>Register on Solana mainnet</h3><p>Publish ${r.name} to this server’s registry. Your wallet signs a permanent fingerprint memo. Only the network fee applies.</p><label>Optional supporter price in SOL <input id="listingPrice" inputmode="decimal" placeholder="0.01"></label><code>${h}</code>${button("approve", "Review in wallet", "solid")}`,
  );
  bind("approve", async () => {
    await connect();
    $("approve").disabled = true;
    const price = $("listingPrice").value.trim() || undefined;
    await receipt(() =>
      chain.register(r, (sig) =>
        modal("<h3>Waiting for finalization</h3>" + link(sig)),
        price,
      ),
    );
  });
}
async function genomes(v) {
  const id = await save();
  if (v !== version) return;
  box.innerHTML =
    top(
      "03   /   Genetic archive",
      "Genomes",
      button("import", "Import JSON") + button("cross", "Crossbreed", "solid"),
    ) +
    `<input type="file" id="file" accept=".json" hidden><div class="split"><div class="group"><h3>Local collection</h3><div class="list scroll" id="records"></div><h3>Solana registry</h3><div id="public" class="group">Loading…</div></div><div id="info" class="panel group"></div></div>`;
  const collection = { ...library };
  const entries = Object.entries(library).reverse();
  function inspect(h) {
    const r = collection[h],
      m = record(r).metrics;
    html(
      "info",
      `<div class="tag">Gen ${r.generation} / ${r.world} / Seed ${r.seed}</div><h3>${r.name}</h3><code>${h}</code><p>Local test · ${fmt(m.distance)} m · ${fmt(m.stability)}% stable · ${fmt(m.energy)} J · Fitness ${fmt(m.score)}</p><div class="row">${button("load", "Replay") + button("export", "Export JSON") + button("publish", "Register on Solana", "solid")}</div><h3>Lineage</h3><div id="parents" class="scroll"></div><details><summary>Genome & recorded metrics</summary><pre style="white-space:pre-wrap">${JSON.stringify(r, null, 2)}</pre></details>`,
    );
    const seen = new Set();
    function tree(key) {
      const x = collection[key];
      if (!x || seen.has(key)) return "<code>" + short(key) + "</code>";
      seen.add(key);
      return `<div class="record"><button class="link" data-key="${key}">${x.name} · G${x.generation} · ${short(key)}</button>${x.parents.map(tree).join("")}</div>`;
    }
    html("parents", tree(h));
    $("parents").onclick = (e) => {
      if (e.target.dataset.key) inspect(e.target.dataset.key);
    };
    bind("load", () => {
      choose(r);
      location.hash = "laboratory";
    });
    bind("publish", () => publish(r, h));
    bind("export", () => {
      const a = document.createElement("a");
      a.href =
        "data:application/json;charset=utf-8," +
        encodeURIComponent(JSON.stringify(r));
      a.download = r.name + ".json";
      a.click();
    });
  }
  html(
    "records",
    entries
      .map(
        ([h, r]) =>
          `<button class="entry between" data-key="${h}">${r.name} · G${r.generation}<small>${r.world} / ${short(h)}</small></button>`,
      )
      .join(""),
  );
  $("records").onclick = (e) => {
    inspect(e.target.closest("button").dataset.key);
    $("info").scrollIntoView({ block: "nearest" });
  };
  inspect(id);
  bind("cross", () => {
    if (entries.length < 2)
      return note("Save a second genome in the laboratory first.");
    const options = entries
      .map(
        ([k, r]) =>
          `<option value="${k}">${r.name} · G${r.generation} · ${short(k)}</option>`,
      )
      .join("");
    modal(
      `<h3>Crossbreed</h3><select id="mother">${options}</select><select id="father">${options}</select><p>10% mutation · ${active.world}</p>${button("mix", "Create offspring", "solid")}`,
    );
    $("father").selectedIndex = 1;
    bind("mix", async () => {
      const parents = [$("mother").value, $("father").value],
        [a, b] = parents.map((k) => library[k]);
      if (a === b) return note("Select two different records");
      const n = crypto.getRandomValues(new Uint32Array(1))[0];
      choose({
        ...active,
        name: "RX-" + n.toString(16).slice(0, 5),
        parents,
        generation: Math.max(a.generation, b.generation) + 1,
        g: breed(a.g, b.g, n),
      });
      await save();
      close();
      location.hash = "laboratory";
    });
  });
  bind("import", () => $("file").click());
  $("file").onchange = async (e) => {
    try {
      const f = e.target.files[0];
      if (f.size > 32768) throw Error();
      const { name, g, world, seed, generation, parents } = JSON.parse(
        await f.text(),
      );
      if (
        typeof name !== "string" ||
        !/^[\w .-]{1,48}$/.test(name) ||
        !name.trim() ||
        !valid(g) ||
        Object.keys(g).length !== 8 ||
        !worlds.includes(world) ||
        !Number.isSafeInteger(seed) ||
        !Number.isSafeInteger(generation) ||
        generation < 0 ||
        !Array.isArray(parents) ||
        parents.length > 2 ||
        !parents.every((p) => typeof p === "string" && /^[a-f0-9]{64}$/.test(p))
      )
        throw Error();
      choose({ name, g, world, seed, generation, parents });
      route();
    } catch {
      note("Select a valid R3D genome JSON file.");
    }
  };
  html("public", "");
  for (const k of Object.keys(localStorage).filter((k) =>
    /^r3d-pending:[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(k),
  )) {
    const b = document.createElement("button");
    b.className = "btn";
    b.textContent = "Verify pending " + short(k.slice(12));
    b.onclick = () => receipt(() => chain.resume(k.slice(12)));
    $("public").append(b);
  }
  const rows = await chain.list();
  if (v !== version) return;
  if (!rows.length)
    $("public").insertAdjacentHTML(
      "beforeend",
      "<p>No finalized genomes on this server yet.</p>",
    );
  rows.forEach(({ hash, record: r, address, signature, price }, i) => {
    collection[hash] = r;
    $("public").insertAdjacentHTML(
      "beforeend",
      `<div class="panel group"><h3>${r.name}</h3><code>${address}</code><div class="row">${button("pub" + i, "Inspect") + button("tip" + i, price ? "Pay asking price" : "Tip author") + link(signature)}</div></div>`,
    );
    bind("pub" + i, () => inspect(hash));
    bind("tip" + i, () => {
      modal(
        `<h3>Send SOL on mainnet</h3><code>${address}</code><label>SOL <input id="amount" value="${price || "0.001"}" ${price ? "readonly" : ""}></label><p>Direct transfer plus network fees. Genomes in the public registry remain available to everyone.</p>${button("send", "Review in wallet", "solid")}`,
      );
      bind("send", async () => {
        await connect();
        const sig = price ? await chain.payGenome(address, price, hash) : await chain.support(address, $("amount").value);
        modal("<h3>Transfer submitted</h3>" + link(sig));
      });
    });
  });
}
function research() {
  box.innerHTML =
    top(
      "04   /   Cross-gravity trials",
      "Research",
      button("compare", "Rank local genomes", "solid"),
    ) +
    `<div class="group"><h3>${active.name} · terrain seed ${active.seed}</h3><div class="split">${worlds
      .map((w, i) => {
        const { metrics: m, score } = evaluate(active.g, w, active.seed);
        return `<div class="panel group"><span class="tag">${w}</span><h2>${fmt(m.distance)} m</h2><p>${fmt(m.energy)} J estimated · ${fmt(m.stability)}% stability · ${fmt(score)} fitness</p>${button("trial" + i, "Replay trial")}</div>`;
      })
      .join(
        "",
      )}<div class="panel group"><h3>Scoring protocol</h3><p>Each controller drives eight joints over 360 physics steps. Fitness starts with forward distance in meters. Subtract 0.002 per joule of estimated work, 0.025 per lost stability point, 0.3 per meter of lateral drift and 8 for a fall.</p><small>Gravity varies across trials. Surface geometry stays fixed. Solana memos attest to a fingerprint. Replay checks performance locally.</small></div></div><div id="rank" class="group"></div></div>`;
  worlds.forEach((w, i) =>
    bind("trial" + i, () => {
      active.world = w;
      location.hash = "laboratory";
    }),
  );
  bind("compare", async () => {
    const v = version,
      base = active;
    await save();
    const rows = [];
    for (const r of Object.values(library)) {
      if (v !== version) return;
      rows.push(record({ ...r, world: base.world, seed: base.seed }));
      txt("rank", "Tested " + rows.length);
      await new Promise(requestAnimationFrame);
    }
    if (v !== version) return;
    rows.sort((a, b) => b.metrics.score - a.metrics.score);
    html(
      "rank",
      "<h3>" +
        base.world +
        " · common seed " +
        base.seed +
        "</h3>" +
        rows
          .map(
            (r, i) =>
              `<button class="entry between" id="rank${i}">${i + 1}. ${r.name} · Gen ${r.generation}<output>${fmt(r.metrics.score)} · Replay</output></button>`,
          )
          .join(""),
    );
    rows.forEach((r, i) =>
      bind("rank" + i, () => {
        choose(r);
        location.hash = "laboratory";
      }),
    );
  });
}
async function route(e) {
  cleanup();
  cleanup = () => {};
  const v = ++version;
  const autoStart = location.hash === "#missions/autonomy" ? "autonomy" : location.hash === "#missions/run";
  if (autoStart) history.replaceState(history.state, "", "#missions");
  const page = location.hash.slice(1),
    labMode = page === "laboratory" || page === "evolution";
  const overview =
    !labMode && !["research", "genomes", "missions", "train", "arena", "economy", "trials", "missions/civilization", "missions/manufacturing", "missions/robot-evolution", "missions/robot-rd", "missions/transfer", "missions/plasticity", "missions/rescue"].includes(page);
  $("nav").classList.remove("open");
  for (const a of $("nav").children)
    a.classList.toggle(
      "active",
      a.hash === "#" + (overview ? "overview" : page.split("/")[0]),
    );
  $("overview").hidden = !overview;
  box.hidden = overview;
  box.textContent = "Loading…";
  scrollTo(0, 0);
  try {
    await init();
    if (v !== version) return;
    if (overview) home();
    else if(page === "arena") cleanup=arena(box);
    else if (page === "train") premium({box,record:record(active),choose,connect,who:()=>user});
    else if (labMode) await lab(page === "evolution", v, !!e?.oldURL);
    else if (page === "genomes") await genomes(v);
    else if (page === "missions/plasticity") {
      const { plasticity } = await import("./plastic-ui.js");
      if (v === version) cleanup = plasticity(box, top);
    }
    else if (page === "missions/rescue") {
      const { rescueLab } = await import("./rescue-ui.js");
      if (v === version) cleanup = rescueLab(box, top);
    }
    else if (page === "missions/civilization" || page === "missions/manufacturing" || page === "missions/robot-evolution" || page === "missions/robot-rd" || page === "missions/transfer") {
      const { civilization } = await import("./civilization-ui.js");
      if (v === version) cleanup = civilization(box, top, page !== "missions/civilization", page === "missions/robot-evolution" || page === "missions/robot-rd" || page === "missions/transfer", page === "missions/robot-rd", page === "missions/transfer" ? connect : null);
    }
    else if (page === "trials") {
      const { controllerTrials } = await import("./trials-ui.js");
      if (v === version) cleanup = controllerTrials({ box, top, active, library, connect });
    } else if (page === "economy") {
      const { bountyDesk } = await import("./economy.js");
      if (v === version) bountyDesk({ box, top, connect, who: () => user });
    } else if (page === "missions") {
      const { missions } = await import("./missions.js");
      if (v !== version) return;
      cleanup = missions({
        autoStart,
        box,
        active,
        choose,
        save,
        top,
        select,
        button,
        route,
        note,
      });
    } else research();
  } catch (error) {
    console.error(error);
    note(error.message);
  }
}
window.onhashchange = route;
route();

const mintCopy = document.getElementById("copy-mint");
let mintTimer;
mintCopy.onclick = async () => {
  const address = document.getElementById("mint-address");
  try {
    await navigator.clipboard.writeText(address.textContent);
    mintCopy.textContent = "Copied";
  } catch {
    window.getSelection().selectAllChildren(address);
    mintCopy.textContent = "Selected";
  }
  clearTimeout(mintTimer);
  mintTimer = setTimeout(() => { mintCopy.textContent = "Copy"; }, 2000);
};
