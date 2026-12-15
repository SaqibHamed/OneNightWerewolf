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
    this.initSpeechVoices();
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
  private speechGeneration = 0;
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private lockedVoiceUriByLang: Partial<Record<Language, string>> = {};
  private voicesListenerBound = false;

  constructor() {
    this.initSpeechVoices();
  }

  private initSpeechVoices(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const allLangs: Language[] = ['de', 'en', 'fr', 'ja', 'it', 'es'];
    try {
      // Trigger initial async voice enumeration on Chrome/Edge/Safari
      const initialVoices = window.speechSynthesis.getVoices();
      if (initialVoices.length > 0) {
        allLangs.forEach((l) => this.resolveLockedVoice(l, initialVoices));
      }
      if (!this.voicesListenerBound) {
        this.voicesListenerBound = true;
        const handleVoicesChanged = () => {
          try {
            const loaded = window.speechSynthesis.getVoices();
            if (loaded.length > 0) {
              allLangs.forEach((l) => {
                if (!this.lockedVoiceUriByLang[l]) {
                  this.resolveLockedVoice(l, loaded);
                }
              });
            }
          } catch {
            // Ignore browser voiceschanged quirks
          }
        };
        if (typeof window.speechSynthesis.addEventListener === 'function') {
          window.speechSynthesis.addEventListener('voiceschanged', handleVoicesChanged);
        } else {
          window.speechSynthesis.onvoiceschanged = handleVoicesChanged;
        }
      }
    } catch {
      // Ignore speechSynthesis initialization errors
    }
  }

  private normalizeVoiceLang(rawLang: string | undefined): string {
    return (rawLang || '').trim().toLowerCase().replace(/_/g, '-');
  }

  private resolveLockedVoice(
    lang: Language,
    voices: SpeechSynthesisVoice[]
  ): SpeechSynthesisVoice | null {
    if (!voices.length) return null;

    // 1. Reuse the already-locked speaker for this language so every beat uses the exact same voice
    const lockedUri = this.lockedVoiceUriByLang[lang];
    if (lockedUri) {
      const existing = voices.find((v) => v.voiceURI === lockedUri);
      if (existing) {
        const existingLang = this.normalizeVoiceLang(existing.lang);
        if (existingLang === lang || existingLang.startsWith(`${lang}-`)) {
          return existing;
        }
      }
    }

    // 2. Strictly filter to voices that match the requested language
    const langMatches = voices.filter((v) => {
      const norm = this.normalizeVoiceLang(v.lang);
      return norm === lang || norm.startsWith(`${lang}-`);
    });
    if (langMatches.length === 0) return null;

    const noveltyPattern =
      /albert|bad news|bahh|bells|boing|bubbles|cellos|eddy|flo|good news|grandma|grandpa|jester|junior|kathy|organ|reed|rocko|sandy|shelley|superstar|trinoids|whisper|wobble|zarvox/i;
    const nonNovelty = langMatches.filter((v) => !noveltyPattern.test(v.name));
    const candidates = nonNovelty.length > 0 ? nonNovelty : langMatches;

    const preferredPatterns: Record<Language, RegExp> = {
      de: /katja|anna|petra|helena|markus|hedda|stefan|amala|conrad|vicki|google deutsch/i,
      en: /samantha|aria|jenny|zira|guy|daniel|karen|alex|david|google us english|google uk english/i,
      fr: /thomas|amelie|audrey|denise|henri|hortense|paul|julie|google français/i,
      ja: /kyoko|otoya|haruka|nanami|keita|ayumi|ichiro|sayaka|google 日本語/i,
      it: /alice|luca|elsa|isabella|diego|cosimo|federica|google italiano/i,
      es: /monica|jorge|elvira|alvaro|helena|pablo|paulina|google español/i,
    };
    const preferredLocales: Record<Language, string[]> = {
      de: ['de-de'],
      en: ['en-us', 'en-gb'],
      fr: ['fr-fr', 'fr-ca'],
      ja: ['ja-jp'],
      it: ['it-it'],
      es: ['es-es', 'es-mx', 'es-us'],
    };

    const preferredNames = preferredPatterns[lang];
    const primaryLocales = preferredLocales[lang];

    const scoreVoice = (v: SpeechSynthesisVoice): number => {
      const norm = this.normalizeVoiceLang(v.lang);
      let score = 0;

      if (primaryLocales.includes(norm)) score += 40;
      else if (norm.startsWith(`${lang}-`)) score += 15;

      // Prefer reliable local/offline voices so Chrome never swaps speakers mid-intro
      if (v.localService) score += 30;
      if (preferredNames.test(v.name)) score += 25;
      if (v.default) score += 10;

      // Avoid multilingual auto-switching voices & espeak when a dedicated native voice exists
      if (/multilingual/i.test(v.name)) score -= 20;
      if (/espeak/i.test(v.name)) score -= 25;

      return score;
    };

    const sorted = [...candidates].sort((a, b) => {
      const diff = scoreVoice(b) - scoreVoice(a);
      if (diff !== 0) return diff;
      return a.voiceURI.localeCompare(b.voiceURI);
    });

    const chosen = sorted[0] ?? null;
    if (chosen) {
      this.lockedVoiceUriByLang[lang] = chosen.voiceURI;
    }
    return chosen;
  }

  private waitForVoices(maxWaitMs = 450): Promise<SpeechSynthesisVoice[]> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return Promise.resolve([]);
    }
    const immediate = window.speechSynthesis.getVoices();
    if (immediate.length > 0) {
      return Promise.resolve(immediate);
    }

    return new Promise((resolve) => {
      let settled = false;
      let pollId: number | null = null;
      let timeoutId: number | null = null;

      const finish = () => {
        if (settled) return;
        settled = true;
        if (pollId !== null) window.clearInterval(pollId);
        if (timeoutId !== null) window.clearTimeout(timeoutId);
        if (typeof window.speechSynthesis.removeEventListener === 'function') {
          window.speechSynthesis.removeEventListener('voiceschanged', onChanged);
        }
        try {
          resolve(window.speechSynthesis.getVoices());
        } catch {
          resolve([]);
        }
      };

      const onChanged = () => {
        try {
          if (window.speechSynthesis.getVoices().length > 0) {
            finish();
          }
        } catch {
          finish();
        }
      };

      if (typeof window.speechSynthesis.addEventListener === 'function') {
        window.speechSynthesis.addEventListener('voiceschanged', onChanged);
      }
      pollId = window.setInterval(onChanged, 50);
      timeoutId = window.setTimeout(finish, maxWaitMs);
    });
  }

  public stopSpeech(): void {
    this.speechGeneration += 1;
    this.activeUtterance = null;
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
    const generation = this.speechGeneration;

    if (!text.trim() || !soundEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      if (onComplete) {
        this.speechFallbackTimer = window.setTimeout(() => {
          this.speechFallbackTimer = null;
          if (this.speechGeneration === generation) {
            onComplete();
          }
        }, 350);
      }
      return;
    }

    this.initSpeechVoices();

    const fallbackLocaleByLang: Record<Language, string> = {
      de: 'de-DE',
      en: 'en-US',
      fr: 'fr-FR',
      ja: 'ja-JP',
      it: 'it-IT',
      es: 'es-ES',
    };

    this.speechStartTimer = window.setTimeout(() => {
      this.speechStartTimer = null;
      if (this.speechGeneration !== generation) return;

      this.waitForVoices(450).then((voices) => {
        if (this.speechGeneration !== generation) return;
        try {
          const utterance = new SpeechSynthesisUtterance(text);
          const fallbackLang = fallbackLocaleByLang[lang];
          const matchingVoice = this.resolveLockedVoice(lang, voices);

          if (matchingVoice) {
            utterance.voice = matchingVoice;
            utterance.lang = matchingVoice.lang.replace(/_/g, '-') || fallbackLang;
          } else {
            utterance.lang = fallbackLang;
          }

          utterance.rate = options?.rate ?? (lang === 'ja' ? 0.98 : lang === 'de' ? 0.96 : 0.95);
          utterance.pitch = options?.pitch ?? 1.0;

          let finished = false;
          const done = () => {
            if (finished) return;
            finished = true;
            if (this.activeUtterance === utterance) {
              this.activeUtterance = null;
            }
            if (this.speechFallbackTimer !== null) {
              window.clearTimeout(this.speechFallbackTimer);
              this.speechFallbackTimer = null;
            }
            if (this.speechGeneration === generation) {
              onComplete?.();
            }
          };

          utterance.onend = done;
          utterance.onerror = done;

          // Keep a strong reference while speaking to prevent Chrome GC from dropping onend
          this.activeUtterance = utterance;

          // Safety fallback in case a browser never fires onend
          const estimatedMs = Math.max(4500, Math.min(26000, text.length * 120));
          this.speechFallbackTimer = window.setTimeout(done, estimatedMs);

          window.speechSynthesis.speak(utterance);
        } catch {
          if (this.speechGeneration === generation) {
            onComplete?.();
          }
        }
      });
    }, 60);
  }
}

export const audioEngine = new AudioEngine();
