import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { GOLD } from './materials';

export type Prop = {
  group: THREE.Group;
  /** t: seconds, dt: seconds since last frame, near: 0..1 how close the camera is to this prop. */
  update(t: number, dt: number, near: number): void;
};

export function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const std = (color: number, roughness = 0.5, metalness = 0.2) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });
const gold = () => std(GOLD, 0.28, 0.95);
const dark = () => std(0x12151b, 0.5, 0.3);

const MONO = "ui-monospace, 'JetBrains Mono', Menlo, Consolas, monospace";

/** Round plinth a station stands on, with a thin gold edge. */
export function plinth(radius: number): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.03, 0.3, 64), std(0x0d1016, 0.4, 0.6));
  base.position.y = 0.15;
  g.add(base);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.03, 8, 96),
    new THREE.MeshBasicMaterial({ color: GOLD }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.3;
  g.add(ring);
  return g;
}

/** Radio transmitter with gimbal sticks and a telemetry screen. */
export function createRadio(): Prop {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new RoundedBoxGeometry(3.4, 0.6, 2.0, 4, 0.2), std(0x151920, 0.5, 0.35));
  body.position.y = 0.3;
  g.add(body);
  for (const sx of [-1, 1]) {
    const grip = new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.55, 1.3, 3, 0.2), std(0x0e1015, 0.8, 0.1));
    grip.position.set(sx * 1.55, 0.2, 0.55);
    g.add(grip);
  }
  const screenTex = canvasTexture(512, 320, (c) => {
    c.fillStyle = '#05080c';
    c.fillRect(0, 0, 512, 320);
    c.strokeStyle = '#ffc857';
    c.lineWidth = 4;
    c.strokeRect(6, 6, 500, 308);
    c.fillStyle = '#ffc857';
    c.font = `bold 34px ${MONO}`;
    c.fillText('LINK  OK', 28, 62);
    c.font = `26px ${MONO}`;
    c.fillStyle = '#c9b98a';
    c.fillText('250 Hz   RSSI -48 dBm', 28, 108);
    c.fillText('LQ 100%    BATT 16.2 V', 28, 150);
    c.strokeStyle = '#ffc857';
    c.lineWidth = 3;
    c.beginPath();
    for (let x = 0; x <= 456; x += 6) {
      const y = 250 + Math.sin(x * 0.045) * 22 + Math.sin(x * 0.13) * 8;
      if (x === 0) c.moveTo(28 + x, y);
      else c.lineTo(28 + x, y);
    }
    c.stroke();
  });
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 0.81),
    new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }),
  );
  screen.rotation.x = -Math.PI / 2;
  screen.position.set(0, 0.615, 0.1);
  g.add(screen);
  const sticks: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    const stick = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.1, 24), std(0x20242d, 0.4, 0.8));
    base.position.y = 0;
    stick.add(base);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 12), std(0x9aa3b2, 0.3, 1));
    rod.position.y = 0.28;
    stick.add(rod);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), gold());
    knob.position.y = 0.56;
    stick.add(knob);
    const pivot = new THREE.Group();
    pivot.add(stick);
    pivot.position.set(sx * 1.05, 0.62, 0.55);
    g.add(pivot);
    sticks.push(pivot);
  }
  for (let i = 0; i < 4; i++) {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.22), dark());
    sw.position.set(-0.75 + i * 0.5, 0.64, -0.75);
    g.add(sw);
    const tog = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.26, 8), gold());
    tog.position.set(-0.75 + i * 0.5, 0.76, -0.75);
    tog.rotation.z = i % 2 ? 0.45 : -0.45;
    g.add(tog);
  }
  const antBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.3, 12), dark());
  antBase.position.set(1.4, 0.75, -0.8);
  g.add(antBase);
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.1, 10), std(0x1a1d24, 0.6, 0.2));
  ant.position.set(1.4, 1.85, -0.8);
  ant.rotation.z = -0.25;
  g.add(ant);
  g.rotation.x = -0.28;
  return {
    group: g,
    update(t) {
      sticks.forEach((s, i) => {
        s.rotation.x = Math.sin(t * 1.3 + i * 1.7) * 0.3;
        s.rotation.z = Math.cos(t * 1.1 + i) * 0.3;
      });
    },
  };
}

