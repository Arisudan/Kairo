import * as THREE from 'three';
import { makeMaterials, type Materials, GOLD } from './materials';

export type DronePart = {
  object: THREE.Object3D;
  home: THREE.Vector3;
  /** Direction and distance this part moves in the exploded view. */
  explode: THREE.Vector3;
  label: string;
};

export type Drone = {
  group: THREE.Group;
  props: { mesh: THREE.Object3D; dir: 1 | -1 }[];
  blur: THREE.Mesh[];
  parts: DronePart[];
  setExplode(t: number): void;
  setThrottle(t: number): void;
  spin(dt: number): void;
};

function box(w: number, h: number, d: number, m: THREE.Material) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
}
function cyl(rt: number, rb: number, h: number, m: THREE.Material, seg = 24) {
  return new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
}

/** One propeller blade: a tapered, twisted planform extruded thin. */
function bladeGeometry(len: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, -0.06);
  s.bezierCurveTo(len * 0.25, -0.2, len * 0.7, -0.18, len, -0.07);
  s.lineTo(len, 0.05);
  s.bezierCurveTo(len * 0.7, 0.14, len * 0.3, 0.16, 0, 0.1);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false });
  g.translate(0, 0, -0.006);
  // Twist: pitch is steeper near the hub than at the tip.
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const k = v.x / len;
    const a = THREE.MathUtils.lerp(0.5, 0.16, k);
    const y = v.y;
    const z = v.z;
    v.y = y * Math.cos(a) - z * Math.sin(a);
    v.z = y * Math.sin(a) + z * Math.cos(a);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  // Dark blade with a gold tip, painted with vertex colours.
  const colors = new Float32Array(pos.count * 3);
  const base = new THREE.Color(0x3b4452);
  const tipC = new THREE.Color(GOLD);
  for (let i = 0; i < pos.count; i++) {
    const c = pos.getX(i) / len > 0.8 ? tipC : base;
    colors.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

function makePropeller(m: Materials, bladeGeo: THREE.BufferGeometry, radius: number) {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(bladeGeo, m.prop);
    b.rotation.y = (i * Math.PI * 2) / 3;
    g.add(b);
  }
  const hub = cyl(0.11, 0.13, 0.06, m.anodised, 20);
  hub.position.y = 0.03;
  g.add(hub);
  void radius;
  return g;
}

