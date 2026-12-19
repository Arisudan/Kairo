import * as THREE from 'three';

export const GOLD = 0xffc857;

/** Twill carbon-fibre weave drawn on a canvas, so no image files are needed. */
function carbonTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.fillStyle = '#0d0f13';
  g.fillRect(0, 0, size, size);
  const cell = size / 8;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const up = (x + Math.floor(y / 2)) % 2 === 0;
      const grad = up
        ? g.createLinearGradient(x * cell, y * cell, x * cell + cell, y * cell + cell)
        : g.createLinearGradient(x * cell + cell, y * cell, x * cell, y * cell + cell);
      grad.addColorStop(0, '#20242c');
      grad.addColorStop(0.5, '#0f1116');
      grad.addColorStop(1, '#1b1f27');
      g.fillStyle = grad;
      g.fillRect(x * cell + 0.5, y * cell + 0.5, cell - 1, cell - 1);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function makeMaterials() {
  const carbonMap = carbonTexture();
  carbonMap.repeat.set(2, 2);
  return {
    carbon: new THREE.MeshStandardMaterial({ map: carbonMap, roughness: 0.42, metalness: 0.35 }),
    pcb: new THREE.MeshStandardMaterial({ color: 0x0b1410, roughness: 0.55, metalness: 0.2 }),
    pcbGold: new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.3, metalness: 1 }),
    anodised: new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.28, metalness: 0.95 }),
    steel: new THREE.MeshStandardMaterial({ color: 0xb9c0cc, roughness: 0.3, metalness: 1 }),
    black: new THREE.MeshStandardMaterial({ color: 0x090a0d, roughness: 0.6, metalness: 0.2 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.9, metalness: 0 }),
    lipo: new THREE.MeshStandardMaterial({ color: 0x15181f, roughness: 0.5, metalness: 0.1 }),
    prop: new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.35, metalness: 0.1, side: THREE.DoubleSide,
    }),
    lens: new THREE.MeshPhysicalMaterial({
      color: 0x05070d, roughness: 0.05, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.03,
    }),
    led: new THREE.MeshBasicMaterial({ color: GOLD }),
    ledWhite: new THREE.MeshBasicMaterial({ color: 0xfff3d6 }),
  };
}

export type Materials = ReturnType<typeof makeMaterials>;
