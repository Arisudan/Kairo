import * as THREE from 'three';

export interface AnimationClipData {
  name: string;
  clip: THREE.AnimationClip;
  duration: number;
  loop: THREE.LoopOnce | THREE.LoopRepeat | THREE.LoopPingPong;
}

export class KallaraAnimationController {
  private mixer: THREE.AnimationMixer | null = null;
  private clips: Map<string, AnimationClipData> = new Map();
  private currentAction: THREE.AnimationAction | null = null;
  private queuedAction: THREE.AnimationAction | null = null;
  private blendDuration = 0.2;

  constructor(private skinnedMesh: THREE.SkinnedMesh | THREE.Object3D) {
    this.mixer = new THREE.AnimationMixer(skinnedMesh);
  }

  addAnimationClip(name: string, clip: THREE.AnimationClip, loop: THREE.LoopOnce | THREE.LoopRepeat | THREE.LoopPingPong = THREE.LoopRepeat): void {
    this.clips.set(name, {
      name,
      clip,
      duration: clip.duration,
      loop,
    });
  }

  addAnimationClips(clips: THREE.AnimationClip[]): void {
    clips.forEach((clip) => {
      this.addAnimationClip(clip.name, clip, THREE.LoopRepeat);
    });
  }

  playAnimation(name: string, blendTime: number = this.blendDuration, loop?: THREE.LoopOnce | THREE.LoopRepeat | THREE.LoopPingPong): THREE.AnimationAction | null {
    if (!this.mixer) return null;

    const clipData = this.clips.get(name);
    if (!clipData) {
      console.warn(`Animation '${name}' not found`);
      return null;
    }

    const action = this.mixer.clipAction(clipData.clip);
    action.clampWhenFinished = true;
    if (loop !== undefined) action.loop = loop;
    else action.loop = clipData.loop;

    if (this.currentAction && this.currentAction !== action) {
      this.currentAction.fadeOut(blendTime);
    }

    action.reset();
    action.fadeIn(blendTime);
    action.play();

    this.currentAction = action;
    return action;
  }

  queueAnimation(name: string, blendTime: number = this.blendDuration): THREE.AnimationAction | null {
    if (!this.mixer) return null;

    const clipData = this.clips.get(name);
    if (!clipData) {
      console.warn(`Animation '${name}' not found`);
      return null;
    }

    this.queuedAction = this.mixer.clipAction(clipData.clip);
    this.queuedAction.clampWhenFinished = true;
    this.queuedAction.loop = clipData.loop;

    if (this.currentAction) {
      this.currentAction.reset();
      this.mixer.addEventListener('finished', () => {
        if (this.queuedAction) {
          this.queuedAction.reset();
          this.queuedAction.fadeIn(blendTime);
          this.queuedAction.play();
          this.currentAction = this.queuedAction;
          this.queuedAction = null;
        }
      });
    }

    return this.queuedAction;
  }

  blendAnimations(fromName: string, toName: string, duration: number): void {
    if (!this.mixer) return;

    const fromClip = this.clips.get(fromName);
    const toClip = this.clips.get(toName);

    if (!fromClip || !toClip) {
      console.warn(`One or both animations not found: ${fromName}, ${toName}`);
      return;
    }

    const fromAction = this.mixer.clipAction(fromClip.clip);
    const toAction = this.mixer.clipAction(toClip.clip);

    fromAction.play();
    toAction.play();

    fromAction.weight = 1;
    toAction.weight = 0;

    const startTime = performance.now();
    const blend = () => {
      const elapsed = performance.now() - startTime;
      const progress = Math.min(1, elapsed / (duration * 1000));

      fromAction.weight = 1 - progress;
      toAction.weight = progress;

      if (progress < 1) {
        requestAnimationFrame(blend);
      } else {
        fromAction.stop();
        this.currentAction = toAction;
      }
    };

    blend();
  }

  setAnimationSpeed(speed: number): void {
    if (this.currentAction) {
      this.currentAction.timeScale = speed;
    }
  }

  stopAnimation(blendTime: number = this.blendDuration): void {
    if (this.currentAction) {
      this.currentAction.fadeOut(blendTime);
      setTimeout(() => {
        if (this.currentAction) {
          this.currentAction.stop();
          this.currentAction = null;
        }
      }, blendTime * 1000);
    }
  }

  pauseAnimation(): void {
    if (this.currentAction) {
      this.currentAction.paused = true;
    }
  }

  resumeAnimation(): void {
    if (this.currentAction) {
      this.currentAction.paused = false;
    }
  }

  getCurrentAnimationName(): string | null {
    if (!this.currentAction) return null;
    return this.currentAction.getClip().name;
  }

  getCurrentAnimationProgress(): number {
    if (!this.currentAction) return 0;
    return this.currentAction.time / this.currentAction.getClip().duration;
  }

  getAnimationDuration(name: string): number {
    const clipData = this.clips.get(name);
    return clipData ? clipData.duration : 0;
  }

  update(dt: number): void {
    if (this.mixer) {
      this.mixer.update(dt);
    }
  }

  dispose(): void {
    if (this.currentAction) {
      this.currentAction.stop();
    }
    if (this.mixer) {
      this.mixer.stopAllAction();
    }
    this.clips.clear();
  }
}
