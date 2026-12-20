import { validate } from "./format.js";
export function arena(box) {
  box.innerHTML = `<div class="topline"><div><div class="kicker mono">R3D / Parallel training</div><h2>Genesis Arena</h2></div><a href="#missions" class="btn">Mission Control</a></div>
  <div class="arenaLayout"><div class="panel group">
  <div class="between"><span class="tag" id="source">Training layout</span><span class="micro">Fixed overhead · 16 × 16</span></div>
  <div class="arenaFrame"><div id="layout" aria-label="Planned 16 by 16 environment layout">${"<i></i>".repeat(256)}</div><video muted playsinline id="replay" hidden></video></div>
  <div class="row"><button class="solid" id="play" disabled>Play</button><input type="range" min="0" value="0" step="1" disabled id="timeline" aria-label="Training step"><select id="speed" aria-label="Playback speed"><option>0.25</option><option>0.5</option><option selected>1</option><option>2</option></select><small>×</small></div>
  </div><aside class="group"><div class="panel group"><span class="micro">NVIDIA Isaac Lab / PPO</span><h3>Quadruped locomotion</h3><p>256 ANYmal C robots train one shared walking policy in parallel. Each cell is a separate physics environment. The camera stays above the entire field.</p>
  <strong id="message" role="status">Checking published recordings…</strong><select id="runs" hidden aria-label="Published recordings"></select>
  <label class="btn">Open local replay<input id="files" hidden multiple type="file" accept=".json,.mp4"></label><small>Select run.json and training.mp4 together. Files stay on your device.</small></div>
  <div class="panel group"><h3>Training telemetry</h3><div id="stats" class="group"></div><canvas id="plot" width="600" height="140" aria-label="Mean reward by step"></canvas><small>Mean step reward across 256 environments. Resets include timeouts and boundary crossings.</small></div>
  <div class="panel group" id="receipt" hidden><h3>Run metadata</h3><code id="details"></code><small>SHA-256 checks file integrity. Hardware details are reported by the recorder.</small></div></aside></div>`;
  const $ = (id) => box.querySelector("#" + id),
    video = $("replay"),
    message = $("message"),
    timeline = $("timeline"),
    play = $("play"),
    runs = $("runs"),
    files = $("files"),
    plot = $("plot"),
    ctx = plot.getContext("2d");
  let url,
    run,
    revision = 0,
    raf;
  const fields = [
    "GPU",
    "Training iteration",
    "Step",
    "Mean reward",
    "Resets this step",
  ];
  $("stats").innerHTML = fields
    .map(
      (n, i) =>
        '<div class="between"><small>' +
        n +
        '</small><output id="s' +
        i +
        '">—</output></div>',
    )
    .join("");
  function update() {
    if (!run) return;
    const i = Math.min(
      run.samples.length - 1,
      Math.floor(video.currentTime / run.dt + 0.0001),
    );
    timeline.value = i;
    [
      run.gpu,
      Math.floor(i / 24) + 1 + " / " + run.iterations,
      i + 1,
      run.samples[i][0].toFixed(5),
      run.samples[i][1],
    ].forEach((s, k) => ($("s" + k).textContent = s));
    ctx.clearRect(0, 0, 600, 140);
    ctx.drawImage(run.chart, 0, 0);
    ctx.fillStyle = "#fff";
    ctx.fillRect((i * 598) / (run.samples.length - 1), 0, 2, 140);
    if (!video.paused) raf = requestAnimationFrame(update);
  }
  function reset() {
    revision++;
    cancelAnimationFrame(raf);
    video.pause();
    video.removeAttribute("src");
    video.load();
    if (url) URL.revokeObjectURL(url);
    url = null;
    run = null;
    video.hidden = true;
    $("layout").hidden = false;
    $("receipt").hidden = true;
    play.disabled = timeline.disabled = true;
    timeline.value = 0;
    play.textContent = "Play";
    $("source").textContent = "Training layout";
    ctx.clearRect(0, 0, 600, 140);
    fields.forEach((_, i) => ($("s" + i).textContent = "—"));
  }
  async function load(local) {
    reset();
    const id = revision;
    message.textContent = "Checking recording…";
    try {
      const hash = runs.value;
      const get = async (name) => {
        const response = await fetch("/arena/" + hash + "/" + name);
        if (!response.ok) throw Error("Recording unavailable.");
        return response.blob();
      };
      const meta = local
        ? local.find((f) => f.name === "run.json")
        : await get("run.json");
      const clip = local
        ? local.find((f) => f.name === "training.mp4")
        : await get("training.mp4");
      if (!meta || !clip) throw Error("Choose both run.json and training.mp4.");
      const info = validate(JSON.parse(await meta.text()));
      const digest = Array.from(
        new Uint8Array(
          await crypto.subtle.digest("SHA-256", await clip.arrayBuffer()),
        ),
        (n) => n.toString(16).padStart(2, "0"),
      ).join("");
      if (id !== revision) return;
      if (digest !== info.videoHash || (!local && digest !== hash))
        throw Error("Video hash mismatch.");
      video.onloadedmetadata = () => {
        if (id !== revision) return;
        if (
          video.videoWidth !== 1440 ||
          video.videoHeight !== 1440 ||
          Math.abs(video.duration - info.samples.length * info.dt) > 0.1
        ) {
          reset();
          message.textContent = "Video dimensions or timing mismatch.";
          return;
        }
        const chart = document.createElement("canvas");
        chart.width = 600;
        chart.height = 140;
        const c = chart.getContext("2d"),
          y = info.samples.map((s) => s[0]),
          min = Math.min(...y),
          range = Math.max(...y) - min || 1;
        c.beginPath();
        y.forEach((v, i) =>
          c.lineTo((i * 599) / (y.length - 1), 136 - (132 * (v - min)) / range),
        );
        c.strokeStyle = "#ff4328";
        c.lineWidth = 2;
        c.stroke();
        run = { ...info, chart };
        video.hidden = false;
        $("layout").hidden = true;
        $("receipt").hidden = false;
        $("source").textContent = local
          ? "Local recording"
          : "Published recording";
        $("details").textContent =
          "Seed " +
          info.seed +
          " · " +
          info.runtime.toFixed(1) +
          " s wall time\nVideo SHA-256\n" +
          digest +
          "\nPolicy SHA-256\n" +
          info.policyHash;
        message.textContent =
          "Video checksum matched · " +
          (info.samples.length * 256).toLocaleString() +
          " transitions";
        timeline.max = info.samples.length - 1;
        play.disabled = timeline.disabled = false;
        video.playbackRate = Number($("speed").value);
        update();
      };
      video.onerror = () => {
        if (id === revision) {
          reset();
          message.textContent = "Video could not be decoded.";
        }
      };
      video.src = url = URL.createObjectURL(clip);
    } catch (e) {
      if (id === revision) message.textContent = e.message;
    }
  }
  files.onchange = () => {
    if (files.files.length) load([...files.files]);
    files.value = "";
  };
  runs.onchange = () => load();
  play.onclick = () =>
    video.paused
      ? video
          .play()
          .catch(() => (message.textContent = "Playback unavailable."))
      : video.pause();
  video.onplay = () => {
    play.textContent = "Pause";
    cancelAnimationFrame(raf);
    update();
  };
  video.onpause = () => {
    play.textContent = "Play";
    cancelAnimationFrame(raf);
    update();
  };
  timeline.oninput = () => {
    video.pause();
    video.currentTime = Number(timeline.value) * run.dt;
  };
  video.onseeked = () => {
    cancelAnimationFrame(raf);
    update();
  };
  $("speed").onchange = () => (video.playbackRate = Number($("speed").value));
  fetch("/arena/index.json", { cache: "no-store" })
    .then((r) => r.json())
    .then((ids) => {
      if (revision) return;
      if (!ids.length) {
        message.textContent =
          "No published GPU replay yet. The grid shows the planned layout.";
        return;
      }
      for (const id of ids) {
        if (!/^[a-f0-9]{64}$/.test(id)) throw Error();
        runs.add(new Option("Run " + id.slice(0, 12), id));
      }
      runs.hidden = false;
      load();
    })
    .catch(() => {
      if (!revision)
        message.textContent = "Could not load the recording index.";
    });
  return () => {
    revision++;
    video.onpause = null;
    video.onseeked = null;
    video.pause();
    cancelAnimationFrame(raf);
    if (url) URL.revokeObjectURL(url);
  };
}
