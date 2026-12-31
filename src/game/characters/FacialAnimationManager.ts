import { boneName } from './boneName';
import { ProceduralOffsets } from './ProceduralOffsets';
import { Bone, Group, MathUtils, Mesh, Vector3 } from 'three';

export type FacialEmotion = 'neutral' | 'happy' | 'talking' | 'surprised' | 'focused' | 'sad';

type MorphTargetRef = {
  mesh: Mesh;
  dict: Record<string, number>;
  influences: number[];
};

/**
 * Runtime facial animation & procedural gaze controller.
 * Drives Blender-authored shape keys (morphTargetInfluences) for blinking, expressions,
 * mouth/jaw talking modulation, and eye/head look-at toward nearby speakers.
 */
export class FacialAnimationManager {
  readonly offsets = new ProceduralOffsets();
  private morphRefs: MorphTargetRef[] = [];
  private headBone: Bone | null = null;
  private neckBone: Bone | null = null;

  private emotion: FacialEmotion = 'neutral';
  private talking = false;
  private blinkTimer = 1.5 + Math.random() * 2.5;
  private blinkProgress = -1;
  private talkPhase = 0;
  private currentGazeYaw = 0;
  private currentGazePitch = 0;
  private weights: Record<string, number> = {
    Blink_L: 0,
    Blink_R: 0,
    Smile: 0,
    Frown: 0,
    Surprised: 0,
    MouthOpen: 0,
    LookLeft: 0,
    LookRight: 0,
    LookUp: 0,
    LookDown: 0,
  };

  bind(root: Group) {
    this.morphRefs = [];
    this.headBone = null;
    this.neckBone = null;

    root.traverse((o) => {
      if (o instanceof Bone) {
        if (boneName(root, o) === 'DEF-spine.006') this.headBone = o;
        if (boneName(root, o) === 'DEF-spine.005') this.neckBone = o;
      } else if (o instanceof Mesh && o.morphTargetDictionary && o.morphTargetInfluences) {
        this.morphRefs.push({
          mesh: o,
          dict: o.morphTargetDictionary,
          influences: o.morphTargetInfluences,
        });
      }
    });
  }

  setEmotion(emotion: FacialEmotion) {
    this.emotion = emotion;
  }

  setTalking(talking: boolean) {
    this.talking = talking;
  }

  getMorphNames(): string[] {
    const names = new Set<string>();
    for (const r of this.morphRefs) {
      Object.keys(r.dict).forEach((k) => names.add(k));
    }
    return [...names];
  }

  update(dt: number, selfPos: Vector3, selfYaw: number, lookTarget?: Vector3 | null) {
    this.offsets.revert();
    // 1. Automatic natural blinking
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0 && this.blinkProgress < 0) {
      this.blinkProgress = 0;
      this.blinkTimer = 2.4 + Math.random() * 3.2;
    }

    let blinkVal = 0;
    if (this.blinkProgress >= 0) {
      this.blinkProgress += dt * 7.5;
      if (this.blinkProgress >= 1) {
        this.blinkProgress = -1;
      } else {
        blinkVal = Math.sin(this.blinkProgress * Math.PI);
      }
    }

    // 2. Emotion & talking lip-sync targets
    let targetSmile = this.emotion === 'happy' ? 0.85 : this.emotion === 'talking' ? 0.25 : 0;
    const targetFrown = this.emotion === 'sad' ? 0.80 : this.emotion === 'focused' ? 0.28 : 0;
    const targetSurprised = this.emotion === 'surprised' ? 0.90 : 0;

    let targetMouth = 0;
    if (this.talking || this.emotion === 'talking') {
      this.talkPhase += dt * 11.5;
      targetMouth = 0.22 + 0.45 * Math.abs(Math.sin(this.talkPhase)) * (0.6 + 0.4 * Math.sin(this.talkPhase * 0.37));
      targetSmile = Math.max(targetSmile, 0.20);
    }

    // 3. Procedural gaze toward nearby speaker/target
    let desiredYaw = 0;
    let desiredPitch = 0;
    if (lookTarget) {
      const dx = lookTarget.x - selfPos.x;
      const dy = lookTarget.y - (selfPos.y + 1.2);
      const dz = lookTarget.z - selfPos.z;
      const dist = Math.hypot(dx, dz) || 1;
      const targetWorldYaw = Math.atan2(dx, dz);
      const relYaw = Math.atan2(Math.sin(targetWorldYaw - selfYaw), Math.cos(targetWorldYaw - selfYaw));
      desiredYaw = MathUtils.clamp(relYaw, -0.55, 0.55);
      desiredPitch = MathUtils.clamp(Math.atan2(dy, dist), -0.25, 0.25);
    }

    const gazeLerp = 1 - Math.exp(-8 * dt);
    this.currentGazeYaw += (desiredYaw - this.currentGazeYaw) * gazeLerp;
    this.currentGazePitch += (desiredPitch - this.currentGazePitch) * gazeLerp;

    const lookLeft = Math.max(0, this.currentGazeYaw / 0.55);
    const lookRight = Math.max(0, -this.currentGazeYaw / 0.55);
    const lookUp = Math.max(0, this.currentGazePitch / 0.25);
    const lookDown = Math.max(0, -this.currentGazePitch / 0.25);

    // Smooth morph blending
    const mLerp = 1 - Math.exp(-14 * dt);
    const targets: Record<string, number> = {
      Blink_L: blinkVal,
      Blink_R: blinkVal,
      Smile: targetSmile,
      Frown: targetFrown,
      Surprised: targetSurprised,
      MouthOpen: targetMouth,
      LookLeft: lookLeft,
      LookRight: lookRight,
      LookUp: lookUp,
      LookDown: lookDown,
    };

    for (const key of Object.keys(targets)) {
      this.weights[key] += (targets[key] - this.weights[key]) * mLerp;
    }

    for (const ref of this.morphRefs) {
      for (const [name, val] of Object.entries(this.weights)) {
        const idx = ref.dict[name];
        if (idx !== undefined) {
          ref.influences[idx] = val;
        }
      }
    }

    // Subtle additive head/neck turn toward gaze target
    if (lookTarget && this.headBone) {
      this.offsets.add(this.headBone, 'y', this.currentGazeYaw * 0.45);
      this.offsets.add(this.headBone, 'x', this.currentGazePitch * 0.35);
      if (this.neckBone) {
        this.offsets.add(this.neckBone, 'y', this.currentGazeYaw * 0.22);
      }
    }
  }
}
