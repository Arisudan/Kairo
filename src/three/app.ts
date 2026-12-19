import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createDrone } from './drone';
import { createWorld } from './world';
import { GOLD } from './materials';

type V3 = [number, number, number];
type Pose = { cam: V3; look: V3; drone: V3; yaw: number; explode: number; throttle: number };

// One pose per stop on the page. The order matches the data-kf anchors in the HTML.
const PARK = 0.2;
const POSES: Pose[] = [
  { cam: [0, 2.3, 6.4], look: [0, 1.3, 0], drone: [0, 1.5, 0], yaw: 0.35, explode: 0, throttle: 0.5 },
  { cam: [2.6, 2.9, 9.0], look: [0, 1.8, 0], drone: [0, 1.8, 0], yaw: 0.6, explode: 1, throttle: 0 },
  { cam: [-10, 6.2, 2.6], look: [-10, 0.6, -4.4], drone: [0, PARK, 0], yaw: 0.2, explode: 0, throttle: 0 },
  { cam: [-4, 5.4, -4.2], look: [-4, 0.9, -11], drone: [0, PARK, 0], yaw: 0.2, explode: 0, throttle: 0 },
  { cam: [6.5, 4.2, -3.6], look: [6.5, 0.9, -9], drone: [0, PARK, 0], yaw: 0.2, explode: 0, throttle: 0 },
  { cam: [5.2, 4.6, 2.2], look: [11, 0.8, -1.5], drone: [0, PARK, 0], yaw: 0.2, explode: 0, throttle: 0 },
  { cam: [0, 6.0, -8.0], look: [0, 1.6, -17], drone: [0, PARK, 0], yaw: 0.2, explode: 0, throttle: 0 },
  { cam: [0, 5.6, 5.6], look: [0, 0.6, -4], drone: [0, 2.6, -4.6], yaw: 0, explode: 0, throttle: 0.9 },
  { cam: [0, 6.4, 9.5], look: [0, 0, 1], drone: [0, 2.0, 1.2], yaw: 0, explode: 0, throttle: 0.9 },
  { cam: [0, 2.6, 7.4], look: [0, 1.4, 0], drone: [0, 1.6, 0], yaw: 1.6, explode: 0.55, throttle: 0.2 },
  { cam: [0, 2.6, 6.8], look: [0, 0.9, 0], drone: [0, PARK, 0], yaw: 0, explode: 0, throttle: 0 },
];

const smooth = (x: number) => x * x * (3 - 2 * x);
const clamp = THREE.MathUtils.clamp;

export type Handle = { stop(): void; resume(): void };