export function createDrone(): Drone {
  const m = makeMaterials();
  const group = new THREE.Group();
  const parts: DronePart[] = [];
  const props: Drone['props'] = [];
  const blur: THREE.Mesh[] = [];

  const track = (object: THREE.Object3D, label: string, explode: THREE.Vector3) => {
    parts.push({ object, home: object.position.clone(), explode, label });
    return object;
  };

  // Frame: bottom plate plus four arms in a true-X layout.
  const frame = new THREE.Group();
  const bottom = box(1.7, 0.07, 1.0, m.carbon);
  frame.add(bottom);
  const armLen = 2.0;
  const motorPos: THREE.Vector3[] = [];
  const diag = Math.SQRT1_2;
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    const arm = box(armLen, 0.09, 0.36, m.carbon);
    const dir = new THREE.Vector3(sx * diag, 0, sz * diag);
    arm.position.copy(dir).multiplyScalar(armLen / 2 + 0.25);
    arm.rotation.y = Math.atan2(-dir.z, dir.x);
    frame.add(arm);
    motorPos.push(dir.clone().multiplyScalar(armLen + 0.28));
  }
  track(frame, 'Carbon frame', new THREE.Vector3(0, -1.5, 0));
  group.add(frame);

  // Top plate and gold standoffs.
  const top = new THREE.Group();
  const topPlate = box(1.15, 0.05, 0.82, m.carbon);
  topPlate.position.y = 0.82;
  top.add(topPlate);
  track(top, 'Top plate', new THREE.Vector3(0, 2.6, 0));
  group.add(top);
  const standoffs = new THREE.Group();
  for (const [x, z] of [[0.5, 0.33], [-0.5, 0.33], [0.5, -0.33], [-0.5, -0.33]]) {
    const s = cyl(0.045, 0.045, 0.8, m.anodised, 12);
    s.position.set(x, 0.4, z);
    standoffs.add(s);
  }
  track(standoffs, 'Standoffs', new THREE.Vector3(0, 0.2, 0));
  group.add(standoffs);

  // ESC and flight controller boards.
  const makeBoard = (y: number, chips: number, tint: THREE.Material) => {
    const b = new THREE.Group();
    const pcb = box(0.9, 0.04, 0.9, tint);
    b.add(pcb);
    for (let i = 0; i < chips; i++) {
      const w = 0.08 + ((i * 37) % 7) * 0.02;
      const chip = box(w, 0.035, w, m.black);
      chip.position.set(-0.3 + ((i * 53) % 10) * 0.06, 0.035, -0.3 + ((i * 29) % 10) * 0.06);
      b.add(chip);
    }
    const pad = (x: number, z: number) => {
      const p = cyl(0.03, 0.03, 0.045, m.pcbGold, 10);
      p.position.set(x, 0.01, z);
      b.add(p);
    };
    for (let i = 0; i < 4; i++) {
      pad(-0.38, -0.3 + i * 0.2);
      pad(0.38, -0.3 + i * 0.2);
    }
    b.position.y = y;
    return b;
  };
  const esc = track(makeBoard(0.28, 9, m.pcb), 'ESC', new THREE.Vector3(0, -0.4, 0));
  const fc = track(makeBoard(0.55, 14, m.pcb), 'Flight controller', new THREE.Vector3(0, 0.9, 0));
  group.add(esc, fc);
  // The flight controller's MCU is a larger chip with a gold dot marking pin 1.
  const mcu = box(0.22, 0.04, 0.22, m.black);
  mcu.position.set(0, 0.04, 0);
  fc.add(mcu);
  const pin1 = cyl(0.015, 0.015, 0.045, m.pcbGold, 8);
  pin1.position.set(-0.08, 0.045, -0.08);
  fc.add(pin1);

  // Battery on top, with a gold strap.
  const battery = new THREE.Group();
  const lipo = box(1.5, 0.42, 0.6, m.lipo);
  battery.add(lipo);
  const strap = box(0.12, 0.45, 0.66, m.rubber);
  strap.position.x = 0.25;
  battery.add(strap);
  const stripe = box(0.5, 0.02, 0.4, m.anodised);
  stripe.position.set(-0.35, 0.215, 0);
  battery.add(stripe);
  battery.position.y = 1.1;
  track(battery, 'Battery', new THREE.Vector3(0, 4.2, 0));
  group.add(battery);

  // Camera cage at the front, tilted up.
  const cam = new THREE.Group();
  const camBody = box(0.36, 0.36, 0.34, m.black);
  cam.add(camBody);
  const lens = cyl(0.12, 0.12, 0.14, m.lens, 24);
  lens.rotation.z = Math.PI / 2;
  lens.position.x = 0.2;
  cam.add(lens);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.018, 8, 24), m.anodised);
  ring.rotation.y = Math.PI / 2;
  ring.position.x = 0.27;
  cam.add(ring);
  cam.position.set(1.05, 0.32, 0);
  cam.rotation.z = 0.42;
  track(cam, 'FPV camera', new THREE.Vector3(2.4, 0.6, 0));
  group.add(cam);

  // Rear antenna.
  const ant = new THREE.Group();
  const mast = cyl(0.02, 0.02, 0.9, m.rubber, 8);
  mast.position.y = 0.45;
  ant.add(mast);
  const tip = cyl(0.03, 0.03, 0.14, m.ledWhite, 8);
  tip.position.y = 0.95;
  ant.add(tip);
  ant.position.set(-0.95, 0.2, 0.1);
  ant.rotation.z = 0.5;
  track(ant, 'Receiver antenna', new THREE.Vector3(-2.2, 0.8, 0));
  group.add(ant);

  // Motors, propellers, motion-blur discs and arm LEDs.
  const bladeGeo = bladeGeometry(1.0);
  motorPos.forEach((p, i) => {
    const motor = new THREE.Group();
    const stator = cyl(0.22, 0.24, 0.12, m.black, 24);
    stator.position.y = 0.06;
    motor.add(stator);
    const bell = cyl(0.2, 0.2, 0.2, m.anodised, 28);
    bell.position.y = 0.22;
    motor.add(bell);
    const cap = cyl(0.17, 0.17, 0.03, m.black, 24);
    cap.position.y = 0.34;
    motor.add(cap);
    const screw = cyl(0.05, 0.05, 0.04, m.steel, 8);
    screw.position.y = 0.36;
    motor.add(screw);
    motor.position.set(p.x, 0.08, p.z);
    track(motor, 'Motor', new THREE.Vector3(Math.sign(p.x) * 1.6, 0.4, Math.sign(p.z) * 1.6));
    group.add(motor);

    const dir: 1 | -1 = i === 0 || i === 3 ? 1 : -1;
    const prop = makePropeller(m, bladeGeo, 1.0);
    prop.position.set(p.x, 0.48, p.z);
    track(prop, 'Propeller', new THREE.Vector3(Math.sign(p.x) * 1.6, 2.2, Math.sign(p.z) * 1.6));
    group.add(prop);
    props.push({ mesh: prop, dir });

    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(1.0, 48),
      new THREE.MeshBasicMaterial({
        color: GOLD, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
      }),
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.02;
    prop.add(disc);
    blur.push(disc);

    const led = box(0.16, 0.03, 0.08, i < 2 ? m.ledWhite : m.led);
    led.position.set(p.x * 0.7, -0.07, p.z * 0.7);
    frame.add(led);
  });

  group.scale.setScalar(0.5);
  group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });

  const explodeScratch = new THREE.Vector3();
  return {
    group,
    props,
    blur,
    parts,
    setExplode(t: number) {
      const e = THREE.MathUtils.smoothstep(t, 0, 1);
      for (const p of parts) {
        p.object.position.copy(p.home).add(explodeScratch.copy(p.explode).multiplyScalar(e));
      }
    },
    setThrottle(t: number) {
      const k = THREE.MathUtils.clamp(t, 0, 1);
      for (const d of blur) (d.material as THREE.MeshBasicMaterial).opacity = k * 0.16;
    },
    spin(dt: number) {
      const k = (blur[0].material as THREE.MeshBasicMaterial).opacity / 0.16;
      for (const p of props) p.mesh.rotation.y += p.dir * dt * (4 + 70 * k);
    },
  };
}
