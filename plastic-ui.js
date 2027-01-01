import { trialView } from "./trials-view.js";
import { genome } from "./physics.js";
import { recovery } from "./plastic.js";
export function plasticity(box, top) {
  box.innerHTML =
    top(
      "Mission control / Mars",
      "Robot Neuroplasticity",
      '<a class="btn" href="#missions">Back to missions</a>',
    ) +
    `
<section class="panel group">
<div class="between"><span class="tag" id="np-stage" role="status">Loading Mars…</span><span class="mono" id="np-clock"></span></div>
<div class="np-grid">${["Fixed controller", "Adaptive controller"].map((s, i) => `<div><div class="between"><strong>${s}</strong><span class="micro" id="np-m${i}"></span></div><div id="np-view${i}" style="aspect-ratio:2;overflow:hidden;margin:12px 0"></div><div class="mono" id="np-stat${i}"></div></div>`).join("")}</div>
<input id="np-time" aria-label="Mission time" type="range" min="0" max="159" value="0" style="width:100%;accent-color:#ff632d">
<div class="between"><button class="btn" id="np-play">Pause</button><span class="micro">Orange ring / Disabled leg · 03.00 s　 03.20 s / Controller update</span><button class="btn" id="np-repeat">Replay</button></div>
</section>
<section class="np-grid panel group" style="margin-top:14px">
<div class="group"><span class="tag">Fault injection</span>
<label>Actuators <select id="np-mode"><option value="leg">Hip + knee offline</option><option value="knee">Knee offline</option></select></label>
<label>Leg <select id="np-leg"><option value="1">Front −Z</option><option value="0">Front +Z</option><option value="2">Rear +Z</option><option value="3">Rear −Z</option></select></label>
<label>Surface friction <select id="np-friction"><option value=".45">Loose dust · 0.45</option><option value=".16">Slick rock · 0.16</option><option value="1.2">Unchanged · 1.20</option></select></label>
<button class="btn solid" id="np-run">Run new trial</button>
<small id="np-config"></small></div>
<div class="group"><div class="between"><span class="tag">Weight changes / 8 motors × 6 inputs</span><span class="mono" id="np-count"></span></div>
<div id="np-map" style="display:grid;grid-template-columns:repeat(6,1fr);gap:3px"></div>
<small>Orange increases · Cyan decreases · Grey unchanged. Hover for exact changes. Disabled motors stay offline.</small>
<div id="np-score" class="mono"></div></div>
</section>
<section class="panel group" style="margin-top:14px"><h3>Reading recovery</h3>
<p>Both simulated robots start with the same gait. The adaptive run tests 24 weight mutations from the same mid-mission checkpoint. Selection rewards forward speed and penalizes drift and falls. The comparison replays the best candidate on the training course.</p>
<p>Mobility compares forward speed from seconds 4–8 against a healthy run on the original ground. Falls count as zero. Recovery time starts at failure and ends at the first full second averaging at least 80% of healthy speed after the update, provided the robot stays upright. Times are simulation time, excluding training.</p></section>
<style>.np-grid{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}.np-grid select{background:#19191b;color:white;padding:7px;border:1px solid #555}.np-grid label{display:flex;justify-content:space-between;align-items:center}@media(max-width:760px){.np-grid{grid-template-columns:minmax(0,1fr)}}</style>`;
  const q = (id) => box.querySelector("#np-" + id),
    g = genome(43),
    views = [0, 1].map((i) =>
      trialView(q("view" + i), g, { type: "mars", recovery: true, seed: 42 }),
    );
  let failedLeg,
    training,
    worker,
    ref,
    fixed,
    best,
    done,
    playing,
    frame,
    raf,
    last = 0,
    old = -1;
  function heat(w) {
    q("map").replaceChildren(
      ...w.map((v, i) => {
        const el = document.createElement("div"),
          d = v - g.weights[i];
        el.style.cssText =
          "height:16px;background:" +
          (d === 0 ? "#414144" : d > 0 ? "#ff602b" : "#5adeff") +
          ";opacity:" +
          Math.min(1, 0.28 + Math.abs(d));
        el.title =
          "Motor " +
          ((1 + (i >> 0) / 6) | 0) +
          " · Input " +
          (1 + (i % 6)) +
          " · Δ " +
          d.toFixed(4);
        return el;
      }),
    );
  }
  function stats() {
    [fixed, best].forEach((r, i) => {
      const { percent, seconds } = recovery(r, ref);
      q("stat" + i).textContent =
        (percent === null ? "No baseline" : percent.toFixed(1) + "% mobility") +
        " · " +
        (seconds === null
          ? "No recovery"
          : seconds.toFixed(2) + " s to recover");
    });
  }
  function play(v) {
    playing = v;
    q("play").textContent = v ? "Pause" : "Play";
  }
  function reset() {
    frame = 0;
    old = -1;
    play(true);
  }
  function start() {
    worker?.terminate();
    fixed = best = ref = null;
    done = false;
    reset();
    const cfg = {
      leg: +q("leg").value,
      mode: q("mode").value,
      friction: +q("friction").value,
    };
    q("config").textContent =
      "Active · " +
      ["leg", "mode", "friction"]
        .map((k) => q(k).selectedOptions[0].textContent)
        .join(" / ");
    heat(g.weights);
    q("count").textContent = "0 / 24";
    q("score").textContent = "Calibrating healthy gait…";
    for (const i of [0, 1]) {
      q("stat" + i).textContent = "Testing…";
      q("m" + i).textContent = "";
    }
    q("stage").textContent = "Starting simulation…";
    failedLeg = cfg.leg;
    training = false;
    worker = new Worker(new URL("./plastic-worker.js", import.meta.url), {
      type: "module",
    });
    worker.onerror = () =>
      (q("stage").textContent = "Worker interrupted · Run again");
    worker.onmessage = ({ data: d }) => {
      if (d.error) {
        q("stage").textContent = d.error;
        return;
      }
      if (d.ref) {
        ref = d.ref;
        fixed = best = d.fixed;
        return;
      }
      if (d.best) {
        best = d.best;
        heat(best.weights);
      }
      q("score").textContent =
        "Healthy " +
        ref.speed.toFixed(3) +
        " m/s · Best fitness " +
        best.score.toFixed(3);
      q("count").textContent = d.i + " / 24";
      if (d.i === 24) {
        done = true;
        worker.terminate();
        stats();
        old = -1;
      }
    };
    worker.postMessage(cfg);
  }
  function draw(now) {
    if (fixed) {
      if (playing)
        frame = Math.min(
          done ? 159 : 63,
          frame + Math.min(100, now - last) / 50,
        );
      const k = Math.floor(frame);
      if (old !== k) {
        old = k;
        if (k === 63 && !training) {
          training = true;
          worker.postMessage("train");
        }
        q("time").value = k;
        q("clock").textContent = ((k + 1) / 20).toFixed(2) + " / 8.00 s";
        q("stage").textContent =
          k < 60
            ? "Nominal gait"
            : k < 64
              ? "Fault active · Testing controllers"
              : k === 159
                ? "Trial complete"
                : "Fault active · Selected gait";
        [fixed, best].forEach((r, i) => {
          const f = r.frames[k];
          views[i].draw({ ...f, failedLeg });
          q("m" + i).textContent =
            (f.fallen ? "Fall detected" : "Upright") +
            " · " +
            f.distance.toFixed(2) +
            " m";
        });
      }
      if (frame >= 159) play(false);
    }
    last = now;
    raf = requestAnimationFrame(draw);
  }
  q("play").onclick = () => (frame >= 159 ? reset() : play(!playing));
  q("repeat").onclick = reset;
  q("time").oninput = () => {
    play(false);
    frame = Math.min(done ? 159 : 63, +q("time").value);
    old = -1;
  };
  q("run").onclick = start;
  start();
  raf = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(raf);
    worker.terminate();
    views.forEach((v) => v.dispose());
  };
}
