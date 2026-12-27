export function researchRun(box) {
  const panel = box.querySelector("aside.panel");
  panel.innerHTML = `<span class="tag">Mars / Prototype trials</span>
 <h3 id="rd-status" role="status">Testing four founders…</h3>
 <div class="between"><button class="btn solid" id="rd-pause">Pause</button><button class="btn" id="rd-reset">Restart</button></div>
 <div id="rd-factory" class="mono"></div>
 <label for="rd-pick" class="tag">Design review</label>
 <select id="rd-pick" style="min-width:0;width:100%;padding:10px;color:white;background:#19191b"></select>
 <div id="rd-detail"></div>
 <button class="btn" id="rd-save" disabled>Export blueprint</button>
 <small>Two six-second Mars simulations per design, seeds 42 and 73. Promotion requires forward travel without falls on both courses and higher mean fitness than the parent. Fitness balances distance, joint work, stability and drift.</small>
 <small>Factory routes are illustrative. Trials run locally. Restart or leaving clears this session.</small>`;
  const tree = document.createElement("section");
  tree.className = "panel group";
  tree.style.marginTop = "16px";
  tree.innerHTML = `<div class="between"><h3>Technology tree</h3><small>Orange · approved lineage / Grey · rejected</small></div>
 <div id="rd-tree" style="display:flex;align-items:start;gap:14px;overflow:auto;padding:8px 0 15px"></div>`;
  box.querySelector(".lab").after(tree);
  const q = (id) => box.querySelector("#rd-" + id);
  const records = new Map(),
    births = [];
  let state, worker, timer, paused, busy, pending;
  const current = () => records.get(Number(q("pick").value)) || state?.best;
  function inspect() {
    const r = current();
    if (!r) return;
    const parent = records.get(r.parent);
    const label = !parent
      ? "Founder"
      : r.accepted
        ? "Approved"
        : r.passed
          ? "Rejected · lower or equal score"
          : "Rejected · fall or no forward travel";
    const metrics = [
      ["Fitness", (d) => d.score.toFixed(3)],
      ["Distance", (d) => d.distance.toFixed(2) + " m"],
      [
        "Joint work",
        (d) => (d.efficiency === null ? "—" : d.efficiency.toFixed(1) + " J/m"),
      ],
      ["Stability", (d) => d.stability.toFixed(1) + "%"],
      [
        "Body L × W",
        (d) =>
          [d.g.length, d.g.width].map((x) => (100 * x).toFixed(1)).join(" × ") +
          " cm",
      ],
      ["Body mass", (d) => d.g.mass.toFixed(2) + " kg"],
      ["Leg segment", (d) => (100 * d.g.leg).toFixed(1) + " cm"],
      ["Hip span", (d) => (200 * d.hip * d.g.length).toFixed(1) + " cm"],
      ["Gait", (d) => d.g.frequency.toFixed(2) + " Hz"],
    ];
    q("detail").innerHTML =
      `<strong>#${r.id} · ${r.module}</strong><p>${label}</p>
   <div style="display:grid;grid-template-columns:auto 1fr 1fr;gap:8px 4px;font-size:12px;font-variant-numeric:tabular-nums">
    <span>Mean trial</span><b>${parent ? "Parent #" + r.parent : "—"}</b><b style="color:#ff8758">#${r.id}</b>
    ${metrics.map(([name, read]) => `<span>${name}</span><span>${parent ? read(parent) : "—"}</span><span>${read(r)}</span>`).join("")}
   </div><p>${r.trials.map((t) => "Seed " + t.seed + " · " + t.score.toFixed(3) + (t.fallen ? " · Fell" : "")).join("<br>")}</p>`;
  }
  q("pick").onchange = inspect;
  function add(r) {
    records.set(r.id, r);
    q("pick").add(
      new Option(
        "#" +
          r.id +
          " · " +
          r.module +
          (r.parent ? (r.accepted ? " · approved" : " · rejected") : ""),
        r.id,
      ),
    );
    const btn = document.createElement("button");
    btn.className = "btn";
    btn.style.whiteSpace = "nowrap";
    btn.textContent = "#" + r.id + " " + r.module;
    btn.onclick = () => {
      q("pick").value = r.id;
      inspect();
      q("pick").scrollIntoView({ block: "nearest" });
    };
    const root = q("tree");
    if (!r.parent || r.accepted) {
      const col = document.createElement("div");
      col.id = "rd-col" + r.id;
      col.style.cssText = "display:grid;gap:5px;flex:none";
      col.innerHTML =
        "<small>" + (r.parent ? "From #" + r.parent : "Original") + "</small>";
      root.append(col);
      if (r.accepted) btn.style.color = "#ff8758";
      col.append(btn);
    } else {
      btn.style.color = "#aaa";
      const col = q("col" + r.parent);
      let list = col.querySelector("details");
      if (!list) {
        list = document.createElement("details");
        list.innerHTML =
          '<summary style="cursor:pointer"></summary><div style="display:grid;gap:4px;max-height:160px;overflow:auto"></div>';
        col.append(list);
      }
      list.lastChild.append(btn);
      list.firstChild.textContent =
        list.lastChild.childElementCount + " rejected";
    }
  }
  function show(data) {
    state = data;
    data.records.forEach(add);
    q("status").textContent =
      data.count + " designs · " + data.count * 2 + " trials";
    q("factory").textContent =
      "Production #" +
      data.best.id +
      " · " +
      data.fleet.filter((d) => d.id === data.best.id).length +
      " deployed · " +
      data.best.score.toFixed(3) +
      " fitness";
    q("save").disabled = false;
    inspect();
    if (data.generation % 100 === 0) pause(true);
    if (!paused) timer = setTimeout(next, 850);
  }
  function stop() {
    clearTimeout(timer);
    worker?.terminate();
  }
  function next() {
    if (paused || busy) return;
    busy = true;
    worker.postMessage(null);
  }
  function pause(value) {
    paused = value;
    clearTimeout(timer);
    q("pause").textContent = paused ? "Resume" : "Pause";
    if (!paused && pending) {
      const data = pending;
      pending = null;
      show(data);
    } else if (!paused) next();
  }
  function fail(error) {
    stop();
    q("status").textContent = error.message || "Trial failed";
    q("pause").disabled = true;
  }
  function start() {
    stop();
    records.clear();
    births.length = 0;
    state = pending = null;
    paused = busy = false;
    q("status").textContent = "Testing four founders…";
    q("pause").disabled = false;
    q("pause").textContent = "Pause";
    q("tree").replaceChildren();
    q("pick").replaceChildren(new Option("Follow production design", "0"));
    q("detail").textContent = q("factory").textContent = "";
    q("save").disabled = true;
    worker = new Worker(new URL("./rd-worker.js", import.meta.url), {
      type: "module",
    });
    worker.onerror = fail;
    worker.onmessage = ({ data }) => {
      busy = false;
      if (data.error) fail(data);
      else if (paused) pending = data;
      else show(data);
    };
    next();
  }
  q("pause").onclick = () => pause(!paused);
  q("reset").onclick = start;
  q("save").onclick = () => {
    const r = current(),
      lineage = [];
    for (let d = r; d; d = records.get(d.parent)) lineage.unshift(d);
    const a = document.createElement("a");
    a.download = "R3D-blueprint-" + r.id + ".json";
    a.href = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            {
              format: "r3d-rd-v1",
              world: "Mars",
              steps: 360,
              design: r,
              lineage,
            },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
    );
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  start();
  return {
    births,
    stop,
    get state() {
      return state;
    },
    get paused() {
      return paused;
    },
  };
}
