import { RotateCcw, ShieldCheck, Skull, Sparkles, Users } from 'lucide-react';
import { OUTCOME_CONTENT, UI_COPY } from '../data/gameData';
import { Language, OutcomeType, SessionStats } from '../types/game';
import { audioEngine } from '../utils/audioEngine';

interface OutcomeAndSummaryViewProps {
  mode: 'OUTCOME' | 'SUMMARY';
  lang: Language;
  selectedOutcome: OutcomeType | null;
  stats: SessionStats;
  playerCount: number;
  onSelectOutcome: (outcome: OutcomeType) => void;
  onReplaySamePlayers: () => void;
  onChangePlayers: () => void;
}

const OUTCOME_OPTIONS: OutcomeType[] = [
  'WEREWOLVES_DEFEATED',
  'WEREWOLVES_WIN',
  'PEACEFUL_VILLAGE',
];

export function OutcomeAndSummaryView({
  mode,
  lang,
  selectedOutcome,
  stats,
  playerCount,
  onSelectOutcome,
  onReplaySamePlayers,
  onChangePlayers,
}: OutcomeAndSummaryViewProps) {
  const copy = UI_COPY[lang];

  const renderOutcomeIcon = (outcome: OutcomeType, className: string) => {
    if (outcome === 'WEREWOLVES_DEFEATED') {
      return <ShieldCheck className={className} aria-hidden="true" />;
    }
    if (outcome === 'WEREWOLVES_WIN') {
      return <Skull className={className} aria-hidden="true" />;
    }
    return <Sparkles className={className} aria-hidden="true" />;
  };

  if (mode === 'OUTCOME') {
    return (
      <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1440px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
        <div className="text-center">
          <h1 className="font-display text-4xl leading-tight text-[#F3EFE6] sm:text-5xl lg:text-6xl">
            {copy.outcomeTitle}
          </h1>
          <p className="mx-auto mt-4 max-w-3xl text-xl text-[#B6C0D2] sm:text-2xl">
            {lang === 'de'
              ? 'Deckt die gewählte Karte auf und wählt das Ergebnis.'
              : 'Reveal the voted card and choose the round result.'}
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3 lg:gap-8">
          {OUTCOME_OPTIONS.map((outcome) => {
            const info = OUTCOME_CONTENT[outcome];
            const boxVariant =
              info.accent === 'gold'
                ? 'pixel-box-gold text-[#D6B26E]'
                : info.accent === 'crimson'
                ? 'pixel-box-crimson text-[#C93B34]'
                : 'pixel-box-emerald text-emerald-400';

            return (
              <button
                key={outcome}
                type="button"
                onClick={() => {
                  audioEngine.unlock();
                  audioEngine.playBellChime(
                    outcome === 'WEREWOLVES_WIN' ? 'night' : 'dawn',
                    true
                  );
                  onSelectOutcome(outcome);
                }}
                className={`pixel-box ${boxVariant} flex min-h-[280px] cursor-pointer flex-col justify-between p-8 text-left transition-transform hover:-translate-y-1 sm:p-9 lg:min-h-[340px] lg:p-10`}
              >
                <div>
                  {renderOutcomeIcon(outcome, 'h-12 w-12 sm:h-14 sm:w-14')}

                  <h2 className="mt-6 font-display text-2xl leading-snug text-[#F3EFE6] sm:text-3xl lg:text-4xl">
                    {info.title[lang]}
                  </h2>

                  <p className="mt-4 text-lg leading-relaxed text-[#E2DDD2] sm:text-xl">
                    {info.description[lang]}
                  </p>
                </div>

                <span className="mt-8 inline-block font-display text-lg text-[#F3EFE6] sm:text-xl">
                  {lang === 'de' ? 'Auswählen →' : 'Select →'}
                </span>
              </button>
            );
          })}
        </div>
      </main>
    );
  }

  // SUMMARY SCREEN with prominent Replay Button
  const outcome = selectedOutcome ?? 'WEREWOLVES_DEFEATED';
  const info = OUTCOME_CONTENT[outcome];
  const frameTone =
    info.accent === 'gold'
      ? 'pixel-box-gold'
      : info.accent === 'crimson'
      ? 'pixel-box-crimson'
      : 'pixel-box-emerald';
  const iconColor =
    info.accent === 'gold'
      ? 'text-[#D6B26E]'
      : info.accent === 'crimson'
      ? 'text-[#C93B34]'
      : 'text-emerald-400';

  return (
    <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1200px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
      <div className={`pixel-box ${frameTone} p-9 text-center sm:p-14 lg:p-18`}>
        <div
          className={`pixel-box ${frameTone} mx-auto flex h-28 w-28 items-center justify-center sm:h-32 sm:w-32`}
        >
          {renderOutcomeIcon(outcome, `h-14 w-14 sm:h-16 sm:w-16 ${iconColor}`)}
        </div>

        <h1 className="mt-7 font-display text-4xl leading-tight text-[#F3EFE6] sm:text-5xl lg:text-6xl">
          {info.summaryHeadline[lang]}
        </h1>

        <p className="mx-auto mt-5 max-w-2xl text-xl leading-relaxed text-[#E2DDD2] sm:text-2xl">
          {info.summaryBody[lang]}
        </p>

        {/* Clean single-line session scoreboard */}
        <div className="mt-9 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 border-y-2 border-[#E5D6B3]/18 py-5 font-mono text-lg tabular-nums text-[#E2DDD2] sm:text-2xl">
          <span>
            {copy.villageWinsLabel}:{' '}
            <strong className="text-[#D6B26E]">{stats.villageWins}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {copy.werewolfWinsLabel}:{' '}
            <strong className="text-[#C93B34]">{stats.werewolfWins}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {copy.peacefulLabel}:{' '}
            <strong className="text-emerald-400">{stats.peacefulVillage}</strong>
          </span>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-5">
          <button
            type="button"
            onClick={onReplaySamePlayers}
            className="pixel-btn pixel-btn-primary inline-flex min-h-[70px] items-center justify-center gap-3.5 px-10 py-4 font-display text-lg sm:text-xl whitespace-nowrap"
          >
            <RotateCcw className="h-6 w-6" aria-hidden="true" />
            <span>
              {copy.summaryReplay} ({playerCount} {copy.playersUnit})
            </span>
          </button>

          <button
            type="button"
            onClick={onChangePlayers}
            className="pixel-btn pixel-btn-outline-gold inline-flex min-h-[70px] items-center justify-center gap-3 px-8 py-4 font-display text-lg text-[#F3EFE6] sm:text-xl whitespace-nowrap"
          >
            <Users className="h-6 w-6 text-[#D6B26E]" aria-hidden="true" />
            <span>{copy.summaryChangePlayers}</span>
          </button>
        </div>
      </div>
    </main>
  );
}
