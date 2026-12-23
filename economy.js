import { stakeMint } from "./stake-addresses.js";
import { address } from "@solana/kit";
import { rewardLamports } from "./economy-terms.js";
import { api, payMissionReward, stakeAction } from "./chain.js";

const storageKey = "r3d.mission-rewards.v1";

function read() {
  return JSON.parse(localStorage.getItem(storageKey) || "[]");
}

export function saveMissionRun(run) {
  const runs = read();
  runs.unshift({ ...run, id: crypto.randomUUID(), completedAt: new Date().toISOString() });
  localStorage.setItem(storageKey, JSON.stringify(runs));
}

export function bountyDesk({ box, top, connect, who }) {
  box.innerHTML = top("Phase 05 / Robotics Economy", "Mission bounties") +
    `<section class="panel group"><h2>Reward a completed mission</h2>
      <p>Complete a Planetary Autonomy run to save local evidence. A sponsor can then send a direct SOL reward to a recipient they choose. Review the mission separately before paying. Local run records are editable browser data.</p>
      <a href="#missions/autonomy">Run Planetary Autonomy</a>
      <form class="group"><label>Completed run <select name="run" required></select></label>
      <label>Recipient wallet <input name="recipient" required spellcheck="false" autocomplete="off"></label>
      <label>Reward in SOL <input name="reward" required inputmode="decimal" placeholder="0.01"></label>
      <button class="btn" type="submit">Review reward</button></form>
      <div class="group" id="reward-review" hidden><p></p><button class="btn">Approve in wallet</button></div>
      <output role="status"></output></section>
      <section class="panel group"><h2>Genome listings</h2>
      <p>Publish a genome with a wallet-signed SOL asking price. Supporters can pay the author directly and inspect the same public record.</p>
      <a href="#genomes">Open genome registry</a></section>
      <section class="panel group" data-staking><h2>Lock $R3D</h2>
      <output role="status">Checking program availability…</output></section>`;
  const staking = box.querySelector("[data-staking]");
  mountStaking(staking, connect, who).catch((error) => {
    staking.querySelector("output").textContent = error.message;
  });
  const form = box.querySelector("form");
  const status = box.querySelector("output");
  const review = box.querySelector("#reward-review");
  const approve = review.querySelector("button");
  const runs = read();
  const select = form.elements.run;
  if (!runs.length) select.add(new Option("No completed runs on this browser", ""));
  for (const run of runs) {
    const state = run.signature ? " · submitted" : run.pending ? " · unresolved" : "";
    const label = run.sector + " · " + run.ticks + " ticks · " +
      new Date(run.completedAt).toLocaleString() + state;
    select.add(new Option(label, run.id));
  }
  form.querySelector("button").disabled = !runs.length;
  let quote;
  form.oninput = () => { quote = null; review.hidden = true; };
  form.onsubmit = (event) => {
    event.preventDefault();
    review.hidden = true;
    status.textContent = "";
    try {
      const run = read().find((item) => item.id === select.value);
      if (!run || run.signature || run.pending) throw Error("This run has a submitted or unresolved reward on this browser.");
      const recipient = address(form.elements.recipient.value.trim());
      const amount = form.elements.reward.value.trim();
      quote = { run, recipient, units: rewardLamports(amount) };
      review.querySelector("p").textContent =
        "Send " + amount + " SOL plus network fees to " + recipient + " for " + run.sector + ".";
      review.hidden = false;
    } catch (error) { status.textContent = error.message; }
  };
  approve.onclick = async () => {
    if (!quote || approve.disabled) return;
    const { run, recipient, units } = quote;
    approve.disabled = true;
    try {
      if (!who()) await connect();
      if (who() === recipient) throw Error("Choose a recipient other than the paying wallet.");
      const sig = await navigator.locks.request("r3d-reward-" + run.id, async () => {
        const fresh = read();
        const entry = fresh.find((item) => item.id === run.id);
        if (!entry || entry.signature || entry.pending) throw Error("Check wallet activity for this run first.");
        entry.pending = true;
        localStorage.setItem(storageKey, JSON.stringify(fresh));
        try {
          const signature = await payMissionReward(recipient, units, run.id);
          const latest = read();
          const saved = latest.find((item) => item.id === run.id);
          Object.assign(saved, { signature, recipient, pending: false });
          localStorage.setItem(storageKey, JSON.stringify(latest));
          return signature;
        } catch (error) {
          if (/reject|declin|cancel/i.test(error.message)) {
            const latest = read();
            latest.find((item) => item.id === run.id).pending = false;
            localStorage.setItem(storageKey, JSON.stringify(latest));
          }
          throw error;
        }
      });
      review.hidden = true;
      const link = document.createElement("a");
      link.href = "https://explorer.solana.com/tx/" + sig;
      link.textContent = "View submitted reward in Solana Explorer";
      status.replaceChildren(link);
    } catch (error) {
      status.textContent = error.message;
    } finally { approve.disabled = false; }
  };
}

