import * as THREE from 'three';
import { KallaraHumanoidCharacter } from '../characters/KallaraHumanoidCharacter';
import { KallaraBlackboard, BLACKBOARD_KEYS, AwarenessLevel } from './KallaraBlackboard';
import { KallaraCannibleFSM, CannibleState } from './KallaraCannibleFSM';
import { KallaraCanniblePerception } from './KallaraCanniblePerception';

/**
 * Cannibal Enemy Character
 * - Humanoid body with skeleton
 * - FSM state machine for behavior
 * - Perception system (vision + hearing)
 * - Combat and AI decision-making
 */
export class KallaraCannibleCharacter extends KallaraHumanoidCharacter {
  private blackboard: KallaraBlackboard = new KallaraBlackboard();
  private fsm: KallaraCannibleFSM = new KallaraCannibleFSM();
  private perception: KallaraCanniblePerception;

  // Combat properties
  private attackCooldown: number = 0;
  private attackRange: number = 2.5; // Melee range
  private attackDamage: number = 15;
  private attackDelay: number = 0.5; // Time before attack connects

  // AI properties
  private cannibalType: 'scout' | 'warrior' | 'shaman' | 'brute' = 'warrior';
  private aggression: number = 0.7; // 0-1, affects decision-making

  // Movement
  private currentWaypoint: THREE.Vector3 | null = null;
  private patrolPath: THREE.Vector3[] = [];
  private currentPathIndex: number = 0;

  constructor(mesh: THREE.SkinnedMesh, scene: THREE.Scene) {
    super(mesh);
    this.perception = new KallaraCanniblePerception(scene, mesh);

    // Setup FSM state callbacks
    this.setupFSMCallbacks();

    // Setup perception
    this.setupPerception();
  }

  /**
   * Setup FSM state callbacks (enter/update/exit)
   */
  private setupFSMCallbacks(): void {
    // IDLE state
    this.fsm.onEnter(CannibleState.IDLE, () => {
      this.stopMovement();
      this.setAnimationState(AnimationState.IDLE);
    });

    this.fsm.onUpdate(CannibleState.IDLE, (_dt) => {
      // Just idle, wait for perception to trigger alerts
    });

    // PATROL state
    this.fsm.onEnter(CannibleState.PATROL, () => {
      this.startPatrol();
      this.setAnimationState(AnimationState.WALKING);
    });

    this.fsm.onUpdate(CannibleState.PATROL, (dt) => {
      this.updatePatrol(dt);
    });

    // ALERT state
    this.fsm.onEnter(CannibleState.ALERT, () => {
      this.setAnimationState(AnimationState.IDLE);
      // Head up, looking around
    });

    this.fsm.onUpdate(CannibleState.ALERT, (dt) => {
      // Look towards sound/movement direction
      const soundDir = this.blackboard.get<THREE.Vector3>(BLACKBOARD_KEYS.SOUND_DIRECTION);
      if (soundDir) {
        this.faceDirection(soundDir);
      }
    });

    // HUNT state
    this.fsm.onEnter(CannibleState.HUNT, () => {
      this.setAnimationState(AnimationState.RUNNING);
    });

    this.fsm.onUpdate(CannibleState.HUNT, (_dt) => {
      const playerPos = this.blackboard.get<THREE.Vector3>(BLACKBOARD_KEYS.PLAYER_POSITION);
      if (playerPos) {
        const direction = playerPos.clone().sub(this.position);
        this.setMovement(direction, this.moveSpeed * 1.5); // Run
        this.lookAtTarget(playerPos);
      }
    });

    // COMBAT state
    this.fsm.onEnter(CannibleState.COMBAT, () => {
      this.setAnimationState(AnimationState.ATTACKING);
    });

    this.fsm.onUpdate(CannibleState.COMBAT, (dt) => {
      const playerPos = this.blackboard.get<THREE.Vector3>(BLACKBOARD_KEYS.PLAYER_POSITION);
      if (playerPos) {
        // Face player
        this.lookAtTarget(playerPos);

        // Attack if cooldown is ready
        if (this.attackCooldown <= 0) {
          this.performAttack();
          this.attackCooldown = 1.5; // 1.5 second cooldown
        }

        this.attackCooldown -= dt;

        // Small movement to stay in range
        const distance = this.position.distanceTo(playerPos);
        if (distance > this.attackRange) {
          const direction = playerPos.clone().sub(this.position);
          this.setMovement(direction, this.moveSpeed * 0.5); // Approach slowly
        } else {
          this.stopMovement();
        }
      }
    });

    // FLEE state
    this.fsm.onEnter(CannibleState.FLEE, () => {
      this.setAnimationState(AnimationState.RUNNING);
    });

    this.fsm.onUpdate(CannibleState.FLEE, (_dt) => {
      const playerPos = this.blackboard.get<THREE.Vector3>(BLACKBOARD_KEYS.PLAYER_POSITION);
      if (playerPos) {
        // Run away
        const direction = this.position.clone().sub(playerPos);
        this.setMovement(direction, this.moveSpeed * 1.5); // Sprint
      }
    });

    // DEAD state
    this.fsm.onEnter(CannibleState.DEAD, () => {
      this.stopMovement();
      this.enableRagdoll();
    });
  }

