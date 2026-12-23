# Red Genesis

[![Robotics checks](https://github.com/debotgenesis/Red-Genesis/actions/workflows/ci.yml/badge.svg)](https://github.com/debotgenesis/Red-Genesis/actions/workflows/ci.yml)

Can four quadrupeds cross a moving obstacle course after you block a planned route? Red Genesis runs a shared 3D physics simulation in your browser. Design a gait, evolve it under different gravity settings, then inspect how a squad reacts when the course changes.

[Run Mission Control](https://r3d-red-genesis.vercel.app/#missions/run) · [Open Laboratory](https://r3d-red-genesis.vercel.app/#laboratory) · [Browse genomes](https://r3d-red-genesis.vercel.app/#genomes)

![Atlas, Vega, Rook and Nova crossing the Mars course](docs/mission.png)

## Try an experiment

1. Start Mission Control with Mars and seed 42. Open the route editor and place a rock ahead of Atlas on its red route. Watch the replan counter and each destination indicator.
2. Open a robot in Laboratory. Select the indoor floor, switch to Balance & contacts and apply a 4 N·s lateral impulse. Scrub across the two-second mark to see the torso tilt and foot contacts.
3. Open Evolution. Compare the initial and final fitness over five generations. Save a genome, export its JSON and import it on a second browser to repeat the experiment.

Training and playback run locally. A wallet is optional. These are simulated robots with assisted navigation. The software does not operate physical hardware.

## Run locally

Use Node.js 24, npm and a browser with WebGL 2. Local runs use SQLite without external credentials.

```sh
git clone https://github.com/debotgenesis/Red-Genesis.git
cd Red-Genesis
npm ci
npm run dev
```

Open [127.0.0.1:8948](http://127.0.0.1:8948). For a production-style local run, stop the development server and run `npm run build` followed by `npm start`.

## Reproduce the results

```sh
npm test
npm run benchmark
```

Sample run with seed 42, five generations, eight candidates per generation and mutation strength 0.1. Each trial spans 360 physics steps at 60 Hz on open terrain.

| Gravity | Initial fitness | Final fitness | Final distance | Estimated work |
| --- | ---: | ---: | ---: | ---: |
| Mars | 1.123 | 2.042 | 2.63 m | 253 J |
| Moon | 0.324 | 2.720 | 3.43 m | 218 J |
| Earth | 0.611 | 2.632 | 4.20 m | 767 J |

These figures describe one seeded experiment. They do not establish performance on unseen terrain. Fitness rewards forward distance and penalizes estimated joint work, instability, lateral drift and falls. See [the scoring function](evolve.js) and [benchmark script](scripts/benchmark.js).

## How it works

| Component | Implementation |
| --- | --- |
| Locomotion | [Rapier physics](physics.js) drives eight revolute joints. A 6×8 feedback matrix adjusts periodic joint targets. [Courses](courses.js) define the surface and obstacles. |
| Selection | [Evolution](evolve.js) retains the highest scoring candidate and evaluates mutated offspring in a browser worker. |
| Coordination | [Space-time A*](planner.js) reserves cells and edges in priority order. Waiting is allowed. The 70-tick search horizon and fixed priority can miss feasible schedules. |
| Mission execution | [Fleet controller](fleet.js) assists torso velocity, yaw and balance. Rapier resolves joint and collision dynamics. [Mission Control](missions.js) checks tracking at each waypoint. |
| Rendering | [Three.js](scene.js) renders body poses. [Lab overlays](lab-tools.js) show contact state, center of mass and estimated actuator loads. |
| Verification | [Browser wallet](chain.js), [registry checks](registry.js) and [storage](storage.js) implement optional mainnet publication. |

## Solana and data storage

Registration puts a SHA-256 fingerprint in a Solana mainnet memo. The full record lives in the application registry. A finalized memo proves that the signer published that fingerprint. It does not certify the reported fitness, ownership or novelty. Replay the genome to evaluate it.

- **GET /api/registry** returns up to 250 recent registrations.
- **POST /api/prepare** validates a record and hash or a registered tip recipient and requests a mainnet blockhash.
- **POST /api/registry** accepts a record, signer address and transaction signature. It checks finalization, success, fee payer and memo before storing. HTTP 202 means verification is pending.

Saved designs remain in browser storage until published. The local registry defaults to `~/.r3d/registry.sqlite`. Set `R3D_DATA` to override the directory, `PORT` for the local server or `SOLANA_RPC` for a mainnet endpoint. For Vercel, connect a private Blob store with `BLOB_READ_WRITE_TOKEN` on the server. Registered records are publicly readable through the API.

See [security and wallet behavior](SECURITY.md), [contributing](CONTRIBUTING.md) and the [ISC license](LICENSE).

### Train-to-Burn

[Open training](https://debot.science/#train). Free browser evolution remains available. A premium 0.01 SOL batch runs 3 generations of 8 candidates independently on Mars, Earth and the Moon. Reopen the same browser to resume a pending payment. Keep the signature and browser data until results load. A public memo commits to the starting record. The server checks the finalized payer, transfer, memo and signature before running physics. Results are server computations, not on-chain proofs.

All SOL goes to `EkN8FrGwiV7VixZ4D9BKuQhyHzPFZ4n6vGeKmSVQgtaD`. Allocations are accounting entries, not enforced escrow. Per batch, 0.005 SOL is reserved for buyback, 0.0025 for compute, 0.0015 for research and 0.001 for treasury. The operator distributes funds manually. For burn attribution, buy exactly 0.005 native SOL worth of R3D through the original Raydium CP pool, review the purchase in reserve wallet tools, then approve an SPL BurnChecked transaction for the received amount. Other routes are unsupported. A burn receipt proves a matching burn, not the provenance of fungible treasury SOL. The public panel samples up to 16 batches. Production uses private Vercel Blob storage, development training receipts are in memory.

### Genesis Arena

[Open Arena](https://debot.science/#arena). The 16 × 16 diagram is a layout until a recorded run is published. No sample scores are shipped. Each robot is in a separate environment training a shared PPO policy, not a coordinated squad. This is a separate ANYmal C experiment, not the browser robot model.

On a compatible RTX 6000 Linux host with NVIDIA Isaac Lab v2.3.0, Isaac Sim, RSL-RL, imageio and imageio-ffmpeg installed, set ISAACLAB_ROOT to the Isaac Lab checkout and run from the R3D root:

```sh
"$ISAACLAB_ROOT/isaaclab.sh" -p "$PWD/arena/record.py"
```

The recorder instruments the upstream train.py in memory. It requests 60 iterations × 24 steps × 256 environments. A boundary termination keeps robots within their cells. Review the fixed overhead video for visibility, verify GPU logs and training output, and check the checkpoint before publication. The 60 iterations are a training excerpt, not a guarantee of convergence. To preview, select both training.mp4 and run.json in Arena. To stage a reviewed run, execute `node arena/publish.js genesis-run` and build again. Keep policy.pt private. File hashes detect changes, not hardware provenance.

### Phase 2 · Swarm intelligence

[Mission Control](https://debot.science/#missions) opens in a full-course view. Toggle an individual radio to test leadership changes. The radio links checkbox controls visibility only. Each simulated robot scans a four-cell radius and shares terrain updates with reachable teammates at navigation ticks. The message counter counts changed map reports per receiving peer. The leader gets first route reservation, selected by estimated battery, health and progress with a handoff margin. Adaptive routing switches between compact and spread lane preferences based on reported rocks ahead. Obstacles, moving hazards and teammate reservations take priority over formation. If a replan fails, the previous safe route stays active.

This is single-browser coordination, with an independent safety planner that knows the full course. Losing radio contact does not disable obstacle avoidance. Battery is a 100 kJ simulated work budget. Health is a heuristic derived from upright stability, estimated work and falls, not a hardware diagnostic.

### Phase 3 · Mars Expedition Campaign

In Mission Control, choose **Start 01** to begin a ten-course Mars simulation. The campaign fixes terrain, formation mode and radio events for each stage. Use the speed and camera controls to inspect the run. Pausing does not consume mission ticks. Select **Free patrol** to return to manual editing and radio controls.

All four robots must reach their own beacons within the tick limit, have working radios at the finish and meet the shared map target. During scripted outages, disconnected robots retain local sensing and safety routing. The final stage adds four visual habitat modules after success. Progress saves in this browser only, without wallet access, payments or on-chain records. Clearing site data resets it.

Run `node --test expedition.test.js` to check all ten default squads against the assisted physics and swarm controllers.

## Phase 4 · Planetary Autonomy

In Mission Control, select Elysium plains, Gale basin or Noctis ridge and choose **Launch autonomy**. The local route `/#missions/autonomy` starts Elysium plains automatically. This simulation runs independently of the ten campaign stages.

The four quadrupeds collect two ice loads and two ore loads, visit service pads beside stranded rovers, then deliver one of each resource to each research station. The planner reserves routes around hazards and assigns the next set of targets when all four units have docked. Arrival requires an upright robot within 0.45 simulation units of its target. Rover recovery and station assembly are simulated state changes on arrival.

Open **Mission log** to review pickups, repairs and deliveries. Reset clears the current run. **Free patrol** returns to editable terrain.

## Phase 5 · Robotics Economy

Open **Economy** to review completed Planetary Autonomy runs saved in this browser and send a sponsor-approved SOL reward. The transfer includes a mission receipt ID in a Solana memo. A run record comes from the browser and requires the sponsor's own review. Rewards are direct transfers.

When registering a genome, its author can sign an optional SOL asking price alongside the genome fingerprint. Supporters can pay this price directly to the author. Registry records remain public and the payment carries the fingerprint in its memo.

The [staking program](staking/) and wallet interface support $R3D deposits and a seven-day cooldown after an unstake request. Staking controls require a configured and verified mainnet executable. See the program README for deployment and verification requirements.

The hosted Economy page links to Streamflow for a time-based $R3D lock when the R3D program is unconfigured. Choose your wallet as recipient and set the unlock time seven days from creation. Streamflow and Solana transaction fees apply.

## Controller Trials Arena

Open **Trials** to compare the active or a saved genome with the deterministic R3D-01 baseline. Each controller runs the same nine Mars cases at 60 Hz. The first seed generates three seeds each for loose terrain, a narrow crossing and a moving obstacle. Crossing 2.5 m inside the finish lane before the first fall counts as completion. Each run lasts eight seconds and reports final distance, first fall, first finish and estimated joint work.

Use the fixed wide views to replay both controllers together. Download the JSON receipt for the inputs, seeds, physics version and measurements. The optional Solana memo anchors the receipt fingerprint and costs a network fee. An anchor identifies the exported data. Re-running the simulation independently checks the reported results.
