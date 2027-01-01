import {
  AmbientLight,
  AnimationClip,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  NeutralToneMapping,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { AnimationManager } from '../characters/AnimationManager';
import { SecondaryMotionManager } from '../characters/SecondaryMotionManager';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { RagdollController } from '../physics/RagdollController';

export type ShowcaseCamMode = 'all' | 'closeup' | 'medium' | 'full';

type CharSlot = {
  id: string;
  label: string;
  url: string;
  x: number;
  root: Group;
  anim: AnimationManager;
  secondary: SecondaryMotionManager;
  ragdoll: RagdollController;
  morphMeshes: Mesh[];
};

const CHAR_SPECS = [
  { id: 'male', label: 'Male Player', url: '/models/characters/hero_male.glb', x: -3.0 },
  { id: 'female', label: 'Female Player', url: '/models/characters/female.glb', x: -1.8 },
  { id: 'npc_male_eng', label: 'Male Engineer', url: '/models/npcs/npc_male_eng.glb', x: -0.6 },
  { id: 'npc_female_res', label: 'Female Researcher', url: '/models/npcs/npc_female_res.glb', x: 0.6 },
  { id: 'npc_male_senior', label: 'Senior Male', url: '/models/npcs/npc_male_senior.glb', x: 1.8 },
  { id: 'npc_female_casual', label: 'Female Casual', url: '/models/npcs/npc_female_casual.glb', x: 3.0 },
];

export async function mountHumanShowcase(canvas: HTMLCanvasElement, baseUrl: string) {
  const cleanBase = baseUrl.replace(/\/$/, '');
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.toneMapping = NeutralToneMapping;
  renderer.outputColorSpace = SRGBColorSpace;

  const scene = new Scene();
  scene.background = new Color('#e8dfd1');

  const camera = new PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 80);
  camera.position.set(0, 1.4, 7.2);
  camera.lookAt(0, 0.85, 0);

  scene.add(new HemisphereLight('#fffaf0', '#8b7d6b', 0.95));
  scene.add(new AmbientLight('#fff5e6', 0.35));
  const key = new DirectionalLight('#fff4dc', 2.2);
  key.position.set(4, 7, 5);
  key.castShadow = true;
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.025;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -5;
  key.shadow.camera.right = 5;
  key.shadow.camera.top = 5;
  key.shadow.camera.bottom = -5;
  scene.add(key);

  const rim = new DirectionalLight('#b8d4e8', 0.9);
  rim.position.set(-4, 4, -4);
  scene.add(rim);

  const floor = new Mesh(
    new PlaneGeometry(24, 12),
    new MeshStandardMaterial({ color: '#d8ceb9', roughness: 0.88 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const phys = new PhysicsWorld();
  await phys.init();
  phys.buildStaticFromRoots([], 0.0);

  const loader = new GLTFLoader();
  const slots: CharSlot[] = [];

  await Promise.all(
    CHAR_SPECS.map(async (spec) => {
      const gltf = await loader.loadAsync(`${cleanBase}${spec.url}`);
      const root = gltf.scene;
      root.position.set(spec.x, 0, 0);
      // MPFB2 human faces -Y in Blender -> +Z in glTF (already faces camera at rotation.y = 0)
      root.rotation.y = 0;
      const morphMeshes: Mesh[] = [];
      root.traverse((o) => {
        if (o instanceof Mesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          if (o.morphTargetDictionary && o.morphTargetInfluences) {
            morphMeshes.push(o);
          }
        }
      });
      scene.add(root);

      const anim = new AnimationManager(root, gltf.animations as AnimationClip[]);
      const secondary = new SecondaryMotionManager();
      secondary.bind(root);
      const ragdoll = new RagdollController(phys);
      ragdoll.bindSkeleton(root);

      slots.push({
        id: spec.id,
        label: spec.label,
        url: spec.url,
        x: spec.x,
        root,
        anim,
        secondary,
        ragdoll,
        morphMeshes,
      });
    }),
  );

  // Sort back into CHAR_SPECS order
  slots.sort((a, b) => a.x - b.x);

  let selectedId = 'male';
  let camMode: ShowcaseCamMode = 'all';
  const camTargetPos = new Vector3(0, 1.35, 7.4);
  const camLookAt = new Vector3(0, 0.8, 0);

  const getSelected = () => slots.find((s) => s.id === selectedId) ?? slots[0];

  const updateCameraPreset = () => {
    const s = getSelected();
    if (camMode === 'all') {
      camTargetPos.set(0, 1.45, 7.6);
      camLookAt.set(0, 0.78, 0);
    } else if (camMode === 'closeup') {
      camTargetPos.set(s.x, 1.24, 1.05);
      camLookAt.set(s.x, 1.18, 0);
    } else if (camMode === 'medium') {
      camTargetPos.set(s.x, 1.05, 1.85);
      camLookAt.set(s.x, 0.92, 0);
    } else {
      camTargetPos.set(s.x, 1.0, 2.85);
      camLookAt.set(s.x, 0.72, 0);
    }
  };

  const setShapeKey = (keyName: string, value: number) => {
    const s = getSelected();
    for (const m of s.morphMeshes) {
      const idx = m.morphTargetDictionary?.[keyName];
      if (idx !== undefined && m.morphTargetInfluences) {
        m.morphTargetInfluences[idx] = value;
      }
    }
  };

  const resetShapeKeys = () => {
    const s = getSelected();
    for (const m of s.morphMeshes) {
      if (m.morphTargetInfluences) {
        m.morphTargetInfluences.fill(0);
      }
    }
  };

  const setClip = (clipName: string) => {
    const s = getSelected();
    s.anim.play(clipName, 0.12, 1.0);
  };

  const triggerRagdoll = (dir: 'forward' | 'backward' | 'sideways') => {
    const s = getSelected();
    const impulse =
      dir === 'forward'
        ? new Vector3(0, 1.0, 2.8)
        : dir === 'backward'
          ? new Vector3(0, 1.0, -2.8)
          : new Vector3(2.8, 1.0, 0);
    s.ragdoll.activate(s.root.position.clone(), s.root.rotation.y, impulse);
  };

  // Wire UI buttons if present
  const bindUI = () => {
    document.querySelectorAll<HTMLButtonElement>('[data-char]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedId = btn.dataset.char!;
        updateCameraPreset();
      });
    });
    document.querySelectorAll<HTMLButtonElement>('[data-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        camMode = btn.dataset.cam as ShowcaseCamMode;
        updateCameraPreset();
      });
    });
    document.querySelectorAll<HTMLButtonElement>('[data-clip]').forEach((btn) => {
      btn.addEventListener('click', () => setClip(btn.dataset.clip!));
    });
    document.querySelectorAll<HTMLButtonElement>('[data-morph]').forEach((btn) => {
      btn.addEventListener('click', () => {
        resetShapeKeys();
        if (btn.dataset.morph !== 'Reset') setShapeKey(btn.dataset.morph!, 1.0);
      });
    });
    document.querySelectorAll<HTMLButtonElement>('[data-rag]').forEach((btn) => {
      btn.addEventListener('click', () => triggerRagdoll(btn.dataset.rag as 'forward' | 'backward' | 'sideways'));
    });
  };
  bindUI();

  (window as unknown as Record<string, unknown>).__SHOWCASE__ = {
    selectCharacter: (id: string) => { selectedId = id; updateCameraPreset(); },
    setCamera: (mode: ShowcaseCamMode) => { camMode = mode; updateCameraPreset(); },
    snapCamera: (pos: [number, number, number], look: [number, number, number]) => {
      camTargetPos.set(pos[0], pos[1], pos[2]);
      camera.position.set(pos[0], pos[1], pos[2]);
      camLookAt.set(look[0], look[1], look[2]);
      camera.lookAt(camLookAt);
      renderer.render(scene, camera);
    },
    setClip,
    setShapeKey,
    resetShapeKeys,
    triggerRagdoll,
    getSlotInfo: () => slots.map((s) => ({
      id: s.id,
      x: s.x,
      clipCount: s.anim.getClipNames().length,
      morphNames: s.morphMeshes.flatMap((m) => Object.keys(m.morphTargetDictionary ?? {})),
      ragdollState: s.ragdoll.state,
    })),
  };

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight, false);
  });

  let prev = performance.now();
  const loop = (now: number) => {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    phys.step(dt);

    for (const s of slots) {
      if (s.ragdoll.state !== 'inactive') {
        const { finishedRecovery } = s.ragdoll.update(dt, s.root);
        if (s.ragdoll.state === 'recovering') {
          s.anim.play('Player_GetUp', 0.12, 1.0);
          s.anim.update(dt);
        }
        if (finishedRecovery) {
          s.root.position.set(s.x, 0, 0);
          s.root.rotation.set(0, 0, 0);
          s.anim.play('Player_Idle', 0.15, 1.0);
        }
      } else {
        s.anim.update(dt);
        const cur = s.anim.getCurrentClip() ?? '';
        const spd = cur.includes('Run') ? 5.2 : cur.includes('Walk') ? 3.0 : 0;
        s.secondary.update(dt, spd, 0, 0);
      }
    }

    camera.position.lerp(camTargetPos, 1 - Math.exp(-8 * dt));
    camera.lookAt(camLookAt);
    renderer.render(scene, camera);
  };
  requestAnimationFrame(loop);
}
