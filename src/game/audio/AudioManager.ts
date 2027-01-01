export class AudioManager {
  private ctx: AudioContext | null = null;
  private muted: boolean;

  constructor(muted = true, private readonly onMutedChange?: (muted: boolean) => void) {
    this.muted = muted;
  }

  unlock() {
    if (!this.ctx && typeof AudioContext !== 'undefined') {
      this.ctx = new AudioContext();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted: boolean) {
    this.onMutedChange?.(muted);
    this.muted = muted;
  }

  get isMuted(): boolean {
    return this.muted;
  }

  /** A car's two-note horn. */
  horn() {
    if (this.muted) return;
    this.unlock();
    const { ctx } = this;
    if (!ctx) return;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.setValueAtTime(0.05, ctx.currentTime + 0.3);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    gain.connect(ctx.destination);
    for (const pitch of [370, 466]) {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = pitch;
      osc.connect(gain);
      osc.start();
      osc.stop(ctx.currentTime + 0.4);
    }
  }

  /** What sounds are made on, or null while muted or before the page may play any. */
  get context(): AudioContext | null {
    return this.muted || this.ctx?.state !== 'running' ? null : this.ctx;
  }

  playChime(freq = 520, duration = 0.14) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.25, this.ctx.currentTime + duration);
    gain.gain.setValueAtTime(0.06, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }
}