/** An oversized flight-controller board with traces, an MCU and connectors. */
export function createFlightController(): Prop {
  const g = new THREE.Group();
  const rand = rng(11);
  const traces = canvasTexture(1024, 1024, (c) => {
    c.fillStyle = '#0a1411';
    c.fillRect(0, 0, 1024, 1024);
    c.lineCap = 'round';
    for (let i = 0; i < 90; i++) {
      c.strokeStyle = rand() > 0.3 ? 'rgba(160,138,64,0.55)' : 'rgba(255,200,87,0.85)';
      c.lineWidth = 3 + rand() * 3;
      c.beginPath();
      let x = rand() * 1024;
      let y = rand() * 1024;
      c.moveTo(x, y);
      for (let s = 0; s < 4; s++) {
        if (rand() > 0.5) x += (rand() - 0.5) * 360;
        else y += (rand() - 0.5) * 360;
        c.lineTo(x, y);
      }
      c.stroke();
    }
    c.fillStyle = 'rgba(255,200,87,0.9)';
    for (let i = 0; i < 70; i++) {
      c.beginPath();
      c.arc(rand() * 1024, rand() * 1024, 5 + rand() * 4, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = '#05080a';
    for (const [x, y] of [[70, 70], [954, 70], [70, 954], [954, 954]]) {
      c.beginPath();
      c.arc(x, y, 34, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#ffc857';
      c.lineWidth = 6;
      c.stroke();
    }
    c.fillStyle = 'rgba(255,243,214,0.8)';
    c.font = `bold 44px ${MONO}`;
    c.fillText('FLIGHT CONTROLLER', 260, 940);
    c.font = `30px ${MONO}`;
    c.fillText('GYRO  OSD  BLACKBOX  UART x6', 250, 985);
  });
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.12, 3.4),
    [std(0x0a1411), std(0x0a1411), new THREE.MeshStandardMaterial({ map: traces, roughness: 0.4, metalness: 0.3 }), std(0x050807), std(0x0a1411), std(0x0a1411)],
  );
  board.position.y = 0.4;
  g.add(board);
  const top = 0.46;
  const mcu = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.95), std(0x07080a, 0.4, 0.3));
  mcu.position.set(-0.3, top + 0.06, -0.1);
  g.add(mcu);
  const legs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.02, 0.16), gold(), 64);
  const m4 = new THREE.Matrix4();
  let n = 0;
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < 16; i++) {
      const o = -0.42 + i * 0.056;
      const p = new THREE.Vector3();
      const rot = new THREE.Euler(0, (side * Math.PI) / 2, 0);
      p.set(o, 0, 0.55).applyEuler(rot);
      m4.compose(p.add(new THREE.Vector3(-0.3, top + 0.02, -0.1)), new THREE.Quaternion().setFromEuler(rot), new THREE.Vector3(1, 1, 1));
      legs.setMatrixAt(n++, m4);
    }
  }
  g.add(legs);
  const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.02, 12), gold());
  dot.position.set(-0.65, top + 0.13, -0.45);
  g.add(dot);
  const gyro = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.09, 0.4), std(0x15181e, 0.4, 0.4));
  gyro.position.set(0.9, top + 0.045, 0.7);
  g.add(gyro);
  const flash = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.07, 0.32), std(0x0d0f13, 0.4, 0.3));
  flash.position.set(0.7, top + 0.035, -0.8);
  g.add(flash);
  const caps = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.1, 0.16, 14), std(0xc3c9d4, 0.3, 0.9), 12);
  for (let i = 0; i < 12; i++) {
    m4.makeTranslation(-1.3 + (i % 6) * 0.26, top + 0.08, 1.15 + Math.floor(i / 6) * 0.26);
    caps.setMatrixAt(i, m4);
  }
  g.add(caps);
  const usb = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.25, 0.5, 2, 0.05), std(0xd1d6de, 0.25, 1));
  usb.position.set(0, top + 0.12, 1.55);
  g.add(usb);
  for (let i = 0; i < 4; i++) {
    const jst = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.28), std(0xe8e4da, 0.7, 0));
    jst.position.set(-1.45, top + 0.11, -1.2 + i * 0.5);
    g.add(jst);
  }
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), new THREE.MeshBasicMaterial({ color: GOLD }));
  led.position.set(1.3, top + 0.07, -1.3);
  g.add(led);
  g.rotation.y = 0.5;
  return {
    group: g,
    update(t) {
      (led.material as THREE.MeshBasicMaterial).color.setHex(Math.sin(t * 5) > 0 ? GOLD : 0x3a2c0c);
    },
  };
}

