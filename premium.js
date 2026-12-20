import { treasury, mint } from "./train.js";
import { api, fingerprint, payBatch, burnPurchase } from "./chain.js";
const key = "r3d:training:v1";
const signature = (s) => /^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(s);
const explorer = (s, text) =>
  signature(s)
    ? `<a class="link" target="_blank" rel="noopener" href="https://explorer.solana.com/tx/${s}">${text}</a>`
    : "";
async function wait(path, body) {
  for (let i = 0; i < 20; i++) {
    const result = await api(path, body);
    if (!result.pending) return result;
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw Error("Still pending. Resume verification without paying again.");
}
export function premium({ box, record, choose, connect, who }) {
  box.innerHTML = `<div class="topline"><div><div class="kicker mono">Evolution / Solana mainnet</div><h2>Train-to-Burn</h2></div><a class="btn" href="#evolution">Free evolution</a></div>
 <div class="lab"><div class="panel group"><h3>Three-world training</h3><p>Train your selected robot independently on Mars, Earth and the Moon. Each world runs 3 generations of 8 candidates at 10% mutation on the server. Load any winner into the lab.</p>
 <strong id="bot"></strong><button class="solid" id="review">Review batch · 0.01 SOL</button>
 <div class="group" id="confirm"></div><output id="progress" aria-live="polite"></output><div class="group" id="results"></div></div>
 <aside class="panel group"><h3>Allocation per batch</h3>
 <div>50% · 0.005 SOL buyback reserve</div><div>25% · 0.0025 SOL compute providers</div><div>15% · 0.0015 SOL research rewards</div><div>10% · 0.001 SOL treasury</div>
 <p>One wallet holds all four shares. Distribution, purchases and burns require operator approval. No automatic burn.</p><a class="link" href="https://explorer.solana.com/address/${treasury}" target="_blank" rel="noopener"><code>${treasury}</code></a></aside></div>
 <section class="panel group" style="margin-top:20px"><h3>Batch receipts</h3><div id="batches">Loading…</div><div id="operator" class="group"></div></section>`;
  const $ = (id) => box.querySelector("#" + id);
  const status = $("progress"),
    confirm = $("confirm"),
    results = $("results"),
    review = $("review"),
    operator = $("operator"),
    batches = $("batches");
  $("bot").textContent = record.name + " · Generation " + record.generation;
  const bind = (id, fn, target = status) => {
    const b = $(id);
    b.onclick = async () => {
      b.disabled = true;
      try {
        await fn();
      } catch (e) {
        target.textContent = e.message;
      } finally {
        b.disabled = false;
      }
    };
  };
  async function refresh() {
    const rows = await api("training");
    batches.innerHTML =
      rows
        .map(
          ({ payment, burn }) =>
            `<div class="entry between">${explorer(payment, payment.slice(0, 10) + "…")} ${burn ? explorer(burn.purchase, "Purchase") + " " + explorer(burn.signature, Number(burn.amount) / 1e6 + " R3D burned") : "Burn unreported"}</div>`,
        )
        .join("") || "No completed paid batches yet.";
  }
  function pending(p) {
    review.hidden = true;
    confirm.innerHTML = `<p>Check wallet activity before retrying. If the wallet sent the payment, enter its signature below.</p><input aria-label="Payment signature" id="sig" placeholder="Payment signature"><button class="btn" id="resume">Verify existing payment</button><button class="btn" id="discard">Discard unpaid request</button>`;
    $("sig").value = p.signature || "";
    bind("discard", () => {
      if (
        window.confirm(
          "Only discard if no payment was sent. Remove this saved request?",
        )
      ) {
        localStorage.removeItem(key);
        location.reload();
      }
    });
    bind("resume", () => finish({ ...p, signature: $("sig").value.trim() }));
  }
  async function finish(p) {
    if (!signature(p.signature)) throw Error("Check the payment signature.");
    localStorage.setItem(key, JSON.stringify(p));
    status.textContent = "Waiting for mainnet finalization and training…";
    results.innerHTML = explorer(p.signature, "View payment");
    const data = await wait("training", p);
    if (!confirm.isConnected) return;
    localStorage.setItem(key, JSON.stringify({ ...p, done: true }));
    confirm.innerHTML = "";
    status.textContent = "72 trials complete · Fitness by generation";
    data.results.forEach(({ world, g, scores }) => {
      const b = document.createElement("button");
      b.className = "btn";
      b.textContent =
        "Load " + world + " · " + scores.map((s) => s.toFixed(2)).join(" / ");
      b.onclick = () => {
        choose({
          ...p.record,
          world,
          g,
          generation: p.record.generation + 3,
          parents: [data.hash],
        });
        location.hash = "laboratory";
      };
      results.append(b);
    });
    const next = document.createElement("button");
    next.className = "btn";
    next.textContent = "Prepare another batch";
    next.onclick = () => {
      localStorage.removeItem(key);
      location.reload();
    };
    results.append(next);
    refresh().catch(() => {});
  }
  bind("review", async () => {
    await connect();
    const address = who();
    if (address === treasury) throw Error("Use a separate buyer wallet.");
    const hash = await fingerprint(record);
    confirm.innerHTML = `<p>Send 0.01 SOL plus network fees on Solana mainnet to the wallet shown in Allocation. Your robot fingerprint is public. Keep this browser open until the signature is saved.</p><code>${hash}</code><button class="solid" id="pay">Approve 0.01 SOL in wallet</button>`;
    bind("pay", async () => {
      if (localStorage.getItem(key))
        throw Error("Reload to resume your saved payment.");
      const p = { address, record };
      localStorage.setItem(key, JSON.stringify(p));
      review.hidden = true;
      try {
        p.signature = await payBatch(address, hash, record);
      } finally {
        if (confirm.isConnected) pending(p);
      }
      if (!confirm.isConnected) {
        localStorage.setItem(key, JSON.stringify(p));
        return;
      }
      $("resume").click();
    });
  });
  const p = JSON.parse(localStorage.getItem(key) || "null");
  if (p) {
    pending(p);
    if (p.signature) $("resume").click();
  }
  refresh().catch(() => (batches.textContent = "Receipt storage unavailable."));
  operator.innerHTML =
    '<button id="manage" class="btn">Reserve wallet tools</button><output id="opstatus"></output>';
  const out = $("opstatus");
  bind(
    "manage",
    async () => {
      await connect();
      if (who() !== treasury)
        throw Error("Only the reserve wallet can authorize burns.");
      operator.insertAdjacentHTML(
        "beforeend",
        `<p>Use a direct Raydium CP swap of exactly 0.005 native SOL per payment. Only the original R3D pool is supported. Review the swap in your wallet. Paste both signatures, then verify the amount before burning.</p><a class="link" target="_blank" rel="noopener" href="https://jup.ag/swap/SOL-${mint}?inAmount=0.005">Open Jupiter</a><input id="payment" placeholder="Batch payment signature"><input id="purchase" placeholder="Swap signature"><button class="btn" id="inspect">Review purchase</button><div id="burnbox"></div>`,
      );
      $("manage").hidden = true;
      bind(
        "inspect",
        async () => {
          const req = {
            payment: $("payment").value.trim(),
            purchase: $("purchase").value.trim(),
          };
          const burnbox = $("burnbox");
          burnbox.innerHTML = "";
          const result = await api("burn", req);
          if (result.signature) throw Error("Burn already recorded.");
          const k = "r3d:burn:" + req.purchase;
          burnbox.innerHTML = `<input id="existing" placeholder="Existing burn signature, if sent"><button id="destroy" class="btn">Verify or burn ${Number(result.amount) / 1e6} R3D</button>`;
          $("existing").value = localStorage.getItem(k) || "";
          bind(
            "destroy",
            async () => {
              let sig = $("existing").value.trim();
              if (!sig) {
                if (
                  !window.confirm(
                    "Permanently burn " +
                      Number(result.amount) / 1e6 +
                      " R3D from " +
                      result.account +
                      " for purchase " +
                      req.purchase +
                      "?",
                  )
                )
                  return;
                sig = await burnPurchase(req.purchase, result);
                localStorage.setItem(k, sig);
                $("existing").value = sig;
              }
              out.textContent = "Verifying burn…";
              await wait("burn", { ...req, signature: sig });
              burnbox.innerHTML = "";
              out.textContent = "Burn finalized.";
              await refresh();
            },
            out,
          );
        },
        out,
      );
    },
    out,
  );
}
