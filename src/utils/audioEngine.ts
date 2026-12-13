import { Language } from '../types/game';

class AudioEngine {
  private ctx: AudioContext | null = null;
  private speechFallbackTimer: number | null = null;
  private roosterAudio: HTMLAudioElement | null = null;
  private gnosiaBellAudio: HTMLAudioElement | null = null;
  private gnosiaAuswertungAudio: HTMLAudioElement | null = null;
  private gnosiaPhaseAudio: HTMLAudioElement | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private ensureAudioTrack(
    current: HTMLAudioElement | null,
    src: string,
    volume = 0.85
  ): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (current) return current;
    const audio = new Audio(src);
    audio.preload = 'auto';
    audio.volume = volume;
    return audio;
  }

  private ensureRoosterAudio(): HTMLAudioElement | null {
    this.roosterAudio = this.ensureAudioTrack(this.roosterAudio, '/sounds/rooster-morning-call.mp3', 0.85);
    return this.roosterAudio;
  }

  private ensureGnosiaBellAudio(): HTMLAudioElement | null {
    this.gnosiaBellAudio = this.ensureAudioTrack(this.gnosiaBellAudio, '/sounds/gnosia-bell.mp3', 0.88);
    return this.gnosiaBellAudio;
  }

  private ensureGnosiaAuswertungAudio(): HTMLAudioElement | null {
    this.gnosiaAuswertungAudio = this.ensureAudioTrack(
      this.gnosiaAuswertungAudio,
      '/sounds/gnosia-auswertung.mp3',
      0.88
    );
    return this.gnosiaAuswertungAudio;
  }

  private ensureGnosiaPhaseAudio(): HTMLAudioElement | null {
    this.gnosiaPhaseAudio = this.ensureAudioTrack(
      this.gnosiaPhaseAudio,
      '/sounds/gnosia-phase.mp3',
      0.85
    );
    return this.gnosiaPhaseAudio;
  }

  private resetAudioElement(audio: HTMLAudioElement | null): void {
    if (!audio) return;
    try {
      audio.pause();
      audio.currentTime = 0;
    } catch {
      // Ignore media reset errors
    }
  }

  public unlock(): void {
    this.ensureContext();
    [
      this.ensureRoosterAudio(),
      this.ensureGnosiaBellAudio(),
      this.ensureGnosiaAuswertungAudio(),
      this.ensureGnosiaPhaseAudio(),
    ].forEach((audio) => {
      if (audio && audio.readyState === 0) {
        audio.load();
      }
    });
  }

  public stopRooster(): void {
    this.resetAudioElement(this.roosterAudio);
  }

  public stopGnosiaSfx(): void {
    this.resetAudioElement(this.gnosiaBellAudio);
    this.resetAudioElement(this.gnosiaAuswertungAudio);
    this.resetAudioElement(this.gnosiaPhaseAudio);
  }

  public stopAllSfx(): void {
    this.stopRooster();
    this.stopGnosiaSfx();
  }

  private playAudioElement(
    audio: HTMLAudioElement | null,
    fallbackVariant: 'night' | 'dawn' | 'vote',
    soundEnabled: boolean
  ): void {
    if (!soundEnabled) return;
    if (!audio) {
      this.playBellChime(fallbackVariant, soundEnabled);
      return;
    }
    try {
      audio.currentTime = 0;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          this.playBellChime(fallbackVariant, soundEnabled);
        });
      }
    } catch {
      this.playBellChime(fallbackVariant, soundEnabled);
    }
  }

  public playRoosterCrow(soundEnabled = true): void {
    this.playAudioElement(this.ensureRoosterAudio(), 'dawn', soundEnabled);
  }

  public playGnosiaBell(soundEnabled = true): void {
    this.stopGnosiaSfx();
    this.playAudioElement(this.ensureGnosiaBellAudio(), 'dawn', soundEnabled);
  }

  public playGnosiaAuswertung(soundEnabled = true): void {
    this.stopGnosiaSfx();
    this.playAudioElement(this.ensureGnosiaAuswertungAudio(), 'dawn', soundEnabled);
  }

  public playGnosiaPhase(soundEnabled = true): void {
    this.resetAudioElement(this.gnosiaPhaseAudio);
    if (!soundEnabled) return;
    const audio = this.ensureGnosiaPhaseAudio();
    if (!audio) {
      this.playSubPhaseCue(soundEnabled);
      return;
    }
    try {
      audio.currentTime = 0;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          this.playSubPhaseCue(soundEnabled);
        });
      }
    } catch {
      this.playSubPhaseCue(soundEnabled);
    }
  }

  /**
   * Synthesizes a resonant bronze temple / clocktower bell chime (Glockenschlag)
   * using layered inharmonic partials and natural decay envelopes.
   */
  public playBellChime(variant: 'night' | 'dawn' | 'vote' = 'night', soundEnabled = true): void {
    if (!soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.001, now);
    masterGain.gain.linearRampToValueAtTime(0.42, now + 0.012);
    masterGain.gain.exponentialRampToValueAtTime(0.0008, now + (variant === 'dawn' ? 4.4 : 3.6));
    masterGain.connect(ctx.destination);

    // Base frequency differs subtly for atmospheric distinction:
    // night = deep somber bronze bell, dawn = brighter double chime, vote = crisp brass strike
    const strike = (startTime: number, baseFreq: number, level: number) => {
      const partials = [
        { ratio: 0.5, gain: 0.35, decay: 3.4 },   // Hum tone
        { ratio: 1.0, gain: 0.9, decay: 2.9 },    // Prime
        { ratio: 1.183, gain: 0.55, decay: 2.2 }, // Minor third tierce (classic bell character)
        { ratio: 1.506, gain: 0.32, decay: 1.7 }, // Quint
        { ratio: 2.0, gain: 0.45, decay: 1.4 },   // Nominal octave
        { ratio: 2.76, gain: 0.18, decay: 0.8 },  // Shimmer overtone
      ];

      partials.forEach(({ ratio, gain, decay }) => {
        const osc = ctx.createOscillator();
        const partialGain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(baseFreq * ratio, startTime);

        partialGain.gain.setValueAtTime(0.0001, startTime);
        partialGain.gain.linearRampToValueAtTime(gain * level, startTime + 0.008);
        partialGain.gain.exponentialRampToValueAtTime(0.0001, startTime + decay);

        osc.connect(partialGain);
        partialGain.connect(masterGain);
        osc.start(startTime);
        osc.stop(startTime + decay + 0.05);
      });

      // Soft metallic strike transient
      const noiseOsc = ctx.createOscillator();
      const strikeGain = ctx.createGain();
      noiseOsc.type = 'triangle';
      noiseOsc.frequency.setValueAtTime(baseFreq * 4.2, startTime);
      noiseOsc.frequency.exponentialRampToValueAtTime(baseFreq * 1.4, startTime + 0.06);
      strikeGain.gain.setValueAtTime(0.22 * level, startTime);
      strikeGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.08);
      noiseOsc.connect(strikeGain);
      strikeGain.connect(masterGain);
      noiseOsc.start(startTime);
      noiseOsc.stop(startTime + 0.09);
    };

    if (variant === 'night') {
      strike(now, 220, 1.0); // Deep A3 temple bell
    } else if (variant === 'dawn') {
      strike(now, 293.66, 0.95);       // D4
      strike(now + 0.62, 349.23, 0.85); // F4 warm awakening double chime
    } else {
      strike(now, 329.63, 0.9); // E4 vote bell
    }
  }

  /**
   * Subtle wooden resonance cue between night sub-phases.
   */
  public playSubPhaseCue(soundEnabled = true): void {
    if (!soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(392, now + 0.45);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.6);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.65);
  }

  /**
   * Soft clock tick for final 3 seconds or countdown.
   */
  public playTick(urgent = false, soundEnabled = true): void {
    if (!soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(urgent ? 720 : 520, now);
    osc.frequency.exponentialRampToValueAtTime(urgent ? 480 : 320, now + 0.05);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(urgent ? 0.14 : 0.08, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.075);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  /**
   * Sci-fi deep-space emergency klaxon / AI LeVi transmission chime.
   */
  public playLeviAlert(soundEnabled = true): void {
    if (!soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.24, now);
    master.connect(ctx.destination);

    // Deep spaceship hull hum pulse
    const hum = ctx.createOscillator();
    const humGain = ctx.createGain();
    hum.type = 'sawtooth';
    hum.frequency.setValueAtTime(65, now);
    hum.frequency.linearRampToValueAtTime(58, now + 1.4);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(220, now);
    humGain.gain.setValueAtTime(0.001, now);
    humGain.gain.linearRampToValueAtTime(0.32, now + 0.15);
    humGain.gain.exponentialRampToValueAtTime(0.001, now + 1.55);
    hum.connect(filter);
    filter.connect(humGain);
    humGain.connect(master);
    hum.start(now);
    hum.stop(now + 1.6);

    // Dual-tone AI emergency ping (LeVi bridge alert)
    [0, 0.36].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(880, now + offset);
      osc.frequency.setValueAtTime(660, now + offset + 0.13);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(0.38, now + offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.28);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now + offset);
      osc.stop(now + offset + 0.3);
    });
  }

  /**
   * Crisp AI terminal telemetry beep between LeVi intro transmissions.
   */
  public playLeviBeep(soundEnabled = true): void {
    if (!soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, now); // D5
    osc.frequency.setValueAtTime(880, now + 0.07); // A5
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  private speechStartTimer: number | null = null;

  public stopSpeech(): void {
    if (this.speechStartTimer !== null) {
      window.clearTimeout(this.speechStartTimer);
      this.speechStartTimer = null;
    }
    if (this.speechFallbackTimer !== null) {
      window.clearTimeout(this.speechFallbackTimer);
      this.speechFallbackTimer = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser speech synthesis cancellation quirks
      }
    }
  }

  public speak(
    text: string,
    lang: Language,
    soundEnabled: boolean,
    onComplete?: () => void,
    options?: { rate?: number; pitch?: number }
  ): void {
    this.stopSpeech();

    if (!text.trim() || !soundEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      if (onComplete) {
        this.speechFallbackTimer = window.setTimeout(() => {
          this.speechFallbackTimer = null;
          onComplete();
        }, 350);
      }
      return;
    }

    this.speechStartTimer = window.setTimeout(() => {
      this.speechStartTimer = null;
      try {
        const utterance = new SpeechSynthesisUtterance(text);
        const targetLang = lang === 'de' ? 'de-DE' : 'en-US';
        utterance.lang = targetLang;
        utterance.rate = options?.rate ?? (lang === 'de' ? 0.96 : 0.95);
        utterance.pitch = options?.pitch ?? 0.94;

        const voices = window.speechSynthesis.getVoices();
        const matchingVoice =
          voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ||
          voices.find((v) => v.lang.toLowerCase().startsWith(lang));
        if (matchingVoice) {
          utterance.voice = matchingVoice;
        }

        let finished = false;
        const done = () => {
          if (finished) return;
          finished = true;
          if (this.speechFallbackTimer !== null) {
            window.clearTimeout(this.speechFallbackTimer);
            this.speechFallbackTimer = null;
          }
          onComplete?.();
        };

        utterance.onend = done;
        utterance.onerror = done;

        // Safety fallback in case a browser never fires onend
        const estimatedMs = Math.max(3000, Math.min(16000, text.length * 95));
        this.speechFallbackTimer = window.setTimeout(done, estimatedMs);

        window.speechSynthesis.speak(utterance);
      } catch {
        onComplete?.();
      }
    }, 60);
  }
}

export const audioEngine = new AudioEngine();
