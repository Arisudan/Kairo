import { AnimationAction, AnimationMixer, Group, LoopOnce, LoopRepeat, Mesh, Material } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { LocomotionState } from './KallaraLocomotion';
import { realHeightScale } from './rigScale';

const STATE_TO_CLIP: Record<LocomotionState, string[]> = {
  idle: ['player_idle', 'player_breathe'],
  walk: ['player_walk', 'player_fastwalk'],
  jog: ['player_run', 'player_fastwalk'],
  sprint: ['player_sprint', 'player_run'],
  airborne: ['player_jump', 'player_fall'],
  landing: ['player_land', 'player_idle'],
};

/**
 * Skeletal animator for the player's shadow. Kallara is first person only, so the body itself is never drawn.
 * Reuses KAIRO's existing character GLBs without modifying shared KAIRO controllers.
 */
export class KallaraCharacterAnimator {
  readonly group = new Group();
  private mixer: AnimationMixer | null = null;
  private actions = new Map<string, AnimationAction>();
  private currentClip = '';
  private lodAccum = 0;

  async load(glbUrl = '/Kairo/models/characters/male.glb'): Promise<void> {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(glbUrl);
    gltf.scene.scale.setScalar(realHeightScale(gltf.scene));
    this.group.add(gltf.scene);
    this.mixer = new AnimationMixer(gltf.scene);

    for (const clip of gltf.animations) {
      const key = clip.name.toLowerCase();
      const action = this.mixer.clipAction(clip);
      if (key === 'player_jump' || key === 'player_land') {
        action.setLoop(LoopOnce, 1);
        action.clampWhenFinished = true;
      } else {
        action.setLoop(LoopRepeat, Infinity);
      }
      this.actions.set(key, action);
    }
    this.playState('idle', 0);
  }

  setShadowOnly(enabled: boolean): void {
    this.group.traverse((obj) => {
      if ((obj as Mesh).isMesh) {
        const mesh = obj as Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = false;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (m) {
            (m as Material).colorWrite = !enabled;
            (m as Material).depthWrite = !enabled;
          }
        }
      }
    });
  }

  playState(state: LocomotionState, fadeSec = 0.18): void {
    const candidates = STATE_TO_CLIP[state] ?? STATE_TO_CLIP.idle;
    let targetKey = '';
    let next: AnimationAction | undefined;
    for (const candidate of candidates) {
      const action = this.actions.get(candidate);
      if (action) {
        targetKey = candidate;
        next = action;
        break;
      }
    }
    if (!next) {
      next = this.findAction(state) ?? this.actions.get('player_idle');
      targetKey = state;
    }
    if (!next || targetKey === this.currentClip) return;

    const prev = this.actions.get(this.currentClip) ?? this.findAction(this.currentClip);
    next.reset().fadeIn(fadeSec).play();
    if (prev && prev !== next) {
      prev.fadeOut(fadeSec);
    }
    this.currentClip = targetKey;
  }

  private findAction(key: string): AnimationAction | undefined {
    if (!key) return undefined;
    for (const [name, action] of this.actions) {
      if (name.includes(key)) return action;
    }
    return undefined;
  }

  update(dt: number, state: LocomotionState, distanceToCam = 0): void {
    if (!this.mixer) return;
    this.playState(state);

    // Animation LOD: throttle mixer updates for distant characters
    const interval = distanceToCam > 40 ? 0.1 : distanceToCam > 20 ? 0.033 : 0;
    this.lodAccum += dt;
    if (this.lodAccum >= interval) {
      this.mixer.update(this.lodAccum);
      this.lodAccum = 0;
    }
  }

  dispose(): void {
    this.mixer?.stopAllAction();
    this.actions.clear();
    this.mixer = null;
    this.group.traverse((obj) => {
      const m = obj as Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat.dispose();
    });
  }
}
