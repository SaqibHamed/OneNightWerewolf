import {
  ArrowRight,
  Check,
  FastForward,
  Pause,
  Play,
  Plus,
  RotateCw,
  Smartphone,
  Vote,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { UI_COPY } from '../data/gameData';
import { OnwRoomPlayerDoc, OnwRoomVoteDoc } from '../services/onwRoomService';
import { Language, PlayMode } from '../types/game';
import { audioEngine } from '../utils/audioEngine';
import { tr } from '../utils/i18n';
import { RoleCardArt } from './RoleCardArt';

interface DayPhaseViewProps {
  lang: Language;
  soundEnabled: boolean;
  playerCount: number;
  playMode?: PlayMode;
  digitalPlayers?: OnwRoomPlayerDoc[];
  digitalVotes?: OnwRoomVoteDoc[];
  digitalRoundNumber?: number;
  onStartDigitalVoting?: () => void;
  onFinalizeDigitalVote?: () => void;
  onDaySkyProgressChange?: (progress: number) => void;
  onProceedToOutcome: () => void;
}

type DayStage = 'DISCUSSION' | 'VOTE_COUNTDOWN' | 'FLIP_CARDS' | 'DIGITAL_VOTING';

const FIVE_MINUTES_SEC = 300;
const VOTE_COUNTDOWN_START = 5;

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export function DayPhaseView({
  lang,
  soundEnabled,
  playMode = 'PHYSICAL',
  digitalPlayers = [],
  digitalVotes = [],
  digitalRoundNumber = 1,
  onStartDigitalVoting,
  onFinalizeDigitalVote,
  onDaySkyProgressChange,
  onProceedToOutcome,
}: DayPhaseViewProps) {
  const copy = UI_COPY[lang];
  const [stage, setStage] = useState<DayStage>('DISCUSSION');
  const [timeLeft, setTimeLeft] = useState(FIVE_MINUTES_SEC);
  const [totalDuration, setTotalDuration] = useState(FIVE_MINUTES_SEC);
  const [isPaused, setIsPaused] = useState(false);
  const [voteSeconds, setVoteSeconds] = useState(VOTE_COUNTDOWN_START);

  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const autoFinalizedRef = useRef(false);

  const roundVotes = digitalVotes.filter((v) => v.roundNumber === digitalRoundNumber);
  const votedSlotIds = new Set(roundVotes.map((v) => v.voterSlotId));

  // Report continuous sky progression during Discussion (0.0 -> 0.72) and Voting/Reveal (1.0 = first light)
  useEffect(() => {
    if (!onDaySkyProgressChange) return;
    if (stage === 'DISCUSSION') {
      const elapsedRatio =
        totalDuration > 0 ? Math.max(0, Math.min(1, (totalDuration - timeLeft) / totalDuration)) : 0;
      onDaySkyProgressChange(elapsedRatio * 0.72);
    } else {
      onDaySkyProgressChange(1);
    }
  }, [stage, timeLeft, totalDuration, onDaySkyProgressChange]);

  // Spoken phase announcement when entering the Day Discussion phase
  useEffect(() => {
    if (stage !== 'DISCUSSION') return;
    audioEngine.playSubPhaseCue(soundEnabledRef.current);
    const timer = window.setTimeout(() => {
      audioEngine.speak(
        tr(lang, {
          de: 'Die Diskussionsphase beginnt. Ihr habt 5 Minuten Zeit, den Werwolf zu finden. Niemand darf Karten ansehen!',
          en: 'The discussion phase begins. You have 5 minutes to find the Werewolf. No peeking at cards!',
          fr: 'La phase de discussion commence. Vous avez 5 minutes pour trouver le Loup-Garou. Interdiction de regarder les cartes !',
          ja: '議論フェーズが始まります。5分以内に人狼を見つけ出してください。カードを見てはいけません！',
          it: 'Inizia la fase di discussione. Avete 5 minuti per trovare il Lupo Mannaro. Vietato sbirciare le carte!',
          es: 'Comienza la fase de debate. Tenéis 5 minutos para encontrar al Hombre Lobo. ¡Prohibido mirar las cartas!',
        }),
        lang,
        soundEnabledRef.current
      );
    }, 450);

    return () => window.clearTimeout(timer);
  }, [stage, lang]);

  // 5-minute discussion countdown loop
  useEffect(() => {
    if (stage !== 'DISCUSSION' || isPaused) return;

    if (timeLeft <= 0) {
      if (playMode === 'DIGITAL') {
        autoFinalizedRef.current = false;
        setStage('DIGITAL_VOTING');
        onStartDigitalVoting?.();
      } else {
        setVoteSeconds(VOTE_COUNTDOWN_START);
        setStage('VOTE_COUNTDOWN');
      }
      return;
    }

    const timer = window.setTimeout(() => {
      const next = timeLeft - 1;
      setTimeLeft(next);
      if (next > 0 && next <= 5) {
        audioEngine.playTick(next <= 2, soundEnabledRef.current);
      }
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [stage, timeLeft, isPaused, playMode, onStartDigitalVoting]);

  // Spoken cue when entering Digital Mobile Voting
  useEffect(() => {
    if (stage !== 'DIGITAL_VOTING') return;
    audioEngine.playBellChime('vote', soundEnabledRef.current);
    audioEngine.speak(
      tr(lang, {
        de: 'Die Abstimmung ist eröffnet! Bitte stimmt jetzt geheim auf eurem Handy ab.',
        en: 'Voting is now open! Please cast your secret vote on your phone now.',
        fr: 'Le vote est ouvert ! Veuillez voter secrètement sur votre téléphone maintenant.',
        ja: '投票が始まりました！スマホで秘密裏に投票してください。',
        it: 'La votazione è aperta! Esprimete ora il vostro voto segreto sul telefono.',
        es: '¡Se abre la votación! Emitid vuestro voto secreto en el teléfono ahora.',
      }),
      lang,
      soundEnabledRef.current
    );
  }, [stage, lang]);

  // Auto-finalize Digital Mode voting once all connected players have voted
  useEffect(() => {
    if (stage !== 'DIGITAL_VOTING' || autoFinalizedRef.current) return;
    if (digitalPlayers.length > 0 && roundVotes.length >= digitalPlayers.length) {
      autoFinalizedRef.current = true;
      const timer = window.setTimeout(() => {
        onFinalizeDigitalVote?.();
      }, 1100);
      return () => window.clearTimeout(timer);
    }
  }, [stage, digitalPlayers.length, roundVotes.length, onFinalizeDigitalVote]);

  // Automatic 5-second Voting Countdown right when Discussion ends (Physical Mode)
  useEffect(() => {
    if (stage !== 'VOTE_COUNTDOWN') return;

    if (voteSeconds === 0) {
      audioEngine.playBellChime('vote', soundEnabledRef.current);
      audioEngine.speak(
        tr(lang, {
          de: 'Zeigen!',
          en: 'Point!',
          fr: 'Désignez !',
          ja: '指さしてください！',
          it: 'Indica!',
          es: '¡Señalad!',
        }),
        lang,
        soundEnabledRef.current
      );
      const revealTimer = window.setTimeout(() => {
        setStage('FLIP_CARDS');
      }, 1700);
      return () => window.clearTimeout(revealTimer);
    }

    audioEngine.playTick(voteSeconds <= 2, soundEnabledRef.current);
    const spokenCount =
      voteSeconds === VOTE_COUNTDOWN_START
        ? tr(lang, {
            de: `Abstimmung! ${voteSeconds}`,
            en: `Vote now! ${voteSeconds}`,
            fr: `Votez ! ${voteSeconds}`,
            ja: `投票！${voteSeconds}`,
            it: `Votate! ${voteSeconds}`,
            es: `¡A votar! ${voteSeconds}`,
          })
        : String(voteSeconds);
    audioEngine.speak(spokenCount, lang, soundEnabledRef.current);

    const stepTimer = window.setTimeout(() => {
      setVoteSeconds((prev) => prev - 1);
    }, 1050);

    return () => window.clearTimeout(stepTimer);
  }, [stage, voteSeconds, lang]);

  // Spoken instruction when entering Flip Cards reveal step
  useEffect(() => {
    if (stage !== 'FLIP_CARDS') return;
    audioEngine.speak(
      tr(lang, {
        de: 'Alle Spieler drehen jetzt ihre Karten um!',
        en: 'All players, flip your cards face-up now!',
        fr: 'Tous les joueurs retournent maintenant leurs cartes !',
        ja: '全員、カードを表にしてください！',
        it: 'Tutti i giocatori girino ora le loro carte!',
        es: '¡Todos los jugadores, dad la vuelta a vuestras cartas ahora!',
      }),
      lang,
      soundEnabledRef.current
    );
  }, [stage, lang]);

  useEffect(() => {
    return () => {
      audioEngine.stopSpeech();
    };
  }, []);

  const handleSetTimeToZero = () => {
    audioEngine.unlock();
    setIsPaused(false);
    setTimeLeft(0);
    if (playMode === 'DIGITAL') {
      autoFinalizedRef.current = false;
      setStage('DIGITAL_VOTING');
      onStartDigitalVoting?.();
    } else {
      setVoteSeconds(VOTE_COUNTDOWN_START);
      setStage('VOTE_COUNTDOWN');
    }
  };

  const handleAddThirtySec = () => {
    setTimeLeft((prev) => prev + 30);
    setTotalDuration((prev) => Math.max(prev, timeLeft + 30));
  };

  const handleRestartVoteCountdown = () => {
    audioEngine.unlock();
    setVoteSeconds(VOTE_COUNTDOWN_START);
    setStage('VOTE_COUNTDOWN');
  };

  // DIGITAL MODE LIVE MOBILE VOTING STAGE
  if (stage === 'DIGITAL_VOTING') {
    return (
      <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1320px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
        <div className="pixel-box pixel-box-crimson p-7 sm:p-10 lg:p-14">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-[#D6B26E]">
              <Smartphone className="h-7 w-7" aria-hidden="true" />
              <span className="font-display text-xl font-bold uppercase tracking-wider">
                {tr(lang, {
                  de: 'Mobile Abstimmung läuft',
                  en: 'Mobile Voting Open',
                  fr: 'Vote mobile en cours',
                  ja: 'スマホ投票受付中',
                  it: 'Votazione mobile aperta',
                  es: 'Votación móvil abierta',
                })}
              </span>
            </div>

            <span className="font-mono text-2xl font-bold tabular-nums text-[#F3EFE6] sm:text-3xl">
              {roundVotes.length} / {digitalPlayers.length}{' '}
              {tr(lang, {
                de: 'Stimmen',
                en: 'Votes',
                fr: 'Votes',
                ja: '票',
                it: 'Voti',
                es: 'Votos',
              })}
            </span>
          </div>

          <h1 className="mt-4 font-display text-4xl leading-tight text-[#F3EFE6] sm:text-5xl">
            {tr(lang, {
              de: 'Jetzt auf dem Handy abstimmen!',
              en: 'Cast Your Vote on Your Phone!',
              fr: 'Votez sur votre téléphone !',
              ja: 'スマホで投票してください！',
              it: 'Vota sul tuo telefono!',
              es: '¡Vota desde tu teléfono!',
            })}
          </h1>

          <p className="mt-3 max-w-3xl text-xl text-[#E2DDD2] sm:text-2xl">
            {tr(lang, {
              de: 'Jeder Spieler wählt geheim einen Verdächtigen oder „Friedliches Dorf“. Sobald alle Stimmen eingegangen sind, erfolgt die Auswertung automatisch.',
              en: 'Each player secretly votes for a suspect or “Peaceful Village”. Evaluation runs automatically as soon as all votes arrive.',
              fr: 'Chaque joueur vote secrètement pour un suspect ou « Village paisible ». Le résultat s’affiche automatiquement dès que tous ont voté.',
              ja: '各自スマホで怪しい人、または「平和村」に秘密裏に投票します。全員の投票が揃うと自動で結果が判定されます。',
              it: 'Ogni giocatore vota in segreto un sospetto o “Villaggio Pacifico”. La valutazione parte automaticamente appena arrivano tutti i voti.',
              es: 'Cada jugador vota en secreto a un sospechoso o “Aldea Pacífica”. La evaluación se ejecuta automáticamente cuando llegan todos los votos.',
            })}
          </p>

          <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {digitalPlayers.map((p) => {
              const hasVoted = votedSlotIds.has(p.slotId);
              return (
                <div
                  key={p.slotId}
                  className={`flex items-center justify-between gap-3 border-2 px-5 py-4 ${
                    hasVoted
                      ? 'border-emerald-400/70 bg-emerald-500/15'
                      : 'border-[#E5D6B3]/25 bg-[#0F1524]'
                  }`}
                >
                  <span className="truncate font-display text-xl font-bold text-[#F3EFE6]">
                    {p.name}
                  </span>
                  {hasVoted ? (
                    <Check
                      className="h-6 w-6 shrink-0 text-emerald-400"
                      aria-hidden="true"
                    />
                  ) : (
                    <Vote
                      className="h-5 w-5 shrink-0 text-[#9AA6BC]/60"
                      aria-hidden="true"
                    />
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-9 flex flex-wrap items-center justify-end gap-4">
            <button
              type="button"
              onClick={() => {
                autoFinalizedRef.current = true;
                audioEngine.stopSpeech();
                onFinalizeDigitalVote?.();
              }}
              className="pixel-btn pixel-btn-primary inline-flex min-h-[68px] items-center justify-center gap-3 px-10 py-4 font-display text-xl whitespace-nowrap"
            >
              <span>
                {tr(lang, {
                  de: 'Abstimmung jetzt auswerten',
                  en: 'Evaluate Votes Now',
                  fr: 'Évaluer les votes maintenant',
                  ja: '今すぐ投票を集計する',
                  it: 'Valuta i voti ora',
                  es: 'Evaluar votos ahora',
                })}
              </span>
              <ArrowRight className="h-6 w-6" aria-hidden="true" />
            </button>
          </div>
        </div>
      </main>
    );
  }

  // STAGE 3: FLIP CARDS REVEAL STEP (Physical Mode)
  if (stage === 'FLIP_CARDS') {
    return (
      <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1440px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
        <div className="pixel-box pixel-box-gold grid items-center gap-8 p-7 sm:p-10 md:grid-cols-12 lg:gap-14 lg:p-14">
          <div className="flex justify-center md:col-span-5">
            <div className="pixel-box pixel-box-gold w-full max-w-[270px] p-2.5 sm:max-w-[330px] lg:max-w-[370px]">
              <RoleCardArt roleId="unknown" />
            </div>
          </div>

          <div className="flex flex-col items-center text-center md:col-span-7 md:items-start md:text-left">
            <p className="font-display text-lg text-[#D6B26E] sm:text-xl">
              {tr(lang, {
                de: 'Auflösung',
                en: 'Reveal',
                fr: 'Révélation',
                ja: '結果公開',
                it: 'Rivelazione',
                es: 'Revelación',
              })}
            </p>

            <h1 className="mt-2 font-display text-4xl leading-tight text-[#F3EFE6] sm:text-5xl lg:text-6xl">
              {tr(lang, {
                de: 'Karten umdrehen!',
                en: 'Flip Your Cards!',
                fr: 'Retournez vos cartes !',
                ja: 'カードを表にしてください！',
                it: 'Girate le carte!',
                es: '¡Dad la vuelta a las cartas!',
              })}
            </h1>

            <p className="mt-5 max-w-2xl text-xl leading-relaxed text-[#E2DDD2] sm:text-2xl lg:text-3xl">
              {tr(lang, {
                de: 'Alle Spieler drehen jetzt ihre Karten um und prüfen, ob ein Werwolf enttarnt wurde — bei Friedlichem Dorf deckt auch die 2 Karten in der Mitte auf.',
                en: 'All players flip their cards face-up now to check who was caught — for Peaceful Village, reveal the 2 center cards too.',
                fr: 'Tous les joueurs retournent leurs cartes pour voir qui a été démasqué — pour un Village paisible, révélez aussi les 2 cartes du centre.',
                ja: '全員カードを表にして誰が人狼だったか確認してください。平和村の場合は中央の2枚も公開します。',
                it: 'Tutti i giocatori girano le carte per verificare chi è stato scoperto — per il Villaggio Pacifico, rivelate anche le 2 carte centrali.',
                es: 'Todos los jugadores dan la vuelta a sus cartas para comprobar quién fue atrapado — en Aldea Pacífica, revelad también las 2 cartas del centro.',
              })}
            </p>

            <div className="mt-10 flex w-full flex-wrap items-center justify-center gap-5 md:justify-start">
              <button
                type="button"
                onClick={() => {
                  audioEngine.stopSpeech();
                  onProceedToOutcome();
                }}
                className="pixel-btn pixel-btn-primary inline-flex min-h-[68px] items-center justify-center gap-3 px-10 py-4 font-display text-lg sm:text-xl whitespace-nowrap"
              >
                <span>{copy.btnVoteNow}</span>
                <ArrowRight className="h-6 w-6" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={handleRestartVoteCountdown}
                className="pixel-btn inline-flex min-h-[68px] items-center justify-center gap-3 px-7 py-4 text-lg font-bold text-[#F3EFE6] sm:text-xl whitespace-nowrap"
              >
                <RotateCw className="h-6 w-6 text-[#D6B26E]" aria-hidden="true" />
                <span>
                  {tr(lang, {
                    de: 'Nochmal abstimmen (5s)',
                    en: 'Vote Again (5s)',
                    fr: 'Revoter (5s)',
                    ja: 'もう一度投票 (5秒)',
                    it: 'Vota di nuovo (5s)',
                    es: 'Votar de nuevo (5s)',
                  })}
                </span>
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  // STAGE 1 (DISCUSSION) & STAGE 2 (DIRECT 5s VOTE COUNTDOWN)
  const isVoting = stage === 'VOTE_COUNTDOWN';
  const progress = isVoting
    ? Math.max(0, Math.min(1, voteSeconds / VOTE_COUNTDOWN_START))
    : totalDuration > 0
    ? Math.max(0, Math.min(1, timeLeft / totalDuration))
    : 0;

  const radius = 122;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);
  const isUrgent = isVoting || timeLeft <= 30;
  const ringColor = isUrgent ? '#C93B34' : '#D6B26E';

  return (
    <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1440px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
      <div
        className={`pixel-box ${
          isUrgent ? 'pixel-box-crimson' : 'pixel-box-gold'
        } grid items-center gap-8 p-7 sm:p-10 md:grid-cols-12 lg:gap-14 lg:p-16`}
      >
        {/* Left: Massive Full-Scale Timer Ring */}
        <div className="flex flex-col items-center justify-center md:col-span-5">
          <div className="relative flex h-68 w-68 items-center justify-center sm:h-76 sm:w-76 lg:h-84 lg:w-84">
            <svg className="h-full w-full -rotate-90" viewBox="0 0 272 272" aria-hidden="true">
              <circle
                cx="136"
                cy="136"
                r={radius}
                fill="none"
                stroke="rgba(229, 214, 179, 0.14)"
                strokeWidth="14"
              />
              <circle
                cx="136"
                cy="136"
                r={radius}
                fill="none"
                stroke={ringColor}
                strokeWidth="14"
                strokeLinecap="butt"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-[stroke-dashoffset] duration-700 ease-linear"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
              {isVoting ? (
                <span className="font-display text-5xl font-bold text-[#C93B34] sm:text-6xl lg:text-7xl">
                  {voteSeconds === 0
                    ? tr(lang, {
                        de: 'ZEIGEN!',
                        en: 'POINT!',
                        fr: 'DÉSIGNEZ !',
                        ja: '指さし！',
                        it: 'INDICA!',
                        es: '¡SEÑALAD!',
                      })
                    : `${voteSeconds}s`}
                </span>
              ) : (
                <>
                  <span className="font-mono text-6xl font-bold tabular-nums text-[#F3EFE6] sm:text-7xl lg:text-8xl">
                    {formatClock(timeLeft)}
                  </span>
                  {isPaused && (
                    <span className="mt-2 font-display text-lg text-[#D6B26E]">
                      {tr(lang, {
                        de: 'Pausiert',
                        en: 'Paused',
                        fr: 'En pause',
                        ja: '一時停止',
                        it: 'In pausa',
                        es: 'En pausa',
                      })}
                    </span>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right: Large Title, Clear Prompt & Giant Pixel Controls */}
        <div className="flex flex-col items-center text-center md:col-span-7 md:items-start md:text-left">
          <h1 className="font-display text-4xl leading-tight text-[#F3EFE6] sm:text-5xl lg:text-6xl">
            {isVoting
              ? tr(lang, {
                  de: 'Abstimmung!',
                  en: 'Vote Now!',
                  fr: 'Votez !',
                  ja: '投票！',
                  it: 'Votate!',
                  es: '¡A votar!',
                })
              : copy.dayTitle}
          </h1>

          <p className="mt-5 max-w-2xl text-xl leading-relaxed text-[#E2DDD2] sm:text-2xl lg:text-3xl">
            {isVoting
              ? tr(lang, {
                  de: 'Macht euch bereit — bei 0 zeigen alle gleichzeitig auf ihren Verdächtigen!',
                  en: 'Get ready — at 0 everyone points simultaneously at their suspect!',
                  fr: 'Préparez-vous — à 0, tout le monde désigne son suspect en même temps !',
                  ja: '準備してください — 0の合図で全員同時に怪しい人を指さします！',
                  it: 'Preparatevi — allo 0 tutti indicano contemporaneamente il proprio sospetto!',
                  es: 'Preparaos — ¡al llegar a 0, todos señalan a la vez a su sospechoso!',
                })
              : tr(lang, {
                  de: 'Findet gemeinsam den Werwolf. Keine Karten ansehen!',
                  en: 'Discuss and find the Werewolf. No peeking at cards!',
                  fr: 'Discutez pour trouver le Loup-Garou. Ne regardez pas les cartes !',
                  ja: '話し合って人狼を見つけましょう。カードを見てはいけません！',
                  it: 'Discutete per trovare il Lupo Mannaro. Non sbirciate le carte!',
                  es: 'Debatid para encontrar al Hombre Lobo. ¡Sin mirar las cartas!',
                })}
          </p>

          {!isVoting ? (
            <div className="mt-10 flex w-full flex-wrap items-center justify-center gap-4 md:justify-start">
              <button
                type="button"
                onClick={handleSetTimeToZero}
                className="pixel-btn pixel-btn-primary inline-flex min-h-[68px] items-center justify-center gap-3 px-9 py-4 font-display text-lg sm:text-xl whitespace-nowrap"
              >
                <FastForward className="h-6 w-6" aria-hidden="true" />
                <span>
                  {playMode === 'DIGITAL'
                    ? tr(lang, {
                        de: 'Abstimmung auf Handys starten',
                        en: 'Start Mobile Voting',
                        fr: 'Lancer le vote mobile',
                        ja: 'スマホ投票を開始',
                        it: 'Avvia votazione mobile',
                        es: 'Iniciar votación móvil',
                      })
                    : copy.btnZeroTime}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setIsPaused((prev) => !prev)}
                className="pixel-btn inline-flex min-h-[68px] items-center justify-center gap-2.5 px-7 py-4 text-lg font-bold text-[#F3EFE6] sm:text-xl whitespace-nowrap"
              >
                {isPaused ? (
                  <>
                    <Play className="h-6 w-6 text-[#D6B26E]" aria-hidden="true" />
                    <span>{copy.resume}</span>
                  </>
                ) : (
                  <>
                    <Pause className="h-6 w-6 text-[#D6B26E]" aria-hidden="true" />
                    <span>{copy.pause}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleAddThirtySec}
                className="pixel-btn pixel-btn-outline-gold inline-flex min-h-[68px] items-center justify-center gap-2 px-6 py-4 font-display text-lg text-[#F3EFE6] sm:text-xl whitespace-nowrap"
              >
                <Plus className="h-6 w-6 text-[#D6B26E]" aria-hidden="true" />
                <span>+30s</span>
              </button>
            </div>
          ) : (
            <div className="mt-10">
              <button
                type="button"
                onClick={() => {
                  audioEngine.stopSpeech();
                  setStage('FLIP_CARDS');
                }}
                className="pixel-btn inline-flex min-h-[62px] items-center justify-center gap-3 px-8 py-4 text-lg font-bold text-[#E2DDD2] hover:text-[#F3EFE6] sm:text-xl whitespace-nowrap"
              >
                <span>
                  {tr(lang, {
                    de: 'Direkt zu Karten umdrehen →',
                    en: 'Skip to Flip Cards →',
                    fr: 'Passer au retournement des cartes →',
                    ja: 'カード公開へ進む →',
                    it: 'Vai a girare le carte →',
                    es: 'Ir a dar la vuelta a las cartas →',
                  })}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
