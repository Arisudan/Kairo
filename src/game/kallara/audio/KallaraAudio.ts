/** Ambience, thunder and footsteps. Recordings are CC0; see ASSET_SOURCES_AND_LICENSES.md. */
import { AMBIENCE, ambienceMix, type Ambience, type Surface } from './soundscape';
import type { KallaraWeather } from '../persistence/KallaraSaveSchema';

const BASE = '/Kairo/kallara/audio/';
/** Metres of ground covered between two footfalls. */
const STRIDE = 1.9;

export interface SoundFrame {
  timeOfDay: number;
  weather: KallaraWeather;
  inCave: boolean;
  /** Metres moved along the ground this frame; 0 in the air. */
  walked: number;
  surface: Surface;
}

export class KallaraAudio {
  private context: AudioContext | null = null;
  private readonly buffers = new Map<string, Promise<AudioBuffer | null>>();
  private readonly loops = new Map<Ambience, GainNode>();
  private travelled = 0;
  private thunderIn = 8;

  constructor() {
    // Browsers only start sound from a click or a key press.
    window.addEventListener('pointerdown', this.start);
    window.addEventListener('keydown', this.start);
    document.addEventListener('visibilitychange', this.visibility);
  }

  private readonly start = (): void => {
    if (typeof AudioContext === 'undefined') return;
    if (this.context) {
      void this.context.resume();
      return;
    }
    const context = new AudioContext();
    this.context = context;
    for (const name of AMBIENCE) {
      const gain = context.createGain();
      gain.gain.value = 0;
      gain.connect(context.destination);
      this.loops.set(name, gain);
      void this.load(name).then((buffer) => {
        if (!buffer || this.context !== context) return;
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(gain);
        source.start();
      });
    }
  };

  private readonly visibility = (): void => {
    if (document.hidden) void this.context?.suspend();
    else void this.context?.resume();
  };

  private load(name: string): Promise<AudioBuffer | null> {
    let buffer = this.buffers.get(name);
    if (!buffer) {
      buffer = fetch(`${BASE}${name}.ogg`)
        .then((r) => r.arrayBuffer())
        .then((data) => this.context!.decodeAudioData(data))
        .catch(() => null); // a sound that cannot be read is left silent
      this.buffers.set(name, buffer);
    }
    return buffer;
  }

  private play(name: string, volume: number): void {
    const context = this.context;
    if (!context) return;
    void this.load(name).then((buffer) => {
      if (!buffer || this.context !== context) return;
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      source.playbackRate.value = 0.92 + Math.random() * 0.16;
      gain.gain.value = volume;
      source.connect(gain).connect(context.destination);
      source.start();
    });
  }

  update(dt: number, frame: SoundFrame): void {
    const context = this.context;
    if (!context) return;
    const mix = ambienceMix(frame.timeOfDay, frame.weather, frame.inCave);
    for (const [name, gain] of this.loops) gain.gain.setTargetAtTime(mix[name], context.currentTime, 1.2);

    this.travelled += frame.walked;
    if (this.travelled >= STRIDE) {
      this.travelled %= STRIDE;
      this.play(`step_${frame.surface}_${1 + Math.floor(Math.random() * 4)}`, 0.5);
    }

    if (frame.weather === 'storm') {
      this.thunderIn -= dt;
      if (this.thunderIn <= 0) {
        this.thunderIn = 10 + Math.random() * 20;
        this.play(`thunder_${1 + Math.floor(Math.random() * 3)}`, frame.inCave ? 0.2 : 0.8);
      }
    }
  }

  dispose(): void {
    window.removeEventListener('pointerdown', this.start);
    window.removeEventListener('keydown', this.start);
    document.removeEventListener('visibilitychange', this.visibility);
    void this.context?.close();
    this.context = null;
  }
}
