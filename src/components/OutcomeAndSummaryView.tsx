import { RotateCcw, ShieldCheck, Skull, Sparkles, Users } from 'lucide-react';
import { OUTCOME_CONTENT, ROLES, UI_COPY } from '../data/gameData';
import { OnwDigitalEvaluation, OnwRoomPlayerDoc } from '../services/onwRoomService';
import { Language, OutcomeType, SessionStats } from '../types/game';
import { audioEngine } from '../utils/audioEngine';

interface OutcomeAndSummaryViewProps {
  mode: 'OUTCOME' | 'SUMMARY';
  lang: Language;
  selectedOutcome: OutcomeType | null;
  stats: SessionStats;
  playerCount: number;
  digitalEvaluation?: OnwDigitalEvaluation | null;
  digitalPlayers?: OnwRoomPlayerDoc[];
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
  digitalEvaluation = null,
  digitalPlayers = [],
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

  // SUMMARY SCREEN with Digital Mode Vote Breakdown & Role Reveal
  const outcome = digitalEvaluation?.outcome ?? selectedOutcome ?? 'WEREWOLVES_DEFEATED';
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
    <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1320px] flex-col justify-center px-5 pt-20 pb-10 sm:px-8 lg:px-12">
      <div className={`pixel-box ${frameTone} p-8 text-center sm:p-12 lg:p-14`}>
        <div
          className={`pixel-box ${frameTone} mx-auto flex h-24 w-24 items-center justify-center sm:h-28 sm:w-28`}
        >
          {renderOutcomeIcon(outcome, `h-12 w-12 sm:h-14 sm:w-14 ${iconColor}`)}
        </div>

        <h1 className="mt-6 font-display text-4xl leading-tight text-[#F3EFE6] sm:text-5xl lg:text-6xl">
          {info.summaryHeadline[lang]}
        </h1>

        {digitalEvaluation && (() => {
          const eliminatedSummary = digitalEvaluation.eliminatedSlotIds
            .map((id) => {
              const name = digitalPlayers.find((p) => p.slotId === id)?.name ?? `#${id}`;
              const roleName = ROLES[digitalEvaluation.finalRoles[id]]?.name[lang] ?? '';
              return roleName ? `${name} (${roleName})` : name;
            })
            .join(', ');

          const autoReason =
            digitalEvaluation.outcome === 'WEREWOLVES_DEFEATED'
              ? lang === 'de'
                ? `Automatische Auswertung: ${eliminatedSummary} wurde verbannt — ein Werwolf wurde erfolgreich enttarnt!`
                : `Automatic Evaluation: ${eliminatedSummary} was eliminated — a Werewolf was caught!`
              : digitalEvaluation.outcome === 'PEACEFUL_VILLAGE'
              ? lang === 'de'
                ? 'Automatische Auswertung: Niemand wurde verbannt und beide Werwölfe lagen in der Tischmitte!'
                : 'Automatic Evaluation: No one was eliminated and both Werewolves were in the center!'
              : digitalEvaluation.eliminatedSlotIds.length > 0
              ? digitalEvaluation.noWerewolfAmongPlayers
                ? lang === 'de'
                  ? `Automatische Auswertung: ${eliminatedSummary} wurde unschuldig verbannt, obwohl beide Werwölfe in der Mitte lagen!`
                  : `Automatic Evaluation: ${eliminatedSummary} was wrongly eliminated even though both Werewolves were in the center!`
                : lang === 'de'
                ? `Automatische Auswertung: ${eliminatedSummary} wurde verbannt — die Werwölfe blieben unentdeckt!`
                : `Automatic Evaluation: ${eliminatedSummary} was eliminated — the Werewolves survived!`
              : lang === 'de'
              ? 'Automatische Auswertung: Niemand wurde verbannt, obwohl mindestens ein Werwolf unter den Spielern war!'
              : 'Automatic Evaluation: No one was eliminated while at least one Werewolf was among the players!';

          return (
            <p className={`mx-auto mt-4 max-w-3xl text-lg font-bold sm:text-xl ${iconColor}`}>
              {autoReason}
            </p>
          );
        })()}

        <p className="mx-auto mt-3 max-w-3xl text-lg leading-relaxed text-[#E2DDD2] sm:text-xl">
          {info.summaryBody[lang]}
        </p>

        {/* DIGITAL MODE: FULL VOTE BREAKDOWN + REVEALED ROLES + CENTER CARDS */}
        {digitalEvaluation && (
          <div className="mt-8 grid gap-6 text-left md:grid-cols-2">
            {/* Left: Who Voted for Whom */}
            <div className="border-2 border-[#E5D6B3]/25 bg-[#0E1422] p-5 sm:p-6">
              <h2 className="font-display text-xl font-bold text-[#D6B26E] sm:text-2xl">
                {lang === 'de'
                  ? 'Abstimmung — Wer wählte wen?'
                  : 'Voting — Who Voted for Whom?'}
              </h2>

              {digitalEvaluation.voteDetails.length === 0 ? (
                <p className="mt-3 text-base text-[#9AA6BC]">
                  {lang === 'de' ? 'Keine Stimmen abgegeben.' : 'No votes cast.'}
                </p>
              ) : (
                <div className="mt-4 space-y-2">
                  {digitalEvaluation.voteDetails.map((vd) => (
                    <div
                      key={vd.voterSlotId}
                      className="flex items-center justify-between gap-2 border border-[#E5D6B3]/15 bg-[#121928] px-3.5 py-2.5 text-base"
                    >
                      <span className="font-bold text-[#F3EFE6]">{vd.voterName}</span>
                      <span className="text-[#9AA6BC]">→</span>
                      <span className="font-bold text-[#D6B26E]">{vd.targetName}</span>
                    </div>
                  ))}
                </div>
              )}

              {digitalEvaluation.tallies.length > 0 && (
                <div className="mt-4 border-t border-[#E5D6B3]/15 pt-3.5 text-sm text-[#B6C0D2]">
                  {digitalEvaluation.eliminatedSlotIds.length === 0 ? (
                    <span className="font-bold text-emerald-300">
                      {lang === 'de'
                        ? 'Ergebnis: Niemand wurde verbannt (Friedliches Dorf / Gleichstand mit je 1 Stimme).'
                        : 'Result: No one was eliminated (Peaceful Village / 1-vote tie).'}
                    </span>
                  ) : (
                    <span className="font-bold text-[#F2726B]">
                      {lang === 'de' ? 'Verbannt: ' : 'Eliminated: '}
                      {digitalEvaluation.eliminatedSlotIds
                        .map(
                          (id) =>
                            digitalPlayers.find((p) => p.slotId === id)?.name ?? `#${id}`
                        )
                        .join(', ')}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Right: Revealed Final Roles (incl. Phantom Thief swap) & Center Cards */}
            <div className="border-2 border-[#E5D6B3]/25 bg-[#0E1422] p-5 sm:p-6">
              <h2 className="font-display text-xl font-bold text-[#D6B26E] sm:text-2xl">
                {lang === 'de'
                  ? 'Aufgedeckte Rollen (nach Tausch)'
                  : 'Revealed Roles (After Swap)'}
              </h2>

              <div className="mt-4 space-y-2">
                {digitalPlayers.map((p) => {
                  const initRole = digitalEvaluation.initialRoles[p.slotId];
                  const finalRole = digitalEvaluation.finalRoles[p.slotId];
                  const swapped = initRole !== finalRole;
                  const eliminated = digitalEvaluation.eliminatedSlotIds.includes(p.slotId);
                  return (
                    <div
                      key={p.slotId}
                      className={`flex items-center justify-between gap-2 border px-3.5 py-2.5 text-base ${
                        eliminated
                          ? 'border-[#C93B34] bg-[#C93B34]/15'
                          : 'border-[#E5D6B3]/15 bg-[#121928]'
                      }`}
                    >
                      <span className="font-bold text-[#F3EFE6]">
                        {p.name}
                        {eliminated ? ' ☠' : ''}
                      </span>
                      <span className="text-right">
                        {swapped && (
                          <span className="mr-2 text-xs text-[#9AA6BC] line-through">
                            {ROLES[initRole].name[lang]}
                          </span>
                        )}
                        <strong
                          className={
                            finalRole === 'werewolf' ? 'text-[#F2726B]' : 'text-[#D6B26E]'
                          }
                        >
                          {ROLES[finalRole].name[lang]}
                        </strong>
                      </span>
                    </div>
                  );
                })}
              </div>

              {digitalEvaluation.centerRoles.length > 0 && (
                <div className="mt-4 border-t border-[#E5D6B3]/15 pt-3.5 text-base text-[#E2DDD2]">
                  <span className="font-bold text-[#D6B26E]">
                    {lang === 'de' ? '2 Mittelkarten: ' : '2 Center Cards: '}
                  </span>
                  {digitalEvaluation.centerRoles
                    .map((r) => ROLES[r].name[lang])
                    .join(' · ')}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Clean single-line session scoreboard */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 border-y-2 border-[#E5D6B3]/18 py-5 font-mono text-lg tabular-nums text-[#E2DDD2] sm:text-2xl">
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

        <div className="mt-9 flex flex-wrap items-center justify-center gap-5">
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
