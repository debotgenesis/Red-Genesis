import { init } from "./physics.js";
import { train, calibrate } from "./plastic.js";
let config, baseline;
self.onmessage = async ({ data }) => {
  try {
    if (data === "train") train(config, (x) => postMessage(x), baseline.fixed);
    else {
      await init();
      config = data;
      baseline = calibrate(config);
      postMessage(baseline);
    }
  } catch (e) {
    postMessage({ error: e.message });
  }
};
