import {
  AmbientLight, DirectionalLight, Group, HemisphereLight, Mesh, NoToneMapping,
  OrthographicCamera, Raycaster, Scene, SRGBColorSpace, Vector2, Vector3, WebGLRenderer, ConeGeometry,
  SphereGeometry, BoxGeometry, type Object3D,
} from 'three';
import { PAL, blob, clay, goldMat } from './clay';
import { builders, type Island } from './islands';

export type Stop = {
  id: string; label: string; kicker: string; title: string; text: string;
  tags: string[]; links: { label: string; href: string }[];
};

const SPACING = 7.4;
const CAM_DIR = new Vector3(1, 0.82, 1).normalize();
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

export function start(
  canvas: HTMLCanvasElement,
  stops: Stop[],
  opts: { still?: boolean; at?: number; t?: number } = {},
) {
  const still = !!opts.still;
  const coarse = matchMedia('(pointer: coarse)').matches || innerWidth < 760;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new WebGLRenderer({
    canvas, antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: still,
  });
  const dprMax = Math.min(devicePixelRatio || 1, coarse ? 1.5 : 2);
  let dpr = still ? 1 : dprMax;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NoToneMapping;
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;

  const scene = new Scene();
  scene.add(new HemisphereLight(0xfff4e2, 0xd9c3a6, 1.35));
  scene.add(new AmbientLight(0xffffff, 0.35));
  const sun = new DirectionalLight(0xfff0d8, 2.3);
  const cx = ((stops.length - 1) * SPACING) / 2;
  sun.position.set(cx - 9, 24, 11);
  sun.target.position.set(cx, 0, 0);
  sun.castShadow = true;
  const shadowRes = coarse || still ? 2048 : 4096;
  sun.shadow.mapSize.set(shadowRes, shadowRes);
  const sc = sun.shadow.camera;
  const ext = ((stops.length - 1) * SPACING) / 2 + 8;
  sc.left = -ext; sc.right = ext; sc.top = 16; sc.bottom = -16; sc.near = 1; sc.far = 80;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);

  // ---- world ----
  const islands: Island[] = builders.map((b) => b());
  const root = new Group();
  islands.forEach((isl, i) => {
    isl.group.position.set(i * SPACING, 0, (i % 2 ? 0.7 : -0.7));
    isl.group.userData.index = i;
    root.add(isl.group);
    const sh = blob(7.6, 0.16);
    sh.position.set(i * SPACING + 1.2, -3.2, (i % 2 ? 0.7 : -0.7) + 1.2);
    root.add(sh);
    if (i < islands.length - 1) {
      const a = isl.group.position, bz = i % 2 ? -0.7 : 0.7;
      const br = new Group();
      const mx = a.x + SPACING / 2, mz = (a.z + bz) / 2;
      for (let s = 0; s < 5; s++) {
        const step = stepBox(0.55, 0.14, 1.3, PAL.white);
        step.position.set(mx - 1.3 + s * 0.65, -0.12, mz + (bz - a.z) * ((s - 2) * 0.12));
        br.add(step);
      }
      [-0.7, 0.7].forEach((dz) => {
        for (let s = 0; s < 3; s++) {
          const post = stepBox(0.08, 0.55, 0.08, PAL.rock);
          post.position.set(mx - 1.0 + s * 1.0, 0, mz + dz + (bz - a.z) * ((s - 1) * 0.15));
          br.add(post);
        }
        const rail = stepBox(2.5, 0.06, 0.06, PAL.gold);
        rail.position.set(mx, 0.5, mz + dz);
        br.add(rail);
      });
      root.add(br);
    }
  });
  scene.add(root);

  // The marker that stands on the island you are visiting.
  const pin = new Group();
  const pinInner = new Group();
  pin.add(pinInner);
  const pinBody = new Mesh(new ConeGeometry(0.34, 0.8, 24), goldMat);
  pinBody.rotation.x = Math.PI;
  pinBody.position.y = 0.4;
  pinBody.castShadow = true;
  const pinHead = new Mesh(new SphereGeometry(0.42, 24, 16), goldMat);
  pinHead.position.y = 1.0;
  pinHead.castShadow = true;
  const pinDot = new Mesh(new SphereGeometry(0.16, 16, 12), clay(PAL.white));
  pinDot.position.set(0, 1.0, 0.33);
  pinInner.add(pinBody, pinHead, pinDot);
  const pinShadow = blob(1.2, 0.3);
  scene.add(pin, pinShadow);

  // ---- camera: fixed isometric direction, only the visible window moves ----
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  camera.position.copy(CAM_DIR).multiplyScalar(80);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const toCam = (v: Vector3) => v.clone().applyMatrix4(camera.matrixWorldInverse);
  const islandCenter = (i: number) => toCam(new Vector3(i * SPACING, -0.4, i % 2 ? 0.7 : -0.7));
  const view = { cx: 0, cy: 0, vh: 20 };
  const goal = { cx: 0, cy: 0, vh: 20 };
  const aspect = () => innerWidth / innerHeight;

  const overviewGoal = () => {
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    islands.forEach((isl) => {
      for (const dx of [-3.1, 3.1]) for (const dz of [-3.1, 3.1]) for (const y of [-2.4, 1.2]) {
        const p = toCam(new Vector3(isl.group.position.x + dx, y, isl.group.position.z + dz));
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
      }
    });
    const a = aspect();
    minY -= 1.1; // room for the pills under the islands
    const vh = Math.max((maxY - minY) / 0.7, ((maxX - minX) * 1.08) / a);
    goal.vh = vh;
    goal.cx = (minX + maxX) / 2;
    goal.cy = maxY + vh * 0.05 - vh / 2;
  };
  const focusGoal = (i: number) => {
    const c = islandCenter(i);
    const a = aspect();
    const vh = Math.max(coarse ? 16 : 15, 13 / a);
    goal.vh = vh;
    goal.cx = c.x;
    goal.cy = c.y - vh * (innerHeight < 640 ? 0.24 : 0.2) + 1.2;
  };

  let current = -2; // -2 = not mounted yet, -1 = overview, 0.. = island
  let pinFrom = new Vector3(), pinTo = new Vector3(), pinT = 1;
  const pinPos = (i: number) => new Vector3(i * SPACING + 0.0, 3.4, (i % 2 ? 0.7 : -0.7) - 0.2);
  const pinStart = pinPos(0);
  pin.position.copy(pinStart);

  const resize = () => {
    renderer.setPixelRatio(dpr);
    renderer.setSize(innerWidth, innerHeight, false);
    if (current === -2) return;
    if (current < 0) overviewGoal(); else focusGoal(current);
    if (still) Object.assign(view, goal);
  };

  // ---- DOM: pills and the panel under the scene ----
  const pills = document.getElementById('world-pills')!;
  const dock = document.getElementById('world-dock')!;
  const q = <T extends HTMLElement>(s: string) => dock.querySelector<T>(s)!;
  const pillEls = stops.map((s, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pill';
    b.innerHTML = '<i></i><span></span>';
    b.querySelector('span')!.textContent = s.label;
    b.addEventListener('click', () => go(i));
    pills.appendChild(b);
    return b;
  });
  const anchor = (i: number) => new Vector3(i * SPACING + 2.6, -1.9, (i % 2 ? 0.7 : -0.7) + 3.0);

  const setPanel = (i: number) => {
    const intro = i < 0;
    dock.classList.toggle('is-overview', intro);
    q('.d-next').textContent = intro ? 'Start' : '→';
    q('.d-count').textContent = intro ? '' : `${String(i + 1).padStart(2, '0')} / ${String(stops.length).padStart(2, '0')}`;
    q('.d-kicker').textContent = intro ? 'Embedded systems · Robotics · Autonomous AI' : stops[i].kicker;
    q('.d-title').textContent = intro ? 'Arisudan TH.' : stops[i].title;
    q('.d-text').textContent = intro
      ? 'A small world of the things I build. Press the arrow keys, scroll, or pick a place.'
      : stops[i].text;
    const tags = q('.d-tags');
    tags.replaceChildren();
    if (!intro) stops[i].tags.forEach((t) => { const li = document.createElement('li'); li.textContent = t; tags.appendChild(li); });
    const links = q('.d-links');
    links.replaceChildren();
    if (!intro) stops[i].links.forEach((l) => {
      const a = document.createElement('a');
      a.href = l.href; a.textContent = l.label;
      if (!l.href.startsWith('mailto:')) a.rel = 'noopener';
      links.appendChild(a);
    });
    pillEls.forEach((p, k) => p.classList.toggle('on', k === i));
  };

  const go = (i: number) => {
    const n = stops.length;
    const next = i < 0 ? -1 : clamp(i, 0, n - 1);
    if (next === current) return;
    const prev = current;
    current = next;
    if (next < 0) overviewGoal(); else focusGoal(next);
    if (next >= 0) {
      pinFrom.copy(pin.position);
      pinTo.copy(pinPos(next));
      pinT = prev === next || reduce ? 1 : 0;
      if (reduce) pin.position.copy(pinTo);
    }
    setPanel(next);
    history.replaceState(null, '', next < 0 ? location.pathname + location.search : `#${stops[next].id}`);
  };
  q('.d-prev').addEventListener('click', () => go(current <= 0 ? -1 : current - 1));
  q('.d-next').addEventListener('click', () => go(current + 1));
  q('.d-all').addEventListener('click', () => go(-1));

  addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLElement && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { go(current + 1); e.preventDefault(); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { go(current <= 0 ? -1 : current - 1); e.preventDefault(); }
    else if (e.key === 'Escape') go(-1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(stops.length - 1);
  });
  let wheelAcc = 0, wheelLock = 0;
  addEventListener('wheel', (e) => {
    if (e.target instanceof HTMLElement && e.target.closest('#world-dock .d-body')) return;
    const now = performance.now();
    if (now < wheelLock) return;
    wheelAcc += e.deltaY + e.deltaX;
    if (Math.abs(wheelAcc) > 50) {
      go(wheelAcc > 0 ? current + 1 : current <= 0 ? -1 : current - 1);
      wheelAcc = 0;
      wheelLock = now + 650;
    }
  }, { passive: true });
  let tx = 0, ty = 0;
  addEventListener('touchstart', (e) => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
  addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 50) return;
    if (e.target instanceof HTMLElement && e.target.closest('#world-dock')) return;
    const fwd = Math.abs(dx) > Math.abs(dy) ? dx < 0 : dy < 0;
    go(fwd ? current + 1 : current <= 0 ? -1 : current - 1);
  }, { passive: true });

  // Click or hover the islands themselves.
  const ray = new Raycaster();
  const ptr = new Vector2();
  let hoverIdx = -1, moved = false;
  const pickIsland = (cxp: number, cyp: number) => {
    ptr.set((cxp / innerWidth) * 2 - 1, -((cyp / innerHeight) * 2 - 1));
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(islands.map((i) => i.group), true)[0];
    let o: Object3D | null = hit ? hit.object : null;
    while (o && o.userData.index === undefined) o = o.parent;
    return o ? (o.userData.index as number) : -1;
  };
  canvas.addEventListener('pointermove', (e) => {
    if (moved) return;
    moved = true;
    requestAnimationFrame(() => {
      moved = false;
      if (e.pointerType === 'touch') return;
      hoverIdx = pickIsland(e.clientX, e.clientY);
      canvas.style.cursor = hoverIdx >= 0 ? 'pointer' : 'default';
    });
  });
  canvas.addEventListener('click', (e) => {
    const i = pickIsland(e.clientX, e.clientY);
    if (i >= 0) go(i);
  });

  // ---- frame ----
  let time = still ? opts.t ?? 0 : 0;
  let last = 0, acc = 0, frames = 0, slow = 0, fast = 0;
  const tmp = new Vector3();
  const frame = (nowMs: number, fixedDt?: number) => {
    const dt = fixedDt ?? clamp((nowMs - last) / 1000, 0.001, 0.1);
    last = nowMs;
    time += dt;
    if (!still && fixedDt === undefined) {
      acc += dt; frames++;
      if (frames === 40) {
        const avg = acc / frames;
        if (avg > 0.026) { slow++; fast = 0; } else if (avg < 0.016) { fast++; slow = 0; } else { slow = 0; fast = 0; }
        if (slow >= 1 && dpr > 0.75) { dpr = Math.max(0.75, dpr - 0.25); resize(); slow = 0; }
        else if (fast >= 4 && dpr < dprMax) { dpr = Math.min(dprMax, dpr + 0.25); resize(); fast = 0; }
        acc = 0; frames = 0;
      }
    }
    const k = still ? 1 : 1 - Math.exp(-dt * (reduce ? 30 : 4.2));
    view.cx += (goal.cx - view.cx) * k;
    view.cy += (goal.cy - view.cy) * k;
    view.vh += (goal.vh - view.vh) * k;
    const a = aspect();
    const hw = (view.vh * a) / 2, hh = view.vh / 2;
    camera.left = view.cx - hw; camera.right = view.cx + hw;
    camera.top = view.cy + hh; camera.bottom = view.cy - hh;
    camera.updateProjectionMatrix();

    islands.forEach((isl, i) => {
      isl.group.position.y = Math.sin(time * 0.9 + i * 1.3) * 0.07 + (hoverIdx === i ? 0.12 : 0);
      isl.update(time, dt);
    });

    if (pinT < 1) {
      pinT = Math.min(1, pinT + dt / 0.9);
      const e = pinT * pinT * (3 - 2 * pinT);
      tmp.lerpVectors(pinFrom, pinTo, e);
      tmp.y += Math.sin(Math.PI * e) * 2.6;
      pin.position.copy(tmp);
    }
    pinInner.rotation.y = time * 1.2;
    pinInner.position.y = pinT < 1 ? 0 : Math.sin(time * 2.2) * 0.12;
    pinShadow.position.set(pin.position.x, 0.12 + (current >= 0 ? islands[current].group.position.y : 0), pin.position.z);

    // Pills follow the islands.
    camera.updateMatrixWorld();
    const dockTop = dock.getBoundingClientRect().top - 8;
    islands.forEach((isl, i) => {
      const p = anchor(i).clone();
      p.y += isl.group.position.y;
      p.project(camera);
      const x = ((p.x + 1) / 2) * innerWidth, y = ((1 - p.y) / 2) * innerHeight;
      const on = i !== current && x > -60 && x < innerWidth + 60 && y > 0 && y < dockTop;
      const el = pillEls[i];
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, 0)`;
      el.style.opacity = on ? '1' : '0';
      el.style.pointerEvents = on ? 'auto' : 'none';
      el.tabIndex = on ? 0 : -1;
    });
    renderer.render(scene, camera);
  };

  const mount = () => {
    resize();
    go(opts.at ?? -1);
    Object.assign(view, goal);
    pin.position.copy(pinPos(Math.max(0, current)));
    pinT = 1;
  };
  addEventListener('resize', resize);
  const hash = decodeURIComponent(location.hash.slice(1));
  const hi = stops.findIndex((s) => s.id === hash);
  if (!still && hi >= 0) opts.at = hi;
  mount();

  let running = false;
  const loop = (ms: number) => frame(ms);
  const resume = () => {
    if (running || still) return;
    running = true;
    last = performance.now();
    renderer.setAnimationLoop(loop);
  };
  const stop = () => { running = false; renderer.setAnimationLoop(null); };
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : resume()));
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stop(); });
  canvas.addEventListener('webglcontextrestored', resume);

  if (still) {
    for (let i = 0; i < 3; i++) frame(i * 16, 1 / 60);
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
  return { stop, resume, go };
}

function stepBox(w: number, h: number, d: number, color: number) {
  const mesh = new Mesh(new BoxGeometry(w, h, d), clay(color));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
