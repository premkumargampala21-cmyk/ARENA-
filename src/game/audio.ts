import type { AppSettings } from './types.ts';

/**
 * Peaceful Ambient Sky & Gentle SFX Engine
 * - Soft pentatonic ambient music routed through a warm low-pass filter & master gain node
 * - Smooth automatic music ducking while Telugu dialogue plays (ramps to 22% and glides back)
 * - Gentle, non-harsh sound effects tuned for a relaxing, calm Flappy Bird experience
 * - Clean pause/resume lifecycle synced with game pause state
 */
class ArcadeAudioEngine {
  private ctx: AudioContext | null = null;
  private musicMasterGain: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private settings: AppSettings = {
    sfxEnabled: true,
    sfxVolume: 0.7,
    musicEnabled: true,
    musicVolume: 0.32,
    teluguRoastEnabled: true,
    reducedMotion: false,
  };
  private musicTimer: number | null = null;
  private musicStep = 0;
  private isMusicPlaying = false;
  private isMusicPaused = false;
  private isVoiceDucking = false;

  public updateSettings(next: AppSettings): void {
    this.settings = next;
    if (!next.musicEnabled && this.isMusicPlaying) {
      this.stopMusic();
      return;
    }
    this.syncMusicGain(0.14);
  }

  private computeTargetMusicGain(): number {
    if (!this.settings.musicEnabled || this.settings.musicVolume <= 0) return 0;
    const duckMultiplier = this.isVoiceDucking ? 0.22 : 1.0;
    return Math.max(0.0001, this.settings.musicVolume * duckMultiplier);
  }

  private syncMusicGain(rampSeconds = 0.16): void {
    if (!this.ctx || !this.musicMasterGain) return;
    const now = this.ctx.currentTime;
    const target = this.computeTargetMusicGain();
    try {
      this.musicMasterGain.gain.cancelScheduledValues(now);
      this.musicMasterGain.gain.setValueAtTime(
        Math.max(0.0001, this.musicMasterGain.gain.value),
        now,
      );
      this.musicMasterGain.gain.linearRampToValueAtTime(
        target,
        now + Math.max(0.04, rampSeconds),
      );
    } catch {
      this.musicMasterGain.gain.value = target;
    }
  }

  /**
   * Ducks background music gently while a voice line plays, then glides volume back up smoothly.
   */
  public setVoiceDucking(active: boolean): void {
    if (this.isVoiceDucking === active) return;
    this.isVoiceDucking = active;
    this.syncMusicGain(active ? 0.12 : 0.42);
  }

