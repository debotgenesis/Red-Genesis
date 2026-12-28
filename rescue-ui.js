import { simulate, lanes, deadline } from "./rescue.js";
import { units, width } from "./planner.js";
const colors = ["#ff693e", "#6bfaff", "#ffdc65", "#ce9fff"];
function render(ctx, run, time) {
  const i = Math.floor(time),
    frame = run.frames[Math.min(i, run.frames.length - 1)];
  const next = run.frames[i + 1] || frame;
  const grad = ctx.createLinearGradient(0, 0, 900, 510);
  grad.addColorStop(0, "#6c3022");
  grad.addColorStop(1, "#ba6040");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 930, 510);
  for (let j = 0; j < 3800; j++) {
    ctx.fillStyle = j % 3 ? "#36191130" : "#ffd99830";
    ctx.fillRect((j * 331.33) % 930, (Math.sin(j * 17) + 1) * 255, 3, 2);
  }
  for (const n of run.terrain) {
    const x = 15 + (n % width) * 30,
      y = 15 + Math.floor(n / width) * 30;
    ctx.fillStyle = "#421f1b";
    ctx.beginPath();
    ctx.ellipse(x + 3, y + 4, 12, 9, 0.4, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#643428";
    ctx.beginPath();
    ctx.ellipse(x, y, 11, 9, 0.4, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#ad6b4f";
    ctx.fillRect(x - 7, y - 6, 9, 3);
  }
  if (i >= 11)
    for (let y = 0; y < 17; y++)
      if (frame.blocked || !lanes.includes(y)) {
        ctx.fillStyle = "#55281f";
        ctx.fillRect(510, y * 30, 30, 29);
        ctx.fillStyle = frame.blocked ? "#ffc568" : "#874435";
        ctx.fillRect(511, y * 30, 4, 29);
      }
  frame.bots.forEach((b, j) => {
    const [x, y] = b.p.map(
      (v, k) => 15 + 30 * (v + (next.bots[j].p[k] - v) * (time - i)),
    );
    ctx.strokeStyle = colors[j];
    ctx.lineWidth = 2;
    ctx.strokeRect(874, lanes[j] * 30 + 4, 22, 22);
    ctx.strokeStyle = colors[j] + "88";
    ctx.beginPath();
    for (const f of run.frames.slice(0, i + 1))
      ctx.lineTo(f.bots[j].p[0] * 30 + 15, f.bots[j].p[1] * 30 + 15);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.save();
    ctx.translate(x, y);
    const dx = next.bots[j].p[0] - b.p[0],
      dy = next.bots[j].p[1] - b.p[1];
    ctx.rotate(Math.atan2(dy, dx));
    ctx.fillStyle = "#251b1a";
    for (const a of [-1, 1])
      for (const side of [-1, 1])
        ctx.fillRect(
          a * 7 - 2 + (dx || dy ? Math.sin(time * 9) * side * a * 3 : 0),
          side * 9 - 4,
          5,
          9,
        );
    ctx.fillRect(-12, -7, 24, 14);
    ctx.fillStyle = b.task === "Disabled" ? "#f02018" : "#ffeaca";
    ctx.fillRect(-10, -6, 18, 12);
    ctx.fillStyle = colors[j];
    ctx.fillRect(-8, -4, 9, 8);
    ctx.restore();
    if (b.task === "Disabled") {
      ctx.strokeStyle = "#fff";
      ctx.beginPath();
      ctx.arc(x, y, 18 + Math.sin(time * 5) * 3, 0, 7);
      ctx.stroke();
    }
  });
  return frame;
}
export function rescueLab(box, top) {
  box.innerHTML =
    top(
      "Mission control / Mars",
      "Mars Rescue Lab",
      '<a class="btn" href="#missions">Back to missions</a>',
    ) +
    `
 <section class="panel group"><div class="row"><label>Terrain seed <input type="number" value="42" min="0" max="999999" id="resSeed" style="width:100px"></label>
 <button class="btn" id="resRun">Restart</button><button class="btn solid" id="resPlay">Pause</button>
 <select aria-label="Playback speed" id="resRate"><option value="1">1×</option><option value="2">2×</option><option value="4">4×</option></select>
 <span class="mono" id="resClock"></span></div>
 <input aria-label="Mission timeline" style="width:100%;accent-color:#ff5522" type="range" min="0" max="${deadline}" value="0" id="resSeek">
 <small>Restore Atlas, clear the rockslide and reach four supply depots by tick 50. Select an event to replay both squads from that point.</small></section>
 <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,450px),1fr));gap:14px;margin-top:14px">
 ${["Fixed assignments", "Adaptive coordination"]
   .map(
     (
       name,
       j,
     ) => `<section class="panel group" style="min-width:0"><h3>${name}</h3><small>${j ? "Closest available robot by route length" : "Nova repairs · Vega clears the pass"}</small>
 <canvas width="930" height="510" style="width:100%" aria-label="${name} map"></canvas>
 <strong class="resMetrics"></strong><div class="resBots" style="display:grid;grid-template-columns:1fr 1fr"></div>
 <span class="tag">Mission timeline</span><div class="resEvents" style="display:grid;gap:4px"></div></section>`,
   )
   .join("")}</div>
 <p>Grid simulation · Energy estimates use 1 unit per step, 2 per service action and 0.1 per waiting tick. Each squad stops when its mission ends.</p>`;
  const get = (id) => box.querySelector("#res" + id);
  const panels = [...box.querySelectorAll("canvas")].map((c) => ({
    ctx: c.getContext("2d"),
    root: c.parentElement,
  }));
  let position = 0,
    playing = true,
    last = performance.now(),
    raf,
    previous = -1,
    end;
  function setPlaying(value) {
    playing = value;
    get("Play").textContent = value
      ? "Pause"
      : position >= end
        ? "Replay"
        : "Resume";
  }
  function seek(value) {
    position = value;
    setPlaying(false);
    previous = -1;
  }
  function start() {
    const input = get("Seed");
    input.required = true;
    if (!input.reportValidity()) return;
    panels.forEach((panel, j) => {
      panel.run = simulate(input.valueAsNumber, !!j);
      panel.root.querySelector(".resEvents").replaceChildren(
        ...panel.run.events.map(({ t, message }) => {
          const button = document.createElement("button");
          button.className = "btn";
          button.textContent = "T+" + t + " · " + message;
          button.onclick = () => seek(t);
          return button;
        }),
      );
    });
    end = Math.max(...panels.map((p) => p.run.frames.length - 1));
    get("Seek").max = end;
    previous = -1;
    position = 0;
    setPlaying(true);
  }
  get("Run").onclick = start;
  get("Seed").onchange = start;
  get("Play").onclick = () => {
    if (position >= end) position = 0;
    setPlaying(!playing);
  };
  get("Seek").oninput = (e) => seek(+e.target.value);
  function draw(now) {
    if (playing)
      position = Math.min(
        end,
        position +
          Math.max(0, Math.min(now - last, 100)) * 0.002 * Number(get("Rate").value),
      );
    last = now;
    if (position >= end) setPlaying(false);
    const tick = Math.floor(position);
    if (playing || tick !== previous) {
      get("Clock").textContent = "T+" + tick + " / 50";
      get("Seek").value = tick;
      for (const { ctx, root, run } of panels) {
        const f = render(ctx, run, position);
        if (tick === previous) continue;
        root.querySelector(".resMetrics").textContent =
          (f.deliveries === 4
            ? "Success"
            : tick === deadline
              ? "Deadline missed"
              : "In progress") +
          " · " +
          f.deliveries +
          "/4 loads · " +
          f.energy.toFixed(1) +
          " energy · Rescue " +
          (f.rescued ? f.rescued + " ticks" : "pending");
        root.querySelector(".resBots").innerHTML = f.bots
          .map(
            (b, j) =>
              `<small><b style="color:${colors[j]}">${units[j]}</b> · ${b.task}</small>`,
          )
          .join("");
        [...root.querySelector(".resEvents").children].forEach((btn, k) => {
          btn.classList.toggle("solid", run.events[k].t === tick);
          btn.style.opacity = run.events[k].t > tick ? ".55" : "1";
        });
      }
      previous = tick;
    }
    raf = requestAnimationFrame(draw);
  }
  start();
  raf = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(raf);
}