/** A Jetson-class carrier board with a finned heatsink and a spinning fan. */
export function createJetson(): Prop {
  const g = new THREE.Group();
  const carrier = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.1, 2.7), std(0x0b1612, 0.5, 0.3));
  carrier.position.y = 0.35;
  g.add(carrier);
  const pins = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.16, 0.05), gold(), 80);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 40; i++) {
    m4.makeTranslation(-1.5 + i * 0.077, 0.48, 1.2);
    pins.setMatrixAt(i, m4);
    m4.makeTranslation(-1.5 + i * 0.077, 0.48, 1.05);
    pins.setMatrixAt(i + 40, m4);
  }
  g.add(pins);
  const module = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 1.6), std(0x0d1f18, 0.45, 0.3));
  module.position.y = 0.62;
  g.add(module);
  for (const [x, z] of [[-0.9, -0.65], [0.9, -0.65], [-0.9, 0.65], [0.9, 0.65]]) {
    const so = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 10), gold());
    so.position.set(x, 0.5, z);
    g.add(so);
  }
  const hsBase = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 1.45), std(0x8a919e, 0.3, 1));
  hsBase.position.y = 0.73;
  g.add(hsBase);
  const fins = new THREE.InstancedMesh(new THREE.BoxGeometry(0.045, 0.5, 1.45), std(0x9aa1ae, 0.3, 1), 22);
  for (let i = 0; i < 22; i++) {
    m4.makeTranslation(-0.9 + i * 0.0857, 1.03, 0);
    fins.setMatrixAt(i, m4);
  }
  g.add(fins);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.05, 10, 40), dark());
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 1.3;
  g.add(ring);
  const fan = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 0.14), std(0x1c2027, 0.5, 0.2));
    b.position.x = 0.24;
    const pivot = new THREE.Group();
    pivot.rotation.y = (i * Math.PI * 2) / 7;
    b.rotation.y = 0.4;
    pivot.add(b);
    fan.add(pivot);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 16), gold());
  fan.add(hub);
  fan.position.y = 1.3;
  g.add(fan);
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.28),
    new THREE.MeshBasicMaterial({
      map: canvasTexture(256, 64, (c) => {
        c.fillStyle = 'rgba(0,0,0,0)';
        c.clearRect(0, 0, 256, 64);
        c.fillStyle = '#ffc857';
        c.font = `bold 34px ${MONO}`;
        c.fillText('EDGE  AI', 14, 44);
      }),
      transparent: true,
      toneMapped: false,
    }),
  );
  label.rotation.x = -Math.PI / 2;
  label.position.set(0, 0.42, 1.05);
  g.add(label);
  return {
    group: g,
    update(_t, dt) {
      fan.rotation.y += dt * 14;
    },
  };
}

