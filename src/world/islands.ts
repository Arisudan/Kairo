import {
  BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, Points,
  PlaneGeometry, PointsMaterial, Shape, ShapeGeometry, Color,
} from 'three';
import {
  PAL, ball, blob, box, clay, createDrone, cyl, flatTexture, glowMat, goldMat, pine, ring, tree,
} from './clay';

export type Island = {
  id: string;
  group: Group;
  update(t: number, dt: number): void;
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

/** Floating slab: a soft top, a darker rock layer and a taper underneath. */
function slab(top: number = PAL.cream): Group {
  const g = new Group();
  g.add(box(6, 0.7, 6, top, 0, -0.7, 0, 0.16));
  g.add(box(5.5, 0.5, 5.5, PAL.sand, 0, -1.2, 0, 0.14));
  const tip = new Mesh(new CylinderGeometry(2.2, 0.5, 0.9, 4, 1), clay(PAL.rock));
  tip.rotation.y = Math.PI / 4;
  tip.position.y = -1.65;
  tip.castShadow = true;
  g.add(tip);
  return g;
}

function base(id: string, top?: number): { g: Group; island: Island } {
  const g = new Group();
  g.add(slab(top));
  const island: Island = { id, group: g, update() {} };
  return { g, island };
}

function line(x1: number, z1: number, x2: number, z2: number, w: number, color: number, y = 0.03) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  const m = box(w, 0.04, len, color, (x1 + x2) / 2, y - 0.02, (z1 + z2) / 2, 0);
  m.rotation.y = Math.atan2(x2 - x1, z2 - z1);
  m.castShadow = false;
  return m;
}

/* 1. Hangar: the hero drone on its pad. */
export function hangar(): Island {
  const { g, island } = base('hangar');
  const pad = cyl(1.7, 1.75, 0.08, PAL.white, 0.7, 0, 0.9, 48);
  g.add(pad);
  g.add(ring(1.45, 0.045, goldMat, 0.7, 0.09, 0.9));
  g.add(ring(1.15, 0.025, goldMat, 0.7, 0.09, 0.9));
  const shed = new Group();
  shed.add(box(2.3, 1.2, 1.8, PAL.white, 0, 0, 0, 0.08));
  const roof = new Mesh(new CylinderGeometry(1.45, 1.45, 2.5, 3), clay(PAL.terracotta));
  roof.rotation.z = Math.PI / 2;
  roof.rotation.y = 0;
  roof.scale.set(0.55, 1, 1.1);
  roof.position.set(0, 1.55, 0);
  roof.rotation.set(0, 0, Math.PI / 2);
  roof.castShadow = true;
  shed.add(roof);
  shed.add(box(0.9, 0.9, 0.1, PAL.ink, 0, 0, 0.92, 0.04));
  shed.add(box(0.5, 0.35, 0.1, PAL.sky, -0.75, 0.55, 0.92, 0.04));
  shed.position.set(-1.7, 0, -1.7);
  g.add(shed);
  g.add(tree(-2.4, 1.6, 1.1), pine(2.2, -2.2, 1.1), pine(2.6, -1.4, 0.8), tree(-1.2, 2.3, 0.8));
  g.add(box(0.5, 0.4, 0.5, PAL.blush, 2.4, 0, 2.2, 0.06), box(0.4, 0.3, 0.4, PAL.sand, 2.9, 0, 1.6, 0.05));
  const d = createDrone(0.9);
  d.group.position.set(0.7, 1.45, 0.9);
  g.add(d.group);
  const sh = blob(2.4, 0.22);
  sh.position.set(0.7, 0.1, 0.9);
  g.add(sh);
  island.update = (t, dt) => {
    d.spin(dt, 38);
    d.group.position.y = 1.45 + Math.sin(t * 1.6) * 0.09;
    d.group.rotation.y = t * 0.25;
    sh.scale.setScalar(1 - Math.sin(t * 1.6) * 0.04);
  };
  return island;
}

