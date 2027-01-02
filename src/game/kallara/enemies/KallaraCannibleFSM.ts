import * as THREE from 'three';
import { KallaraBlackboard } from './KallaraBlackboard';

/**
 * Cannibal AI states (top-level FSM)
 */
export enum CannibleState {
  IDLE = 'idle',
  PATROL = 'patrol',
  ALERT = 'alert',
  HUNT = 'hunt',
  COMBAT = 'combat',
  FLEE = 'flee',
  DEAD = 'dead',
}

/**
 * State transition: from → to
 */
interface StateTransition {
  from: CannibleState;
  to: CannibleState;
  condition: (bb: KallaraBlackboard) => boolean;
}

/**
 * Cannibal FSM: Finite State Machine for enemy behavior
 * Following gamedev-skills best practices:
 * - Transitions in one place (no scattered if checks)
 * - Hysteresis to prevent flicker
 * - Lifecycle management (enter/update/exit)
 */
export class KallaraCannibleFSM {
  private currentState: CannibleState = CannibleState.IDLE;
  private previousState: CannibleState = CannibleState.IDLE;
  private stateTime: number = 0;
  private minStateTime: number = 0.3; // Hysteresis: min 300ms in state

  private transitions: StateTransition[] = [];
  private stateCallbacks: Map<CannibleState, { enter: () => void; update: (dt: number) => void; exit: () => void }> = new Map();

  constructor() {
    this.setupDefaultTransitions();
  }

  /**
   * Setup default state transitions with hysteresis
   * Note: Chase at 10m, give up at 14m (not same threshold)
   */
  private setupDefaultTransitions(): void {
    // Idle → Patrol: in patrol route
    this.addTransition(CannibleState.IDLE, CannibleState.PATROL, (bb) => {
      return bb.get(BLACKBOARD_KEYS.PATROL_TARGET) !== null;
    });

    // Idle/Patrol → Alert: heard sound or saw movement
    this.addTransition(CannibleState.IDLE, CannibleState.ALERT, (bb) => {
      return bb.get<number>(BLACKBOARD_KEYS.AWARENESS_LEVEL, 0) > AwarenessLevel.UNAWARE;
    });

    this.addTransition(CannibleState.PATROL, CannibleState.ALERT, (bb) => {
      return bb.get<number>(BLACKBOARD_KEYS.AWARENESS_LEVEL, 0) > AwarenessLevel.UNAWARE;
    });

    // Alert → Hunt: can see player at 10m
    this.addTransition(CannibleState.ALERT, CannibleState.HUNT, (bb) => {
      return (
        bb.get<boolean>(BLACKBOARD_KEYS.CAN_SEE_PLAYER, false) &&
        bb.get<number>(BLACKBOARD_KEYS.DISTANCE_TO_PLAYER, Infinity) < 10
      );
    });

    // Hunt → Combat: player in melee range (3m)
    this.addTransition(CannibleState.HUNT, CannibleState.COMBAT, (bb) => {
      return bb.get<number>(BLACKBOARD_KEYS.DISTANCE_TO_PLAYER, Infinity) < 3;
    });

    // Combat → Hunt: player out of range at 5m (hysteresis)
    this.addTransition(CannibleState.COMBAT, CannibleState.HUNT, (bb) => {
      return bb.get<number>(BLACKBOARD_KEYS.DISTANCE_TO_PLAYER, Infinity) > 5;
    });

    // Hunt → Alert: lost sight of player
    this.addTransition(CannibleState.HUNT, CannibleState.ALERT, (bb) => {
      return !bb.get<boolean>(BLACKBOARD_KEYS.CAN_SEE_PLAYER, false);
    });

    // Any state → Flee: low health (below 30%) and player visible
    this.addTransition(CannibleState.IDLE, CannibleState.FLEE, (bb) => {
      return (
        bb.get<number>(BLACKBOARD_KEYS.HEALTH_PERCENT, 100) < 30 &&
        bb.get<boolean>(BLACKBOARD_KEYS.CAN_SEE_PLAYER, false)
      );
    });

    this.addTransition(CannibleState.PATROL, CannibleState.FLEE, (bb) => {
      return (
        bb.get<number>(BLACKBOARD_KEYS.HEALTH_PERCENT, 100) < 30 &&
        bb.get<boolean>(BLACKBOARD_KEYS.CAN_SEE_PLAYER, false)
      );
    });

    this.addTransition(CannibleState.ALERT, CannibleState.FLEE, (bb) => {
      return bb.get<number>(BLACKBOARD_KEYS.HEALTH_PERCENT, 100) < 30;
    });

    this.addTransition(CannibleState.HUNT, CannibleState.FLEE, (bb) => {
      return bb.get<number>(BLACKBOARD_KEYS.HEALTH_PERCENT, 100) < 30;
    });

    this.addTransition(CannibleState.COMBAT, CannibleState.FLEE, (bb) => {
      return bb.get<number>(BLACKBOARD_KEYS.HEALTH_PERCENT, 100) < 30;
    });

    // Flee → Alert: recovered health, no longer fleeing
    this.addTransition(CannibleState.FLEE, CannibleState.ALERT, (bb) => {
      return bb.get<number>(BLACKBOARD_KEYS.HEALTH_PERCENT, 100) > 50;
    });

    // Any state → Dead: health reached 0
    this.addTransition(CannibleState.IDLE, CannibleState.DEAD, (bb) => bb.get<boolean>(BLACKBOARD_KEYS.IS_DEAD, false));
    this.addTransition(CannibleState.PATROL, CannibleState.DEAD, (bb) => bb.get<boolean>(BLACKBOARD_KEYS.IS_DEAD, false));
    this.addTransition(CannibleState.ALERT, CannibleState.DEAD, (bb) => bb.get<boolean>(BLACKBOARD_KEYS.IS_DEAD, false));
    this.addTransition(CannibleState.HUNT, CannibleState.DEAD, (bb) => bb.get<boolean>(BLACKBOARD_KEYS.IS_DEAD, false));
    this.addTransition(CannibleState.COMBAT, CannibleState.DEAD, (bb) => bb.get<boolean>(BLACKBOARD_KEYS.IS_DEAD, false));
    this.addTransition(CannibleState.FLEE, CannibleState.DEAD, (bb) => bb.get<boolean>(BLACKBOARD_KEYS.IS_DEAD, false));
  }

