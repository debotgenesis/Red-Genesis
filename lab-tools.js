import * as T from "three";
import { obstacles } from "./courses.js";
export function tools(root, course) {
  const v = (...a) => new T.Vector3(...a);
  const block = (x, y, z, w, h, d, color, lit = true) => {
    const m = new T.Mesh(
      new T.BoxGeometry(w, h, d),
      lit
        ? new T.MeshStandardMaterial({ color })
        : new T.MeshBasicMaterial({ color }),
    );
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = lit;
    root.add(m);
    return m;
  };
  for (const [x, z, w, h, d] of obstacles(course)) {
    block(x, (h - 0.06) / 2, z, w, h + 0.06, d, 0x423b36);
    block(x - w / 2 + 0.016, h + 0.001, z, 0.032, 0.003, d, 0xff5322, false);
  }
  if (course === "indoor") {
    const grid = new T.GridHelper(36, 72, 0xc2d8f0, 0x525a62);
    grid.position.y = 0.002;
    root.add(grid);
    for (const s of [-1, 1]) {
      block(0, 3, s * 4, 36, 6, 0.2, 0x232833);
      block(s * 16, 3, 0, 0.2, 6, 8, 0x242933);
      block(0, 0.006, s * 1.2, 30, 0.006, 0.022, 0xff4122, false);
      for (let i = -14; i < 16; i += 2) {
        block(i, 2, s * 3.8, 0.14, 5, 0.24, 0x14181e);
        block(i + 1, 1.75, s * 3.87, 1.7, 0.045, 0.05, 0xddf3ff, false);
        block(i, 0.003, s * 1.32, 0.04, 0.01, 0.18, 0xffffff, false);
        block(i, 3.5, s * 1.8, 1.7, 0.05, 0.25, 0xffffff, false);
      }
    }
    root.add(new T.HemisphereLight(0xe2efff, 0x9aafcf, 1.7));
  }
  function marker(radius, color) {
    const obj = new T.Mesh(
      new T.SphereGeometry(radius, 16, 10),
      new T.MeshBasicMaterial({ color, depthTest: false }),
    );
    obj.renderOrder = 12;
    root.add(obj);
    return obj;
  }
  const feet = Array.from({ length: 4 }, () => marker(0.038, 0x33ffc2)),
    center = marker(0.037, 0x00ecff);
  const line = block(0, 0, 0, 0.007, 1, 0.007, 0x22efff, false);
  line.material.depthTest = false;
  line.renderOrder = 11;
  const pins = Array.from({ length: 8 }, () => marker(0.052, 0xffffff));
  function display(bot, frame, mode) {
    const { diagnostics: d, g } = frame;
    center.visible = line.visible = mode === "balance";
    center.position.copy(d.com);
    line.position.copy(d.com);
    line.position.y /= 2;
    line.scale.y = d.com.y;
    const parts = [bot.body, ...bot.legs.flat()];
    parts.forEach((part, i) => {
      const m = part.material;
      m.transparent = mode === "xray";
      m.opacity = m.transparent ? 0.31 : 1;
      m.depthWrite = !m.transparent;
      m.emissive.setHex(0);
      if (i && mode === "heat")
        m.emissive.setHSL(
          0.6 - 0.6 * Math.min(1, Math.abs(frame.torques[i - 1]) / 25),
          1,
          0.32,
        );
    });
    pins.forEach((o, i) => {
      o.visible = mode === "xray" || mode === "heat";
      const piece = parts[i + 1];
      o.position.copy(
        v(0, g.leg / 2, 0)
          .applyQuaternion(piece.quaternion)
          .add(piece.position),
      );
      o.material.color.setHSL(
        mode === "heat"
          ? 0.6 - 0.6 * Math.min(1, Math.abs(frame.torques[i]) / 25)
          : 0.49,
        1,
        0.55,
      );
    });
    feet.forEach((o, i) => {
      const piece = bot.legs[i][1];
      o.visible = mode === "balance";
      o.position.copy(
        v(0, -g.leg / 2, 0)
          .applyQuaternion(piece.quaternion)
          .add(piece.position),
      );
      o.material.color.setHex(d.contacts[i] ? 0x36ffc1 : 0xff4224);
    });
  }
  return display;
}
