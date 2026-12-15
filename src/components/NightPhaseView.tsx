import { Bell, Pause, Play, Plus, SkipForward, Smartphone } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { GUIDED_EXTRA_SECONDS, NIGHT_SEQUENCE, ROLES, UI_COPY } from '../data/gameData';
import { OnwRoomNightStep } from '../services/onwRoomService';
import { Language, PlayMode } from '../types/game';
import { audioEngine } from '../utils/audioEngine';
import { tr } from '../utils/i18n';
import { RoleCardArt } from './RoleCardArt';

interface NightPhaseViewProps {
  guided: boolean;
  lang: Language;
  soundEnabled: boolean;
  nightPhaseSeconds: number;
  playMode?: PlayMode;
  digitalStatusNote?: string | null;
  onStepChange?: (step: OnwRoomNightStep) => void;
  onNightComplete: () => void;
}

interface NightTimerState {
  phaseIndex: number;
  stage: 'ACTIVE' | 'INTERMISSION';
  timeLeft: number;
  totalDuration: number;
  completed: boolean;
}

const INTERMISSION_SECONDS = 5;

export function NightPhaseView({
  guided,
  lang,
  soundEnabled,
  nightPhaseSeconds,
  playMode = 'PHYSICAL',
  digitalStatusNote = null,
  onStepChange,
  onNightComplete,
}: NightPhaseViewProps) {
  const copy = UI_COPY[lang];
  const [isPaused, setIsPaused] = useState(false);
  const [extendFlash, setExtendFlash] = useState(false);

  const getPhaseDuration = useCallback(
    (phase: (typeof NIGHT_SEQUENCE)[number]) => {
      if (phase.id === 'NIGHT_FALL') {
        return guided ? phase.durationSec + 2 : phase.durationSec;
      }
      return guided ? nightPhaseSeconds + GUIDED_EXTRA_SECONDS : nightPhaseSeconds;
    },
    [guided, nightPhaseSeconds]
  );

  // Single atomic state object ensures timeLeft is ALWAYS reset synchronously
  // with phaseIndex/stage transitions (preventing instant skipping into 5s intermission).
  const [timerState, setTimerState] = useState<NightTimerState>(() => {
    const initialDuration = getPhaseDuration(NIGHT_SEQUENCE[0]);
    return {
      phaseIndex: 0,
      stage: 'ACTIVE',
      timeLeft: initialDuration,
      totalDuration: initialDuration,
      completed: false,
    };
  });

  const voiceDelayRef = useRef<number | null>(null);
  const flashTimeoutRef = useRef<number | null>(null);
  const completedFiredRef = useRef(false);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const clearVoiceDelay = useCallback(() => {
    if (voiceDelayRef.current !== null) {
      window.clearTimeout(voiceDelayRef.current);
      voiceDelayRef.current = null;
    }
  }, []);

  const computeNextStage = useCallback(
    (prev: NightTimerState): NightTimerState => {
      const phase = NIGHT_SEQUENCE[prev.phaseIndex];

      // After NIGHT_FALL (5s / 7s), enter Sorcerer phase with full configured nightPhaseSeconds
      if (prev.stage === 'ACTIVE' && phase.id === 'NIGHT_FALL') {
        const nextDur = getPhaseDuration(NIGHT_SEQUENCE[1]);
        return {
          phaseIndex: 1,
          stage: 'ACTIVE',
          timeLeft: nextDur,
          totalDuration: nextDur,
          completed: false,
        };
      }

      // After each active role phase, run a 5s intermission timeout
      if (prev.stage === 'ACTIVE') {
        return {
          phaseIndex: prev.phaseIndex,
          stage: 'INTERMISSION',
          timeLeft: INTERMISSION_SECONDS,
          totalDuration: INTERMISSION_SECONDS,
          completed: false,
        };
      }

      // After 5s intermission timeout, advance to next role or finish night
      if (prev.phaseIndex < NIGHT_SEQUENCE.length - 1) {
        const nextIndex = prev.phaseIndex + 1;
        const nextDur = getPhaseDuration(NIGHT_SEQUENCE[nextIndex]);
        return {
          phaseIndex: nextIndex,
          stage: 'ACTIVE',
          timeLeft: nextDur,
          totalDuration: nextDur,
          completed: false,
        };
      }

      return {
        ...prev,
        timeLeft: 0,
        completed: true,
      };
    },
    [getPhaseDuration]
  );

  // Fire rooster morning call & transition once night sequence completes
  useEffect(() => {
    if (!timerState.completed || completedFiredRef.current) return;
    completedFiredRef.current = true;
    clearVoiceDelay();
    audioEngine.stopSpeech();
    audioEngine.playRoosterCrow(soundEnabledRef.current);
    onNightComplete();
  }, [timerState.completed, onNightComplete, clearVoiceDelay]);

  // Trigger audio cues & voiceovers whenever phaseIndex or stage changes
  useEffect(() => {
    if (timerState.completed) return;

    clearVoiceDelay();
    setIsPaused(false);

    const phase = NIGHT_SEQUENCE[timerState.phaseIndex];

    if (onStepChange) {
      if (timerState.stage === 'INTERMISSION') {
        onStepChange('INTERMISSION');
      } else {
        onStepChange(phase.id as OnwRoomNightStep);
      }
    }

    if (timerState.stage === 'INTERMISSION') {
      const closingLine = phase.spokenEnd[lang];
      if (closingLine) {
        audioEngine.speak(closingLine, lang, soundEnabledRef.current);
      }
      return () => {
        clearVoiceDelay();
        audioEngine.stopSpeech();
      };
    }

    const spokenPrompt = guided ? phase.spokenStart[lang] : phase.spokenStartShort[lang];

    if (phase.id === 'NIGHT_FALL') {
      audioEngine.playBellChime('night', soundEnabledRef.current);
      voiceDelayRef.current = window.setTimeout(() => {
        audioEngine.speak(spokenPrompt, lang, soundEnabledRef.current);
      }, 950);
    } else {
      audioEngine.playSubPhaseCue(soundEnabledRef.current);
      voiceDelayRef.current = window.setTimeout(() => {
        audioEngine.speak(spokenPrompt, lang, soundEnabledRef.current);
      }, 450);
    }

    return () => {
      clearVoiceDelay();
      audioEngine.stopSpeech();
    };
  }, [
    timerState.phaseIndex,
    timerState.stage,
    timerState.completed,
    lang,
    guided,
    clearVoiceDelay,
    onStepChange,
  ]);

  useEffect(() => {
    return () => {
      clearVoiceDelay();
      if (flashTimeoutRef.current !== null) {
        window.clearTimeout(flashTimeoutRef.current);
      }
      audioEngine.stopSpeech();
    };
  }, [clearVoiceDelay]);

  // Clean 1-second countdown loop
  useEffect(() => {
    if (isPaused || timerState.completed) return;

    const timer = window.setTimeout(() => {
      const next = timerState.timeLeft - 1;
      if (timerState.stage === 'ACTIVE' && next > 0 && next <= 3) {
        audioEngine.playTick(next === 1, soundEnabledRef.current);
      }

      setTimerState((prev) => {
        if (prev.completed) return prev;
        if (prev.timeLeft <= 1) {
          return computeNextStage(prev);
        }
        return { ...prev, timeLeft: prev.timeLeft - 1 };
      });
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [
    timerState.phaseIndex,
    timerState.stage,
    timerState.timeLeft,
    timerState.completed,
    isPaused,
    computeNextStage,
  ]);

  const handleAdvanceManual = () => {
    setTimerState((prev) => (prev.completed ? prev : computeNextStage(prev)));
  };

  const handleExtendTenSeconds = () => {
    if (timerState.stage === 'INTERMISSION') return;
    setTimerState((prev) => ({
      ...prev,
      timeLeft: prev.timeLeft + 10,
      totalDuration: prev.totalDuration + 10,
    }));
    setExtendFlash(true);
    audioEngine.playTick(false, soundEnabled);
    if (flashTimeoutRef.current !== null) {
      window.clearTimeout(flashTimeoutRef.current);
    }
    flashTimeoutRef.current = window.setTimeout(() => setExtendFlash(false), 600);
  };

  const currentPhase = NIGHT_SEQUENCE[timerState.phaseIndex];
  const { phaseIndex, stage, timeLeft, totalDuration } = timerState;

  const isIntermission = stage === 'INTERMISSION';
  const role = !isIntermission && currentPhase.roleId ? ROLES[currentPhase.roleId] : null;
  const progress = totalDuration > 0 ? Math.max(0, Math.min(1, timeLeft / totalDuration)) : 0;
  const radius = 108;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);
  const ringStroke = isIntermission
    ? '#9AA6BC'
    : currentPhase.id === 'WEREWOLF'
    ? '#C93B34'
    : '#D6B26E';

  const boxAccent = isIntermission
    ? 'pixel-box'
    : currentPhase.id === 'WEREWOLF'
    ? 'pixel-box pixel-box-crimson'
    : 'pixel-box pixel-box-gold';

  const heading = isIntermission
    ? tr(lang, {
        de: 'Augen schließen',
        en: 'Close Your Eyes',
        fr: 'Fermez les yeux',
        ja: '目を閉じてください',
        it: 'Chiudete gli occhi',
        es: 'Cerrad los ojos',
      })
    : currentPhase.title[lang];

  const instructionText = isIntermission
    ? currentPhase.spokenEnd[lang] ||
      tr(lang, {
        de: 'Kurze Pause vor der nächsten Phase…',
        en: 'Short pause before the next phase…',
        fr: 'Courte pause avant la phase suivante…',
        ja: '次のフェーズまで少しお待ちください…',
        it: 'Breve pausa prima della fase successiva…',
        es: 'Breve pausa antes de la siguiente fase…',
      })
    : guided
    ? currentPhase.actionHint[lang]
    : currentPhase.shortHint[lang];

  return (
    <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1440px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
      <div
        className={`${boxAccent} grid items-center gap-8 p-7 sm:p-10 md:grid-cols-12 lg:gap-14 lg:p-14`}
      >
        {/* Left: Large Original Pixel Role Card or Mystery Card */}
        <div className="flex justify-center md:col-span-5">
          {role ? (
            <div className="pixel-box pixel-box-gold w-full max-w-[280px] p-2.5 sm:max-w-[340px] lg:max-w-[390px]">
              <RoleCardArt roleId={role.id} />
            </div>
          ) : (
            <div className="pixel-box pixel-box-gold relative w-full max-w-[280px] p-2.5 sm:max-w-[340px] lg:max-w-[390px]">
              <RoleCardArt roleId="unknown" />
              {phaseIndex === 0 && !isIntermission && (
                <div className="pixel-box pixel-box-gold absolute right-5 top-5 flex h-14 w-14 items-center justify-center">
                  <Bell className="h-7 w-7 text-[#D6B26E]" aria-hidden="true" />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Maximized Title, Instruction, Giant Timer & Stepped Controls */}
        <div className="flex flex-col items-center text-center md:col-span-7 md:items-start md:text-left">
          <p className="font-display text-lg text-[#D6B26E] sm:text-xl">
            {isIntermission
              ? tr(lang, {
                  de: 'Übergang · 5s Pause',
                  en: 'Transition · 5s Timeout',
                  fr: 'Transition · Pause 5s',
                  ja: '移行・5秒待機',
                  it: 'Transizione · Pausa 5s',
                  es: 'Transición · Pausa 5s',
                })
              : phaseIndex === 0
              ? tr(lang, {
                  de: 'Nachtphase',
                  en: 'Night Phase',
                  fr: 'Phase de nuit',
                  ja: '夜のフェーズ',
                  it: 'Fase Notturna',
                  es: 'Fase Nocturna',
                })
              : `${phaseIndex} / 3`}
          </p>

          <h1 className="mt-2 font-display text-4xl leading-tight text-[#F3EFE6] sm:text-5xl lg:text-6xl">
            {heading}
          </h1>

          <p className="mt-4 max-w-2xl text-xl leading-relaxed text-[#E2DDD2] sm:text-2xl lg:text-3xl">
            {instructionText}
          </p>

          {playMode === 'DIGITAL' && !isIntermission && phaseIndex > 0 && (
            <div className="mt-4 inline-flex items-center gap-2.5 border-2 border-[#D6B26E]/45 bg-[#121928] px-4 py-2 text-base font-bold text-[#D6B26E]">
              <Smartphone className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>
                {digitalStatusNote ??
                  tr(lang, {
                    de: 'Aktion läuft geheim auf dem Handy…',
                    en: 'Action running secretly on phone…',
                    fr: 'Action en cours secrètement sur téléphone…',
                    ja: 'スマホで秘密裏に行動中…',
                    it: 'Azione in corso in segreto sul telefono…',
                    es: 'Acción en curso en secreto en el teléfono…',
                  })}
              </span>
            </div>
          )}

          {/* Giant Timer + Primary Pixel Controls */}
          <div className="mt-8 flex w-full flex-col items-center gap-8 sm:flex-row sm:gap-10">
            <div className="relative flex h-60 w-60 shrink-0 items-center justify-center sm:h-64 sm:w-64 lg:h-72 lg:w-72">
              <svg className="h-full w-full -rotate-90" viewBox="0 0 240 240" aria-hidden="true">
                <circle
                  cx="120"
                  cy="120"
                  r={radius}
                  fill="none"
                  stroke="rgba(229, 214, 179, 0.14)"
                  strokeWidth="12"
                />
                <circle
                  cx="120"
                  cy="120"
                  r={radius}
                  fill="none"
                  stroke={ringStroke}
                  strokeWidth="12"
                  strokeLinecap="butt"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-[stroke-dashoffset] duration-700 ease-linear"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-mono text-6xl font-bold tabular-nums text-[#F3EFE6] sm:text-7xl">
                  {timeLeft}s
                </span>
                {extendFlash && (
                  <span className="mt-2 font-mono text-xl font-bold text-[#D6B26E]">+10s</span>
                )}
              </div>
            </div>

            <div className="flex w-full flex-col gap-4 sm:w-auto sm:min-w-[270px]">
              {/* Prominent +10s Button (active during role phases) */}
              <button
                type="button"
                disabled={isIntermission}
                onClick={handleExtendTenSeconds}
                className="pixel-btn pixel-btn-outline-gold inline-flex min-h-[66px] items-center justify-center gap-3 px-8 py-4 font-display text-lg text-[#F3EFE6] whitespace-nowrap sm:text-xl"
              >
                <Plus className="h-6 w-6 text-[#D6B26E]" aria-hidden="true" />
                <span>{copy.addTenSec}</span>
              </button>

              <div className="grid grid-cols-2 gap-3.5">
                <button
                  type="button"
                  onClick={() => setIsPaused((prev) => !prev)}
                  className="pixel-btn inline-flex min-h-[58px] items-center justify-center gap-2.5 px-5 py-3.5 text-lg font-bold text-[#F3EFE6] whitespace-nowrap"
                >
                  {isPaused ? (
                    <>
                      <Play className="h-5 w-5 text-[#D6B26E]" aria-hidden="true" />
                      <span>{copy.resume}</span>
                    </>
                  ) : (
                    <>
                      <Pause className="h-5 w-5 text-[#D6B26E]" aria-hidden="true" />
                      <span>{copy.pause}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleAdvanceManual}
                  className="pixel-btn inline-flex min-h-[58px] items-center justify-center gap-2.5 px-5 py-3.5 text-lg font-bold text-[#E2DDD2] whitespace-nowrap"
                >
                  <SkipForward className="h-5 w-5 text-[#D6B26E]" aria-hidden="true" />
                  <span>{copy.nextPhase}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
