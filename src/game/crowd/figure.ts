/** The simple townsperson: body parts, colours and how the limbs move for each thing they do. */
import { BoxGeometry, SphereGeometry } from 'three';
import { ANIM } from './CrowdSim.ts';

export const SHIRTS = [0x3b729c, 0xd96b43, 0x5f8f4e, 0x8a5a9c, 0xc4452f, 0x2c6e7a, 0xe6b832, 0x55606a];
export const TROUSERS = [0x2b2f33, 0x3f4a5a, 0x5a4330, 0x23324a];
export const SKINS = [0xc98d6b, 0x8d5a3b, 0xe0ac8a, 0x6f4a32];
const limb = (w: number, h: number, d: number) => new BoxGeometry(w, h, d).translate(0, -h / 2, 0);

/** Part, its geometry and where it hangs from, as metres above the feet and to the side. */
export const PARTS = [
  { geometry: new BoxGeometry(0.46, 0.62, 0.28).translate(0, 0.31, 0), y: 0.82, x: 0, paint: 'shirt' },
  { geometry: new SphereGeometry(0.17, 8, 6).translate(0, 0.17, 0), y: 1.47, x: 0, paint: 'skin' },
  { geometry: limb(0.17, 0.82, 0.19), y: 0.83, x: -0.12, paint: 'trousers' },
  { geometry: limb(0.17, 0.82, 0.19), y: 0.83, x: 0.12, paint: 'trousers' },
  { geometry: limb(0.12, 0.62, 0.13), y: 1.4, x: -0.31, paint: 'shirt' },
  { geometry: limb(0.12, 0.62, 0.13), y: 1.4, x: 0.31, paint: 'shirt' },
] as const;

/** Swing of each limb, forwards positive, and how far the body drops. */
export function pose(anim: number, t: number, out: { legs: [number, number]; arms: [number, number]; drop: number; lean: number }) {
  const swing = Math.sin(t * (anim === ANIM.RUN ? 12 : 7.5));
  out.drop = 0;
  out.lean = 0;
  out.legs[0] = out.legs[1] = out.arms[0] = out.arms[1] = 0;
  if (anim === ANIM.WALK || anim === ANIM.RUN) {
    const reach = anim === ANIM.RUN ? 0.9 : 0.55;
    out.legs[0] = swing * reach;
    out.legs[1] = -swing * reach;
    out.arms[0] = -swing * reach * 0.8;
    out.arms[1] = swing * reach * 0.8;
    out.lean = anim === ANIM.RUN ? 0.2 : 0;
  } else if (anim === ANIM.SIT) {
    out.legs[0] = out.legs[1] = 1.45;
    out.arms[0] = out.arms[1] = 0.35;
    out.drop = 0.32;
  } else if (anim === ANIM.SWEEP) {
    out.arms[0] = 0.8 + Math.sin(t * 3) * 0.35;
    out.arms[1] = 0.8 + Math.sin(t * 3) * 0.35;
    out.lean = 0.25;
  } else if (anim === ANIM.WELD) {
    out.arms[0] = out.arms[1] = 1.2 + Math.sin(t * 17) * 0.05;
    out.legs[0] = out.legs[1] = 0.9;
    out.drop = 0.3;
    out.lean = 0.35;
  } else if (anim === ANIM.VEND) {
    out.arms[0] = 0.9 + Math.sin(t * 2.2) * 0.4;
    out.arms[1] = 0.6;
  } else if (anim === ANIM.TYPE) {
    out.legs[0] = out.legs[1] = 1.45;
    out.drop = 0.32;
    out.arms[0] = 1.1 + Math.sin(t * 11) * 0.08;
    out.arms[1] = 1.1 - Math.sin(t * 11) * 0.08;
  } else if (anim === ANIM.CARRY) {
    out.arms[0] = out.arms[1] = 1.0;
    out.lean = Math.max(0, Math.sin(t * 1.3)) * 0.5;
  } else if (anim === ANIM.WAVE) out.arms[1] = 2.6 + Math.sin(t * 9) * 0.3;
}
