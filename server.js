import express from "express";
import router from "./registry.js";
const app = express();
app.disable("x-powered-by");
app.use("/api", express.json({ limit: "64kb" }), router);
if (process.argv.includes("--prod")) app.use(express.static("dist"));
else {
  const vite = await import("vite");
  const v = await vite.createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "spa",
  });
  app.use(v.middlewares);
}
app.listen(Number(process.env.PORT || 8948), "127.0.0.1", () =>
  console.log("R3D on http://127.0.0.1:" + (process.env.PORT || 8948)),
);
