import type RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import type { PhysicsWorld } from './PhysicsWorld';

/**
 * Rapier-backed kinematic character controller with capsule collider,
 * ground/slope raycasting, step handling, and wall/furniture/vehicle collision.
 */
export class CharacterPhysics {
  private phys: PhysicsWorld;
  private body: RAPIER.RigidBody | null = null;
  private collider: RAPIER.Collider | null = null;
  private controller: RAPIER.KinematicCharacterController | null = null;
  private readonly radius: number;
  private readonly halfHeight: number;
  private active = false;

  constructor(phys: PhysicsWorld, initialPos: Vector3, radius = 0.27, halfHeight = 0.62) {
    this.phys = phys;
    this.radius = radius;
    this.halfHeight = halfHeight;
    if (phys.isReady) {
      this.createBody(initialPos);
    }
  }

  createBody(pos: Vector3) {
    if (!this.phys.isReady || this.body) return;
    const R = this.phys.R;
    const centerY = pos.y + this.halfHeight + this.radius;
    const rbDesc = R.RigidBodyDesc.kinematicPositionBased().setTranslation(pos.x, centerY, pos.z);
    this.body = this.phys.world.createRigidBody(rbDesc);
    const colDesc = R.ColliderDesc.capsule(this.halfHeight, this.radius).setFriction(0.6);
    this.collider = this.phys.world.createCollider(colDesc, this.body);
    this.controller = this.phys.world.createCharacterController(0.02);
    this.controller.setMaxSlopeClimbAngle((42 * Math.PI) / 180);
    this.controller.setMinSlopeSlideAngle((48 * Math.PI) / 180);
    this.controller.enableAutostep(0.45, 0.2, true);
    this.controller.enableSnapToGround(0.3);
    this.active = true;
  }

  get colliderHandle(): number | undefined {
    return this.collider?.handle;
  }

  setEnabled(enabled: boolean) {
    this.active = enabled;
    if (this.collider) {
      this.collider.setEnabled(enabled);
    }
  }

  teleport(pos: Vector3) {
    if (!this.body) return;
    this.body.setTranslation({ x: pos.x, y: pos.y + this.halfHeight + this.radius, z: pos.z }, true);
    this.phys.world.propagateModifiedBodyPositionsToColliders();
  }

  /**
   * Computes collision-resolved next world position using Rapier's KinematicCharacterController.
   * Returns { position, grounded, hitWall }.
   */
  move(desiredDelta: Vector3): { position: Vector3; grounded: boolean; hitWall: boolean } {
    if (!this.phys.isReady || !this.body || !this.collider || !this.controller || !this.active) {
      return { position: new Vector3(), grounded: true, hitWall: false };
    }

    // A capsule set on the height of a slope overlaps the mound's mesh a little, so it is left out.
    this.controller.computeColliderMovement(
      this.collider,
      { x: desiredDelta.x, y: desiredDelta.y, z: desiredDelta.z },
      undefined,
      undefined,
      (other) => !this.phys.isTerrain?.(other.handle),
    );

    const corrected = this.controller.computedMovement();
    const t = this.body.translation();
    const nx = t.x + corrected.x;
    const ny = t.y + corrected.y;
    const nz = t.z + corrected.z;
    // Apply now: the world steps at a fixed 60 Hz, so a queued move would be lost on frames with no step.
    this.body.setTranslation({ x: nx, y: ny, z: nz }, true);
    this.phys.world.propagateModifiedBodyPositionsToColliders();

    const grounded = this.controller.computedGrounded();
    const desiredHoriz = Math.hypot(desiredDelta.x, desiredDelta.z);
    const actualHoriz = Math.hypot(corrected.x, corrected.z);
    const hitWall = desiredHoriz > 0.002 && actualHoriz < desiredHoriz * 0.45;

    return {
      position: new Vector3(nx, ny - (this.halfHeight + this.radius), nz),
      grounded,
      hitWall,
    };
  }

  sampleGroundY(x: number, y: number, z: number): number | null {
    if (!this.phys.isReady) return null;
    const hit = this.phys.castRay(
      new Vector3(x, y + 0.45, z),
      new Vector3(0, -1, 0),
      1.2,
      this.collider?.handle,
    );
    return hit ? hit.point.y : null;
  }

  dispose() {
    if (this.phys.isReady) {
      if (this.controller) this.phys.world.removeCharacterController(this.controller);
      if (this.body) this.phys.world.removeRigidBody(this.body);
    }
    this.body = null;
    this.collider = null;
    this.controller = null;
  }
}