/* 2. SweepSAR: a search area, a keep-out zone and a lawn-mower path being flown. */
export function sweepsar(): Island {
  const { g, island } = base('sweepsar', PAL.sage);
  const poly: [number, number][] = [[-2.2, -1.2], [-0.2, -2.3], [2.2, -1.5], [2.5, 1.5], [0.3, 2.3], [-2.0, 1.3]];
  const shape = new Shape();
  poly.forEach(([x, z], i) => (i ? shape.lineTo(x, -z) : shape.moveTo(x, -z)));
  const area = new Mesh(new ShapeGeometry(shape), clay(PAL.cream));
  area.rotation.x = -Math.PI / 2;
  area.position.y = 0.025;
  area.receiveShadow = true;
  g.add(area);
  poly.forEach(([x, z], i) => {
    const [x2, z2] = poly[(i + 1) % poly.length];
    g.add(line(x, z, x2, z2, 0.09, PAL.gold, 0.06));
    g.add(cyl(0.05, 0.05, 0.5, PAL.ink, x, 0, z, 8));
    g.add(box(0.24, 0.14, 0.02, PAL.gold, x + 0.12, 0.34, z, 0));
  });
  const keep = new Shape();
  [[-0.5, -0.4], [0.6, -0.5], [0.8, 0.5], [-0.3, 0.7]].forEach(([x, z], i) => (i ? keep.lineTo(x, -z) : keep.moveTo(x, -z)));
  const kz = new Mesh(new ShapeGeometry(keep), clay(PAL.terracotta));
  kz.rotation.x = -Math.PI / 2;
  kz.position.y = 0.045;
  g.add(kz);
  // Scan rows, clipped to the area, drawn one after another.
  const rows: [number, number, number][] = [];
  for (let r = 0; r < 9; r++) {
    const z = -1.9 + r * 0.46;
    const xs: number[] = [];
    for (let i = 0; i < poly.length; i++) {
      const [x1, z1] = poly[i], [x2, z2] = poly[(i + 1) % poly.length];
      if ((z1 <= z && z2 > z) || (z2 <= z && z1 > z)) xs.push(x1 + ((z - z1) / (z2 - z1)) * (x2 - x1));
    }
    if (xs.length >= 2) rows.push([Math.min(...xs) + 0.12, Math.max(...xs) - 0.12, z]);
  }
  const path = new Group();
  const segs: Mesh[] = [];
  rows.forEach(([a, b, z], i) => {
    const m = line(a, z, b, z, 0.06, PAL.goldLight, 0.07);
    segs.push(m);
    path.add(m);
    if (i < rows.length - 1) {
      const nx = i % 2 ? a : b;
      const m2 = line(nx, z, nx, rows[i + 1][2], 0.06, PAL.goldLight, 0.07);
      segs.push(m2);
      path.add(m2);
    }
  });
  g.add(path);
  const d = createDrone(0.42);
  g.add(d.group);
  const sh = blob(0.9, 0.2);
  g.add(sh);
  g.add(pine(-2.6, 2.4, 1), pine(2.8, 2.6, 0.9), tree(-2.9, -2.2, 1), pine(2.9, -2.6, 0.8));
  island.update = (t, dt) => {
    d.spin(dt, 40);
    const k = (t * 0.12) % 1.2;
    const f = Math.min(1, k) * segs.length;
    segs.forEach((s, i) => (s.visible = i < f));
    const i = Math.min(segs.length - 1, Math.floor(f));
    const s = segs[i];
    const frac = f - i;
    const p = s.position.clone();
    const len = (s.geometry as BufferGeometry & { parameters?: { depth?: number } }).parameters?.depth ?? 0;
    const dir = Math.sin(s.rotation.y);
    const dirz = Math.cos(s.rotation.y);
    p.x += dir * (frac - 0.5) * len * 2 * 0.5 * 1;
    p.z += dirz * (frac - 0.5) * len * 2 * 0.5 * 1;
    d.group.position.set(p.x, 0.9, p.z);
    sh.position.set(p.x, 0.1, p.z);
  };
  return island;
}

