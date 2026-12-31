import { factory } from "./factory.js";
import { fingerprint, anchorTrial } from "./chain.js";
export function transferRun(box, connect) {
  const panel = box.querySelector("aside.panel");
  panel.innerHTML = `<span class="tag">Mars / Controller exchange</span>
 <h3 role="status">Benchmarking founders…</h3>
 <progress max="60" value="0" style="width:100%;accent-color:#ff592c"></progress>
 <div class="mono" data-stats></div>
 <svg viewBox="0 0 320 184" style="width:100%;background:#18181b" aria-label="Controller transfers by robot number"></svg>
 <small>Orange links show accepted transfers. Grey dots kept their own gait. Four founders start on the left.</small>
 <select aria-label="Inspect robot" style="width:100%;background:#19191b;color:white;padding:10px"></select>
 <div data-detail></div>
 <small>Each robot tests its original gait, a mutation and the leading controller on Mars seeds 42 and 73. Transfer requires higher mean fitness and two forward runs without falls. Routes illustrate the fleet. Physics runs separately.</small>`;
  const proof = document.createElement("section");
  proof.className = "panel group";
  proof.style.marginTop = "16px";
  proof.innerHTML = `<h3>Proof of Robot Learning</h3><small>Recompute this experiment to check the receipt. A Solana memo timestamps the fingerprint only. It does not validate the physics.</small><div class="mono" style="overflow-wrap:anywhere"></div><div class="flex"><button class="btn" disabled>Download receipt</button> <button class="btn" disabled>Replay & verify</button> <button class="btn" disabled>Anchor on Solana · network fee</button></div><small role="status"></small>`;
  box.querySelector(".lab").after(proof);
  const [save, replay, anchor] = proof.querySelectorAll("button"),
    note = proof.querySelector("[role]"),
    pick = panel.querySelector("select"),
    title = panel.querySelector("h3"),
    births = [];
  let state,
    worker,
    receipt,
    hash,
    closed = false,
    events = [];
  const point = (id) => [
    13 + Math.floor((id - 1) / 4) * 19.5,
    23 + ((id - 1) % 4) * 46,
  ];
  const fmt = (n) => n.toFixed(3);
  function inspect() {
    const e = events[pick.selectedIndex];
    if (!e) return;
    panel.querySelector("[data-detail]").textContent =
      "Donor #" +
      e.from +
      " · " +
      (e.accepted ? "Adopted" : "Retained own gait") +
      " · Independent " +
      fmt(e.independent.score) +
      " / Transfer " +
      fmt(e.shared.score) +
      (e.shared.passed ? "" : " · Failed terrain check");
  }
  pick.onchange = inspect;
  function update(data) {
    const line = factory(100000);
    events = data.events;
    line.births.length = events.length;
    state = { line, fleet: data.fleet, generation: events.length / 4 };
    const adopted = events.filter((e) => e.accepted);
    title.textContent =
      adopted.length + " transfers accepted / " + events.length;
    panel.querySelector("progress").value = events.length;
    const mean = (fn) =>
      fmt(events.reduce((s, e) => s + fn(e).score, 0) / events.length);
    panel.querySelector("[data-stats]").textContent =
      "Mean fitness · Independent " +
      mean((e) => e.independent) +
      " / With sharing " +
      mean((e) => (e.accepted ? e.shared : e.independent));
    panel.querySelector("svg").innerHTML =
      adopted
        .map((e) => {
          const [x, y] = point(e.from),
            [u, v] = point(e.id);
          return `<path d="M${x} ${y} Q${(x + u) / 2} ${Math.min(y, v) - 22} ${u} ${v}" fill="none" stroke="#ff612d" opacity=".68" pathLength="1" stroke-dasharray="1"><animate attributeName="stroke-dashoffset" from="1" to="0" dur=".55s"/></path>`;
        })
        .join("") +
      data.fleet
        .map(({ id }) => {
          const [x, y] = point(id);
          return `<circle cx="${x}" cy="${y}" r="5" fill="${id <= 4 ? "white" : events[id - 5].accepted ? "#ff602d" : "#777"}"><title>Robot ${id}</title></circle>`;
        })
        .join("");
    const first = !pick.length;
    for (const e of events.slice(pick.length))
      pick.add(
        new Option(
          "Robot " +
            e.id +
            " · " +
            (e.accepted ? "Adopted from #" + e.from : "Independent"),
          e.id,
        ),
      );
    if (first)
      pick.selectedIndex = Math.max(
        0,
        events.findIndex((e) => e.accepted),
      );
    inspect();
  }
  function launch() {
    const checking = !!receipt;
    replay.disabled = anchor.disabled = true;
    if (checking) note.textContent = "Repeating all physics trials…";
    worker = new Worker(new URL("./transfer-worker.js", import.meta.url), {
      type: "module",
    });
    function fail(message) {
      worker.terminate();
      note.textContent = message;
      title.textContent = "Trial interrupted";
      replay.disabled = false;
    }
    worker.onerror = () => fail("Worker unavailable. Retry the experiment.");
    worker.onmessage = async ({ data }) => {
      if (data.error) return fail(data.error);
      if (!data.receipt) {
        if (!checking) update(data);
        return;
      }
      worker.terminate();
      try {
        const digest = await fingerprint(data.receipt);
        if (closed) return;
        if (checking && hash !== digest)
          return fail("Replay mismatch. Anchoring disabled.");
        receipt = data.receipt;
        hash = digest;
        proof.querySelector("div").textContent = "SHA-256 · " + hash;
        note.textContent = checking
          ? "Replay matched all recorded trials."
          : "Local receipt ready. No transaction submitted.";
        save.disabled = replay.disabled = anchor.disabled = false;
      } catch (e) {
        fail(e.message);
      }
    };
    worker.postMessage({});
  }
  save.onclick = () => {
    const a = document.createElement("a");
    a.download = "R3D-transfer-" + hash.slice(0, 10) + ".json";
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify({ hash, receipt })], {
        type: "application/json",
      }),
    );
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  replay.onclick = launch;
  anchor.onclick = async () => {
    anchor.disabled = replay.disabled = true;
    try {
      await connect();
      if (closed) return;
      const sig = await anchorTrial(hash);
      const a = document.createElement("a");
      a.href = "https://explorer.solana.com/tx/" + sig;
      a.textContent = "View submitted memo";
      note.replaceChildren(a);
    } catch (e) {
      note.textContent = e.message;
    } finally {
      anchor.disabled = replay.disabled = false;
    }
  };
  launch();
  return {
    births,
    get state() {
      return state;
    },
    stop() {
      closed = true;
      worker.terminate();
    },
  };
}
