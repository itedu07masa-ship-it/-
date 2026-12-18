import { PENTATONIC_HZ } from './constants';

export type BlockBreakSoundKind = 'normal' | 'sp' | 'turncoat';

const HIT_COOLDOWN_MS = 48;
const BREAK_COOLDOWN_MS = 28;
const EXPLOSION_COOLDOWN_MS = 60;
const TONE_COOLDOWN_MS = 24;
const NOISE_CRACK_COOLDOWN_MS = 24;
const STREAK_DECAY_MS = 1350;
const MAX_ACTIVE_VOICES = 14;

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  private lastHitMs = 0;
  private lastCrackMs = 0;
  private lastBreakMs = 0;
  private lastExplosionMs = 0;
  private lastToneMs = 0;
  private breakStreak = 0;
  private activeVoices = 0;
  private autoUnlockInstalled = false;

  constructor() {
    this.installAutoUnlock();
  }

  public installAutoUnlock(): void {
    if (this.autoUnlockInstalled || typeof window === 'undefined') return;
    this.autoUnlockInstalled = true;

    const resumeOnGesture = () => {
      this.ensureContext(true);
      if (this.ctx && this.ctx.state === 'running') {
        window.removeEventListener('pointerdown', resumeOnGesture);
        window.removeEventListener('touchstart', resumeOnGesture);
        window.removeEventListener('keydown', resumeOnGesture);
      }
    };

    window.addEventListener('pointerdown', resumeOnGesture, { passive: true });
    window.addEventListener('touchstart', resumeOnGesture, { passive: true });
    window.addEventListener('keydown', resumeOnGesture, { passive: true });

    // Suspend AudioContext when tab is backgrounded to avoid mobile audio thread crashes
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) {
          if (this.ctx.state === 'running') {
            this.ctx.suspend().catch(() => {});
          }
        } else if (!this.muted && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
      });
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(val: boolean): void {
    this.muted = val;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(val ? 0 : 0.85, this.ctx.currentTime);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.unlock();
      // Gentle confirmation pip on unmute
      this.playTone(660, 'triangle', 0.055, 0.05, 880);
    }
    return this.muted;
  }

  public resetBreakStreak(): void {
    this.breakStreak = 0;
  }

  private ensureContext(allowWhenMuted = false): AudioContext | null {
    if (this.muted && !allowWhenMuted) return null;
    if (typeof document !== 'undefined' && document.hidden) return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();

        // Master output chain with gentle soft compressor to prevent ear fatigue/clipping
        const compressor = this.ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-16, this.ctx.currentTime);
        compressor.knee.setValueAtTime(18, this.ctx.currentTime);
        compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
        compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
        compressor.release.setValueAtTime(0.12, this.ctx.currentTime);

        const master = this.ctx.createGain();
        master.gain.setValueAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime);
        master.connect(compressor);
        compressor.connect(this.ctx.destination);
        this.masterGain = master;

        // Pre-generate reusable white noise buffer (0.35s) once
        const len = Math.floor(this.ctx.sampleRate * 0.35);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        this.noiseBuffer = buf;
      }

      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public unlock(): AudioContext | null {
    if (this.muted) return null;
    return this.ensureContext(false);
  }

  private getOutputNode(ac: AudioContext): AudioNode {
    return this.masterGain ?? ac.destination;
  }

  private canSpawnVoice(priority = false): boolean {
    const cap = priority ? MAX_ACTIVE_VOICES + 4 : MAX_ACTIVE_VOICES;
    return this.activeVoices < cap;
  }

  private bindVoiceCleanup(source: AudioScheduledSourceNode, nodes: AudioNode[]): void {
    this.activeVoices++;
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      for (let i = 0; i < nodes.length; i++) {
        try {
          nodes[i].disconnect();
        } catch {
          // ignore
        }
      }
    };
    source.onended = cleanup;
  }

  private triggerNoiseBurst(
    ac: AudioContext,
    startTime: number,
    duration: number,
    vol: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd?: number,
    q = 1.4,
    priority = false
  ): void {
    if (!this.noiseBuffer || !this.canSpawnVoice(priority)) return;
    const src = ac.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ac.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, startTime);
    filter.frequency.setValueAtTime(Math.max(60, freqStart), startTime);
    if (freqEnd !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(60, freqEnd), startTime + duration);
    }

    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(vol, startTime + Math.min(0.004, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.getOutputNode(ac));

    this.bindVoiceCleanup(src, [src, filter, gain]);
    src.start(startTime);
    src.stop(startTime + duration + 0.015);
  }

  private triggerOsc(
    ac: AudioContext,
    startTime: number,
    freqStart: number,
    type: OscillatorType,
    duration: number,
    vol: number,
    freqEnd?: number,
    priority = false
  ): void {
    if (!this.canSpawnVoice(priority)) return;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freqStart), startTime);
    if (freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), startTime + duration);
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(vol, startTime + Math.min(0.005, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    osc.connect(gain);
    gain.connect(this.getOutputNode(ac));

    this.bindVoiceCleanup(osc, [osc, gain]);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.015);
  }

  public playTone(
    freq: number,
    type: OscillatorType = 'sine',
    duration = 0.08,
    vol = 0.08,
    slideTo?: number
  ): void {
    try {
      const nowMs = performance.now();
      if (nowMs - this.lastToneMs < TONE_COOLDOWN_MS) return;
      this.lastToneMs = nowMs;
      const ac = this.unlock();
      if (!ac) return;
      this.triggerOsc(ac, ac.currentTime, freq, type, duration, vol, slideTo);
    } catch {
      // Ignore audio errors on restricted devices
    }
  }

  /**
   * 1. ブロックヒット音：短く軽い木箱の打撃音（音量控えめ・48msクールタイム）
   */
  public playHit(comboIdx: number): void {
    try {
      const nowMs = performance.now();
      if (nowMs - this.lastHitMs < HIT_COOLDOWN_MS) return;
      this.lastHitMs = nowMs;

      const ac = this.unlock();
      if (!ac) return;
      const t = ac.currentTime;

      const idx = Math.min(PENTATONIC_HZ.length - 1, Math.max(0, comboIdx));
      const basePitch = 340 + (PENTATONIC_HZ[idx] - PENTATONIC_HZ[0]) * 0.42;

      // Light wooden knock resonance ("コツ / コン")
      this.triggerOsc(ac, t, basePitch * 1.15, 'triangle', 0.042, 0.052, Math.max(150, basePitch * 0.56));
      // Subtle crisp wood-surface tap transient
      this.triggerNoiseBurst(ac, t, 0.018, 0.036, 'bandpass', 1250 + idx * 45, 780, 1.8);
    } catch {
      // ignore
    }
  }

  /**
   * 2〜4. 木箱ブロック破壊音（ノーマル / SP / 寝返り）
   * 連続破壊で音程を少しずつ上昇させて爽快感を演出
   */
  public playBlockBreak(kind: BlockBreakSoundKind = 'normal'): void {
    try {
      const nowMs = performance.now();
      if (nowMs - this.lastBreakMs < BREAK_COOLDOWN_MS) return;

      const ac = this.unlock();
      if (!ac) return;

      if (nowMs - this.lastBreakMs > STREAK_DECAY_MS) {
        this.breakStreak = 0;
      }
      const streak = this.breakStreak;
      this.breakStreak = Math.min(14, this.breakStreak + 1);
      this.lastBreakMs = nowMs;

      // Smoothly ascending pitch multiplier across consecutive breaks
      const pitchMult = Math.pow(2, Math.min(streak, 12) / 14);
      const t = ac.currentTime;
      const allowCrack = nowMs - this.lastCrackMs >= NOISE_CRACK_COOLDOWN_MS;
      if (allowCrack) this.lastCrackMs = nowMs;

      if (kind === 'turncoat') {
        // 4. 寝返りブロック破壊音：独特な「ジュワッ／ポンッ」変化音
        if (allowCrack) {
          this.triggerNoiseBurst(
            ac,
            t,
            0.135,
            0.088,
            'bandpass',
            2600 * Math.min(1.35, pitchMult),
            560,
            3.2
          );
        }
        if (this.canSpawnVoice(false)) {
          const osc = ac.createOscillator();
          const gain = ac.createGain();
          osc.type = 'triangle';
          const f0 = 190 * pitchMult;
          osc.frequency.setValueAtTime(f0, t);
          osc.frequency.exponentialRampToValueAtTime(f0 * 2.45, t + 0.042);
          osc.frequency.exponentialRampToValueAtTime(f0 * 1.18, t + 0.125);
          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.linearRampToValueAtTime(0.088, t + 0.005);
          gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.135);
          osc.connect(gain);
          gain.connect(this.getOutputNode(ac));
          this.bindVoiceCleanup(osc, [osc, gain]);
          osc.start(t);
          osc.stop(t + 0.15);
        }

        // Distinctive purple sabotage overtone chime
        this.triggerOsc(ac, t + 0.018, 622.25 * pitchMult, 'sine', 0.11, 0.042, 466.16 * pitchMult);
        return;
      }

      // 2. ノーマル木箱破壊音：「バキッ」短い木片ノイズ＋「ポンッ」ポップ音
      if (allowCrack) {
        this.triggerNoiseBurst(
          ac,
          t,
          0.062,
          0.105,
          'bandpass',
          1450 * Math.min(1.4, pitchMult),
          620,
          1.35
        );
        this.triggerOsc(ac, t, 185 * pitchMult, 'triangle', 0.048, 0.062, 82);
      }

      // Pop tone ("ポンッ") rising in pitch with streak
      this.triggerOsc(ac, t + 0.006, 250 * pitchMult, 'sine', 0.095, 0.09, 440 * pitchMult);
      this.triggerOsc(ac, t + 0.006, 375 * pitchMult, 'triangle', 0.065, 0.045, 560 * pitchMult);

      if (kind === 'sp') {
        // 3. SPブロック破壊音：破壊音にきらびやかな高音（チャリン／シャキーン）を重ねる
        const chimeMult = Math.min(1.5, pitchMult);
        this.triggerOsc(ac, t + 0.01, 1318.51 * chimeMult, 'sine', 0.19, 0.062, 1380 * chimeMult);
        this.triggerOsc(ac, t + 0.032, 1975.53 * chimeMult, 'triangle', 0.21, 0.052, 2093 * chimeMult);
        this.triggerOsc(ac, t + 0.052, 2637.02 * Math.min(1.3, chimeMult), 'sine', 0.16, 0.034);
      }
    } catch {
      // ignore
    }
  }

  public playBreak(): void {
    this.playBlockBreak('normal');
  }

  public playExplosion(): void {
    try {
      const nowMs = performance.now();
      if (nowMs - this.lastExplosionMs < EXPLOSION_COOLDOWN_MS) return;
      this.lastExplosionMs = nowMs;
      const ac = this.unlock();
      if (!ac) return;
      const t = ac.currentTime;
      this.triggerOsc(ac, t, 148, 'sawtooth', 0.18, 0.09, 42);
      this.triggerNoiseBurst(ac, t, 0.14, 0.085, 'lowpass', 900, 180, 0.9);
    } catch {
      // ignore
    }
  }

  public playMegaton(): void {
    try {
      const ac = this.unlock();
      if (!ac) return;
      const t = ac.currentTime;
      this.triggerOsc(ac, t, 115, 'sawtooth', 0.28, 0.115, 30, true);
      this.triggerOsc(ac, t, 340, 'square', 0.14, 0.068, 70, true);
      this.triggerNoiseBurst(ac, t, 0.22, 0.11, 'lowpass', 1100, 140, 1.0, true);
    } catch {
      // ignore
    }
  }

  public playGigaBuster(): void {
    try {
      const ac = this.unlock();
      if (!ac) return;
      const t = ac.currentTime;
      this.triggerOsc(ac, t, 125, 'sawtooth', 0.25, 0.11, 36, true);
      this.triggerOsc(ac, t, 540, 'triangle', 0.15, 0.08, 130, true);
      this.triggerNoiseBurst(ac, t, 0.16, 0.095, 'bandpass', 1200, 260, 1.1, true);
    } catch {
      // ignore
    }
  }

  public playItem(): void {
    this.playTone(587.33, 'sine', 0.14, 0.075, 880);
  }

  public playLaser(): void {
    this.playTone(920, 'sawtooth', 0.16, 0.055, 240);
  }

  public playTick(urgent: boolean): void {
    this.playTone(urgent ? 880 : 660, 'sine', 0.055, 0.058);
  }

  /**
   * 5. ALL CLEAR（一掃）音：気持ちよく盛り上がる上昇アルペジオ＋明るい和音
   */
  public playClear(): void {
    try {
      const ac = this.unlock();
      if (!ac) return;
      const t = ac.currentTime;

      // Ascending sparkle arpeggio: C5 -> E5 -> G5 -> B5 -> C6
      const arpNotes = [523.25, 659.25, 783.99, 987.77, 1046.5];
      const step = 0.052;
      for (let i = 0; i < arpNotes.length; i++) {
        const st = t + i * step;
        const f = arpNotes[i];
        const isLast = i === arpNotes.length - 1;
        this.triggerOsc(ac, st, f, 'triangle', isLast ? 0.34 : 0.16, isLast ? 0.09 : 0.072, undefined, true);
        if (isLast) {
          this.triggerOsc(ac, st, f * 2, 'sine', 0.26, 0.036, undefined, true);
        }
      }

      // Uplifting final major chord swell (C5 + G5 + C6)
      const chordStart = t + arpNotes.length * step - 0.02;
      const chordNotes = [523.25, 783.99, 1046.5];
      for (let i = 0; i < chordNotes.length; i++) {
        this.triggerOsc(ac, chordStart, chordNotes[i], 'sine', 0.42, 0.048, undefined, true);
      }
    } catch {
      // ignore
    }
  }

  /**
   * 6. ゾーンモード突入・レベルアップ音：テンポの良い上昇電子チャイム
   */
  public playZone(zoneLevel: number): void {
    try {
      const ac = this.unlock();
      if (!ac) return;
      const t = ac.currentTime + 0.14;
      const pitchShift = 1 + Math.min(4, Math.max(0, zoneLevel - 1)) * 0.075;
      const notes = [587.33, 880.0, 1174.66, 1567.98]; // D5 -> A5 -> D6 -> G6
      const step = 0.042;
      for (let i = 0; i < notes.length; i++) {
        const st = t + i * step;
        const f = notes[i] * pitchShift;
        const isLast = i === notes.length - 1;
        this.triggerOsc(
          ac,
          st,
          f,
          i % 2 === 0 ? 'triangle' : 'sine',
          isLast ? 0.24 : 0.1,
          isLast ? 0.075 : 0.055,
          isLast ? f * 1.04 : undefined,
          true
        );
      }
    } catch {
      // ignore
    }
  }
}

export const sound = new SoundEngine();
