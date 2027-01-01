import { Group, Object3D, Raycaster, Vector2, Vector3, type AnimationClip, type Camera } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { NPC_ARCHETYPES, type NPCArchetypeId } from '../characters/CharacterAssetRegistry';
import type { AABB2D, NavigationManager } from '../navigation/NavigationManager';
import type { VehicleSample } from './NPCBehaviourManager';
import { NPCController } from './NPCController';
import { NPC_DIALOGUES, type DialogueEntry } from './NPCDialogue';
import { NPC_REGISTRY, type NPCDef } from './NPCRegistry';
import { NPCSocialManager } from './NPCSocialManager';

/** Metres from the player beyond which a resident's shadow is too small to miss; each costs as much as a building. */
const SHADOW_WITHIN = 32;

export class NPCManager {
  readonly group = new Group();
  private npcs: NPCController[] = [];
  private loadedBundles = new Map<NPCArchetypeId, { scene: Group; animations: AnimationClip[] }>();
  private activeTalkNpc: NPCController | null = null;
  private social = new NPCSocialManager();
  socialEnabled = true;
  private loader = new GLTFLoader();
  private raycaster = new Raycaster();

  /** The resident models loaded so far, for others to copy. */
  get bundles(): ReadonlyMap<NPCArchetypeId, { scene: Group; animations: AnimationClip[] }> {
    return this.loadedBundles;
  }

  async init(baseUrl: string, maxNpcs = 8, onProgress?: (loaded: number, total: number) => void) {
    const cleanBase = baseUrl.replace(/\/$/, '');
    const list: NPCDef[] = [];
    for (let i = 0; i < maxNpcs; i++) {
      const baseDef = NPC_REGISTRY[i % NPC_REGISTRY.length];
      if (i < NPC_REGISTRY.length) {
        list.push(baseDef);
      } else {
        const ring = Math.floor(i / NPC_REGISTRY.length);
        list.push({
          ...baseDef,
          id: `${baseDef.id}_ext_${i}`,
          spawn: [baseDef.spawn[0] + (ring % 2 === 0 ? 0.6 : -0.6), baseDef.spawn[1] + 0.5 * ring] as [number, number],
        });
      }
    }
    const needed = [...new Set(list.map((d) => d.archetype))];

    // Warm residents in pairs so a dozen-megabyte decode does not monopolise
    // the main thread with all four archetypes at once after first playable.
    const batchSize = 2;
    for (let offset = 0; offset < needed.length; offset += batchSize) {
      const batch = needed.slice(offset, offset + batchSize);
      await Promise.all(batch.map(async (id) => {
        if (!this.loadedBundles.has(id)) {
          const asset = NPC_ARCHETYPES[id];
          const gltf = await this.loader.loadAsync(`${cleanBase}${asset.path}`);
          this.loadedBundles.set(id, { scene: gltf.scene, animations: gltf.animations });
        }

        const bundle = this.loadedBundles.get(id);
        if (!bundle) return;
        for (const def of list.filter((entry) => entry.archetype === id)) {
          if (this.npcs.some((resident) => resident.def.id === def.id)) continue;
          const npc = new NPCController(def, bundle.scene, bundle.animations);
          this.npcs.push(npc);
          this.group.add(npc.group);
        }
      }));
      onProgress?.(Math.min(offset + batch.length, needed.length), needed.length);
    }
  }

  /** Adds further people who reuse the characters already loaded. */
  addResidents(defs: NPCDef[]) {
    for (const def of defs) {
      const bundle = this.loadedBundles.get(def.archetype);
      if (!bundle || this.npcs.some((resident) => resident.def.id === def.id)) continue;
      const npc = new NPCController(def, bundle.scene, bundle.animations);
      this.npcs.push(npc);
      this.group.add(npc.group);
    }
  }