  public isDucking(): boolean {
    return this.isVoiceDucking;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
        this.musicFilter = this.ctx.createBiquadFilter();
        this.musicFilter.type = 'lowpass';
        this.musicFilter.frequency.value = 1450;
        this.musicFilter.Q.value = 0.6;

        this.musicMasterGain = this.ctx.createGain();
        this.musicMasterGain.gain.value = this.computeTargetMusicGain();

        this.musicFilter.connect(this.musicMasterGain);
        this.musicMasterGain.connect(this.ctx.destination);
      } catch {
        return null;
      }
    }

    if (this.ctx.state === 'suspended' && !this.isMusicPaused) {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public playFlap(): void {
    if (!this.settings.sfxEnabled || this.settings.sfxVolume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const jitter = 0.96 + Math.random() * 0.08;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    // Soft airy wing lift (gentle sine glide)
    osc.type = 'sine';
    osc.frequency.setValueAtTime(260 * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(420 * jitter, now + 0.075);

    const peak = 0.085 * this.settings.sfxVolume;
    gain.gain.setValueAtTime(0.0008, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.095);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playLaser(): void {
    if (!this.settings.sfxEnabled || this.settings.sfxVolume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.085);

    const peak = 0.09 * this.settings.sfxVolume;
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.095);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playExplosion(): void {
    if (!this.settings.sfxEnabled || this.settings.sfxVolume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(64, now + 0.16);

    const peak = 0.12 * this.settings.sfxVolume;
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.18);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playPowerUp(): void {
    if (!this.settings.sfxEnabled || this.settings.sfxVolume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.06;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      const peak = 0.11 * this.settings.sfxVolume;
      gain.gain.setValueAtTime(0.0008, start);
      gain.gain.linearRampToValueAtTime(peak, start + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  }

  public playScore(): void {
    if (!this.settings.sfxEnabled || this.settings.sfxVolume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Soft peaceful wind-chime bell pair
    const notes = [587.33, 880.0];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.06;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      const peak = 0.1 * this.settings.sfxVolume;
      gain.gain.setValueAtTime(0.0008, start);
      gain.gain.linearRampToValueAtTime(peak, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.24);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.26);
    });
  }

  public playQuizWrong(): void {
    if (!this.settings.sfxEnabled || this.settings.sfxVolume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    [310, 245].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.11;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      const peak = 0.1 * this.settings.sfxVolume;
      gain.gain.setValueAtTime(peak, start);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.18);
    });
  }

  public playCollision(): void {
    if (!this.settings.sfxEnabled || this.settings.sfxVolume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Mellow low thud instead of harsh buzz
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.22);

    const peak = 0.16 * this.settings.sfxVolume;
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.24);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playLevelUnlock(): void {
    if (!this.settings.sfxEnabled || this.settings.sfxVolume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Serene ascending harp chord
    const fanfare = [392.0, 493.88, 587.33, 783.99];
    fanfare.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.095;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      const peak = 0.13 * this.settings.sfxVolume;
      gain.gain.setValueAtTime(0.0008, start);
      gain.gain.linearRampToValueAtTime(peak, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.45);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.48);
    });
  }

  public playClick(): void {
    if (!this.settings.sfxEnabled || this.settings.sfxVolume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(600, now + 0.03);

    const peak = 0.055 * this.settings.sfxVolume;
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.04);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  /**
   * Starts a serene, peaceful pentatonic sky soundtrack routed through musicFilter -> musicMasterGain.
   */
  public startMusic(): void {
    if (!this.settings.musicEnabled || this.settings.musicVolume <= 0) return;
    this.isMusicPaused = false;
    if (this.isMusicPlaying) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.musicFilter) return;

    this.isMusicPlaying = true;
    this.syncMusicGain(0.3);

    // Calm G-major pentatonic ambient sky notes (gentle slow cadence)
    const chimeNotes = [
      392.0, 440.0, 493.88, 587.33, 493.88, 440.0, 392.0, 329.63,
      293.66, 329.63, 392.0, 493.88, 440.0, 392.0, 329.63, 293.66,
    ];
    const padRoots = [196.0, 164.81, 146.83, 130.81];

    const scheduleStep = () => {
      if (!this.isMusicPlaying || !this.settings.musicEnabled) {
        this.stopMusic();
        return;
      }
      if (this.isMusicPaused) return;

      const activeCtx = this.ensureContext();
      if (!activeCtx || activeCtx.state !== 'running' || !this.musicFilter) {
        return;
      }

      const now = activeCtx.currentTime;

      // Gentle soft wind-chime note
      const leadFreq = chimeNotes[this.musicStep % chimeNotes.length];
      const leadOsc = activeCtx.createOscillator();
      const leadGain = activeCtx.createGain();
      leadOsc.type = 'sine';
      leadOsc.frequency.setValueAtTime(leadFreq, now);
      leadGain.gain.setValueAtTime(0.0001, now);
      leadGain.gain.linearRampToValueAtTime(0.052, now + 0.08);
      leadGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
      leadOsc.connect(leadGain);
      leadGain.connect(this.musicFilter);
      leadOsc.start(now);
      leadOsc.stop(now + 0.65);

      // Warm sustained ambient sky pad chord every 4 steps
      if (this.musicStep % 4 === 0) {
        const rootFreq = padRoots[Math.floor(this.musicStep / 4) % padRoots.length];
        [rootFreq, rootFreq * 1.5].forEach((freq, idx) => {
          const padOsc = activeCtx.createOscillator();
          const padGain = activeCtx.createGain();
          padOsc.type = 'sine';
          padOsc.frequency.setValueAtTime(freq, now);
          padGain.gain.setValueAtTime(0.0001, now);
          padGain.gain.linearRampToValueAtTime(idx === 0 ? 0.05 : 0.03, now + 0.45);
          padGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.5);
          padOsc.connect(padGain);
          padGain.connect(this.musicFilter!);
          padOsc.start(now);
          padOsc.stop(now + 2.55);
        });
      }

      this.musicStep = (this.musicStep + 1) % chimeNotes.length;
    };

    scheduleStep();
    this.musicTimer = window.setInterval(scheduleStep, 640);
  }

  public pauseMusic(): void {
    this.isMusicPaused = true;
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  public resumeMusic(): void {
    this.isMusicPaused = false;
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.settings.musicEnabled && !this.isMusicPlaying) {
      this.startMusic();
    }
  }

  public stopMusic(): void {
    this.isMusicPlaying = false;
    this.isMusicPaused = false;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const audioEngine = new ArcadeAudioEngine();
