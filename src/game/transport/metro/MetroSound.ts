/**
 * The sound of the nearest metro train, made in code: motor whine and wheel noise that follow its
 * speed, brakes, doors, the chime before they close and the horn. Silent when muted or far away.
 */
import type { AudioManager } from '../../audio/AudioManager.ts';

type Voices = { ctx: AudioContext; motor: OscillatorNode; whine: OscillatorNode; motorGain: GainNode; rollGain: GainNode; rollTone: BiquadFilterNode };
const EARSHOT = 70;

export class MetroSound {
  private voices: Voices | null = null;

  constructor(private readonly audio: AudioManager) {}

  private start(ctx: AudioContext): Voices {
    const motorGain = ctx.createGain();
    motorGain.gain.value = 0;
    motorGain.connect(ctx.destination);
    const motor = ctx.createOscillator();
    motor.type = 'sawtooth';
    const soften = ctx.createBiquadFilter();
    soften.type = 'lowpass';
    soften.frequency.value = 900;
    const whine = ctx.createOscillator();
    whine.type = 'sine';
    motor.connect(soften).connect(motorGain);
    whine.connect(motorGain);
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const roll = ctx.createBufferSource();
    roll.buffer = noise;
    roll.loop = true;
    const rollTone = ctx.createBiquadFilter();
    rollTone.type = 'bandpass';
    rollTone.Q.value = 0.6;
    const rollGain = ctx.createGain();
    rollGain.gain.value = 0;
    roll.connect(rollTone).connect(rollGain).connect(ctx.destination);
    motor.start();
    whine.start();
    roll.start();
    return { ctx, motor, whine, motorGain, rollGain, rollTone };
  }

  /** `power` is what the motors are doing: up to 1 pulling, down to -1 braking. */
  update(speed: number, power: number, distance: number, inside: boolean) {
    const ctx = this.audio.context;
    if (!ctx) {
      if (this.voices) this.voices.motorGain.gain.value = this.voices.rollGain.gain.value = 0;
      return;
    }
    const near = inside ? 0.7 : Math.max(0, 1 - distance / EARSHOT) ** 2;
    if (!this.voices && near > 0) this.voices = this.start(ctx);
    const v = this.voices;
    if (!v) return;
    const now = ctx.currentTime;
    v.motor.frequency.setTargetAtTime(48 + speed * 13, now, 0.1);
    v.whine.frequency.setTargetAtTime(260 + speed * 62, now, 0.1);
    v.motorGain.gain.setTargetAtTime(near * (0.008 + 0.022 * Math.abs(power)) * Math.min(1, 0.3 + speed / 4), now, 0.15);
    v.rollTone.frequency.setTargetAtTime(160 + speed * 34 + (power < 0 ? 240 : 0), now, 0.2);
    v.rollGain.gain.setTargetAtTime(near * Math.min(0.09, speed * 0.005), now, 0.2);
  }

  private tone(freq: number, at: number, length: number, volume: number, type: OscillatorType = 'sine') {
    const ctx = this.audio.context;
    if (!ctx) return;
    const [osc, gain] = [ctx.createOscillator(), ctx.createGain()];
    osc.type = type;
    osc.frequency.value = freq;
    const t = ctx.currentTime + at;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + length);
  }

  doors(opening: boolean) {
    if (opening) [523, 659].forEach((f, i) => this.tone(f, i * 0.18, 0.4, 0.05));
    else for (let i = 0; i < 4; i++) this.tone(i % 2 ? 740 : 880, i * 0.22, 0.2, 0.05);
  }

  announce() {
    [392, 523, 659].forEach((f, i) => this.tone(f, i * 0.2, 0.55, 0.045));
  }

  horn() {
    for (const f of [311, 370]) this.tone(f, 0, 0.9, 0.09, 'sawtooth');
  }
}