/* 3. Autonomy lab: onboard computer, depth camera and LiDAR. */
export function autonomy(): Island {
  const { g, island } = base('autonomy');
  const lab = new Group();
  lab.add(box(2.4, 1.3, 1.8, PAL.white, 0, 0, 0, 0.1));
  lab.add(box(2.6, 0.14, 2.0, PAL.blush, 0, 1.3, 0, 0.05));
  lab.add(box(0.7, 0.55, 0.06, PAL.sky, -0.6, 0.55, 0.92, 0.03), box(0.7, 0.55, 0.06, PAL.sky, 0.6, 0.55, 0.92, 0.03));
  lab.position.set(-1.6, 0, -1.7);
  g.add(lab);
  // Edge computer: board, heatsink and a turning fan.
  const board = new Group();
  board.add(box(2.0, 0.1, 1.5, PAL.sageDark, 0, 0, 0, 0.04));
  board.add(box(1.3, 0.2, 1.0, PAL.sand, 0, 0.1, 0, 0.04));
  for (let i = 0; i < 9; i++) board.add(box(0.05, 0.32, 0.9, PAL.rock, -0.55 + i * 0.14, 0.3, 0, 0.01));
  const fan = new Group();
  fan.add(cyl(0.45, 0.45, 0.08, PAL.ink, 0, 0, 0, 24));
  for (let i = 0; i < 5; i++) {
    const b = box(0.4, 0.04, 0.12, PAL.goldLight, 0, 0.08, 0, 0.02);
    b.position.x = 0.2 * Math.cos((i * Math.PI * 2) / 5);
    b.position.z = 0.2 * Math.sin((i * Math.PI * 2) / 5);
    b.rotation.y = -(i * Math.PI * 2) / 5;
    fan.add(b);
  }
  fan.position.set(0, 0.64, 0);
  board.add(fan);
  for (let i = 0; i < 12; i++) board.add(box(0.06, 0.06, 0.14, PAL.gold, -0.9 + i * 0.16, 0.1, 0.62, 0));
  board.position.set(0.8, 0, 1.2);
  board.rotation.y = -0.35;
  g.add(board);
  // LiDAR puck.
  const lidar = new Group();
  lidar.add(cyl(0.55, 0.6, 0.55, PAL.white, 0, 0, 0, 36));
  const head = new Group();
  head.add(cyl(0.5, 0.5, 0.4, PAL.ink, 0, 0, 0, 36));
  head.add(ring(0.51, 0.04, goldMat, 0, 0.2, 0));
  head.add(box(0.3, 0.16, 0.16, PAL.gold, 0.4, 0.12, 0, 0.02));
  head.position.y = 0.55;
  lidar.add(head);
  lidar.position.set(2.1, 0, -0.5);
  g.add(lidar);
  // Depth camera bar.
  const cam = new Group();
  cam.add(box(1.7, 0.36, 0.42, PAL.ink, 0, 0.2, 0, 0.1));
  [-0.55, -0.1, 0.35, 0.65].forEach((x, i) => {
    const l = cyl(0.1, 0.1, 0.06, i === 1 ? PAL.terracotta : PAL.sky, x, 0.2, 0.22, 20);
    l.rotation.x = Math.PI / 2;
    l.position.set(x, 0.38, 0.22);
    cam.add(l);
  });
  cam.add(cyl(0.12, 0.18, 0.2, PAL.rock, 0, 0, 0, 16));
  cam.position.set(-2.0, 0.0, 1.8);
  cam.rotation.y = 0.4;
  g.add(cam);
  g.add(pine(2.5, 2.4, 0.9), tree(-0.2, -2.6, 0.9));
  island.update = (t, dt) => {
    fan.rotation.y += dt * 9;
    head.rotation.y -= dt * 4;
  };
  return island;
}