/** A depth camera bar with its lens windows and a pulsing emitter. */
export function createDepthCamera(): Prop {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new RoundedBoxGeometry(3.6, 0.55, 0.6, 4, 0.12), std(0x1a1e26, 0.35, 0.6));
  body.position.y = 0.8;
  g.add(body);
  const glass = new THREE.Mesh(
    new RoundedBoxGeometry(3.4, 0.42, 0.1, 3, 0.04),
    new THREE.MeshPhysicalMaterial({ color: 0x030407, roughness: 0.05, metalness: 0.3, clearcoat: 1 }),
  );
  glass.position.set(0, 0.8, 0.3);
  g.add(glass);
  const lenses: THREE.Mesh[] = [];
  [-1.35, -0.45, 0.45, 1.35].forEach((x, i) => {
    const r = i === 3 ? 0.12 : 0.15;
    const lens = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, 0.06, 24),
      i === 1
        ? new THREE.MeshBasicMaterial({ color: 0x6a1a14 })
        : new THREE.MeshPhysicalMaterial({ color: 0x0a0d18, roughness: 0.05, clearcoat: 1, metalness: 0.4 }),
    );
    lens.rotation.x = Math.PI / 2;
    lens.position.set(x, 0.8, 0.36);
    g.add(lens);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r + 0.02, 0.018, 8, 24), gold());
    rim.position.set(x, 0.8, 0.37);
    g.add(rim);
    if (i === 1) lenses.push(lens);
  });
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.18, 0.55, 14), std(0x20242d, 0.4, 0.8));
  stand.position.y = 0.3;
  g.add(stand);
  // Faint frustum showing the field of view.
  const fov = new THREE.Mesh(
    new THREE.ConeGeometry(2.2, 5, 4, 1, true),
    new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.05, side: THREE.DoubleSide, depthWrite: false }),
  );
  fov.rotation.x = -Math.PI / 2;
  fov.rotation.y = Math.PI / 4;
  fov.position.set(0, 0.8, 2.85);
  fov.scale.set(1.5, 1, 0.8);
  g.add(fov);
  return {
    group: g,
    update(t) {
      const m = lenses[0].material as THREE.MeshBasicMaterial;
      m.color.setRGB(0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * 6)), 0.05, 0.04);
    },
  };
}

/** A spinning LiDAR with a sweeping scan fan. */
export function createLidar(): Prop {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, 0.7, 48), std(0x161a21, 0.45, 0.6));
  base.position.y = 0.65;
  g.add(base);
  const head = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.82, 0.6, 48), std(0x0b0d11, 0.3, 0.4));
  head.add(dome);
  const window_ = new THREE.Mesh(
    new THREE.CylinderGeometry(0.8, 0.8, 0.14, 48, 1, true),
    new THREE.MeshBasicMaterial({ color: GOLD, side: THREE.DoubleSide }),
  );
  window_.position.y = 0.04;
  head.add(window_);
  head.position.y = 1.3;
  g.add(head);
  const fan = new THREE.Mesh(
    new THREE.CircleGeometry(7, 48, 0, 0.7),
    new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false }),
  );
  fan.rotation.x = -Math.PI / 2;
  fan.position.y = 1.34;
  g.add(fan);
  return {
    group: g,
    update(_t, dt) {
      head.rotation.y -= dt * 7;
      fan.rotation.z = head.rotation.y;
    },
  };
}

