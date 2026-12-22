import { AnimationAction, AnimationClip, AnimationMixer, Group, LoopOnce, LoopRepeat } from 'three';

const ONE_SHOT_CLIPS = new Set([
  'Player_Start',
  'Player_Stop',
  'Player_Jump',
  'Player_Land',
  'Player_Interact',
  'Player_Collect',
  'Player_Stand',
  'Player_Board',
  'Player_Exit',
  'Player_ImpactFall',
  'Interact',
  'Jump',
]);

const FALLBACK_ALIASES: Record<string, string[]> = {
  Player_Idle: ['Player_Breathe', 'Idle'],
  Player_Breathe: ['Player_Idle', 'Idle'],
  Player_Walk: ['Walk'],
  Player_Run: ['Run', 'Player_Walk', 'Walk'],
  Player_Start: ['Player_Walk', 'Walk'],
  Player_Stop: ['Player_Idle', 'Idle'],
  Player_Jump: ['Jump'],
  Player_Fall: ['Player_Jump', 'Jump'],
  Player_Land: ['Player_Idle', 'Idle'],
  Player_TurnLeft: ['Player_Walk', 'Walk'],
  Player_TurnRight: ['Player_Walk', 'Walk'],
  Player_Interact: ['Interact'],
  Player_Collect: ['Player_Interact', 'Interact'],
  Player_Sit: ['Sit'],
  Player_Stand: ['Player_Idle', 'Idle'],
  Player_Board: ['Player_Interact', 'Interact'],
  Player_Exit: ['Player_Idle', 'Idle'],
  Player_LookAround: ['LookAround', 'Player_Idle', 'Idle'],
  Player_ImpactFall: ['Player_Fall', 'Player_Jump', 'Jump'],
};

export class AnimationManager {
  readonly mixer: AnimationMixer;
  private actions: Record<string, AnimationAction> = {};
  private currentName?: string;

  constructor(root: Group, clips: AnimationClip[]) {
    this.mixer = new AnimationMixer(root);
    for (const clip of clips) {
      const action = this.mixer.clipAction(clip);
      if (ONE_SHOT_CLIPS.has(clip.name)) {
        action.setLoop(LoopOnce, 1);
        action.clampWhenFinished = true;
      } else {
        action.setLoop(LoopRepeat, Infinity);
      }
      this.actions[clip.name] = action;
    }

    const initial = this.resolveClipName('Player_Idle');
    if (initial) {
      this.actions[initial].play();
      this.currentName = initial;
    }
  }

  getClipNames(): string[] {
    return Object.keys(this.actions);
  }

  getCurrentClip(): string | undefined {
    return this.currentName;
  }

  private resolveClipName(requested: string): string | undefined {
    if (this.actions[requested]) return requested;
    const aliases = FALLBACK_ALIASES[requested];
    if (aliases) {
      for (const alias of aliases) {
        if (this.actions[alias]) return alias;
      }
    }
    return this.actions.Player_Idle ? 'Player_Idle' : this.actions.Idle ? 'Idle' : undefined;
  }

  play(requested: string, fadeSeconds = 0.18, timeScale = 1.0) {
    const resolved = this.resolveClipName(requested);
    if (!resolved) return;

    const next = this.actions[resolved];
    next.setEffectiveTimeScale(timeScale);

    if (this.currentName === resolved) return;

    const prev = this.currentName ? this.actions[this.currentName] : undefined;
    next.reset().play();
    if (prev && prev !== next) {
      next.crossFadeFrom(prev, fadeSeconds, true);
    }
    this.currentName = resolved;
  }

  update(dt: number) {
    this.mixer.update(dt);
  }

  dispose() {
    this.mixer.stopAllAction();
  }
}