  /**
   * Add a state transition
   */
  addTransition(from: CannibleState, to: CannibleState, condition: (bb: KallaraBlackboard) => boolean): void {
    this.transitions.push({ from, to, condition });
  }

  /**
   * Register state callbacks (enter/update/exit)
   */
  onEnter(state: CannibleState, callback: () => void): void {
    if (!this.stateCallbacks.has(state)) {
      this.stateCallbacks.set(state, { enter: () => {}, update: () => {}, exit: () => {} });
    }
    this.stateCallbacks.get(state)!.enter = callback;
  }

  onUpdate(state: CannibleState, callback: (dt: number) => void): void {
    if (!this.stateCallbacks.has(state)) {
      this.stateCallbacks.set(state, { enter: () => {}, update: () => {}, exit: () => {} });
    }
    this.stateCallbacks.get(state)!.update = callback;
  }

  onExit(state: CannibleState, callback: () => void): void {
    if (!this.stateCallbacks.has(state)) {
      this.stateCallbacks.set(state, { enter: () => {}, update: () => {}, exit: () => {} });
    }
    this.stateCallbacks.get(state)!.exit = callback;
  }

  /**
   * Change state (called when transition fires)
   */
  private changeState(newState: CannibleState): void {
    if (newState === this.currentState) return;

    // Exit previous state
    const prevCallbacks = this.stateCallbacks.get(this.currentState);
    if (prevCallbacks) {
      prevCallbacks.exit();
    }

    this.previousState = this.currentState;
    this.currentState = newState;
    this.stateTime = 0;

    // Enter new state
    const newCallbacks = this.stateCallbacks.get(newState);
    if (newCallbacks) {
      newCallbacks.enter();
    }
  }

  /**
   * Get current state
   */
  getCurrentState(): CannibleState {
    return this.currentState;
  }

  /**
   * Get time in current state
   */
  getStateTime(): number {
    return this.stateTime;
  }

  /**
   * Check if state is ready to change (hysteresis)
   */
  canChangeState(): boolean {
    return this.stateTime >= this.minStateTime;
  }

  /**
   * Update FSM (checks transitions)
   */
  update(dt: number, blackboard: KallaraBlackboard): void {
    this.stateTime += dt;

    // Update current state
    const callbacks = this.stateCallbacks.get(this.currentState);
    if (callbacks) {
      callbacks.update(dt);
    }

    // Check transitions (only if min state time reached)
    if (this.canChangeState()) {
      for (const transition of this.transitions) {
        if (transition.from === this.currentState && transition.condition(blackboard)) {
          this.changeState(transition.to);
          break; // Only one transition per tick
        }
      }
    }
  }

  /**
   * Reset state machine
   */
  reset(): void {
    this.currentState = CannibleState.IDLE;
    this.previousState = CannibleState.IDLE;
    this.stateTime = 0;
  }

  /**
   * Debug: get state info
   */
  getDebugInfo(): { state: CannibleState; time: number; canChange: boolean } {
    return {
      state: this.currentState,
      time: this.stateTime,
      canChange: this.canChangeState(),
    };
  }
}

// Import blackboard keys and awareness level
import { BLACKBOARD_KEYS, AwarenessLevel } from './KallaraBlackboard';
