import { init } from "./physics.js";
import { evaluate } from "./evolve.js";
import { advance } from "./lineage.js";

let state;
self.onmessage = async () => {
  try {
    if (!state) await init();
    state = advance(state, evaluate);
    self.postMessage(state);
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