/* 4. Ground station: radio, screen and a turning dish. */
export function station(): Island {
  const { g, island } = base('station');
  g.add(box(3.0, 0.1, 1.5, PAL.sand, 0, 0.55, 0.3, 0.04));
  [[-1.3, -0.3], [1.3, -0.3], [-1.3, 0.9], [1.3, 0.9]].forEach(([x, z]) => g.add(cyl(0.07, 0.07, 0.55, PAL.rock, x, 0, z, 10)));
  // Monitor with a drawn map and readouts.
  const { tex } = flatTexture(512, 320, (c, w, h) => {
    c.fillStyle = '#2f2923';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#e8d6bc';
    c.fillRect(14, 14, w - 28, h - 28);
    c.strokeStyle = '#c9a56a';
    c.lineWidth = 3;
    for (let i = 0; i < 7; i++) {
      c.beginPath();
      c.ellipse(190, 160, 40 + i * 26, 28 + i * 18, 0.3, 0, Math.PI * 2);
      c.stroke();
    }
    c.strokeStyle = '#e5a526';
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(60, 250);
    c.bezierCurveTo(140, 120, 260, 260, 400, 90);
    c.stroke();
    c.fillStyle = '#e5a526';
    c.beginPath();
    c.arc(400, 90, 12, 0, 7);
    c.fill();
    c.fillStyle = '#4a3d33';
    c.font = 'bold 26px monospace';
    c.fillText('LINK OK  RSSI -48', 28, 52);
  });
  const mon = new Group();
  mon.add(box(1.6, 1.0, 0.1, PAL.ink, 0, 0, 0, 0.05));
  const face = new Mesh(new PlaneGeometry(1.42, 0.82), new MeshBasicMaterial({ map: tex }));
  face.position.set(0, 0.5, 0.055);
  mon.add(face);
  mon.add(box(0.3, 0.1, 0.4, PAL.ink, 0, -0.1, -0.2, 0.03));
  mon.position.set(-0.7, 0.65, -0.1);
  g.add(mon);
  // Radio.
  const radio = new Group();
  radio.add(box(1.1, 0.2, 0.6, PAL.white, 0, 0, 0, 0.1));
  [-0.3, 0.3].forEach((x) => {
    radio.add(cyl(0.025, 0.025, 0.22, PAL.ink, x, 0.2, 0.05, 8));
    radio.add(ball(0.06, goldMat, x, 0.46, 0.05));
  });
  radio.add(cyl(0.025, 0.025, 0.7, PAL.ink, 0.5, 0.2, -0.2, 8));
  radio.position.set(0.95, 0.65, 0.6);
  radio.rotation.y = -0.3;
  g.add(radio);
  // Mast and dish.
  g.add(cyl(0.1, 0.14, 2.4, PAL.white, 2.0, 0, -1.6, 16));
  const dish = new Group();
  const bowl = new Mesh(new CylinderGeometry(0.7, 0.12, 0.3, 28, 1, true), clay(PAL.cream));
  bowl.material = clay(PAL.cream).clone();
  bowl.castShadow = true;
  bowl.material.side = DoubleSide;
  bowl.rotation.x = Math.PI / 2;
  dish.add(bowl);
  const feed = cyl(0.03, 0.03, 0.6, PAL.ink, 0, -0.3, 0, 8);
  feed.rotation.x = Math.PI / 2;
  feed.position.set(0, 0, 0.3);
  dish.add(feed);
  dish.add(ball(0.07, goldMat, 0, 0, 0.62));
  dish.position.set(2.0, 2.5, -1.6);
  g.add(dish);
  g.add(tree(-2.5, 2.2, 1), tree(-2.8, -2.2, 0.9), pine(2.6, 2.4, 0.9));
  island.update = (t) => {
    dish.rotation.y = Math.sin(t * 0.5) * 0.7 - 0.4;
    dish.rotation.x = -0.3 + Math.sin(t * 0.35) * 0.1;
  };
  return island;
}

