import { KallaraAnimationController } from './KallaraAnimationController';

export enum AnimationState {
  IDLE = 'idle',
  WALKING = 'walking',
  RUNNING = 'running',
  JUMPING = 'jumping',
  FALLING = 'falling',
  LANDING = 'landing',
  ATTACKING = 'attacking',
  SWINGING = 'swinging',
  THRUSTING = 'thrusting',
  DRAWING_BOW = 'drawing_bow',
  SHOOTING = 'shooting',
  PAIN = 'pain',
  DYING = 'dying',
  DEAD = 'dead',
  BUILDING = 'building',
  INTERACTION = 'interaction',
  BREATHING = 'breathing',
}

export interface StateTransition {
  from: AnimationState;
  to: AnimationState;
  condition: () => boolean;
  blendTime?: number;
}

export class KallaraAnimationStateMachine {
  private currentState: AnimationState = AnimationState.IDLE;
  private previousState: AnimationState = AnimationState.IDLE;
  private transitions: Map<string, StateTransition[]> = new Map();
  private stateData: Map<AnimationState, { animation: string; speed: number }> = new Map();

  constructor(private controller: KallaraAnimationController) {
    this.setupDefaultStates();
    this.setupDefaultTransitions();
  }

  private setupDefaultStates(): void {
    this.stateData.set(AnimationState.IDLE, { animation: 'idle', speed: 1 });
    this.stateData.set(AnimationState.WALKING, { animation: 'walk', speed: 1 });
    this.stateData.set(AnimationState.RUNNING, { animation: 'run', speed: 1.2 });
    this.stateData.set(AnimationState.JUMPING, { animation: 'jump', speed: 1 });
    this.stateData.set(AnimationState.FALLING, { animation: 'fall', speed: 1 });
    this.stateData.set(AnimationState.LANDING, { animation: 'land', speed: 1 });
    this.stateData.set(AnimationState.ATTACKING, { animation: 'attack', speed: 1 });
    this.stateData.set(AnimationState.SWINGING, { animation: 'swing', speed: 1 });
    this.stateData.set(AnimationState.THRUSTING, { animation: 'thrust', speed: 1 });
    this.stateData.set(AnimationState.PAIN, { animation: 'pain', speed: 1 });
    this.stateData.set(AnimationState.DYING, { animation: 'die', speed: 1 });
    this.stateData.set(AnimationState.DEAD, { animation: 'dead', speed: 1 });
  }

  private setupDefaultTransitions(): void {
    // Basic movement transitions
    this.addTransition(AnimationState.IDLE, AnimationState.WALKING, () => false);
    this.addTransition(AnimationState.IDLE, AnimationState.RUNNING, () => false);
    this.addTransition(AnimationState.IDLE, AnimationState.JUMPING, () => false);
    this.addTransition(AnimationState.IDLE, AnimationState.PAIN, () => false);
    this.addTransition(AnimationState.IDLE, AnimationState.ATTACKING, () => false);

    this.addTransition(AnimationState.WALKING, AnimationState.IDLE, () => false);
    this.addTransition(AnimationState.WALKING, AnimationState.RUNNING, () => false);
    this.addTransition(AnimationState.WALKING, AnimationState.JUMPING, () => false);

    this.addTransition(AnimationState.RUNNING, AnimationState.IDLE, () => false);
    this.addTransition(AnimationState.RUNNING, AnimationState.WALKING, () => false);
    this.addTransition(AnimationState.RUNNING, AnimationState.JUMPING, () => false);
    this.addTransition(AnimationState.RUNNING, AnimationState.FALLING, () => false);

    this.addTransition(AnimationState.JUMPING, AnimationState.FALLING, () => false);
    this.addTransition(AnimationState.FALLING, AnimationState.LANDING, () => false);
    this.addTransition(AnimationState.LANDING, AnimationState.IDLE, () => false);

    // Combat transitions
    this.addTransition(AnimationState.ATTACKING, AnimationState.IDLE, () => false);
    this.addTransition(AnimationState.SWINGING, AnimationState.IDLE, () => false);
    this.addTransition(AnimationState.THRUSTING, AnimationState.IDLE, () => false);

    // Pain/death transitions
    this.addTransition(AnimationState.PAIN, AnimationState.IDLE, () => false);
    this.addTransition(AnimationState.DYING, AnimationState.DEAD, () => false);
  }

  addTransition(from: AnimationState, to: AnimationState, condition: () => boolean, blendTime: number = 0.2): void {
    const key = `${from}→${to}`;
    if (!this.transitions.has(key)) {
      this.transitions.set(key, []);
    }
    this.transitions.get(key)!.push({ from, to, condition, blendTime });
  }

  setState(state: AnimationState, blendTime: number = 0.2): boolean {
    if (state === this.currentState) return false;

    const stateData = this.stateData.get(state);
    if (!stateData) {
      console.warn(`State '${state}' not found`);
      return false;
    }

    this.previousState = this.currentState;
    this.currentState = state;

    this.controller.playAnimation(stateData.animation, blendTime);
    this.controller.setAnimationSpeed(stateData.speed);

    return true;
  }

  getCurrentState(): AnimationState {
    return this.currentState;
  }

  getPreviousState(): AnimationState {
    return this.previousState;
  }

  canTransitionTo(state: AnimationState): boolean {
    const key = `${this.currentState}→${state}`;
    const transitions = this.transitions.get(key);
    return transitions ? transitions.some((t) => t.condition()) : false;
  }

  updateTransitions(): void {
    for (const [key, transitions] of this.transitions) {
      for (const transition of transitions) {
        if (this.currentState === transition.from && transition.condition()) {
          this.setState(transition.to, transition.blendTime);
          return;
        }
      }
    }
  }

  update(_dt: number): void {
    this.updateTransitions();
  }

  registerCustomAnimation(state: AnimationState, animationName: string, speed: number = 1): void {
    this.stateData.set(state, { animation: animationName, speed });
  }
}
