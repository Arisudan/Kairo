import { AnimationAction, AnimationMixer, Group, LoopRepeat } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { LocomotionState } from './KallaraLocomotion';

/**
 * Skeletal character animator for Kallara third-person/shadow/observer rigs.
 * Reuses KAIRO's existing character GLBs without modifying shared KAIRO controllers.
 */
export class KallaraCharacterAnimator {
  readonly group = new Group();
  private mixer: AnimationMixer | null = null;
  private actions = new Map<string, AnimationAction>();
  private currentClip = '';
  private lodAccum = 0;

  async load(glbUrl = '/Kairo/models/characters/explorer_male.glb'): Promise<void> {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(glbUrl);
    this.group.add(gltf.scene);
    this.mixer = new AnimationMixer(gltf.scene);

    for (const clip of gltf.animations) {
      const action = this.mixer.clipAction(clip);
      action.setLoop(LoopRepeat, Infinity);
      this.actions.set(clip.name.toLowerCase(), action);
    }
    this.playState('idle', 0);
  }

  playState(state: LocomotionState, fadeSec = 0.18): void {
    const targetKey =
      state === 'sprint' || state === 'jog'
        ? 'run'
        : state === 'walk'
          ? 'walk'
          : state === 'airborne'
            ? 'jump'
            : 'idle';

    if (targetKey === this.currentClip) return;

    const next = this.findAction(targetKey) ?? this.findAction('idle');
    const prev = this.findAction(this.currentClip);
    if (!next) return;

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
  }
}