/* 5. Workshop: an oversized flight-controller board. */
export function workshop(): Island {
  const { g, island } = base('workshop');
  g.add(box(4.3, 0.5, 3.6, PAL.sand, 0, 0, 0, 0.1));
  const pcb = new Group();
  pcb.add(box(3.4, 0.14, 2.8, PAL.sage, 0, 0, 0, 0.05));
  [[-1.4, -1.1], [1.4, -1.1], [-1.4, 1.1], [1.4, 1.1]].forEach(([x, z]) => {
    pcb.add(cyl(0.16, 0.16, 0.16, PAL.cream, x, 0, z, 20));
    pcb.add(ring(0.17, 0.03, goldMat, x, 0.17, z));
  });
  pcb.add(box(0.95, 0.14, 0.95, PAL.ink, -0.3, 0.14, -0.1, 0.05));
  const pins = new Group();
  for (let s = 0; s < 4; s++) {
    for (let i = 0; i < 9; i++) {
      const p = box(0.05, 0.03, 0.14, PAL.gold, 0, 0, 0, 0);
      const o = -0.4 + i * 0.1;
      const r = 0.55;
      if (s === 0) p.position.set(o - 0.3, 0.28, -0.1 + r);
      if (s === 1) p.position.set(o - 0.3, 0.28, -0.1 - r);
      if (s === 2) { p.position.set(-0.3 + r, 0.28, o - 0.1); p.rotation.y = Math.PI / 2; }
      if (s === 3) { p.position.set(-0.3 - r, 0.28, o - 0.1); p.rotation.y = Math.PI / 2; }
      pins.add(p);
    }
  }
  pcb.add(pins);
  pcb.add(box(0.5, 0.1, 0.5, PAL.inkSoft, 0.95, 0.14, 0.7, 0.03));
  pcb.add(box(0.6, 0.08, 0.35, PAL.ink, 0.8, 0.14, -0.85, 0.03));
  for (let i = 0; i < 6; i++) pcb.add(cyl(0.09, 0.09, 0.2, PAL.rock, -1.3 + i * 0.22, 0.14, 1.05, 14));
  pcb.add(box(0.6, 0.24, 0.5, PAL.rock, 0, 0.14, 1.45, 0.05));
  for (let i = 0; i < 4; i++) pcb.add(box(0.28, 0.2, 0.5, PAL.white, -1.75, 0.14, -0.9 + i * 0.55, 0.03));
  // Gold traces.
  const tr: [number, number, number, number][] = [
    [-0.8, -0.6, -1.4, -0.6], [-1.4, -0.6, -1.4, 0.4], [0.4, -0.2, 1.2, -0.2], [1.2, -0.2, 1.2, 0.6], [-0.3, 0.6, -0.3, 1.1], [0.2, 0.3, 1.4, 0.3],
  ];
  tr.forEach(([a, b, c, d]) => pcb.add(line(a, b, c, d, 0.05, PAL.goldLight, 0.155)));
  const led = ball(0.07, glowMat, 1.35, 0.2, -1.2);
  pcb.add(led);
  pcb.position.y = 0.52;
  pcb.rotation.y = 0.2;
  g.add(pcb);
  g.add(tree(-2.6, -2.5, 0.9), pine(2.5, 2.6, 0.9));
  island.update = (t) => {
    led.visible = Math.sin(t * 5) > -0.2;
  };
  return island;
}

