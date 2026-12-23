import { init } from "./physics.js";
import { runTrials } from "./trials.js";

self.onmessage = async ({ data: { genome, seed } }) => {
  try {
    await init();
    const trials = runTrials(genome, seed, (done) => self.postMessage({ done }));
    self.postMessage({ trials });
  } catch (error) { self.postMessage({ error: error.message }); }
};
