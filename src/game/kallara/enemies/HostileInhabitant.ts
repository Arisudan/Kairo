import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Scene,
  SphereGeometry,
  Vector3,
} from 'three';
import { sampleIslandTerrain } from '../world/KallaraIslandMap';

export type InhabitantState =
  | 'idle'
  | 'patrol'
  | 'suspicious'
  | 'investigate'
  | 'chase'
  | 'attack'
  | 'retreat';

export class HostileInhabitant {
  readonly group = new Group();
  state: InhabitantState = 'patrol';
  lastUpdateMs = 0;

  private readonly patrolPoints: Vector3[] = [
    new Vector3(-16, 0, 1442),
    new Vector3(14, 0, 1440),
    new Vector3(18, 0, 1456),
    new Vector3(-14, 0, 1458),
  ];
  private patrolIdx = 0;
  private stateTimer = 0;
  private attackCooldown = 0;
  private lastKnownPlayerPos = new Vector3();
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(private readonly scene: Scene) {
    const bodyGeo = new CylinderGeometry(0.24, 0.28, 1.35, 8);
    const bodyMat = new MeshStandardMaterial({ color: 0x2b2421, roughness: 0.9 });
    const body = new Mesh(bodyGeo, bodyMat);
    body.position.y = 0.85;
    body.castShadow = true;

    const headGeo = new SphereGeometry(0.2, 8, 8);
    const headMat = new MeshStandardMaterial({ color: 0x3b312c, roughness: 0.85 });
    const head = new Mesh(headGeo, headMat);
    head.position.y = 1.72;

    const eyeGeo = new BoxGeometry(0.05, 0.03, 0.04);
    const eyeMat = new MeshStandardMaterial({ color: 0xff3b2f, emissive: 0xff2200, emissiveIntensity: 1.8 });
    const eyeL = new Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.07, 1.74, 0.17);
    const eyeR = new Mesh(eyeGeo, eyeMat);
    eyeR.position.set(0.07, 1.74, 0.17);

    this.group.add(body, head, eyeL, eyeR);
    this.group.position.copy(this.patrolPoints[0]);
    this.group.position.y = sampleIslandTerrain(this.group.position.x, this.group.position.z).height;
    this.scene.add(this.group);

    this.disposables.push(bodyGeo, bodyMat, headGeo, headMat, eyeGeo, eyeMat);
  }

  update(dt: number, playerPos: Vector3, campfirePos: Vector3, campfireLit: boolean, onAttackPlayer: (dmg: number) => void): void {
    const t0 = performance.now();
    this.stateTimer += dt;
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);

    const distToPlayer = this.group.position.distanceTo(playerPos);
    const distToFire = this.group.position.distanceTo(campfirePos);

    // Retreat if too close to lit campfire
    if (campfireLit && distToFire < 4.5 && this.state !== 'retreat') {
      this.state = 'retreat';
      this.stateTimer = 0;
    }

    switch (this.state) {
      case 'idle': {
        if (distToPlayer < 16) {
          this.state = 'suspicious';
          this.stateTimer = 0;
          this.lastKnownPlayerPos.copy(playerPos);
        } else if (this.stateTimer > 2.5) {
          this.state = 'patrol';
          this.stateTimer = 0;
        }
        break;
      }
      case 'patrol': {
        const target = this.patrolPoints[this.patrolIdx];
        this.moveTowards(target, 2.2, dt);
        if (this.group.position.distanceTo(target) < 1.0) {
          this.patrolIdx = (this.patrolIdx + 1) % this.patrolPoints.length;
          this.state = 'idle';
          this.stateTimer = 0;
        }
        if (distToPlayer < 15) {
          this.state = 'suspicious';
          this.stateTimer = 0;
          this.lastKnownPlayerPos.copy(playerPos);
        }
        break;
      }
      case 'suspicious': {
        this.facePoint(playerPos);
        if (distToPlayer < 10) {
          this.state = 'chase';
          this.stateTimer = 0;
        } else if (this.stateTimer > 1.4) {
          this.state = 'investigate';
          this.stateTimer = 0;
          this.lastKnownPlayerPos.copy(playerPos);
        }
        break;
      }
      case 'investigate': {
        this.moveTowards(this.lastKnownPlayerPos, 2.8, dt);
        if (distToPlayer < 10) {
          this.state = 'chase';
          this.stateTimer = 0;
        } else if (this.group.position.distanceTo(this.lastKnownPlayerPos) < 1.2 || this.stateTimer > 5) {
          this.state = 'patrol';
          this.stateTimer = 0;
        }
        break;
      }
      case 'chase': {
        this.moveTowards(playerPos, 4.4, dt);
        if (distToPlayer < 1.9) {
          this.state = 'attack';
          this.stateTimer = 0;
        } else if (distToPlayer > 22) {
          this.state = 'patrol';
          this.stateTimer = 0;
        }
        break;
      }
      case 'attack': {
        this.facePoint(playerPos);
        if (this.attackCooldown <= 0 && distToPlayer < 2.1) {
          onAttackPlayer(12);
          this.attackCooldown = 1.4;
        }
        if (distToPlayer > 2.4) {
          this.state = 'chase';
          this.stateTimer = 0;
        }
        break;
      }
      case 'retreat': {
        const away = this.group.position.clone().sub(campfirePos).normalize().multiplyScalar(14);
        away.add(this.group.position);
        this.moveTowards(away, 4.8, dt);
        if (this.stateTimer > 3.5) {
          this.state = 'patrol';
          this.stateTimer = 0;
        }
        break;
      }
    }

    this.group.position.y = sampleIslandTerrain(this.group.position.x, this.group.position.z).height;
    this.lastUpdateMs = performance.now() - t0;
  }

  private facePoint(target: Vector3): void {
    const dx = target.x - this.group.position.x;
    const dz = target.z - this.group.position.z;
    this.group.rotation.y = Math.atan2(dx, dz);
  }

  private moveTowards(target: Vector3, speed: number, dt: number): void {
    const dx = target.x - this.group.position.x;
    const dz = target.z - this.group.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.05) return;
    this.group.position.x += (dx / dist) * speed * dt;
    this.group.position.z += (dz / dist) * speed * dt;
    this.group.rotation.y = Math.atan2(dx, dz);
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
  }
}
