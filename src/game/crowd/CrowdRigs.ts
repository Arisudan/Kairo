/**
 * The townspeople closest to the player, drawn with the residents' rigged models instead of the
 * instanced shapes. The models and textures are the ones already loaded; only skeletons are copied.
 */
import { Group, Mesh, type AnimationClip } from 'three';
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

export type RigBundle = { scene: Group; animations: AnimationClip[] };
export type Person = { x: number; y: number; z: number; yaw: number; anim: number; speed: number; variant: number; shirt: number; trousers: number; skin: number };

const CLIPS: Record<number, string> = {
  [ANIM.IDLE]: 'Player_Idle', [ANIM.WALK]: 'Player_Walk', [ANIM.RUN]: 'Player_FastWalk', [ANIM.SIT]: 'Player_Sit',
  [ANIM.TYPE]: 'Player_Sit', [ANIM.SWEEP]: 'Player_UseWorkstation', [ANIM.WELD]: 'Player_UseWorkstation',
  [ANIM.VEND]: 'Player_UseWorkstation', [ANIM.CARRY]: 'Player_UseWorkstation', [ANIM.WAVE]: 'Player_Wave',
};

type Rig = { root: Group; animation: AnimationManager; archetype: NPCArchetypeId };

export class CrowdRigs {
  readonly group = new Group();
  private readonly bundles: [NPCArchetypeId, RigBundle][];
  /** Built the first time someone needs one, then kept. */
  private readonly rigs = new Map<number, Rig>();
  private held: number[] = [];

  constructor(bundles: ReadonlyMap<NPCArchetypeId, RigBundle>) {
    this.group.name = 'CrowdRigs';
    this.bundles = [...bundles];
  }

  /** Chooses who is drawn in detail this frame; returns their ids. */
  choose(distances: ReadonlyMap<number, number>): ReadonlySet<number> {
    this.held = this.bundles.length ? pickNear(distances, this.held, MAX_RIGS, RIG_RANGE) : [];
    const chosen = new Set(this.held);
    for (const [id, rig] of this.rigs) rig.root.visible = chosen.has(id);
    return chosen;
  }

  place(id: number, person: Person, dt: number) {
    const rig = this.rigs.get(id) ?? this.build(id, person);
    rig.root.visible = true;
    rig.root.position.set(person.x, person.y, person.z);
    rig.root.rotation.y = person.yaw;
    const clip = CLIPS[person.anim] ?? 'Player_Idle';
    rig.animation.play(clip, 0.2, clip === 'Player_Walk' ? gait(person.speed / CHARACTER_STRIDE).timeScale : 1);
    rig.animation.update(dt);
  }

  private build(id: number, person: Person): Rig {
    const [archetype, bundle] = this.bundles[id % this.bundles.length]!;
    const model = cloneSkinned(bundle.scene) as Group;
    CharacterAppearance.apply(model, {
      skinColor: person.skin, jacketColor: person.shirt, pantsColor: person.trousers, hairColor: 0x2b2018,
    });
    // Shadows would draw each figure twice.
    model.traverse((o) => {
      if (o instanceof Mesh) o.castShadow = false;
    });
    model.scale.setScalar(CHARACTER_MODEL_SCALE[`npcs/${archetype}.glb`] ?? 1);
    const root = new Group();
    root.add(model);
    this.group.add(root);
    const rig = { root, animation: new AnimationManager(model, bundle.animations), archetype };
    this.rigs.set(id, rig);
    return rig;
  }
}
