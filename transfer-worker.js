import { init } from "./physics.js";
import { evaluate } from "./evolve.js";
import { experiment } from "./transfer.js";
self.onmessage = async () => {
  try {
    await init();
    const receipt = experiment(evaluate, (data) => postMessage(data));
    postMessage({ receipt });
  } catch (e) {
    postMessage({ error: e.message });
  }
};
