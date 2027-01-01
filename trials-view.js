import * as T from "three";
import { crossingObstacle, obstacles, surface } from "./courses.js";
import { release, robot } from "./scene.js";
import { goal } from "./trials.js";

export function trialView(container, controller, task) {
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  container.append(renderer.domElement);
  const stage = new T.Scene();
  stage.background = new T.Color(0x21130f);
  const camera = new T.OrthographicCamera(-5, 5, 3, -3, 0.1, 50);
  camera.position.set(3.1, 7.4, 8.5);
  camera.lookAt(2.15, 0, 0);
  const hemi = new T.HemisphereLight(0xffe8d7, 0x7d3d26, 2.5);
  const sun = new T.DirectionalLight(0xffcfb4, 2);
  sun.position.set(-4, 7, 5);
  stage.add(hemi, sun);
  const ground = (x, z) => surface(task.type, x, z, task.seed);
  const geometry = new T.PlaneGeometry(10, 6, 40, 24).rotateX(-Math.PI / 2).translate(2, 0, 0);
  const points = geometry.attributes.position;
  for (let i = 0; i < points.count; i++) points.setY(i, ground(points.getX(i), points.getZ(i)));
  geometry.computeVertexNormals();
  stage.add(new T.Mesh(geometry, new T.MeshStandardMaterial({ color: 0x8c4e36, flatShading: true })));
  function block([x, z, w, h, d], color) {
    const model = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshStandardMaterial({ color }));
    model.position.set(x, h / 2, z);
    stage.add(model);
    return model;
  }
  for (const item of obstacles(task.type)) block(item, 0x4d312b);
  const crossing = task.type === "crossing"
    ? block(crossingObstacle(0, task.seed), 0xff9a34) : null;
  for (const [x, color] of [[0, 0xf7b59a], [goal, 0xa5eadf]]) {
    for (let i = -4; i <= 4; i++) {
      const z = i * 0.16;
      block([x, z, 0.085, 0.025, 0.11], color).position.y = ground(x, z) + 0.025;
    }
  }
  const bot = robot(controller);
  stage.add(bot.body, ...bot.legs.flat());
  const faultRing = task.recovery ? new T.Mesh(
    new T.RingGeometry(0.18, 0.215, 32),
    new T.MeshBasicMaterial({ color: 0xff5522, depthTest: false }),
  ) : null;
  if (faultRing) {
    faultRing.visible = false;
    faultRing.quaternion.copy(camera.quaternion);
    faultRing.renderOrder = 100;
    stage.add(faultRing);
  }
  let current;
  function draw(frame) {
    current = frame;
    const sync = (mesh, pose) => {
      mesh.position.copy(pose.position);
      mesh.quaternion.copy(pose.rotation);
    };
    sync(bot.body, frame.body);
    bot.lidar.rotation.y = frame.time * 5;
    frame.legs.forEach(({ upper, lower }, i) => {
      sync(bot.legs[i][0], upper);
      sync(bot.legs[i][1], lower);
    });
    if (crossing) {
      const [x, z, , h] = crossingObstacle(frame.time, task.seed);
      crossing.position.set(x, ground(x, z) + h / 2, z);
    }
    if (faultRing) {
      faultRing.visible = frame.time > 3;
      if (faultRing.visible) faultRing.position.copy(frame.legs[frame.failedLeg].lower.position);
    }
    renderer.render(stage, camera);
  }
  const observer = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = container;
    if (!w || !h) return;
    renderer.setSize(w, h);
    const half = Math.max(2.75, 5 / (w / h));
    Object.assign(camera, { left: -half * w / h, right: half * w / h, top: half, bottom: -half });
    camera.updateProjectionMatrix();
    if (current) draw(current);
  });
  observer.observe(container);
  return {
    draw,
    dispose() {
      observer.disconnect();
      release(stage);
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
