/**
 * The townspeople closest to the player, drawn with the residents' rigged models instead of the
 * instanced shapes. The models and textures are the ones already loaded; only skeletons are copied.
 */
import { Group, Mesh, SkinnedMesh, type AnimationClip } from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { AnimationManager } from '../characters/AnimationManager';
import { CharacterAppearance } from '../characters/CharacterAppearance';
import type { NPCArchetypeId } from '../characters/CharacterAssetRegistry';
import { gait } from '../characters/locomotion';
import { CHARACTER_MODEL_SCALE, CHARACTER_STRIDE } from '../world/scale';
import { ANIM } from './CrowdSim';
import { pickNear } from './pickNear';

export const MAX_RIGS = 6;
export const RIG_RANGE = 14;
/** The most figures ever held, in use or waiting: the ones on show and as many spares. */
export const MAX_BUILT = MAX_RIGS * 2;

export type RigBundle = { scene: Group; animations: AnimationClip[] };
export type Person = { x: number; y: number; z: number; yaw: number; anim: number; speed: number; variant: number; shirt: number; trousers: number; skin: number };

const CLIPS: Record<number, string> = {
  [ANIM.IDLE]: 'Player_Idle', [ANIM.WALK]: 'Player_Walk', [ANIM.RUN]: 'Player_FastWalk', [ANIM.SIT]: 'Player_Sit',
  [ANIM.TYPE]: 'Player_Sit', [ANIM.SWEEP]: 'Player_UseWorkstation', [ANIM.WELD]: 'Player_UseWorkstation',
  [ANIM.VEND]: 'Player_UseWorkstation', [ANIM.CARRY]: 'Player_UseWorkstation', [ANIM.WAVE]: 'Player_Wave',
};

type Rig = { root: Group; model: Group; animation: AnimationManager; archetype: NPCArchetypeId };

export class CrowdRigs {
  readonly group = new Group();
  private readonly bundles: [NPCArchetypeId, RigBundle][];
  /** By person, least recently drawn first. A full pool passes idle figures on to newcomers. */
  private readonly rigs = new Map<number, Rig>();
  private held: number[] = [];

  constructor(bundles: ReadonlyMap<NPCArchetypeId, RigBundle>) {
    this.group.name = 'CrowdRigs';
    this.bundles = [...bundles];
  }

  /** Chooses who is drawn in detail this frame; returns their ids. */
  get built() {
    return this.rigs.size;
  }

  choose(distances: ReadonlyMap<number, number>): ReadonlySet<number> {
    this.held = this.bundles.length ? pickNear(distances, this.held, MAX_RIGS, RIG_RANGE) : [];
    const chosen = new Set(this.held);
    for (const [id, rig] of this.rigs) rig.root.visible = chosen.has(id);
    return chosen;
  }

  place(id: number, person: Person, dt: number) {
    const rig = this.rigs.get(id) ?? this.take(id, person);
    this.rigs.delete(id);
    this.rigs.set(id, rig);
    rig.root.visible = true;
    rig.root.position.set(person.x, person.y, person.z);
    rig.root.rotation.y = person.yaw;
    const clip = CLIPS[person.anim] ?? 'Player_Idle';
    rig.animation.play(clip, 0.2, clip === 'Player_Walk' ? gait(person.speed / CHARACTER_STRIDE).timeScale : 1);
    rig.animation.update(dt);
  }

  private take(id: number, person: Person): Rig {
    const [archetype, bundle] = this.bundles[id % this.bundles.length]!;
    if (this.rigs.size >= MAX_BUILT) {
      const idle = [...this.rigs].filter(([other]) => !this.held.includes(other));
      const same = idle.find(([, rig]) => rig.archetype === archetype);
      if (same) {
        this.rigs.delete(same[0]);
        dress(same[1].model, person);
        return same[1];
      }
      if (idle[0]) this.discard(...idle[0]);
    }
    const model = cloneSkinned(bundle.scene) as Group;
    dress(model, person);
    model.scale.setScalar(CHARACTER_MODEL_SCALE[`npcs/${archetype}.glb`] ?? 1);
    const root = new Group();
    root.add(model);
    this.group.add(root);
    return { root, model, animation: new AnimationManager(model, bundle.animations), archetype };
  }

  /** Geometry and materials are shared and stay; the skeleton and mixer are this figure's own. */
  private discard(id: number, rig: Rig) {
    this.rigs.delete(id);
    this.group.remove(rig.root);
    rig.animation.dispose();
    rig.animation.mixer.uncacheRoot(rig.model);
    rig.model.traverse((o) => {
      if (o instanceof SkinnedMesh) o.skeleton.dispose();
    });
  }
}

function dress(model: Group, person: Person) {
  CharacterAppearance.apply(model, {
    skinColor: person.skin, jacketColor: person.shirt, pantsColor: person.trousers, hairColor: 0x2b2018,
  });
  // Shadows would draw each figure twice.
  model.traverse((o) => {
    if (o instanceof Mesh) o.castShadow = false;
  });
}