async function mountStaking(panel, connect, who) {
  const status = panel.querySelector("output");
  const { program } = await api("staking");
  if (!program) {
    status.textContent = "Use Streamflow to lock $R3D on Solana mainnet.";
    panel.insertAdjacentHTML("beforeend", `<div class="group">
      <p>Choose a time-based lock, select the $R3D mint below, and set the unlock time seven days from creation. Select your connected wallet as the recipient to receive the tokens after unlock.</p>
      <p>Review the recipient, unlock date, and Streamflow and network fees before signing. Tokens stay locked until the chosen date.</p>
      <code class="hash">${stakeMint}</code>
      <div class="row">
        <a class="btn" href="https://app.streamflow.finance/locks" target="_blank" rel="noopener noreferrer">Open Streamflow Locks</a>
        <a href="https://docs.streamflow.finance/en/articles/9670473-create-a-token-lock" target="_blank" rel="noopener noreferrer">Lock guide</a>
      </div></div>`);
    return;
  }
  status.textContent = "Request unstake to start the seven-day cooldown.";
  panel.insertAdjacentHTML("beforeend", `<div class="group">
    <button class="btn" data-position>Load wallet position</button>
    <label>$R3D amount <input inputmode="decimal" disabled></label>
    <div class="row"><button class="btn" data-op="0" disabled>Deposit</button>
    <button class="btn" data-op="1" disabled>Request unstake</button>
    <button class="btn" data-op="2" disabled>Withdraw</button></div></div>`);
  const input = panel.querySelector("input");
  const buttons = [...panel.querySelectorAll("[data-op]")];
  const refresh = panel.querySelector("[data-position]");
  let wallet;
  const disable = () => { for (const button of buttons) button.disabled = true; };
  refresh.onclick = async () => {
    disable();
    input.disabled = true;
    refresh.disabled = true;
    try {
      await connect();
      wallet = who();
      const { units, unlock } = await api("staking?wallet=" + encodeURIComponent(wallet));
      const digits = units.padStart(7, "0");
      status.textContent = "Locked " + digits.slice(0, -6) + "." + digits.slice(-6) +
        " R3D" + (unlock ? " · Unlocks " + new Date(unlock * 1000).toLocaleString() : "");
      input.disabled = buttons[0].disabled = !!unlock;
      buttons[1].disabled = !!unlock || units === "0";
      buttons[2].disabled = !unlock || Date.now() < unlock * 1000;
    } catch (error) {
      status.textContent = error.message;
    } finally { refresh.disabled = false; }
  };
  for (const [op, button] of buttons.entries()) button.onclick = async () => {
    disable();
    refresh.disabled = true;
    try {
      if (who() !== wallet) throw Error("Reload the wallet position.");
      let units = 0n;
      if (op === 0) {
        if (!/^\d{1,18}(?:\.\d{1,6})?$/.test(input.value.trim()))
          throw Error("Enter a positive $R3D amount with up to six decimals.");
        const [whole, fraction = ""] = input.value.trim().split(".");
        units = BigInt(whole + fraction.padEnd(6, "0"));
        if (units <= 0n || units > 0xffffffffffffffffn) throw Error("Invalid amount.");
      }
      const signature = await stakeAction(program, op, units);
      const link = document.createElement("a");
      link.href = "https://explorer.solana.com/tx/" + signature;
      link.textContent = "View submitted staking transaction";
      status.replaceChildren(link);
    } catch (error) { status.textContent = error.message; }
    finally { refresh.disabled = false; }
  };
}