/** A room-sized SLAM point cloud that keeps re-scanning itself. */
export function createPointCloud(): Prop {
  const g = new THREE.Group();
  const rand = rng(7);
  const N = 90000;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const order = new Float32Array(N);
  const W = 9, D = 9, H = 4;
  const lo = new THREE.Color(0x8a5f0e);
  const mid = new THREE.Color(GOLD);
  const hi = new THREE.Color(0xfff3d6);
  const boxes = Array.from({ length: 7 }, () => ({
    x: (rand() - 0.5) * (W - 3), z: (rand() - 0.5) * (D - 3),
    w: 0.7 + rand() * 1.6, d: 0.7 + rand() * 1.6, h: 0.5 + rand() * 1.6,
  }));
  for (let i = 0; i < N; i++) {
    let x = 0, y = 0, z = 0;
    const k = rand();
    if (k < 0.3) { x = (rand() - 0.5) * W; z = (rand() - 0.5) * D; y = 0; }
    else if (k < 0.68) {
      const wall = Math.floor(rand() * 4);
      const u = (rand() - 0.5) * (wall % 2 ? D : W);
      y = rand() * H;
      if (wall === 0) { x = u; z = -D / 2; }
      else if (wall === 1) { x = W / 2; z = u; }
      else if (wall === 2) { x = u; z = D / 2; }
      else { x = -W / 2; z = u; }
      if (wall === 0 && Math.abs(u) < 1 && y < 2.2) y = 2.2 + rand() * (H - 2.2);
    } else {
      const b = boxes[Math.floor(rand() * boxes.length)];
      const face = Math.floor(rand() * 5);
      if (face === 4) { x = b.x + (rand() - 0.5) * b.w; z = b.z + (rand() - 0.5) * b.d; y = b.h; }
      else {
        y = rand() * b.h;
        if (face === 0) { x = b.x - b.w / 2; z = b.z + (rand() - 0.5) * b.d; }
        else if (face === 1) { x = b.x + b.w / 2; z = b.z + (rand() - 0.5) * b.d; }
        else if (face === 2) { z = b.z - b.d / 2; x = b.x + (rand() - 0.5) * b.w; }
        else { z = b.z + b.d / 2; x = b.x + (rand() - 0.5) * b.w; }
      }
    }
    x += (rand() - 0.5) * 0.05; y += (rand() - 0.5) * 0.05; z += (rand() - 0.5) * 0.05;
    pos.set([x, y, z], i * 3);
    const h = Math.min(1, y / H);
    const c = h < 0.5 ? lo.clone().lerp(mid, h * 2) : mid.clone().lerp(hi, (h - 0.5) * 2);
    col.set([c.r, c.g, c.b], i * 3);
    order[i] = Math.min(1, (Math.hypot(x + W / 2, z + D / 2) / Math.hypot(W, D)) * 0.9 + rand() * 0.1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aOrder', new THREE.BufferAttribute(order, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, H / 2, 0), 9);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uReveal: { value: 0 }, uSize: { value: 150 } },
    vertexShader: `
      attribute float aOrder; attribute vec3 color;
      uniform float uReveal; uniform float uSize;
      varying vec3 vColor; varying float vGlow;
      void main() {
        float d = uReveal - aOrder;
        vGlow = d > 0.0 ? exp(-d * 18.0) : 0.0;
        vColor = color * (0.55 + 1.6 * vGlow);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = d > 0.0 ? clamp(uSize / -mv.z, 1.5, 6.0) : 0.0;
      }`,
    fragmentShader: `
      varying vec3 vColor; varying float vGlow;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        if (r > 0.5) discard;
        gl_FragColor = vec4(vColor, 0.75 - r);
      }`,
  });
  const pts = new THREE.Points(geo, mat);
  g.add(pts);
  const scanner = new THREE.Mesh(new THREE.OctahedronGeometry(0.18), new THREE.MeshBasicMaterial({ color: 0xfff3d6 }));
  g.add(scanner);
  return {
    group: g,
    update(t) {
      const cycle = (t * 0.12) % 1.25;
      mat.uniforms.uReveal.value = Math.min(1.1, cycle);
      const a = t * 0.5;
      scanner.position.set(Math.cos(a) * 2.5, 1.2 + Math.sin(a * 2) * 0.2, Math.sin(a) * 2.5);
      scanner.rotation.y = t * 2;
    },
  };
}

