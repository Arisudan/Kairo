/**
 * Hand-held weapons, paint, ornaments and an overhead attack clip for Kallara's inhabitants,
 * built in code and attached to the bones of KAIRO's own rig.
 */
import {
  AnimationClip,
  type Bone,
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  PropertyBinding,
  Quaternion,
  QuaternionKeyframeTrack,
  TorusGeometry,
  Vector3,
} from 'three';
import type { CannibalArchetype } from './CannibalAIDirector.ts';

/** Clothing and paint colours. Skin is one ash-grey for everyone (see the director). */
export const LOOKS: Record<CannibalArchetype, { hide: number; leg: number; paint: number }> = {
  scout: { hide: 0x6f685c, leg: 0x3a3228, paint: 0xd8d3c4 },
  hunter: { hide: 0x4a3524, leg: 0x2e241a, paint: 0x2f4a2a },
  warrior: { hide: 0x5a2018, leg: 0x241a16, paint: 0xa4271b },
  leader: { hide: 0x2a1712, leg: 0x1c1512, paint: 0xe2dccb },
  fire_carrier: { hide: 0x6a3a14, leg: 0x2a1d14, paint: 0xe0701c },
};

const bone = (rig: Object3D, name: string) => rig.getObjectByName(PropertyBinding.sanitizeNodeName(name)) as Bone | undefined;

/** Weapons, paint and ornaments, attached to bones so they follow the animation. */
export function addGear(rig: Object3D, archetype: CannibalArchetype): Array<{ dispose: () => void }> {
  const look = LOOKS[archetype];
  const bin: Array<{ dispose: () => void }> = [];
  const mat = (color: number) => {
    const m = new MeshStandardMaterial({ color, roughness: 0.92 });
    bin.push(m);
    return m;
  };
  const wood = mat(0x3d2a1a);
  const bonewhite = mat(0xd9d0ba);
  const stone = mat(0x55595c);
  const paint = mat(look.paint);
  const piece = (geo: CylinderGeometry | ConeGeometry | DodecahedronGeometry | TorusGeometry | BoxGeometry, material: MeshStandardMaterial | MeshBasicMaterial, x = 0, y = 0, z = 0) => {
    bin.push(geo);
    const m = new Mesh(geo, material);
    m.position.set(x, y, z);
    m.castShadow = true;
    return m;
  };

  /** Adds `item` to a bone, upright in the character's frame whatever the bone's own axes are. */
  const attach = (boneName: string, item: Group, offset = new Vector3()) => {
    const b = bone(rig, boneName);
    if (!b) return;
    rig.updateWorldMatrix(true, true);
    const toBone = b.matrixWorld.clone().invert();
    const at = b.getWorldPosition(new Vector3()).add(offset);
    item.position.copy(at.applyMatrix4(toBone));
    item.quaternion.copy(b.getWorldQuaternion(new Quaternion()).invert());
    const s = b.getWorldScale(new Vector3());
    item.scale.set(1 / s.x, 1 / s.y, 1 / s.z);
    b.add(item);
  };

  const weapon = new Group();
  weapon.name = 'weapon';
  if (archetype === 'hunter') {
    weapon.add(piece(new CylinderGeometry(0.018, 0.022, 1.8, 6), wood, 0, 0.35, 0));
    weapon.add(piece(new ConeGeometry(0.05, 0.22, 6), stone, 0, 1.36, 0));
  } else if (archetype === 'warrior') {
    weapon.add(piece(new CylinderGeometry(0.03, 0.022, 0.7, 7), wood, 0, -0.2, 0.05));
    weapon.add(piece(new DodecahedronGeometry(0.11, 0), stone, 0, -0.6, 0.05));
  } else if (archetype === 'leader') {
    weapon.add(piece(new CylinderGeometry(0.022, 0.028, 1.7, 7), bonewhite, 0, 0.25, 0));
    weapon.add(piece(new DodecahedronGeometry(0.1, 0), bonewhite, 0, 1.16, 0));
  } else if (archetype === 'fire_carrier') {
    weapon.add(piece(new CylinderGeometry(0.028, 0.02, 0.7, 7), wood, 0, 0.1, 0.08));
    const flame = new MeshBasicMaterial({ color: 0xff8a1e });
    bin.push(flame);
    weapon.add(piece(new ConeGeometry(0.09, 0.3, 7), flame, 0, 0.6, 0.08));
  } else {
    weapon.add(piece(new ConeGeometry(0.03, 0.34, 5), bonewhite, 0, -0.16, 0.04));
  }
  attach('DEF-hand.R', weapon);

  const head = new Group();
  // War paint across the brow and, for some, a bone or feather crest.
  head.add(piece(new TorusGeometry(0.1, 0.012, 5, 18), paint, 0, 0.1, 0));
  head.children[0].rotation.x = Math.PI / 2;
  if (archetype === 'leader') {
    for (let i = -2; i <= 2; i++) {
      const spike = piece(new ConeGeometry(0.022, 0.26, 5), bonewhite, i * 0.05, 0.24 - Math.abs(i) * 0.02, -0.01);
      spike.rotation.z = -i * 0.22;
      head.add(spike);
    }
  } else if (archetype === 'scout' || archetype === 'hunter') {
    const feather = piece(new ConeGeometry(0.022, 0.24, 4), paint, 0.09, 0.2, -0.04);
    feather.rotation.z = -0.35;
    head.add(feather);
  }
  attach('DEF-spine.006', head);

  const neck = new Group();
  const cord = piece(new TorusGeometry(0.1, 0.016, 5, 16), bonewhite, 0, 0, 0.02);
  cord.rotation.x = Math.PI / 2 - 0.35;
  neck.add(cord);
  attach('DEF-spine.004', neck);
  return bin;
}

/**
 * Overhead strike with the right arm, built from the rig's own idle pose so it blends cleanly
 * with the other clips. Angles are about the character's left-right axis.
 */
export function createAttackClip(rig: Object3D, idle: AnimationClip): AnimationClip | null {
  const upper = bone(rig, 'DEF-upper_arm.R');
  const fore = bone(rig, 'DEF-forearm.R');
  if (!upper || !fore) return null;
  rig.updateWorldMatrix(true, true);
  const axis = new Vector3(1, 0, 0);
  const track = (b: Bone, times: number[], angles: number[]) => {
    const idleTrack = idle.tracks.find((t) => t.name === `${b.name}.quaternion`);
    const base = idleTrack ? new Quaternion().fromArray(Array.from(idleTrack.values.slice(0, 4))) : b.quaternion.clone();
    const parent = b.parent!.getWorldQuaternion(new Quaternion());
    const values: number[] = [];
    for (const angle of angles) {
      const turn = new Quaternion().setFromAxisAngle(axis, angle);
      values.push(...parent.clone().invert().multiply(turn).multiply(parent).multiply(base).toArray());
    }
    return new QuaternionKeyframeTrack(`${b.name}.quaternion`, times, values);
  };
  const times = [0, 0.3, 0.45, 0.62, 0.9];
  // Start from the whole idle pose so the rest of the body stays put during the swing.
  const rest = idle.tracks.filter((t) => t.name !== `${upper.name}.quaternion` && t.name !== `${fore.name}.quaternion`);
  return new AnimationClip('cannibal_attack', 0.9, [
    ...rest.map((t) => t.clone()),
    track(upper, times, [0, -2.7, -0.9, -0.6, 0]),
    track(fore, times, [0, -0.7, -0.35, -0.2, 0]),
  ]);
}
