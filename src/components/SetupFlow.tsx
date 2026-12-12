import { ArrowLeft, ArrowRight, Moon } from 'lucide-react';
import { useState } from 'react';
import { getDeckComposition, GUIDED_EXTRA_SECONDS, ROLE_ORDER, ROLES, UI_COPY } from '../data/gameData';
import { Language, RoleId } from '../types/game';
import { audioEngine } from '../utils/audioEngine';
import { CardLayoutDiagram } from './CardLayoutDiagram';
import { RoleCardArt } from './RoleCardArt';

interface SetupFlowProps {
  mode: 'SETUP' | 'DEAL_AND_LAYOUT';
  guided: boolean;
  lang: Language;
  soundEnabled: boolean;
  playerCount: number;
  nightPhaseSeconds: number;
  onSelectPlayers: (count: number) => void;
  onChangeNightSeconds: (sec: number) => void;
  onContinueToDeal: () => void;
  onBackToSetup: () => void;
  onBackToSplash: () => void;
  onStartNight: () => void;
  onInspectRole: (roleId: RoleId) => void;
}

const PLAYER_OPTIONS = [3, 4, 5, 6, 7];
const NIGHT_DURATION_OPTIONS = [10, 15, 20];

export function SetupFlow({
  mode,
  guided,
  lang,
  playerCount,
  nightPhaseSeconds,
  onSelectPlayers,
  onChangeNightSeconds,
  onContinueToDeal,
  onBackToSetup,
  onBackToSplash,
  onStartNight,
  onInspectRole,
}: SetupFlowProps) {
  const copy = UI_COPY[lang];
  const deck = getDeckComposition(playerCount);
  const [guidedReadyStep, setGuidedReadyStep] = useState(false);

  if (mode === 'SETUP') {
    return (
      <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1440px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
        <div className="mb-5 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackToSplash}
            className="pixel-btn inline-flex items-center gap-2.5 px-5 py-2.5 text-lg font-semibold text-[#F3EFE6]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            <span>{copy.back}</span>
          </button>

          {guided && (
            <span className="font-display text-base font-bold text-[#D6B26E] sm:text-xl">
              {copy.guidedStepLabel(1, 3)}
            </span>
          )}
        </div>

        <div className="grid items-stretch gap-6 md:grid-cols-12 lg:gap-8">
          {/* Left: Session Settings (Player Count + Night Turn Duration at equal prominence) */}
          <div className="pixel-box pixel-box-gold flex flex-col justify-between gap-8 p-7 sm:p-9 md:col-span-7">
            {/* 1. Player Count Selection */}
            <div>
              <h1 className="font-display text-2xl font-bold text-[#F3EFE6] sm:text-3xl lg:text-4xl">
                {copy.setupTitle}
              </h1>

              <div className="mt-5 grid grid-cols-5 gap-3 sm:gap-4">
                {PLAYER_OPTIONS.map((count) => {
                  const active = count === playerCount;
                  return (
                    <button
                      key={count}
                      type="button"
                      onClick={() => onSelectPlayers(count)}
                      aria-pressed={active}
                      className={`pixel-btn flex min-h-[88px] flex-col items-center justify-center sm:min-h-[108px] ${
                        active ? 'pixel-btn-gold' : 'text-[#B6C0D2]'
                      }`}
                    >
                      <span className="font-display text-3xl font-bold tabular-nums sm:text-4xl lg:text-5xl">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Night Turn Duration Selection — Equal size & visual weight */}
            <div className="border-t-2 border-[#E5D6B3]/16 pt-7">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-2xl font-bold text-[#F3EFE6] sm:text-3xl lg:text-4xl">
                  {copy.phaseDurationSetting}
                </h2>
                {guided && (
                  <span className="text-base font-medium text-[#D6B26E] sm:text-lg">
                    {lang === 'de' ? 'inkl. +8s Guided' : 'incl. +8s Guided'}
                  </span>
                )}
              </div>

              <div className="mt-5 grid grid-cols-3 gap-3 sm:gap-4">
                {NIGHT_DURATION_OPTIONS.map((sec) => {
                  const active = nightPhaseSeconds === sec;
                  const effectiveSec = guided ? sec + GUIDED_EXTRA_SECONDS : sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => onChangeNightSeconds(sec)}
                      aria-pressed={active}
                      className={`pixel-btn flex min-h-[88px] flex-col items-center justify-center sm:min-h-[108px] ${
                        active ? 'pixel-btn-gold' : 'text-[#B6C0D2]'
                      }`}
                    >
                      <span className="font-display text-3xl font-bold tabular-nums sm:text-4xl lg:text-5xl">
                        {effectiveSec}s
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right: Cardset Overview for This Round */}
          <div className="pixel-box flex flex-col justify-between p-7 sm:p-9 md:col-span-5">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#F3EFE6] sm:text-3xl">
                {copy.deckCompositionTitle}
              </h2>

              <p className="mt-3 text-base font-medium tabular-nums text-[#B6C0D2] sm:text-lg">
                <strong className="font-display text-[#D6B26E]">{deck.totalCards}</strong>{' '}
                {copy.cardsTotalLabel}
                <span className="mx-2 text-[#9AA6BC]/40" aria-hidden="true">·</span>
                <strong className="font-display text-[#F3EFE6]">{deck.playerCount}</strong>{' '}
                {copy.cardsPlayersLabel}
                <span className="mx-2 text-[#9AA6BC]/40" aria-hidden="true">·</span>
                <strong className="font-display text-[#F3EFE6]">{deck.centerCards}</strong>{' '}
                {copy.cardsCenterLabel}
              </p>

              <div className="mt-6 divide-y divide-[#E5D6B3]/14">
                {ROLE_ORDER.map((roleId) => {
                  const role = ROLES[roleId];
                  const count = deck.counts[roleId];
                  return (
                    <button
                      key={roleId}
                      type="button"
                      onClick={() => onInspectRole(roleId)}
                      className="flex w-full items-center gap-4 px-2 py-3.5 -mx-2 text-left transition-colors hover:bg-[#182234]/70"
                    >
                      <div className="w-14 shrink-0 overflow-hidden border-2 border-[#E5D6B3]/35 bg-[#090D16] sm:w-16">
                        <RoleCardArt roleId={roleId} showFooterBar={false} />
                      </div>
                      <span className="flex-1 truncate text-xl font-semibold text-[#F3EFE6] sm:text-2xl">
                        {role.name[lang]}
                      </span>
                      <span className="font-display text-3xl font-bold tabular-nums text-[#D6B26E]">
                        {count}×
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom: Full-Width Continue to Dealing CTA */}
        <div className="mt-6 lg:mt-8">
          <button
            type="button"
            onClick={() => {
              setGuidedReadyStep(false);
              onContinueToDeal();
            }}
            className="pixel-btn pixel-btn-primary inline-flex min-h-[72px] w-full items-center justify-center gap-3.5 px-8 py-4 font-display text-xl font-bold whitespace-nowrap sm:text-2xl"
          >
            <span>{copy.continueToDeal}</span>
            <ArrowRight className="h-7 w-7" aria-hidden="true" />
          </button>
        </div>
      </main>
    );
  }

  // GUIDED STEP 3: Night readiness
  if (guided && guidedReadyStep) {
    return (
      <main className="mx-auto flex min-h-[100dvh] w-full max-w-5xl flex-col justify-center px-5 pt-20 pb-8 sm:px-8">
        <div className="mb-6 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setGuidedReadyStep(false)}
            className="pixel-btn inline-flex items-center gap-2.5 px-5 py-2.5 text-lg font-bold text-[#F3EFE6]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            <span>{copy.back}</span>
          </button>
          <span className="font-display text-lg font-bold text-[#D6B26E] sm:text-xl">
            {copy.guidedStepLabel(3, 3)}
          </span>
        </div>

        <div className="pixel-box pixel-box-gold p-8 sm:p-12">
          <h1 className="font-display text-3xl font-bold text-[#F3EFE6] sm:text-5xl">
            {copy.guidedStep3Title}
          </h1>
          <p className="mt-5 text-xl leading-relaxed text-[#E2DDD2] sm:text-2xl">
            {lang === 'de'
              ? 'Legt das Gerät gut hörbar an den Tisch. Glockenschlag und Stimme führen durch alle 3 Nachtphasen.'
              : 'Place the device where everyone can hear it. Bell chimes and voice prompts will run all 3 night turns.'}
          </p>

          <p className="mt-7 border-y border-[#E5D6B3]/16 py-5 font-display text-lg font-bold text-[#F3EFE6] sm:text-2xl">
            {ROLES.fortune_teller.name[lang]} → {ROLES.werewolf.name[lang]} → {ROLES.phantom_thief.name[lang]}
            <span className="ml-3 text-[#D6B26E]">
              ({nightPhaseSeconds + GUIDED_EXTRA_SECONDS}s)
            </span>
          </p>

          <div className="mt-9">
            <button
              type="button"
              onClick={() => {
                audioEngine.unlock();
                audioEngine.stopSpeech();
                onStartNight();
              }}
              className="pixel-btn pixel-btn-primary inline-flex min-h-[74px] w-full items-center justify-center gap-3 px-9 py-5 font-display text-2xl font-bold whitespace-nowrap sm:text-3xl"
            >
              <Moon className="h-7 w-7" aria-hidden="true" />
              <span>{copy.btnStartNight}</span>
            </button>
          </div>
        </div>
      </main>
    );
  }

  // DEAL_AND_LAYOUT Screen — Checkbox gimmick removed; full-screen spacious layout
  return (
    <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1440px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
      <div className="mb-6 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBackToSetup}
          className="pixel-btn inline-flex items-center gap-2.5 px-5 py-2.5 text-lg font-bold text-[#F3EFE6]"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <span>{copy.back}</span>
        </button>

        {guided && (
          <span className="font-display text-lg font-bold text-[#D6B26E] sm:text-xl">
            {copy.guidedStepLabel(2, 3)}
          </span>
        )}
      </div>

      <div className="grid items-stretch gap-8 md:grid-cols-12 lg:gap-10">
        {/* Left: Giant Tabletop Layout Diagram inside Stepped-Corner Frame */}
        <div className="pixel-box pixel-box-blue flex flex-col items-center justify-center p-6 sm:p-8 md:col-span-6">
          <h2 className="text-center font-display text-2xl font-bold text-[#F3EFE6] sm:text-3xl">
            {copy.layoutHeading}
          </h2>
          <div className="mt-4 w-full">
            <CardLayoutDiagram playerCount={playerCount} lang={lang} />
          </div>
        </div>

        {/* Right: Big Crisp Instructions & Direct Start Night Button (no checkbox gimmick) */}
        <div className="pixel-box pixel-box-gold flex flex-col justify-between p-7 sm:p-10 md:col-span-6">
          <div>
            <h1 className="font-display text-3xl font-bold text-[#F3EFE6] sm:text-4xl lg:text-5xl">
              {copy.dealTitle}
            </h1>

            <ol className="mt-7 space-y-5 text-xl leading-relaxed text-[#E2DDD2] sm:text-2xl">
              <li>{copy.layoutRule1}</li>
              <li>{copy.layoutRule2}</li>
              <li>{copy.layoutRule3}</li>
            </ol>
          </div>

          <div className="mt-9">
            <button
              type="button"
              onClick={() => {
                audioEngine.unlock();
                if (guided) {
                  setGuidedReadyStep(true);
                } else {
                  onStartNight();
                }
              }}
              className="pixel-btn pixel-btn-primary inline-flex min-h-[74px] w-full items-center justify-center gap-3 px-9 py-5 font-display text-2xl font-bold whitespace-nowrap sm:text-3xl"
            >
              {guided ? (
                <>
                  <span>{copy.btnReadyCheck}</span>
                  <ArrowRight className="h-7 w-7" aria-hidden="true" />
                </>
              ) : (
                <>
                  <Moon className="h-7 w-7" aria-hidden="true" />
                  <span>{copy.btnStartNight}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
