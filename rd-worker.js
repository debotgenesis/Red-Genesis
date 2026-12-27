import { init } from "./physics.js";
import { evaluate } from "./evolve.js";
import { researchStep } from "./rd.js";
let state;
self.onmessage = async () => {
  try {
    if (!state) await init();
    state = researchStep(state, evaluate);
    self.postMessage(state);
  } catch (e) {
    self.postMessage({ error: e.message });
  }
};
