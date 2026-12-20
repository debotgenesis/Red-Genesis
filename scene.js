import { tools } from "./lab-tools.js";
import { surface } from "./courses.js";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { terrain } from "./physics.js";

const PI = Math.PI,
  tau = PI * 2;
const V = (...v) => new T.Vector3(...v);
const color = (x) => new T.Color(x);
const bone = 0xe9e5d9,
  alloy = 0x89909a,
  dark = 0x303337,
  black = 0x121417,
  red = 0xe03619;

// Bake the static pieces of each link together, retaining one draw call per rigid body.
function fabricate() {
  const pieces = [];
  function add(geo, c, x, y, z, rx = 0, ry = 0, rz = 0) {
    if (geo.index) {
      const g = geo;
      geo = g.toNonIndexed();
      g.dispose();
    }
    geo.deleteAttribute("uv");
    const a = new Float32Array(geo.attributes.position.count * 3),
      rgb = color(c);
    for (let i = 0; i < a.length; i += 3) rgb.toArray(a, i);
    geo.setAttribute("color", new T.BufferAttribute(a, 3));
    geo.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    pieces.push(geo);
  }
  const box = (c, x, y, z, w, h, d, r = 0, rz = 0) =>
    add(
      r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d),
      c,
      x,
      y,
      z,
      0,
      0,
      rz,
    );
  const drum = (c, x, y, z, r, h, axis = "z", segments = 24) =>
    add(
      new T.CylinderGeometry(r, r, h, segments),
      c,
      x,
      y,
      z,
      axis === "z" ? PI / 2 : 0,
      0,
      axis === "x" ? PI / 2 : 0,
    );
  function motor(y, s, r) {
    for (const [scale, z, h, c] of [
      [1, 0, 0.102, dark],
      [0.97, 0.049, 0.018, alloy],
      [0.81, 0.061, 0.015, black],
      [0.71, 0.071, 0.013, alloy],
      [0.51, 0.079, 0.01, dark],
      [0.16, 0.085, 0.006, red],
    ])
      drum(c, 0, y, s * z, r * scale, h);
    for (let k = 0; k < 8; k++)
      drum(
        black,
        0.88 * r * Math.sin((k * PI) / 4),
        y + 0.88 * r * Math.cos((k * PI) / 4),
        s * 0.06,
        0.004,
        0.008,
        "z",
        6,
      );
  }
  function mesh() {
    const geo = mergeGeometries(pieces);
    pieces.forEach((g) => g.dispose());
    const m = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({
        vertexColors: true,
        metalness: 0.37,
        roughness: 0.46,
      }),
    );
    m.castShadow = m.receiveShadow = true;
    return m;
  }
  return { add, box, drum, motor, mesh };
}

function decal(text, w, h) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.font = "italic 900 122px Arial";
  ctx.fillStyle = "#d4240c";
  ctx.textAlign = "center";
  ctx.fillText(text, 256, 110, 495);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  );
}

