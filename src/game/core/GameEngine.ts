import {
  AmbientLight,
  CanvasTexture,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  PCFSoftShadowMap,
  Plane,
  PlaneGeometry,
  Raycaster,
  RepeatWrapping,
  RingGeometry,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CameraManager } from '../camera/CameraManager';
import { CharacterController, type InputState } from '../characters/CharacterController';
import type { CharacterGender, DistrictDef, GameMode, MarkerAnchor, PinData, WorldData } from './types';
import { getIslandConfig } from '../islands/IslandRegistry';
import { NavigationManager } from '../navigation/NavigationManager';
import { SaveManager } from '../save/SaveManager';

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function createWaterTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#79abb1';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 2;
  for (let y = 16; y < 256; y += 32) {
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 16) {
      const wy = y + Math.sin((x / 256) * Math.PI * 2 + y * 0.1) * 4;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }
  const tex = new CanvasTexture(c);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(34, 34);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

export async function startGame(canvas: HTMLCanvasElement, data: WorldData, baseUrl = '/portfolio') {
  const coarse = matchMedia('(pointer: coarse)').matches || innerWidth < 760;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const save = new SaveManager();
  const nav = new NavigationManager();
  const camMgr = new CameraManager();
  const charCtrl = new CharacterController(baseUrl);

  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, coarse ? 1.5 : 2));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.04;

  const scene = new Scene();
  const hemi = new HemisphereLight(0xf6efe4, 0xc4b39e, 1.38);
  const ambient = new AmbientLight(0xffffff, 0.14);
  const fill = new DirectionalLight(0xb9cce8, 0.48);
  fill.position.set(-20, 14, -16);

  const sun = new DirectionalLight(0xffe6c4, 2.35);
  sun.position.set(18, 26, 14);
  sun.castShadow = true;
  const sres = coarse ? 2048 : 3072;
  sun.shadow.mapSize.set(sres, sres);
  sun.shadow.camera.left = -26;
  sun.shadow.camera.right = 26;
  sun.shadow.camera.top = 26;
  sun.shadow.camera.bottom = -26;
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 96;
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.035;
  scene.add(hemi, ambient, fill, sun, sun.target);

  // Water plane
  const waterGeo = new PlaneGeometry(420, 420);
  const waterTex = createWaterTexture();
  const waterMat = new MeshStandardMaterial({ map: waterTex, roughness: 0.24, metalness: 0.06 });
  const waterMesh = new Mesh(waterGeo, waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.y = -0.32;
  waterMesh.receiveShadow = true;
  scene.add(waterMesh);

  // Point-and-click destination ring
  const ringGeo = new RingGeometry(0.18, 0.28, 24);
  const ringMat = new MeshBasicMaterial({ color: 0xc4452f, transparent: true, opacity: 0.0 });
  const destRing = new Mesh(ringGeo, ringMat);
  destRing.rotation.x = -Math.PI / 2;
  destRing.position.y = 0.19;
  scene.add(destRing);
  let ringAlpha = 0;

  // Load current island GLBs
  const island = getIslandConfig(save.data.islandId);
  const loader = new GLTFLoader();
  const cleanBase = baseUrl.replace(/\/$/, '');
  const bootSpan = document.querySelector('#world-boot span');
  const loadedRoots: Group[] = [];
  const markerAnchors: MarkerAnchor[] = [];
  const hoverDrones: { obj: Group; baseY: number; phase: number }[] = [];

  for (let i = 0; i < island.models.length; i++) {
    const file = island.models[i];
    if (bootSpan) bootSpan.textContent = `Loading ${file.replace('.glb', '')} (${i + 1}/${island.models.length})…`;
    const gltf = await loader.loadAsync(`${cleanBase}/models/${file}`);
    const root = gltf.scene;
    root.updateMatrixWorld(true);
    root.traverse((obj) => {
      if (obj instanceof Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
      if (obj.name.startsWith('MARKER_')) {
        const pinId = obj.name.slice('MARKER_'.length);
        const pos = new Vector3();
        obj.getWorldPosition(pos);
        markerAnchors.push({ pinId, position: pos });
      }
      if ((obj.name === 'ENG_Quadrotor' || obj.name === 'ROB_CageQuadrotor') && obj instanceof Group) {
        hoverDrones.push({ obj, baseY: obj.position.y, phase: obj.name === 'ENG_Quadrotor' ? 0.3 : 1.9 });
      }
    });
    scene.add(root);
    loadedRoots.push(root);
  }

  nav.buildFromRoots(loadedRoots);

  if (bootSpan) bootSpan.textContent = 'Loading characters…';
  await charCtrl.init(save.data.character, save.data.position, save.data.yaw);
  scene.add(charCtrl.group);

  // Restore saved mode
  const setMode = (mode: GameMode) => {
    camMgr.setMode(mode, charCtrl.position);
    document.documentElement.classList.toggle('adventure-on', mode === 'adventure');
    $('w-mode-town')?.classList.toggle('active', mode === 'town');
    $('w-mode-adv')?.classList.toggle('active', mode === 'adventure');
    save.update({ mode });
  };
  setMode(save.data.mode);

  const setCharacter = (gender: CharacterGender) => {
    charCtrl.setGender(gender);
    const btn = $('w-char-switch');
    if (btn) btn.textContent = gender === 'male' ? 'Explorer: Male' : 'Explorer: Female';
    save.update({ character: gender });
  };
  setCharacter(save.data.character);

  const islandBadge = $('w-island-name');
  if (islandBadge) islandBadge.textContent = island.name;

  const districts: DistrictDef[] = [
    { id: 'engineering', name: 'Engineering', center: new Vector3(0, 1.0, 0), pillPos: new Vector3(0, 0.2, 6.2), zoom: 1.05 },
    { id: 'robotics', name: 'Robotics & UAV', center: new Vector3(13.0, 1.0, 0), pillPos: new Vector3(13.0, 0.2, 6.2), zoom: 1.08 },
  ];

  // Resize handling
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camMgr.resize();
  };
  addEventListener('resize', resize);
  resize();

  // Keyboard & Virtual Joystick state
  const keys = new Set<string>();
  let joyX = 0;
  let joyY = 0;
  let touchRun = false;
  let touchJump = false;

  addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (e.code === 'Escape') {
      closeCard();
      toggleWorkMenu(false);
    }
    if (e.code === 'KeyC' && camMgr.currentMode === 'adventure') {
      camMgr.cycleThirdPersonPreset();
    }
    if (e.code === 'KeyE') {
      handleContextualInteract();
    }
  });
  addEventListener('keyup', (e) => keys.delete(e.code));

  // Touch Virtual Joystick (Adventure Mode)
  const joyEl = document.querySelector('#w-touch .joy') as HTMLElement | null;
  const joyKnob = joyEl?.querySelector('i') as HTMLElement | null;
  if (joyEl && joyKnob) {
    let joyPid: number | null = null;
    const updateJoy = (cx: number, cy: number) => {
      const r = joyEl.getBoundingClientRect();
      const dx = cx - (r.left + r.width / 2);
      const dy = cy - (r.top + r.height / 2);
      const max = r.width * 0.36;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, max);
      const ang = Math.atan2(dy, dx);
      const kx = Math.cos(ang) * clamped;
      const ky = Math.sin(ang) * clamped;
      joyKnob.style.transform = `translate(${kx}px, ${ky}px)`;
      joyX = kx / max;
      joyY = -ky / max;
    };
    joyEl.addEventListener('pointerdown', (e) => {
      joyPid = e.pointerId;
      joyEl.setPointerCapture(e.pointerId);
      updateJoy(e.clientX, e.clientY);
    });
    joyEl.addEventListener('pointermove', (e) => {
      if (joyPid === e.pointerId) updateJoy(e.clientX, e.clientY);
    });
    const endJoy = (e: PointerEvent) => {
      if (joyPid !== e.pointerId) return;
      joyPid = null;
      joyX = 0;
      joyY = 0;
      joyKnob.style.transform = '';
    };
    joyEl.addEventListener('pointerup', endJoy);
    joyEl.addEventListener('pointercancel', endJoy);
  }

  document.querySelectorAll<HTMLButtonElement>('#w-touch button[data-action]').forEach((btn) => {
    const act = btn.dataset.action;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (act === 'run') {
        touchRun = !touchRun;
        btn.classList.toggle('on', touchRun);
      } else if (act === 'jump') {
        touchJump = true;
      } else if (act === 'interact') {
        handleContextualInteract();
      } else if (act === 'cam') {
        camMgr.cycleThirdPersonPreset();
      }
    });
    btn.addEventListener('pointerup', () => {
      if (act === 'jump') touchJump = false;
    });
  });

  // Pointer Pan / Orbit / Point-and-Click
  const raycaster = new Raycaster();
  const groundPlane = new Plane(new Vector3(0, 1, 0), -0.16);
  const pointers = new Map<number, { x: number; y: number }>();
  let downPos = { x: 0, y: 0 };
  let moved = false;
  let lastPinchDist = 0;

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    downPos = { x: e.clientX, y: e.clientY };
    moved = false;
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = 'grabbing';
    if (pointers.size === 2) {
      const pts = [...pointers.values()];
      lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const prevPt = pointers.get(e.pointerId);
    if (!prevPt) return;

    if (pointers.size === 2) {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const pts = [...pointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (lastPinchDist > 0) camMgr.zoomBy(dist / lastPinchDist);
      lastPinchDist = dist;
      moved = true;
      return;
    }

    const dx = e.clientX - prevPt.x;
    const dy = e.clientY - prevPt.y;
    if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 5) moved = true;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (camMgr.currentMode === 'town') camMgr.panTown(dx, dy);
    else camMgr.orbitThirdPerson(dx, dy);
  });

  const endDrag = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) lastPinchDist = 0;
    if (pointers.size === 0) canvas.style.cursor = 'grab';
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);

    // Point-and-click movement in Town View on clean tap/click
    if (!moved && camMgr.currentMode === 'town' && pointers.size === 0) {
      const ndc = new Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
      raycaster.setFromCamera(ndc, camMgr.ortho);
      const hitPt = new Vector3();
      if (raycaster.ray.intersectPlane(groundPlane, hitPt)) {
        const path = nav.findPath(charCtrl.position, hitPt);
        if (path.length > 0) {
          charCtrl.setPath(path);
          const last = path[path.length - 1];
          destRing.position.set(last.x, 0.19, last.z);
          ringAlpha = 0.95;
        }
      }
    }
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      camMgr.zoomBy(e.deltaY > 0 ? 0.9 : 1.11);
    },
    { passive: false },
  );

  // District pills
  const pillsEl = $('world-pills');
  const pinsLayer = $('world-pins');
  const focusDistrict = (d: DistrictDef) => {
    camMgr.focusPoint(d.center.x, d.center.z, d.zoom, false);
    document.querySelectorAll('#world-pills .pill').forEach((el) => {
      el.classList.toggle('on', (el as HTMLElement).dataset.id === d.id);
    });
  };

  const districtPills: { el: HTMLButtonElement; d: DistrictDef }[] = [];
  if (pillsEl) {
    pillsEl.innerHTML = '';
    for (const d of districts) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pill' + (d.id === districts[0].id ? ' on' : '');
      btn.dataset.id = d.id;
      btn.innerHTML = `<i></i><span>${d.name}</span>`;
      btn.addEventListener('click', () => focusDistrict(d));
      pillsEl.appendChild(btn);
      districtPills.push({ el: btn, d });
    }
  }

  // Project Detail Sheet
  const card = $('w-card');
  const openPinCard = (pin: PinData) => {
    if (!card) return;
    card.querySelector('.c-kicker')!.textContent = pin.kicker;
    card.querySelector('.c-title')!.textContent = pin.title;
    card.querySelector('.c-text')!.textContent = pin.text;

    const factsEl = card.querySelector('.c-facts') as HTMLElement;
    if (pin.facts && pin.facts.length) {
      factsEl.hidden = false;
      factsEl.innerHTML = pin.facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
    } else {
      factsEl.hidden = true;
      factsEl.innerHTML = '';
    }

    card.querySelector('.c-tags')!.innerHTML = pin.tags.map((t) => `<li>${t}</li>`).join('');
    card.querySelector('.c-links')!.innerHTML = pin.links
      .map((l) => `<a href="${l.href}" target="_blank" rel="noopener noreferrer">${l.label} →</a>`)
      .join('');

    card.classList.add('on');
  };

  const closeCard = () => {
    markerEls.forEach((m) => m.el.classList.remove('active'));
    if (!card?.classList.contains('on')) return;
    card.classList.remove('on');
    camMgr.restoreSavedView();
  };
  card?.querySelector('[data-close]')?.addEventListener('click', closeCard);

  // Project markers
  const markerEls: { el: HTMLButtonElement; anchor: MarkerAnchor; pin: PinData }[] = [];
  const selectProjectMarker = (m: { el: HTMLButtonElement; anchor: MarkerAnchor; pin: PinData }) => {
    markerEls.forEach((item) => item.el.classList.toggle('active', item === m));
    if (camMgr.currentMode === 'town') {
      camMgr.focusPoint(m.anchor.position.x, m.anchor.position.z, 1.38, true);
    }
    openPinCard(m.pin);
  };

  if (pinsLayer) {
    pinsLayer.innerHTML = '';
    for (const anchor of markerAnchors) {
      const pin = data.pins.find((p) => p.id === anchor.pinId);
      if (!pin) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'map-pin';
      btn.setAttribute('aria-label', pin.title);
      btn.innerHTML = `<span class="pin-dot"></span><span class="pin-label">${pin.title}</span>`;
      const entry = { el: btn, anchor, pin };
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        selectProjectMarker(entry);
      });
      pinsLayer.appendChild(btn);
      markerEls.push(entry);
    }
  }

  // Contextual interaction (E key / Interact button near marker)
  const promptEl = $('w-prompt');
  let nearestMarker: { el: HTMLButtonElement; anchor: MarkerAnchor; pin: PinData } | null = null;
  function handleContextualInteract() {
    if (nearestMarker) {
      charCtrl.triggerInteract();
      selectProjectMarker(nearestMarker);
    }
  }

  // Floating Work dropdown
  const workBtn = $('w-work');
  const workMenu = $('w-work-menu');
  const toggleWorkMenu = (open?: boolean) => {
    if (!workMenu || !workBtn) return;
    const next = open ?? workMenu.hidden;
    workMenu.hidden = !next;
    workBtn.setAttribute('aria-expanded', String(next));
  };
  if (workMenu) {
    workMenu.innerHTML = '';
    for (const m of markerEls) {
      const item = document.createElement('button');
      item.type = 'button';
      item.setAttribute('role', 'menuitem');
      item.innerHTML = `<b>${m.pin.title}</b><span>${m.pin.kicker} · ${m.pin.tags.slice(0, 3).join(', ')}</span>`;
      item.addEventListener('click', () => {
        toggleWorkMenu(false);
        titleCard?.classList.add('gone');
        selectProjectMarker(m);
      });
      workMenu.appendChild(item);
    }
  }
  workBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleWorkMenu();
  });
  addEventListener('click', (e) => {
    if (workMenu && !workMenu.hidden && !workMenu.contains(e.target as Node) && e.target !== workBtn) {
      toggleWorkMenu(false);
    }
  });

  // Mode Switch & Character Switch buttons
  $('w-mode-town')?.addEventListener('click', () => setMode('town'));
  $('w-mode-adv')?.addEventListener('click', () => {
    titleCard?.classList.add('gone');
    setMode('adventure');
  });
  $('w-char-switch')?.addEventListener('click', () => {
    setCharacter(charCtrl.gender === 'male' ? 'female' : 'male');
  });

  // Corner controls
  $('w-zin')?.addEventListener('click', () => camMgr.zoomBy(1.25));
  $('w-zout')?.addEventListener('click', () => camMgr.zoomBy(0.8));
  $('w-fit')?.addEventListener('click', () => camMgr.focusOverview());
  $('w-home')?.addEventListener('click', () => {
    if (camMgr.currentMode === 'town') focusDistrict(districts[0]);
    else camMgr.cycleThirdPersonPreset();
  });

  // About / Resume
  $('w-about')?.addEventListener('click', () => {
    openPinCard({
      id: 'about-me',
      place: 0,
      kicker: 'Embedded systems · Robotics · Autonomous AI',
      title: data.about.name,
      text: `${data.about.intro} ${data.about.about}`,
      tags: data.about.focus,
      links: [
        { label: 'GitHub', href: data.about.github },
        { label: 'LinkedIn', href: data.about.linkedin },
        { label: 'Email', href: `mailto:${data.about.email}` },
      ],
    });
  });

  $('w-resume')?.addEventListener('click', () => {
    openPinCard({
      id: 'resume',
      place: 0,
      kicker: 'Journey & Experience',
      title: 'Education & Career',
      text: 'Embedded systems, autonomous UAVs, and real-time software across academia and industry.',
      tags: data.about.skills.slice(0, 8),
      facts: data.about.journey.map((j) => [j.when, `${j.what} — ${j.where}`]),
      links: [
        { label: 'LinkedIn', href: data.about.linkedin },
        { label: 'GitHub', href: data.about.github },
      ],
    });
  });

  // Intro card
  const titleCard = $('w-title');
  $('w-start')?.addEventListener('click', () => titleCard?.classList.add('gone'));
  $('w-seework')?.addEventListener('click', () => {
    titleCard?.classList.add('gone');
    const targetPin = markerEls.find((m) => m.pin.id === 'drone15') ?? markerEls[0];
    if (targetPin) selectProjectMarker(targetPin);
  });

  $('w-plain')?.addEventListener('click', () => {
    document.documentElement.classList.remove('world-on');
    const mt = $('mode-toggle');
    if (mt) mt.hidden = false;
  });
  $('mode-toggle')?.addEventListener('click', () => {
    document.documentElement.classList.add('world-on');
  });

  const proj = new Vector3();
  const projectToScreen = (worldPos: Vector3) => {
    proj.copy(worldPos).project(camMgr.activeCamera);
    return {
      x: (proj.x * 0.5 + 0.5) * innerWidth,
      y: (-proj.y * 0.5 + 0.5) * innerHeight,
      visible: proj.z < 1 && proj.z > -1,
    };
  };

  $('world')?.classList.add('ready');

  let prev = performance.now();
  let saveTimer = 0;
  let rafId = 0;

  const loop = (now: number) => {
    rafId = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    const t = now / 1000;

    // Input aggregation
    const forward =
      (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
      (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) +
      joyY;
    const right =
      (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
      (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) +
      joyX;
    const input: InputState = {
      forward: clamp(forward, -1, 1),
      right: clamp(right, -1, 1),
      run: keys.has('ShiftLeft') || keys.has('ShiftRight') || touchRun,
      jump: keys.has('Space') || touchJump,
    };

    charCtrl.update(dt, nav, input, camMgr.adventureYaw);

    const lookPt = camMgr.update(dt, charCtrl.position, loadedRoots);
    sun.target.position.copy(lookPt);
    sun.position.copy(lookPt).add(new Vector3(18, 26, 14));

    if (!reduce) {
      waterTex.offset.x = (t * 0.012) % 1;
      waterTex.offset.y = (t * 0.008) % 1;
      for (const d of hoverDrones) {
        d.obj.position.y = d.baseY + Math.sin(t * 2.1 + d.phase) * 0.08;
        d.obj.rotation.y = t * 0.45;
      }
    }

    if (ringAlpha > 0) {
      ringAlpha = Math.max(0, ringAlpha - dt * 0.9);
      ringMat.opacity = ringAlpha;
      destRing.scale.setScalar(1.0 + (1.0 - ringAlpha) * 0.4);
    }

    // Nearest marker proximity prompt
    let best: { el: HTMLButtonElement; anchor: MarkerAnchor; pin: PinData } | null = null;
    let bestDist = 3.2;
    for (const m of markerEls) {
      const d = Math.hypot(charCtrl.position.x - m.anchor.position.x, charCtrl.position.z - m.anchor.position.z);
      if (d < bestDist) {
        bestDist = d;
        best = m;
      }
    }
    nearestMarker = best;
    if (promptEl) {
      if (best && !card?.classList.contains('on')) {
        promptEl.textContent = `Press E to inspect ${best.pin.title}`;
        promptEl.classList.add('on');
      } else {
        promptEl.classList.remove('on');
      }
    }

    // Periodic save
    saveTimer += dt;
    if (saveTimer > 1.5) {
      saveTimer = 0;
      save.update({
        position: [
          Number(charCtrl.position.x.toFixed(2)),
          Number(charCtrl.position.y.toFixed(2)),
          Number(charCtrl.position.z.toFixed(2)),
        ],
        yaw: Number(charCtrl.yaw.toFixed(2)),
      });
    }

    renderer.render(scene, camMgr.activeCamera);

    // District pills (Town View only)
    const showPills = camMgr.currentMode === 'town' && camMgr.isoZoom < (coarse ? 0.72 : 0.92);
    for (const { el, d } of districtPills) {
      const p = projectToScreen(d.pillPos);
      const cx = clamp(p.x, 76, innerWidth - 76);
      const cy = clamp(p.y, 70, innerHeight - 70);
      el.style.transform = `translate(${cx}px, ${cy}px) translate(-50%, -50%)`;
      el.style.opacity = showPills && p.visible ? '1' : '0';
      el.style.pointerEvents = showPills && p.visible ? 'auto' : 'none';
    }

    for (const { el, anchor } of markerEls) {
      const p = projectToScreen(anchor.position);
      el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
      el.style.opacity = p.visible ? '1' : '0';
      el.style.pointerEvents = p.visible ? 'auto' : 'none';
    }
  };
  rafId = requestAnimationFrame(loop);

  addEventListener('pagehide', () => {
    cancelAnimationFrame(rafId);
    waterGeo.dispose();
    waterTex.dispose();
    waterMat.dispose();
    ringGeo.dispose();
    ringMat.dispose();
    charCtrl.dispose();
    for (const root of loadedRoots) {
      root.traverse((obj) => {
        if (obj instanceof Mesh) {
          obj.geometry.dispose();
          const m = obj.material;
          if (Array.isArray(m)) m.forEach((mat) => mat.dispose());
          else if (m) m.dispose();
        }
      });
    }
    renderer.dispose();
  });
}