export function start(canvas: HTMLCanvasElement, opts: { still?: boolean; k?: number; t?: number } = {}): Handle {
  const still = !!opts.still;
  const coarse = matchMedia('(pointer: coarse)').matches || innerWidth < 760;
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: !coarse, powerPreference: 'high-performance', preserveDrawingBuffer: still,
  });
  const dprMax = Math.min(devicePixelRatio || 1, coarse ? 1.5 : 2);
  let dpr = still ? 1 : dprMax;
  renderer.setPixelRatio(dpr);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0d12);
  scene.fog = new THREE.FogExp2(0x0a0d12, 0.017);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;
  scene.environmentIntensity = 0.45;
  roomEnv.dispose();
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  const key = new THREE.DirectionalLight(0xfff0d8, 2.4);
  key.position.set(6, 10, 7);
  const rimLight = new THREE.PointLight(GOLD, 70, 0, 2);
  rimLight.position.set(-6, 3, -5);
  const fill = new THREE.PointLight(0x6f8cff, 20, 0, 2);
  fill.position.set(7, 2, -4);
  const focus = new THREE.PointLight(GOLD, 38, 0, 2);
  scene.add(key, rimLight, fill, focus);

  const world = createWorld();
  scene.add(world.group);
  const drone = createDrone();
  scene.add(drone.group);
  drone.group.scale.setScalar(0.85);
  const glow = new THREE.PointLight(GOLD, 0, 0, 2);
  glow.position.set(0, -0.5, 0);
  drone.group.add(glow);

  // ---- layout: anchors come from the page, so the camera follows the text ----
  const anchorEls = Array.from(document.querySelectorAll<HTMLElement>('[data-kf]'))
    .sort((a, b) => Number(a.dataset.kf) - Number(b.dataset.kf));
  let anchors: number[] = [];
  const docY = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return r.top + scrollY + r.height / 2;
  };
  const computeAnchors = () => {
    anchors = anchorEls.map(docY);
    const last = document.documentElement.scrollHeight - innerHeight / 2;
    anchors[anchors.length - 1] = Math.min(anchors[anchors.length - 1], last);
    for (let i = 1; i < anchors.length; i++) anchors[i] = Math.max(anchors[i], anchors[i - 1] + 1);
  };
  const kfFromScroll = () => {
    if (anchors.length < 2) return 0;
    const y = scrollY + innerHeight / 2;
    if (y <= anchors[0]) return 0;
    for (let i = 0; i < anchors.length - 1; i++) {
      if (y < anchors[i + 1]) return i + (y - anchors[i]) / (anchors[i + 1] - anchors[i]);
    }
    return anchors.length - 1;
  };

  // ---- labels over the stations ----
  const labelLayer = document.createElement('div');
  labelLayer.className = 'tags3d';
  labelLayer.setAttribute('aria-hidden', 'true');
  document.body.appendChild(labelLayer);
  const labels = world.stations.map((s) => {
    const el = document.createElement('button');
    el.className = 'tag3d';
    el.type = 'button';
    el.tabIndex = -1;
    el.textContent = s.label;
    el.addEventListener('click', () => document.getElementById(s.target)?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    labelLayer.appendChild(el);
    return el;
  });

  // ---- state ----
  const cur = {
    cam: new THREE.Vector3(), look: new THREE.Vector3(), drone: new THREE.Vector3(),
    yaw: 0, explode: 0, throttle: 0,
  };
  const tmp = { a: new THREE.Vector3(), b: new THREE.Vector3() };
  let kf = still ? opts.k ?? 0 : 0;
  let time = still ? opts.t ?? 0 : 0;
  let armed = false;
  let armedBlend = 0;
  const pointer = new THREE.Vector2(0, 0);
  const pointerS = new THREE.Vector2(0, 0);
  let yawDrag = 0;
  let dragging = false;
  let lastX = 0;
  let downX = 0, downY = 0;
  const raycaster = new THREE.Raycaster();
  let hover: string | null = null;

  const evalPose = (k: number) => {
    const n = POSES.length;
    const kk = clamp(k, 0, n - 1);
    const i = Math.min(Math.floor(kk), n - 2);
    const f0 = kk - i;
    const f = smooth(f0);
    const A = POSES[i], B = POSES[i + 1];
    const L = (a: V3, b: V3, out: THREE.Vector3) => out.set(
      a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f);
    L(A.cam, B.cam, cur.cam);
    L(A.look, B.look, cur.look);
    L(A.drone, B.drone, cur.drone);
    // Rise a little between distant stops so the camera flies over things, not through them.
    const span = tmp.a.set(...A.cam).distanceTo(tmp.b.set(...B.cam));
    cur.cam.y += Math.sin(Math.PI * f) * Math.min(2.2, span * 0.12);
    cur.yaw = A.yaw + (B.yaw - A.yaw) * f;
    cur.explode = A.explode + (B.explode - A.explode) * f;
    cur.throttle = A.throttle + (B.throttle - A.throttle) * f;
  };

  const resize = () => {
    const w = innerWidth, h = innerHeight;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const landscape = w / h > 1.15;
    // Keep text readable: the scene sits to the right on wide screens, and higher up on tall ones.
    camera.setViewOffset(w, h, landscape ? -w * 0.16 : 0, landscape ? 0 : h * 0.14, w, h);
    camera.updateProjectionMatrix();
    computeAnchors();
  };
  resize();
  addEventListener('resize', resize);
  const ro = new ResizeObserver(() => computeAnchors());
  ro.observe(document.body);
  addEventListener('load', computeAnchors);
  document.fonts?.ready.then(computeAnchors);

  // ---- input ----
  const setPointer = (e: PointerEvent) => {
    pointer.set((e.clientX / innerWidth) * 2 - 1, -((e.clientY / innerHeight) * 2 - 1));
  };
  const pick = (): string | null => {
    raycaster.setFromCamera(pointer, camera);
    const droneHit = raycaster.intersectObject(drone.group, true)[0];
    let best: { id: string; d: number } | null = droneHit ? { id: 'drone', d: droneHit.distance } : null;
    for (const s of world.stations) {
      const h = raycaster.intersectObject(s.group, true)[0];
      if (h && (!best || h.distance < best.d)) best = { id: s.id, d: h.distance };
    }
    return best ? best.id : null;
  };
  canvas.addEventListener('pointermove', (e) => {
    setPointer(e);
    if (dragging) {
      yawDrag += (e.clientX - lastX) * 0.012;
      lastX = e.clientX;
    }
  });
  canvas.addEventListener('pointerdown', (e) => {
    setPointer(e);
    downX = e.clientX; downY = e.clientY; lastX = e.clientX;
    dragging = true;
    canvas.setPointerCapture?.(e.pointerId);
  });
  const up = (e: PointerEvent) => {
    dragging = false;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
    setPointer(e);
    const id = pick();
    if (id === 'drone') toggleArmed();
    else if (id) document.getElementById(world.stations.find((s) => s.id === id)!.target)
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', () => { dragging = false; });
  canvas.addEventListener('pointerleave', () => { pointer.set(0, 0); hover = null; });

  const armBtn = document.getElementById('arm-props');
  const toggleArmed = () => {
    armed = !armed;
    armBtn?.setAttribute('aria-pressed', String(armed));
    if (armBtn) armBtn.textContent = armed ? 'Props spinning. Click to stop' : 'Spin up the props';
  };
  armBtn?.addEventListener('click', toggleArmed);

  // ---- frame ----
  let last = 0;
  let acc = 0, frames = 0, slowFrames = 0, fastFrames = 0;
  const w3 = new THREE.Vector3();
  const frame = (nowMs: number, fixedDt?: number) => {
    const dt = fixedDt ?? clamp((nowMs - last) / 1000, 0.001, 0.1);
    last = nowMs;
    time += dt;

    // Quality governor: lower the pixel ratio if frames are slow, raise it again when there is room.
    if (!still && fixedDt === undefined) {
      acc += dt; frames++;
      if (frames === 40) {
        const avg = acc / frames;
        if (avg > 0.024) { slowFrames++; fastFrames = 0; } else if (avg < 0.015) { fastFrames++; slowFrames = 0; }
        else { slowFrames = 0; fastFrames = 0; }
        if (slowFrames >= 1 && dpr > 0.75) { dpr = Math.max(0.75, dpr - 0.25); resize(); slowFrames = 0; }
        else if (fastFrames >= 4 && dpr < dprMax) { dpr = Math.min(dprMax, dpr + 0.25); resize(); fastFrames = 0; }
        else if (slowFrames >= 3 && dpr <= 0.75) dispatchEvent(new CustomEvent('three:slow'));
        acc = 0; frames = 0;
      }
    }

    // Camera follows the page; damped so wheel steps feel smooth.
    if (!(still && opts.k !== undefined)) {
      const target = kfFromScroll();
      kf += (target - kf) * (1 - Math.exp(-dt * 5));
    }
    evalPose(kf);

    pointerS.lerp(pointer, 1 - Math.exp(-dt * 4));
    const aspectPull = camera.aspect < 1 ? 1 + (1 - camera.aspect) * 0.9 : 1;
    w3.copy(cur.cam).sub(cur.look).multiplyScalar(aspectPull).add(cur.look);
    camera.position.set(w3.x + pointerS.x * 0.55, w3.y + pointerS.y * 0.3, w3.z);
    camera.lookAt(cur.look);

    // Drone: pose from the page, plus a gentle hover, pointer tilt and a drag-to-turn offset.
    armedBlend += ((armed ? 1 : 0) - armedBlend) * (1 - Math.exp(-dt * 4));
    yawDrag *= dragging ? 1 : Math.exp(-dt * 0.7);
    const thr = Math.max(cur.throttle, armedBlend);
    const hoverAmt = clamp(thr * 2, 0, 1);
    drone.group.position.set(cur.drone.x, cur.drone.y + Math.sin(time * 1.6) * 0.05 * hoverAmt, cur.drone.z);
    drone.group.rotation.set(-pointerS.y * 0.12 * hoverAmt, cur.yaw + time * 0.12 * hoverAmt + yawDrag + pointerS.x * 0.3, pointerS.x * 0.1 * hoverAmt);
    drone.setExplode(cur.explode * 0.55);
    drone.setThrottle(thr);
    drone.spin(dt);
    glow.intensity = 3 * thr;

    // Attention light follows what the camera is looking at.
    focus.position.set(cur.look.x, cur.look.y + 4.5, cur.look.z + 3);

    const sp = kf;
    world.update(time, dt, camera, {
      os: clamp(1 - Math.abs(sp - 7), 0, 1),
      journey: clamp(1 - Math.abs(sp - 8), 0, 1),
    });

    // Hover feedback.
    if (!still && !dragging) {
      const h = pick();
      if (h !== hover) {
        hover = h;
        canvas.style.cursor = h ? 'pointer' : 'default';
      }
    }
    world.stations.forEach((s, i) => {
      const el = labels[i];
      const near = clamp(1 - camera.position.distanceTo(s.anchor) / 17, 0, 1);
      w3.copy(s.anchor).project(camera);
      const on = near > 0.2 && w3.z < 1 && Math.abs(w3.x) < 1.1 && Math.abs(w3.y) < 1.1;
      el.style.opacity = on ? String(clamp((near - 0.2) * 3, 0, 1)) : '0';
      el.style.pointerEvents = on && near > 0.35 ? 'auto' : 'none';
      el.style.transform = `translate(${((w3.x + 1) / 2) * innerWidth}px, ${((1 - w3.y) / 2) * innerHeight}px) translate(-50%, -140%)`;
      el.classList.toggle('hot', hover === s.id);
    });

    renderer.render(scene, camera);
  };

  let running = false;
  const loop = (ms: number) => frame(ms);
  const resume = () => {
    if (running || still) return;
    running = true;
    last = performance.now();
    renderer.setAnimationLoop(loop);
  };
  const stop = () => {
    running = false;
    renderer.setAnimationLoop(null);
  };
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : resume()));
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stop(); });
  canvas.addEventListener('webglcontextrestored', resume);

  if (still) {
    // Deterministic capture: render a few frames at a fixed time step, then announce it.
    for (let i = 0; i < 4; i++) frame(i * 16, 1 / 60);
    let n = 0;
    const again = () => {
      frame(n * 16, 1 / 60);
      if (++n < 6) requestAnimationFrame(again);
      else document.documentElement.dataset.ready = '1';
    };
    requestAnimationFrame(again);
  } else {
    frame(performance.now(), 1 / 60);
    resume();
  }
  dispatchEvent(new CustomEvent('three:ready'));
  return { stop, resume };
}
