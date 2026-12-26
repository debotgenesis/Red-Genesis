export function training(panel) {
  panel.innerHTML = `<span class="tag">Selection / Mars · seed 42</span>
    <h3 id="round" aria-live="polite">Testing four founders…</h3>
    <progress max="64" value="4" aria-label="Fleet size" style="width:100%;accent-color:#ff5522"></progress>
    <div class="between"><button class="btn solid" id="pause">Pause</button><button class="btn" id="reset">Restart</button></div>
    <div class="mono" id="score"></div>
    <svg viewBox="0 0 280 68" style="width:100%;background:#170f0e" aria-label="Best fitness over generations"><polyline fill="none" stroke="#ff5522" stroke-width="2"/></svg>
    <label class="tag" for="pick">Controller ancestry</label>
    <select id="pick" style="width:100%;color:white;background:#211a18;padding:9px"></select>
    <div id="family"></div><button id="download" class="btn" disabled>Export controller</button>
    <small>Each new controller walks for six simulated seconds. Fitness rewards distance and penalizes energy use, instability, drift and falls. The top third breed. Mutated offspring fill new robots and replace the weakest controllers.</small>
    <small>Illustrated factory routes · Local physics trials · Session only · Pauses every 100 generations</small>`;
  const q = (selector) => panel.querySelector(selector);
  const history = new Map(),
    scores = [],
    births = [];
  let pending, state, worker, timer, paused, busy, selected;
  function inspect() {
    const r = history.get(selected) || state.best;
    const children = [...history.values()].filter((c) =>
      c.parents.includes(r.id),
    );
    const links = (ids) =>
      ids
        .map((id) => `<button class="btn" data-id="${id}">#${id}</button>`)
        .join(" ");
    q("#family").innerHTML =
      `<strong>#${r.id} · G${r.generation} · ${r.score.toFixed(3)} fitness</strong>
      <p>${r.distance.toFixed(2)} m · ${r.stability.toFixed(1)}% stable · ${r.fallen ? "Fell" : "Upright"}</p>
      <div>${r.parents.length ? "Parents " + links(r.parents) : "Founder"}</div>
      <div style="max-height:90px;overflow:auto">Children (${children.length}) ${links(children.map((c) => c.id))}</div>`;
  }
  q("#family").onclick = (e) => {
    if (!e.target.dataset.id) return;
    selected = Number(e.target.dataset.id);
    q("#pick").value = selected;
    inspect();
  };
  q("#pick").onchange = (e) => {
    selected = Number(e.target.value);
    inspect();
  };
  q("#download").onclick = () => {
    const a = document.createElement("a");
    const record = history.get(selected) || state.best;
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify({ world: "Mars", seed: 42, ...record })], {
        type: "application/json",
      }),
    );
    a.download = "r3d-controller-" + record.id + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  function next() {
    if (busy || paused) return;
    busy = true;
    worker.postMessage(null);
  }
  function stop() {
    clearTimeout(timer);
    worker?.terminate();
  }
  function fail(error) {
    stop();
    q("#round").textContent =
      error.message || "Trial failed. Restart to retry.";
    q("#pause").disabled = true;
  }
  function render(data) {
    state = data;
    const { generation, best, fleet, count } = state;
    scores.push(best.score);
    for (const r of fleet)
      if (!history.has(r.id)) {
        history.set(r.id, r);
        q("#pick").add(
          new Option(
            "#" + r.id + " · G" + r.generation + " · slot " + (r.slot + 1),
            r.id,
          ),
        );
      }
    q("#round").textContent =
      "G" + generation + " / " + fleet.length + " robots";
    q("progress").value = fleet.length;
    q("#score").textContent =
      count +
      " trials · Best fitness G1 " +
      scores[0].toFixed(3) +
      " → G" +
      generation +
      " " +
      best.score.toFixed(3);
    const lo = Math.min(...scores),
      span = Math.max(0.001, Math.max(...scores) - lo);
    q("polyline").setAttribute(
      "points",
      scores
        .map((s, i) => [
          4 + (272 * i) / Math.max(1, generation - 1),
          62 - (56 * (s - lo)) / span,
        ])
        .join(" "),
    );
    q("#download").disabled = false;
    inspect();
    if (generation % 100 === 0) pause(true);
    if (!paused) timer = setTimeout(next, 850);
  }
  function pause(value) {
    paused = value;
    clearTimeout(timer);
    q("#pause").textContent = paused ? "Resume" : "Pause";
    if (!paused && pending) {
      const data = pending;
      pending = null;
      render(data);
    } else if (!paused) next();
  }
  q("#pause").onclick = () => pause(!paused);
  function start() {
    stop();
    history.clear();
    scores.length = births.length = 0;
    pending = state = selected = null;
    busy = paused = false;
    q("#pick").replaceChildren(new Option("Follow best controller", "0"));
    q("#round").textContent = "Testing four founders…";
    q("#score").textContent = q("#family").textContent = "";
    q("polyline").removeAttribute("points");
    q("progress").value = 4;
    q("#download").disabled = true;
    q("#pause").disabled = false;
    q("#pause").textContent = "Pause";
    worker = new Worker(new URL("./lineage-worker.js", import.meta.url), {
      type: "module",
    });
    worker.onerror = fail;
    worker.onmessage = ({ data }) => {
      busy = false;
      if (paused && !data.error) {
        pending = data;
        return;
      }
      if (data.error) return fail(new Error(data.error));
      render(data);
    };
    next();
  }
  q("#reset").onclick = start;
  start();
  return {
    stop,
    get state() {
      return state;
    },
    get paused() {
      return paused;
    },
    births,
  };
}
