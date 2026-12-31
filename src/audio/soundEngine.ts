// Procedural Web Audio API synthesizer for clean, non-copyrighted broadcast sound FX

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastBounceAt = 0;
  private lastElimAt = 0;

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      // Do not force-create before user gesture unless already created; try lazily
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      return null;
    }
    return this.ctx;
  }

  /**
   * Soft wooden/glass tick when a flag hits the arena wall at high speed.
   * Rate-limited to prevent audio mud when 200+ flags bounce simultaneously.
   */
  public playWallBounce(intensity: number): void {
    const now = performance.now();
    if (now - this.lastBounceAt < 55) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.lastBounceAt = now;

    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    const clamped = Math.min(1, Math.max(0.15, intensity));
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240 + clamped * 220, t);
    osc.frequency.exponentialRampToValueAtTime(110, t + 0.045);

    gain.gain.setValueAtTime(0.035 * clamped, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.055);
  }

  /**
   * Crisp pop + descending chime when a flag exits through the gap.
   */
  public playElimination(remaining: number): void {
    const now = performance.now();
    if (now - this.lastElimAt < 45) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.lastElimAt = now;

    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    // Slightly higher pitch as fewer flags remain for subtle tension
    const baseFreq = remaining <= 10 ? 520 : 380;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.45, t + 0.11);

    gain.gain.setValueAtTime(0.075, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.13);
  }

  /**
   * Subtle power-up chord when entering Final Showdown (< 10 flags remaining).
   */
  public playShowdownAlert(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const freqs = [330, 440, 659.25];

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const start = t + idx * 0.06;
      osc.frequency.setValueAtTime(f, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.06, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.36);
    });
  }

  /**
   * Clean, celebratory major fanfare arpeggio when 1 flag wins.
   */
  public playVictoryFanfare(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    // C5 - E5 - G5 - C6
    const notes = [523.25, 659.25, 783.99, 1046.5];

    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = t + i * 0.095;
      const duration = i === notes.length - 1 ? 0.65 : 0.28;

      osc.type = i === notes.length - 1 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    });
  }
}

export const soundEngine = new SoundEngine();