function robot({ length: l, width: w, leg: h }) {
  const { box, drum, mesh } = fabricate(),
    b = w / 2,
    f = l / 2;
  box(black, 0, -0.024, 0, l, 0.182, w, 0.04);
  box(bone, 0, 0.054, 0, l * 0.98, 0.132, w + 0.005, 0.03);
  box(dark, -0.02, 0.12, 0, l * 0.82, 0.02, w * 0.7, 0.009);
  for (const s of [-1, 1]) {
    box(bone, -l * 0.035, 0.023, s * b, l * 0.62, 0.153, 0.036, 0.014);
    box(red, -l * 0.29, 0.026, s * (b + 0.019), 0.028, 0.126, 0.005);
    for (let k = 0; k < 6; k++)
      box(
        black,
        l * 0.115 + k * 0.017,
        0.042,
        s * (b + 0.02),
        0.009,
        0.066,
        0.012,
        0,
        -0.2,
      );
    for (const x of [-0.32, 0.31]) {
      box(alloy, x * l, -0.07, s * (b + 0.011), 0.09, 0.046, 0.037, 0.01);
      for (const t of [-1, 1])
        drum(
          black,
          x * l + 0.025 * t,
          -0.07,
          s * (b + 0.032),
          0.007,
          0.007,
          "z",
          6,
        );
    }
    box(dark, -f * 0.065, 0.139, s * b * 0.81, l * 0.68, 0.018, 0.015, 0.006);
    for (const x of [-0.35, 0.29])
      box(alloy, x * l, 0.122, s * b * 0.81, 0.017, 0.045, 0.019);
  }
  for (let k = 0; k < 10; k++)
    box(black, -l * 0.32 + k * 0.018, 0.134, 0, 0.012, 0.009, w * 0.53);
  box(bone, f, 0.012, 0, 0.129, 0.211, w * 0.93, 0.04);
  box(black, f + 0.057, 0.014, 0, 0.046, 0.153, w * 0.82, 0.022);
  for (const s of [-1, 1]) {
    for (const [r, d, c] of [
      [0.061, 0.081, alloy],
      [0.054, 0.09, dark],
      [0.039, 0.097, black],
      [0.029, 0.102, 0x183147],
      [0.017, 0.106, black],
    ])
      drum(c, f + d, 0.015, s * w * 0.225, r, 0.009, "x");
    drum(0x90c9ff, f + 0.111, 0.025, s * w * 0.225 + 0.01, 0.006, 0.004, "x");
  }
  for (let k = -1; k <= 1; k++)
    box(red, f + 0.083, k * 0.025, 0, 0.008, 0.011, 0.034);
  const sensor = l * 0.19;
  drum(alloy, sensor, 0.147, 0, 0.089, 0.037, "y");
  drum(black, sensor, 0.194, 0, 0.082, 0.06, "y");
  drum(bone, sensor, 0.227, 0, 0.085, 0.012, "y");
  drum(red, sensor, 0.17, 0, 0.083, 0.006, "y");
  const body = mesh();
  for (const s of [-1, 1]) {
    const tag = decal("R3D", l * 0.245, 0.089);
    tag.position.set(-l * 0.095, 0.027, s * (b + 0.021));
    tag.rotation.y = s === 1 ? 0 : PI;
    body.add(tag);
  }
  const led = new T.Mesh(
    new T.BoxGeometry(0.009, 0.012, 0.03),
    new T.MeshBasicMaterial({ color: 0xff3208 }),
  );
  led.position.set(0.081, 0.008, 0);
  const lidar = new T.Group();
  lidar.position.set(sensor, 0.195, 0);
  lidar.add(led);
  body.add(lidar);
  for (const s of [-1, 1]) {
    const lens = new T.Mesh(
      new T.CircleGeometry(0.012, 16),
      new T.MeshBasicMaterial({ color: 0x67dfff }),
    );
    lens.rotation.y = PI / 2;
    lens.position.set(f + 0.112, 0.014, s * w * 0.225);
    body.add(lens);
  }
  const wear = new Float32Array(body.geometry.attributes.position.count * 3);
  const pos = body.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++)
    wear.set([pos.getX(i), pos.getY(i), pos.getZ(i)], i * 3);
  body.geometry.setAttribute("localPanel", new T.BufferAttribute(wear, 3));
  body.material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "attribute vec3 localPanel; varying vec3 panelCoord;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\npanelCoord=localPanel;",
      );
    shader.fragmentShader =
      "varying vec3 panelCoord;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
    vec3 cell=floor(panelCoord*vec3(120.,490.,180.));
    float speck=fract(sin(dot(cell,vec3(12.31,74.42,15.52)))*21317.);
    diffuseColor.rgb*=.95+.08*speck-.32*step(.965,speck);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.22,.09,.04),.15*smoothstep(.025,.1,-panelCoord.y));`,
      );
  };
  const legs = Array.from({ length: 4 }, (_, i) => {
    const s = i % 2 ? -1 : 1;
    return ["upper", "lower"].map((name, k) => {
      const { box, motor, drum, mesh, add } = fabricate();
      const t = h / 2;
      motor(t, s, k ? 0.061 : 0.086);
      box(black, 0, 0, 0, k ? 0.052 : 0.084, h, 0.056, 0.016);
      box(alloy, 0.037, 0.0, 0, 0.015, h * 0.8, 0.067, 0.005);
      box(
        k ? alloy : bone,
        0,
        0.028,
        s * 0.033,
        k ? 0.074 : 0.102,
        h * 0.58,
        0.038,
        0.014,
      );
      box(red, 0, h * 0.18, s * 0.053, k ? 0.066 : 0.098, 0.025, 0.006);
      for (let j = 0; j < 3; j++)
        box(dark, -0.012, -0.011 * j, s * 0.054, 0.032, 0.005, 0.005);
      drum(alloy, -0.044, -0.005, 0, 0.012, h * 0.68, "y");
      drum(black, -0.044, -h * 0.08, 0, 0.018, h * 0.41, "y");
      for (let j = 0; j < 6; j++)
        drum(dark, -0.044, -h * 0.235 + j * 0.013, 0, 0.021, 0.006, "y");
      add(
        new T.TubeGeometry(
          new T.CatmullRomCurve3([
            V(-0.02, t, 0.03 * s),
            V(-0.079, t * 0.76, s * 0.045),
            V(-0.06, -t * 0.63, s * 0.042),
            V(0, -t, 0),
          ]),
          14,
          0.007,
          6,
          false,
        ),
        black,
        0,
        0,
        0,
      );
      drum(alloy, 0.062, 0.01, s * 0.016, 0.009, h * 0.64, "y");
      drum(dark, 0.062, 0.05, s * 0.016, 0.015, h * 0.34, "y");
      for (let j = 0; j < 4; j++)
        drum(alloy, 0.062, 0.022 * j, s * 0.016, 0.017, 0.004, "y");
      if (k) {
        for (let j = 0; j < 3; j++)
          drum(dark, 0, -t + 0.05 + j * 0.014, 0, 0.049, 0.009, "y");
        add(new T.SphereGeometry(0.055, 16, 12), black, 0, -t, 0);
        drum(red, 0, -t + 0.04, 0, 0.045, 0.021, "y");
      }
      return mesh();
    });
  });
  return { body, lidar, legs };
}
function release(group) {
  group.traverse((obj) => {
    obj.geometry?.dispose();
    obj.material?.map?.dispose();
    obj.material?.dispose();
  });
}

export function scene(
  container,
  world,
  seed = 42,
  mission = false,
  course = null,
) {
  const renderer = new T.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const canvas = renderer.domElement;
  canvas.style.cssText =
    "width:100%;height:100%;display:block;touch-action:none";
  container.append(canvas);
  const root = new T.Scene(),
    camera = new T.PerspectiveCamera(37, 1, 0.035, 170);
  const controls = new OrbitControls(camera, canvas);
  controls.minDistance = 1.3;
  controls.maxDistance = 10;
  controls.enablePan = false;
  controls.maxPolarAngle = PI * 0.54;
  controls.enableDamping = true;
  function resizeCanvas() {
    const w = container.clientWidth,
      h = container.clientHeight;
    if (w && h) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
  }
  const resize = new ResizeObserver(resizeCanvas);
  resizeCanvas();
  resize.observe(container);
  const mars = world === "Mars",
    earth = world === "Earth";
  const ground = mars ? 0x9d4530 : earth ? 0x777458 : 0x686971;
  const mist = mars ? 0xe58b63 : earth ? 0xcde6ef : 0x464457;
  const skyColor = mars ? 0x280c12 : earth ? 0x36719d : 0x03030b;
  let state = seed >>> 0;
  const rng = () =>
    (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  root.fog = new T.FogExp2(mist, mars ? 0.031 : 0.024);
  const sky = new T.Mesh(
    new T.SphereGeometry(120, 48, 32),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        top: { value: color(skyColor) },
        horizon: { value: color(mist) },
      },
      vertexShader:
        "varying vec3 dir; void main(){dir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `varying vec3 dir;uniform vec3 top,horizon;
   void main(){vec3 d=normalize(dir);float v=clamp(d.y,0.,1.);
   vec3 col=mix(top,horizon,exp(-5.*v));
   float light=max(0.,dot(d,normalize(vec3(-.86,.16,-.51))));
   col+=vec3(1.,.7,.4)*(pow(light,70.)*.54+smoothstep(.9995,.9997,light));
   gl_FragColor=vec4(col,1.);
   #include <colorspace_fragment>
   }`,
    }),
  );
  root.add(sky);
  root.add(new T.HemisphereLight(0xe4eeff, mars ? 0xe98561 : 0x909090, 1.7));
  const sun = new T.DirectionalLight(0xffeee0, 3.9),
    rim = new T.DirectionalLight(mars ? 0xffac78 : 0xbacfff, 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, {
    left: -3,
    right: 3,
    top: 3,
    bottom: -3,
    near: 0.1,
    far: 20,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.00018;
  sun.shadow.normalBias = 0.007;
  rim.position.set(-3, 1, -3);
  root.add(sun, sun.target, rim);
  const land = new T.MeshStandardMaterial({
    color: ground,
    flatShading: true,
    roughness: 0.98,
    vertexColors: true,
  });
  land.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
 vec3 p=(vec4(-vViewPosition,1.)*viewMatrix).xyz + cameraPosition;
 float grain=fract(sin(dot(floor(p*190.),vec3(43.1,77.5,21.5)))*1843.);
 diffuseColor.rgb*=.82+.29*grain;`,
    );
  };
  const plane = new T.PlaneGeometry(
    mission ? 200 : 84,
    mission ? 174 : 64,
    256,
    144,
  ).rotateX(-PI / 2);
  const pos = plane.attributes.position,
    colors = [];
  const sides = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i);
    const side = mission
      ? Math.min(24, Math.max(0, Math.abs(z) - 21, Math.abs(x) - 39))
      : Math.max(0, Math.abs(z) - 4);
    sides.push(
      side *
        0.17 *
        (1 +
          Math.cos(x * 0.29) * 0.47 +
          Math.sin(x * 0.85 + z * 0.52) * 0.26 +
          rng() * 0.35),
    );
    const l = 0.61 + rng() * 0.55;
    colors.push(l, l, l);
  }
  plane.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  const floor = new T.Mesh(plane, land);
  floor.receiveShadow = true;
  floor.frustumCulled = false;
  root.add(floor);
  const rock = new T.InstancedMesh(
    new T.DodecahedronGeometry(1),
    new T.MeshStandardMaterial({ flatShading: true }),
    1350,
  );
  const marker = new T.Object3D(),
    rocks = [];
  for (let i = 0; i < rock.count; i++) {
    const x = (rng() - 0.5) * 36,
      z = (rng() - 0.5) * 20;
    const r =
      Math.abs(z) < 1.3 ? rng() * 0.017 : 0.025 + Math.pow(rng(), 7) * 0.6;
    marker.position.set(x, terrain(x, z, seed), z);
    marker.rotation.set(rng(), rng() * 6, rng());
    marker.scale.set(r * 1.7, r * 0.72, r);
    rocks.push({
      x,
      z,
      rotation: marker.rotation.clone(),
      scale: marker.scale.clone(),
    });
    marker.updateMatrix();
    rock.setMatrixAt(i, marker.matrix);
    rock.setColorAt(i, color(ground).multiplyScalar(0.11 + 0.69 * rng()));
  }
  rock.castShadow = rock.receiveShadow = true;
  root.add(rock);
  const particles = new T.BufferGeometry();
  const dust = new Float32Array(540 * 3);
  for (let i = 0; i < dust.length; i += 3) {
    dust[i] = rng() * 18 - 9;
    dust[i + 1] = rng() * 6;
    dust[i + 2] = rng() * 18 - 9;
  }
  particles.setAttribute("position", new T.BufferAttribute(dust, 3));
  const motes = new T.Points(
    particles,
    new T.PointsMaterial({
      size: 0.009,
      color: 0xffeacb,
      transparent: true,
      opacity: mars ? 0.46 : 0.15,
      depthWrite: false,
    }),
  );
  root.add(motes);
  const stars = new T.BufferGeometry();
  const dots = [];
  for (let i = 0; i < 1400; i++)
    dots.push(
      ...V(rng() - 0.5, rng() * 0.5, rng() - 0.5)
        .normalize()
        .multiplyScalar(90)
        .toArray(),
    );
  stars.setAttribute("position", new T.Float32BufferAttribute(dots, 3));
  const field = new T.Points(
    stars,
    new T.PointsMaterial({
      size: 0.15,
      color: 0xffffff,
      transparent: true,
      opacity: earth ? 0 : 0.48,
      fog: false,
    }),
  );
  root.add(field);
  let bot,
    signature,
    chunk,
    previous = V(),
    offset = V(),
    dead = false;
  const displayTools = course ? tools(root, course) : null;
  if (course === "indoor") {
    land.color.setHex(0x414850);
    rock.visible = motes.visible = false;
    root.fog.color.setHex(0x1e242a);
  }
  let angle = "front";
  const group = new T.Group();
  root.add(group);
  function view(name) {
    angle = name;
    controls.enabled = !["optic", "track", "joint"].includes(name);
    camera.fov = name === "optic" ? 80 : 37;
    camera.updateProjectionMatrix();
    controls.autoRotate = name === "orbit";
    const direction =
      name === "side"
        ? V(0, 0.23, 1)
        : name === "overhead"
          ? V(0.01, 1, 0)
          : V(0.82, 0.32, 1);
    camera.position
      .copy(controls.target)
      .addScaledVector(
        direction.normalize(),
        Math.max(2.53, 2.55 / (camera.aspect || 1)),
      );
    controls.update();
  }
  view("front");
  function sync(mesh, pose) {
    mesh.position.copy(pose.position);
    mesh.quaternion.copy(pose.rotation);
  }
  function update(frame, mode = "standard", joint = 0) {
    if (dead) return;
    const { body, legs, g, time } = frame;
    const key = [g.width, g.length, g.leg].join("/");
    if (key !== signature) {
      release(group);
      group.clear();
      signature = key;
      bot = robot(g);
      group.add(bot.body, ...bot.legs.flat());
    }
    sync(bot.body, body);
    bot.lidar.rotation.y = time * 5;
    legs.forEach(({ upper, lower }, i) => {
      sync(bot.legs[i][0], upper);
      sync(bot.legs[i][1], lower);
    });
    const { x, y, z } = body.position;
    const origin = Math.round(x / 12) * 12;
    if (chunk !== origin) {
      chunk = origin;
      floor.position.x = origin;
      for (let i = 0; i < pos.count; i++)
        pos.setY(
          i,
          surface(course, pos.getX(i) + origin, pos.getZ(i), seed) +
            sides[i] -
            0.008,
        );
      pos.needsUpdate = true;
      plane.computeVertexNormals();
      for (const [i, r] of rocks.entries()) {
        const rx = r.x + 36 * Math.round((origin - r.x) / 36);
        marker.position.set(rx, surface(course, rx, r.z, seed), r.z);
        marker.scale.copy(r.scale);
        marker.rotation.copy(r.rotation);
        marker.updateMatrix();
        rock.setMatrixAt(i, marker.matrix);
      }
      rock.instanceMatrix.needsUpdate = true;
      rock.computeBoundingSphere();
    }
    if (displayTools) displayTools(bot, frame, mode);
    if (angle === "optic") {
      camera.position.copy(
        V(g.length / 2 + 0.145, 0.025, 0)
          .applyQuaternion(bot.body.quaternion)
          .add(bot.body.position),
      );
      camera.lookAt(
        V(1, -0.27, 0)
          .applyQuaternion(bot.body.quaternion)
          .add(camera.position),
      );
    } else if (angle === "track") {
      camera.position.set(
        x + 2 * Math.cos(0.6 + time * 0.35),
        y + 0.27 + 0.25 * Math.sin(time * 0.55),
        z + 2 * Math.sin(0.6 + time * 0.35),
      );
      camera.lookAt(x, y - g.leg * 0.64, z);
    } else if (angle === "joint") {
      const piece = bot.legs[Math.floor(joint / 2)][joint % 2];
      const anchor = V(0, g.leg / 2, 0)
        .applyQuaternion(piece.quaternion)
        .add(piece.position);
      camera.position
        .copy(anchor)
        .add(V(0.16, 0.06, Math.floor(joint / 2) % 2 ? -0.64 : 0.64));
      camera.lookAt(anchor);
    } else {
      previous.set(x, y - g.leg * 0.64, z);
      offset.copy(previous).sub(controls.target);
      if (offset.length() < 1) offset.multiplyScalar(0.14);
      camera.position.add(offset);
      controls.target.add(offset);
      controls.update();
    }
    sky.position.copy(camera.position);
    field.position.copy(camera.position);
    sun.target.position.set(x, 0, z);
    sun.position.set(x + 2, 6, z - 4);
    motes.position.set(
      x + Math.sin(time * 0.28) * 2,
      0,
      z + Math.sin(time * 0.14),
    );
    renderer.render(root, camera);
  }
  if (mission) {
    controls.maxDistance = 115;
    controls.maxPolarAngle = 1.49;
    root.fog.density = 0.009;
    rock.visible = false;
    for (let i = 0; i < pos.count; i++)
      pos.setY(i, terrain(pos.getX(i), pos.getZ(i), seed) + sides[i] - 0.01);
    pos.needsUpdate = true;
    plane.computeVertexNormals();
    Object.assign(sun.shadow.camera, {
      left: -29,
      right: 29,
      top: 29,
      bottom: -29,
      far: 120,
    });
    sun.shadow.camera.updateProjectionMatrix();
  }
  function display(center, direction) {
    if (direction) {
      controls.target.copy(center);
      camera.position.copy(center).add(direction);
    } else {
      offset.copy(center).sub(controls.target);
      camera.position.add(offset);
      controls.target.copy(center);
    }
    controls.update();
    sky.position.copy(camera.position);
    field.position.copy(camera.position);
    sun.target.position.copy(center);
    sun.position.copy(center).add(V(16, 48, -32));
    renderer.render(root, camera);
  }
  return {
    root,
    display,
    camera,
    view,
    update,
    dispose() {
      dead = true;
      resize.disconnect();
      controls.dispose();
      release(root);
      sun.shadow.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}

export { robot, release };