  /**
   * Setup perception system
   */
  private setupPerception(): void {
    // Adjust perception based on cannibal type
    switch (this.cannibalType) {
      case 'scout':
        this.perception.setVisionRange(40); // Better vision
        this.perception.setVisionAngle(Math.PI / 2); // Wider cone
        this.moveSpeed = 4.5; // Faster
        break;
      case 'shaman':
        this.perception.setVisionRange(35);
        this.perception.setVisionAngle(Math.PI / 3);
        this.aggression = 0.5; // More cautious
        break;
      case 'brute':
        this.perception.setVisionRange(25); // Poorer vision
        this.perception.setVisionAngle(Math.PI / 3);
        this.moveSpeed = 3.0; // Slower
        this.attackDamage = 25; // Harder hitting
        break;
      case 'warrior':
      default:
        // Default values already set
        break;
    }
  }

  /**
   * Perform melee attack
   */
  private performAttack(): void {
    // Play swing animation
    if (this.stateMachine) {
      this.stateMachine.setState(AnimationState.SWINGING);
    }

    // Check for hit and deal damage
    // In full implementation, would check for collision or raycast
  }

  /**
   * Start patrolling
   */
  private startPatrol(): void {
    if (this.patrolPath.length > 0) {
      this.currentPathIndex = 0;
      this.currentWaypoint = this.patrolPath[0].clone();
    }
  }

  /**
   * Update patrol movement
   */
  private updatePatrol(dt: number): void {
    if (!this.currentWaypoint) {
      this.startPatrol();
      return;
    }

    const distance = this.position.distanceTo(this.currentWaypoint);

    if (distance < 1) {
      // Reached waypoint, move to next
      this.currentPathIndex = (this.currentPathIndex + 1) % this.patrolPath.length;
      this.currentWaypoint = this.patrolPath[this.currentPathIndex].clone();
    } else {
      // Move towards waypoint
      const direction = this.currentWaypoint.clone().sub(this.position);
      this.setMovement(direction, this.moveSpeed);
    }
  }

  /**
   * Set patrol path
   */
  setPatrolPath(path: THREE.Vector3[]): void {
    this.patrolPath = path;
    this.startPatrol();
  }

  /**
   * Update cannibal each frame
   */
  update(dt: number, targets?: THREE.Object3D[]): void {
    super.update(dt);

    // Update perception (runs on timer internally)
    if (targets) {
      this.perception.update(dt, this.blackboard, targets);
    }

    // Update FSM
    this.fsm.update(dt, this.blackboard);

    // Sync blackboard with character state
    this.blackboard.set(BLACKBOARD_KEYS.HEALTH, this.health);
    this.blackboard.set(BLACKBOARD_KEYS.HEALTH_PERCENT, this.getHealthPercentage());
    this.blackboard.set(BLACKBOARD_KEYS.IS_DEAD, !this.isAlive());
  }

  /**
   * Get FSM state
   */
  getFSMState(): CannibleState {
    return this.fsm.getCurrentState();
  }

  /**
   * Get blackboard (for external queries)
   */
  getBlackboard(): KallaraBlackboard {
    return this.blackboard;
  }

  /**
   * Debug info
   */
  getDebugInfo(): object {
    return {
      type: this.cannibalType,
      state: this.fsm.getDebugInfo(),
      health: this.getHealthPercentage().toFixed(0) + '%',
      position: { x: this.position.x.toFixed(1), y: this.position.y.toFixed(1), z: this.position.z.toFixed(1) },
      awareness: this.blackboard.get<number>(BLACKBOARD_KEYS.AWARENESS_LEVEL, 0).toFixed(2),
      canSeee: this.blackboard.get<boolean>(BLACKBOARD_KEYS.CAN_SEE_PLAYER, false),
      distToPlayer: this.blackboard.get<number>(BLACKBOARD_KEYS.DISTANCE_TO_PLAYER, Infinity).toFixed(1),
    };
  }

  /**
   * Cleanup
   */
  dispose(): void {
    super.dispose();
    this.blackboard.clearAll();
  }
}

// Import AnimationState
import { AnimationState } from '../characters/KallaraAnimationStateMachine';