/** A survey area on a dark map: boundary, keep-out zone and a lawn-mower path being flown. */
export function createSurveyMap(): Prop {
  const g = new THREE.Group();
  const MW = 6, MD = 4;
  const poly: [number, number][] = [[0.14, 0.28], [0.52, 0.12], [0.88, 0.3], [0.8, 0.78], [0.42, 0.9], [0.16, 0.7]];
  const keep: [number, number][] = [[0.42, 0.42], [0.56, 0.4], [0.6, 0.56], [0.46, 0.62]];
  const rand = rng(3);
  const tex = canvasTexture(1200, 800, (c) => {
    c.fillStyle = '#0a0e13';
    c.fillRect(0, 0, 1200, 800);
    c.strokeStyle = 'rgba(255,200,87,0.10)';
    c.lineWidth = 1;
    for (let i = 0; i < 12; i++) {
      c.beginPath();
      const cx = 400 + rand() * 500, cy = 250 + rand() * 300;
      for (let a = 0; a <= Math.PI * 2 + 0.1; a += 0.1) {
        const r = 60 + i * 45 + Math.sin(a * 3 + i) * 22 + Math.sin(a * 5) * 10;
        const x = cx + Math.cos(a) * r * 1.3, y = cy + Math.sin(a) * r;
        if (a === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
    }
    c.strokeStyle = 'rgba(255,255,255,0.05)';
    for (let x = 0; x < 1200; x += 60) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 800); c.stroke(); }
    for (let y = 0; y < 800; y += 60) { c.beginPath(); c.moveTo(0, y); c.lineTo(1200, y); c.stroke(); }
    const path = (pts: [number, number][]) => {
      c.beginPath();
      pts.forEach(([x, y], i) => (i ? c.lineTo(x * 1200, y * 800) : c.moveTo(x * 1200, y * 800)));
      c.closePath();
    };
    path(poly);
    c.fillStyle = 'rgba(255,200,87,0.10)';
    c.fill();
    c.strokeStyle = '#ffc857';
    c.lineWidth = 4;
    c.setLineDash([18, 10]);
    c.stroke();
    c.setLineDash([]);
    path(keep);
    c.fillStyle = 'rgba(220,70,60,0.35)';
    c.fill();
    c.strokeStyle = '#e0584c';
    c.lineWidth = 3;
    c.stroke();
    c.fillStyle = '#c9b98a';
    c.font = `22px ${MONO}`;
    c.fillText('SEARCH AREA', 70, 60);
    c.fillStyle = '#e0584c';
    c.fillText('KEEP-OUT', 640, 345);
    c.fillStyle = '#ffc857';
    c.fillText('N', 1130, 60);
    c.fillRect(1136, 70, 3, 40);
  });
  const table = new THREE.Mesh(new RoundedBoxGeometry(MW + 0.4, 0.22, MD + 0.4, 3, 0.08), std(0x10141b, 0.5, 0.5));
  table.position.y = 0.4;
  g.add(table);
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(MW, MD), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = 0.52;
  g.add(plane);
  // Lawn-mower path clipped to the polygon (scanlines, alternating direction).
  const toWorld = (x: number, y: number) => new THREE.Vector3((x - 0.5) * MW, 0.56, (y - 0.5) * MD);
  const pts: THREE.Vector3[] = [];
  const rows = 22;
  for (let r = 0; r < rows; r++) {
    const y = 0.12 + (r / (rows - 1)) * 0.78;
    const xs: number[] = [];
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length];
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) xs.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
    }
    if (xs.length < 2) continue;
    const a = Math.min(...xs), b = Math.max(...xs);
    const seg = r % 2 ? [b, a] : [a, b];
    pts.push(toWorld(seg[0], y), toWorld(seg[1], y));
  }
  const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xfff3d6 }));
  g.add(line);
  const marker = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.3, 4), new THREE.MeshBasicMaterial({ color: GOLD }));
  marker.rotation.x = Math.PI;
  g.add(marker);
  const total = pts.length;
  g.rotation.x = 0.12;
  return {
    group: g,
    update(t) {
      const k = (t * 0.09) % 1.15;
      const f = Math.min(1, k) * (total - 1);
      const i = Math.floor(f);
      lineGeo.setDrawRange(0, Math.min(total, i + 2));
      const a = pts[Math.min(i, total - 1)], b = pts[Math.min(i + 1, total - 1)];
      marker.position.lerpVectors(a, b, f - i).add(new THREE.Vector3(0, 0.22, 0));
    },
  };
}

/** A tall translucent beam of light that marks a waypoint. */
export function createBeam(height = 7): THREE.Mesh {
  const tex = canvasTexture(8, 128, (c) => {
    const gr = c.createLinearGradient(0, 128, 0, 0);
    gr.addColorStop(0, 'rgba(255,200,87,0.95)');
    gr.addColorStop(1, 'rgba(255,200,87,0)');
    c.fillStyle = gr;
    c.fillRect(0, 0, 8, 128);
  });
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, height, 24, 1, true),
    new THREE.MeshBasicMaterial({
      map: tex, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    }),
  );
  m.position.y = height / 2;
  return m;
}