  /**
   * Deterministic Gate A fixture: isolates two opposing walkers on the same
   * narrow corridor (`z = 6`, `x = -1.5` <-> `10.5`) with social pauses disabled.
   */
  setupCorridorTestFixture() {
    this.endDialogue();
    this.dispose();
    this.group.clear();
    this.socialEnabled = false;

    const karthikBase = NPC_REGISTRY.find((d) => d.id === 'npc_eng_lead');
    const divyaBase = NPC_REGISTRY.find((d) => d.id === 'npc_student');
    if (!karthikBase || !divyaBase) return;

    const pair = [
      {
        ...karthikBase,
        spawn: [-1.5, 6] as [number, number],
        schedule: [
          { action: 'walk' as const, target: [10.5, 6] as [number, number], duration: 1.0 },
          { action: 'wait' as const, target: [10.5, 6] as [number, number], duration: 3.0, faceYaw: 0.0 },
        ],
      },
      {
        ...divyaBase,
        spawn: [10.5, 6] as [number, number],
        schedule: [
          { action: 'walk' as const, target: [-1.5, 6] as [number, number], duration: 1.0 },
          { action: 'wait' as const, target: [-1.5, 6] as [number, number], duration: 3.0, faceYaw: Math.PI },
        ],
      },
    ];

    for (const def of pair) {
      const bundle = this.loadedBundles.get(def.archetype);
      if (!bundle) continue;
      const npc = new NPCController(def, bundle.scene, bundle.animations);
      this.npcs.push(npc);
      this.group.add(npc.group);
    }
  }

  get count(): number {
    return this.npcs.length;
  }

  getAll(): NPCController[] {
    return this.npcs;
  }

  getNearest(pos: Vector3, maxDist = 2.4): NPCController | null {
    let best: NPCController | null = null;
    let bestD = maxDist;
    for (const n of this.npcs) {
      const d = Math.hypot(pos.x - n.position.x, pos.z - n.position.z);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  pickAtScreen(ndc: Vector2, camera: Camera): NPCController | null {
    this.raycaster.setFromCamera(ndc, camera);
    const roots: Object3D[] = this.npcs.map((n) => n.group);
    const hits = this.raycaster.intersectObjects(roots, true);
    if (hits.length === 0) return null;
    const npcId = hits[0].object.userData?.npcId as string | undefined;
    return this.npcs.find((n) => n.def.id === npcId) ?? null;
  }

  beginDialogue(npc: NPCController, playerPos: Vector3): DialogueEntry {
    if (this.activeTalkNpc && this.activeTalkNpc !== npc) {
      this.activeTalkNpc.endTalk();
    }
    this.activeTalkNpc = npc;
    this.social.release(npc);
    npc.beginTalk(playerPos);
    return NPC_DIALOGUES[npc.def.dialogueId] ?? { greeting: `Hi, I'm ${npc.def.name}.`, body: npc.def.role };
  }

  endDialogue() {
    if (this.activeTalkNpc) {
      this.activeTalkNpc.endTalk();
      this.activeTalkNpc = null;
    }
  }

  /** Where residents must wait for a walk signal. */
  holds: NPCController['holds'] = null;

  update(dt: number, nav: NavigationManager, playerPos: Vector3, vehicles: VehicleSample[] = [], standing: AABB2D[] = []) {
    if (this.socialEnabled) {
      this.social.update(dt, this.npcs);
    }
    // Everyone steers against where the others were at the start of the frame, whatever the order.
    const before = this.npcs.map((n) => ({ x: n.position.x, z: n.position.z }));
    this.npcs.forEach((npc, i) => {
      const dist = Math.hypot(playerPos.x - npc.position.x, playerPos.z - npc.position.z);
      npc.holds = this.holds;
      npc.shade(dist < SHADOW_WITHIN);
      npc.update(dt, nav, before.filter((_, j) => j !== i), dist, playerPos, vehicles, standing);
    });
  }

  dispose() {
    for (const n of this.npcs) n.dispose();
    this.npcs = [];
  }
}