/* 6. SLAM room: a room that scans itself into a gold point cloud. */
export function slam(): Island {
  const { g, island } = base('slam');
  const rand = rng(21);
  g.add(box(3.8, 0.06, 3.8, PAL.white, 0, 0, 0, 0.02));
  g.add(box(3.8, 1.5, 0.1, PAL.sand, 0, 0, -1.85, 0.03), box(0.1, 1.5, 3.8, PAL.sand, -1.85, 0, 0, 0.03));
  const N = 2600;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const pts: { x: number; y: number; z: number; k: number }[] = [];
  const furn = [[0.6, 0.5, 0.7, 0.9, 0.9], [-0.9, 0.6, -0.3, 0.8, 0.7], [0.9, 0.3, -0.9, 0.6, 0.4]];
  for (let i = 0; i < N; i++) {
    const r = rand();
    let x = 0, y = 0, z = 0;
    if (r < 0.28) { x = (rand() - 0.5) * 3.6; z = (rand() - 0.5) * 3.6; }
    else if (r < 0.52) { x = (rand() - 0.5) * 3.6; z = -1.75; y = rand() * 1.4; }
    else if (r < 0.76) { x = -1.75; z = (rand() - 0.5) * 3.6; y = rand() * 1.4; }
    else {
      const f = furn[Math.floor(rand() * furn.length)];
      const face = rand();
      x = f[0] + (rand() - 0.5) * f[3]; z = f[2] + (rand() - 0.5) * f[4]; y = f[1];
      if (face < 0.5) { y = rand() * f[1]; x = f[0] + (rand() < 0.5 ? -1 : 1) * f[3] / 2; }
    }
    pts.push({ x, y: y + 0.08, z, k: Math.hypot(x + 1.8, z + 1.8) + rand() * 0.4 });
  }
  pts.sort((a, b) => a.k - b.k);
  const c1 = new Color(PAL.gold), c2 = new Color(PAL.terracotta);
  pts.forEach((p, i) => {
    pos.set([p.x, p.y, p.z], i * 3);
    const c = c1.clone().lerp(c2, Math.min(1, p.y / 1.5) * 0.6);
    col.set([c.r, c.g, c.b], i * 3);
  });
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setAttribute('color', new BufferAttribute(col, 3));
  const cloud = new Points(geo, new PointsMaterial({ size: 4.5, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false }));
  cloud.frustumCulled = false;
  g.add(cloud);
  const d = createDrone(0.34);
  g.add(d.group);
  g.add(pine(2.7, 2.5, 1), pine(-2.7, 2.7, 0.8), tree(2.8, -2.6, 0.9));
  island.update = (t, dt) => {
    d.spin(dt, 40);
    const cyc = (t * 0.14) % 1.25;
    geo.setDrawRange(0, Math.floor(N * Math.min(1, cyc)));
    const a = t * 0.7;
    d.group.position.set(Math.cos(a) * 1.1, 1.35 + Math.sin(a * 2) * 0.08, Math.sin(a) * 1.1);
    d.group.rotation.y = -a;
  };
  return island;
}

/* 7. Dock: the open-source beacon and the contact flags. */
export function dock(): Island {
  const { g, island } = base('dock');
  g.add(box(4.2, 0.2, 2.4, PAL.sand, 0, 0, 1.2, 0.08));
  g.add(cyl(0.7, 0.85, 0.5, PAL.white, -1.0, 0, -1.2, 32));
  g.add(cyl(0.34, 0.5, 2.2, PAL.white, -1.0, 0.5, -1.2, 28));
  g.add(cyl(0.5, 0.5, 0.15, PAL.terracotta, -1.0, 2.2, -1.2, 28));
  const lamp = ball(0.34, glowMat, -1.0, 2.7, -1.2);
  g.add(lamp);
  const beam = new Mesh(new CylinderGeometry(0.1, 0.9, 3.2, 20, 1, true), new MeshBasicMaterial({ color: PAL.goldLight, transparent: true, opacity: 0.18, side: DoubleSide, depthWrite: false }));
  beam.position.set(-1.0, 2.7, -1.2);
  g.add(beam);
  [0, 1, 2].forEach((i) => {
    g.add(cyl(0.04, 0.04, 1.3, PAL.ink, 0.5 + i * 0.9, 0.2, 1.2, 8));
    const f = box(0.5, 0.32, 0.03, i === 2 ? PAL.gold : PAL.sage, 0.78 + i * 0.9, 0.9, 1.2, 0.02);
    g.add(f);
  });
  g.add(box(1.0, 0.5, 0.7, PAL.blush, 1.6, 0.2, 0.3, 0.07));
  g.add(pine(2.5, -2.2, 1), pine(2.9, -1.4, 0.8), tree(-2.5, 2.2, 0.9));
  island.update = (t) => {
    const s = 1 + Math.sin(t * 2.4) * 0.12;
    lamp.scale.setScalar(s);
    beam.rotation.y = t * 0.8;
    (beam.material as MeshBasicMaterial).opacity = 0.14 + 0.06 * Math.sin(t * 2.4);
  };
  return island;
}

export const builders = [hangar, sweepsar, autonomy, station, workshop, slam, dock];
export { ball };
