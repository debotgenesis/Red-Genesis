import { fingerprint, anchorTrial } from "./chain.js";
import { genome } from "./physics.js";
import { format, physicsVersion, goal, limit, summarize } from "./trials.js";
import { trialView } from "./trials-view.js";

const number = (value, suffix) => value === null ? "—" : value.toFixed(2) + suffix;
const sides = ["candidate", "baseline"];

export function controllerTrials({ box, top, active, library, connect }) {
  box.innerHTML = top("Research / Matched terrain trials", "Controller Trials Arena") +
    `<section class="panel group trials-panel">
      <p>Run a genome against the R3D-01 baseline on nine matched Mars courses. Each attempt runs for eight seconds. To finish, reach 2.5 m upright inside the marked lane.</p>
      <form class="row">
        <label>Candidate genome <select name="robot"></select></label>
        <label>First terrain seed <input name="seed" type="number" min="0" max="999999" required value="704"></label>
        <button class="btn solid">Run matched trials</button>
      </form>
      <output class="mono" role="status" data-progress></output>
    </section>
    <section class="panel group trials-panel" data-result hidden>
      <div class="between"><h3>Trial results</h3><span class="micro">9 attempts per controller</span></div>
      <div class="table"><table><thead><tr><th>Metric</th><th>Candidate</th><th>Baseline</th></tr></thead><tbody></tbody></table></div>
      <p>Finish time uses completed attempts. Falls count any fall during the full eight seconds. Estimated joint work includes the full run.</p>
      <div class="row"><button class="btn" data-export>Download trial receipt</button>
      <button class="btn" data-anchor>Anchor receipt on Solana</button></div>
      <output role="status" data-anchor-status></output>
    </section>
    <section class="panel group trials-panel" data-replays hidden>
      <div class="between"><h3>Synchronized replay</h3><label>Course <select data-course></select></label></div>
      <div class="trials-grid">
        <div><strong data-name>Candidate</strong><div class="trial-screen" data-view="candidate"></div><output data-read="candidate"></output></div>
        <div><strong>R3D-01 baseline</strong><div class="trial-screen" data-view="baseline"></div><output data-read="baseline"></output></div>
      </div>
      <output data-course-result></output>
      <div class="row"><button type="button" class="btn" data-play>Play</button>
      <input type="range" aria-label="Replay timeline" min="0" value="0" data-seek>
      <output data-clock></output></div>
    </section>`;
  const find = (query) => box.querySelector(query);
  const form = find("form");
  const candidates = [active, ...Object.values(library)];
  candidates.forEach((item, i) => form.elements.robot.add(new Option(
    (i ? item.name : "Active · " + item.name) + " · G" + item.generation, i,
  )));
  const progress = find("[data-progress]");
  const result = find("[data-result]");
  const replay = find("[data-replays]");
  const anchorStatus = find("[data-anchor-status]");
  const course = find("[data-course]");
  const seek = find("[data-seek]");
  const play = find("[data-play]");
  let worker, raf, views = [], batch, receipt, index = 0, playStart, disposed = false;

  function disposeReplay() {
    cancelAnimationFrame(raf);
    playStart = undefined;
    play.textContent = "Play";
    for (const view of views) view.dispose();
    views = [];
  }
  function paint(i) {
    index = i;
    seek.value = i;
    const selected = batch[+course.value];
    sides.forEach((side, n) => {
      const frame = selected[side].frames[i];
      views[n].draw(frame);
      find(`[data-read="${side}"]`).textContent =
        number(frame.distance, " m") + " · " + number(frame.energy, " J") +
        (frame.fallen ? " · Fell" : "");
    });
    find("[data-clock]").textContent = number(selected.candidate.frames[i].time, " / 8.00 s");
  }
  function loadReplay() {
    disposeReplay();
    const selected = batch[+course.value];
    seek.max = selected.candidate.frames.length - 1;
    find("[data-course-result]").textContent = sides.map((side) => {
      const { finish, fall } = selected[side].result;
      return (side === "candidate" ? "Candidate" : "Baseline") + " · " +
        (finish === null ? "Did not finish" : "Finished in " + number(finish, " s")) +
        (fall === null ? "" : " · Fall at " + number(fall, " s"));
    }).join("   /   ");
    try {
      for (const side of sides) views.push(trialView(
        find(`[data-view="${side}"]`), receipt[side].genome, selected,
      ));
      paint(0);
    } catch (error) {
      disposeReplay();
      progress.textContent = "Replay unavailable on this device. Trial results are still available.";
    }
  }
  course.onchange = loadReplay;
  seek.oninput = () => {
    if (views.length !== 2) return;
    cancelAnimationFrame(raf);
    playStart = undefined;
    play.textContent = "Play";
    paint(+seek.value);
  };
  play.onclick = () => {
    if (views.length !== 2) return;
    if (playStart !== undefined) return seek.oninput();
    if (index === +seek.max) paint(0);
    playStart = performance.now() - index * 50;
    play.textContent = "Pause";
    const frame = (time) => {
      const next = Math.min(+seek.max, Math.floor((time - playStart) / 50));
      if (next !== index) paint(next);
      if (index < +seek.max) raf = requestAnimationFrame(frame);
      else seek.oninput();
    };
    raf = requestAnimationFrame(frame);
  };

  function show() {
    const metrics = [
      ["Completed", (s) => s.finished + " / 9"],
      ["Runs with a fall", (s) => s.falls + " / 9"],
      ["Median finish time", (s) => number(s.medianFinish, " s")],
      ["Lowest final distance", (s) => number(s.worstDistance, " m")],
      ["Median estimated joint work", (s) => number(s.medianEnergy, " J")],
    ];
    find("tbody").innerHTML = metrics.map(([label, render]) =>
      `<tr><th scope="row">${label}</th>${sides.map(side =>
        "<td>" + render(receipt.summary[side]) + "</td>").join("")}</tr>`,
    ).join("");
    result.hidden = replay.hidden = false;
    find("[data-name]").textContent = receipt.candidate.name;
    course.replaceChildren(...batch.map((item, i) => new Option(item.label + " · seed " + item.seed, i)));
    loadReplay();
  }

  form.onsubmit = (event) => {
    event.preventDefault();
    if (worker) return;
    const candidate = candidates[+form.elements.robot.value];
    const seed = form.elements.seed.valueAsNumber;
    const submit = form.querySelector("button");
    submit.disabled = true;
    disposeReplay();
    result.hidden = replay.hidden = true;
    anchorStatus.replaceChildren();
    progress.textContent = "Initializing Mars physics…";
    worker = new Worker(new URL("./trials-worker.js", import.meta.url), { type: "module" });
    const finish = (message) => {
      worker?.terminate();
      worker = null;
      progress.textContent = message;
      submit.disabled = false;
    };
    worker.onerror = () => finish("Could not start the simulation worker.");
    worker.onmessage = async ({ data }) => {
      if (disposed) return;
      if (data.error) return finish(data.error);
      if (data.done) {
        progress.textContent = data.done + " / 9 matched trials complete";
        return;
      }
      try {
        batch = data.trials;
        const sources = [candidate.g, genome(42)];
        const ids = await Promise.all(sources.map(fingerprint));
        if (disposed) return;
        receipt = {
          format, physicsVersion, world: "Mars", hz: 60, limit, goal, firstSeed: seed,
          candidate: { name: candidate.name, genome: sources[0], fingerprint: ids[0] },
          baseline: { name: "R3D-01 baseline", genome: sources[1], fingerprint: ids[1] },
          cases: batch.map(({ type, label, seed, candidate, baseline }) => ({
            type, label, seed, candidate: candidate.result, baseline: baseline.result,
          })),
          summary: Object.fromEntries(sides.map(side => [side, summarize(batch.map(item => item[side].result))])),
        };
        finish("18 physics runs complete.");
        show();
      } catch (error) { finish(error.message); }
    };
    worker.postMessage({ genome: candidate.g, seed });
  };
  find("[data-export]").onclick = () => {
    const href = URL.createObjectURL(new Blob([JSON.stringify(receipt, null, 2)], { type: "application/json" }));
    const link = Object.assign(document.createElement("a"), { href, download: "R3D-controller-trials.json" });
    link.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  };
  const anchor = find("[data-anchor]");
  anchor.onclick = async () => {
    anchor.disabled = true;
    const snapshot = receipt;
    try {
      const hash = await fingerprint(snapshot);
      anchorStatus.textContent = "Review the receipt fingerprint and network fee in your wallet.";
      await connect();
      if (disposed || receipt !== snapshot || worker) return;
      const signature = await anchorTrial(hash);
      const link = document.createElement("a");
      link.href = "https://explorer.solana.com/tx/" + signature;
      link.textContent = "View submitted receipt anchor";
      anchorStatus.replaceChildren(link);
    } catch (error) { anchorStatus.textContent = error.message; }
    finally { anchor.disabled = false; }
  };

  return () => {
    disposed = true;
    worker?.terminate();
    disposeReplay();
  };
}
