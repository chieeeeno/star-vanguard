import type { GameEvent, StagePhase } from '../core/types';

/**
 * Zero-asset procedural Web Audio API Synthesizer for SFX + Dynamic Synthwave BGM
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private bgmInterval: number | null = null;
  private bgmStep = 0;
  private currentPhase: StagePhase = 1;
  private warningTimer = 0;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.34;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.34, this.ctx.currentTime, 0.03);
    }
    return this.muted;
  }

  public startBgm(phase: StagePhase = 1): void {
    this.currentPhase = phase;
    this.stopBgm();
    this.bgmStep = 0;

    // 144 BPM eighth-note synth bass & arpeggio pulse
    const stepMs = 208;
    this.bgmInterval = window.setInterval(() => {
      if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') {
        return;
      }
      this.playBgmStep();
    }, stepMs);
  }

  public stopBgm(): void {
    if (this.bgmInterval !== null) {
      clearInterval(this.bgmInterval);
      this.bgmInterval = null;
    }
  }

  private playBgmStep(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const step = this.bgmStep % 16;
    this.bgmStep += 1;

    // Energetic Ace Combat / Star Fox inspired minor bassline
    const bassNotesP1 = [110, 110, 130.8, 110, 146.8, 146.8, 130.8, 98];
    const bassNotesP3 = [123.5, 123.5, 146.8, 164.8, 146.8, 123.5, 110, 146.8];
    const table = this.currentPhase === 3 ? bassNotesP3 : bassNotesP1;
    const freq = table[Math.floor(step / 2) % table.length]!;

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(this.currentPhase === 3 ? 980 : 620, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.16);

    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.19);

    // Subtle high synth lead shimmer on accent beats
    if (step % 4 === 0 || (this.currentPhase === 3 && step % 2 === 1)) {
      const lead = this.ctx.createOscillator();
      const lg = this.ctx.createGain();
      lead.type = 'triangle';
      const mult = step % 8 === 0 ? 4 : 3;
      lead.frequency.setValueAtTime(freq * mult, now);
      lg.gain.setValueAtTime(0.045, now);
      lg.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      lead.connect(lg);
      lg.connect(this.masterGain);
      lead.start(now);
      lead.stop(now + 0.15);
    }
  }

  public updateWarningBeep(active: boolean, dt: number): void {
    if (!active) {
      this.warningTimer = 0;
      return;
    }
    this.warningTimer -= dt;
    if (this.warningTimer <= 0) {
      this.playTone(1320, 980, 0.09, 'square', 0.12);
      this.warningTimer = 0.24;
    }
  }

  public handleEvents(events: GameEvent[]): void {
    if (this.muted || !this.ctx || !this.masterGain) return;

    for (const ev of events) {
      switch (ev.type) {
        case 'laser_fired':
          this.playTone(940 + ev.tier * 120, 220, 0.085, 'sawtooth', 0.11);
          break;
        case 'missile_locked':
          // Iconic rising Ace Combat lock beep
          this.playTone(880 + ev.count * 130, 1020 + ev.count * 130, 0.075, 'square', 0.12);
          break;
        case 'missile_launched':
          this.playNoise(0.26, 950, 0.22);
          this.playTone(460, 140, 0.22, 'sawtooth', 0.14);
          break;
        case 'barrel_roll':
          this.playTone(260, 620, 0.22, 'triangle', 0.16);
          break;
        case 'shot_reflected':
          this.playTone(1450, 2200, 0.11, 'sine', 0.18);
          break;
        case 'enemy_hit':
          this.playTone(ev.shielded ? 620 : 310, ev.shielded ? 480 : 140, 0.06, 'triangle', 0.11);
          break;
        case 'enemy_destroyed': {
          const big = ev.kind === 'boss_core' || ev.kind === 'boss_generator' || ev.kind === 'ace';
          this.playNoise(big ? 0.55 : 0.28, big ? 420 : 650, big ? 0.34 : 0.2);
          this.playTone(big ? 140 : 200, 38, big ? 0.45 : 0.22, 'sawtooth', big ? 0.26 : 0.16);
          break;
        }
        case 'player_hit':
          this.playNoise(0.24, 380, 0.28);
          this.playTone(180, 55, 0.24, 'square', 0.22);
          break;
        case 'ring_collected':
          this.playTone(523.25, 1046.5, 0.2, 'sine', 0.18);
          break;
        case 'phase_changed':
          this.currentPhase = ev.phase;
          this.playTone(330, 660, 0.35, 'triangle', 0.16);
          break;
        case 'boss_shield_down':
          this.playNoise(0.45, 500, 0.28);
          this.playTone(760, 180, 0.42, 'sawtooth', 0.2);
          break;
        case 'victory':
          this.stopBgm();
          this.playVictoryFanfare();
          break;
        case 'game_over':
          this.stopBgm();
          this.playTone(220, 70, 0.65, 'sawtooth', 0.24);
          break;
        default:
          break;
      }
    }
  }

  private playTone(
    startFreq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  private playNoise(duration: number, cutoffHz: number, volume: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const sampleCount = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, now);
    filter.frequency.exponentialRampToValueAtTime(90, now + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
  }

  private playVictoryFanfare(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      window.setTimeout(() => {
        this.playTone(n, n * 1.01, 0.28, 'triangle', 0.2);
      }, idx * 140);
    });
  }
}
