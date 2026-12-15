import { Compass, Play, Users } from 'lucide-react';
import { useState } from 'react';
import { UI_COPY } from '../data/gameData';
import { GameMode, Language, SessionStats } from '../types/game';
import { audioEngine } from '../utils/audioEngine';
import { tr } from '../utils/i18n';

const OFFICIAL_STYLE_LOGO_SRC = '/assets/aistudio/pic1773549_62a5537f.png';
const GNOSIA_LOGO_SRC = '/images/gnosia-logo.png?v=2';

interface SplashScreenProps {
  gameMode: GameMode;
  lang: Language;
  soundEnabled: boolean;
  stats: SessionStats;
  onStartDirect: () => void;
  onStartGuided: () => void;
  onStartGnosia: () => void;
}

export function SplashScreen({
  gameMode,
  lang,
  soundEnabled,
  stats,
  onStartDirect,
  onStartGuided,
  onStartGnosia,
}: SplashScreenProps) {
  const copy = UI_COPY[lang];
  const [logoError, setLogoError] = useState(false);

  if (gameMode === 'GNOSIA') {
    return (
      <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1440px] flex-col items-center justify-center px-5 pt-20 pb-8 text-center sm:px-8">
        {/* Large Official Gnosia Logo */}
        <div className="w-full max-w-3xl">
          <img
            src={GNOSIA_LOGO_SRC}
            alt="Gnosia"
            className="mx-auto max-h-[40dvh] w-full object-contain drop-shadow-[0_10px_28px_rgba(15,36,64,0.12)]"
          />
        </div>

        {/* Supported Player Count */}
        <p className="mt-5 inline-flex flex-wrap items-center justify-center gap-2.5 font-display text-lg font-bold tracking-wide text-[#0F2440] sm:text-2xl">
          <Users className="h-6 w-6 shrink-0 text-[#0284C7]" aria-hidden="true" />
          <span>
            {tr(lang, {
              de: '4–8 Spieler (Karten) · 4–12 Spieler (Digitalmodus)',
              en: '4–8 Players (Cards) · 4–12 Players (Digital Mode)',
              fr: '4–8 joueurs (Cartes) · 4–12 joueurs (Mode numérique)',
              ja: '4〜8人（カード） · 4〜12人（デジタルモード）',
              it: '4–8 giocatori (Carte) · 4–12 giocatori (Digitale)',
              es: '4–8 jugadores (Cartas) · 4–12 jugadores (Modo digital)',
            })}
          </span>
        </p>

        {/* Single Clean Start Button */}
        <div className="mt-8 flex w-full max-w-xl items-center justify-center">
          <button
            type="button"
            onClick={() => {
              audioEngine.unlock();
              onStartGnosia();
            }}
            className="pixel-btn pixel-btn-cyan inline-flex min-h-[78px] min-w-[280px] items-center justify-center gap-3.5 px-12 py-5 font-display text-2xl font-bold whitespace-nowrap sm:text-3xl"
          >
            <Play className="h-7 w-7 fill-current text-[#38BDF8]" aria-hidden="true" />
            <span>{copy.btnStart}</span>
          </button>
        </div>

        {!soundEnabled && (
          <div className="mt-7 text-lg text-[#C93B34]">{copy.soundMutedHint}</div>
        )}
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1440px] flex-col items-center justify-center px-5 pt-20 pb-8 text-center sm:px-8">
      {/* Large full-presence Original One Night Werewolf Pixel Logo */}
      <div className="w-full max-w-4xl">
        {!logoError ? (
          <img
            src={OFFICIAL_STYLE_LOGO_SRC}
            alt="Akihisa Okui's One Night Werewolf — ワンナイト人狼"
            onError={() => setLogoError(true)}
            className="mx-auto max-h-[46dvh] w-full object-contain [image-rendering:pixelated] drop-shadow-[0_10px_28px_rgba(7,12,30,0.65)]"
          />
        ) : (
          <div className="py-10">
            <p className="font-display text-xl tracking-widest text-[#D6B26E]">
              AKIHISA OKUI&apos;S · ワンナイト人狼
            </p>
            <h1 className="mt-4 font-display text-5xl font-bold text-[#F3EFE6] sm:text-7xl">
              ONE NIGHT WEREWOLF
            </h1>
          </div>
        )}
      </div>

      {/* Supported Player Count */}
      <p className="mt-5 inline-flex flex-wrap items-center justify-center gap-2.5 font-display text-lg font-bold tracking-wide text-[#F3EFE6] drop-shadow-[0_2px_0_rgba(7,12,30,0.92)] sm:text-2xl">
        <Users className="h-6 w-6 shrink-0 text-[#FDE68A]" aria-hidden="true" />
        <span>
          {tr(lang, {
            de: '3–7 Spieler · Mit Karten & Digitalmodus (QR)',
            en: '3–7 Players · Physical Cards & Digital Mode (QR)',
            fr: '3–7 joueurs · Cartes physiques & Mode numérique (QR)',
            ja: '3〜7人 · カード＆デジタルモード（QR）',
            it: '3–7 giocatori · Carte fisiche e Modalità digitale (QR)',
            es: '3–7 jugadores · Cartas físicas y Modo digital (QR)',
          })}
        </span>
      </p>

      {/* Primary One Night Werewolf CTAs */}
      <div className="mt-7 flex w-full max-w-3xl flex-wrap items-center justify-center gap-5 sm:gap-7">
        <button
          type="button"
          onClick={() => {
            audioEngine.unlock();
            onStartDirect();
          }}
          className="pixel-btn pixel-btn-primary inline-flex min-h-[74px] min-w-[230px] flex-1 items-center justify-center gap-3 px-10 py-5 font-display text-2xl font-bold whitespace-nowrap sm:flex-none sm:text-3xl"
        >
          <Play className="h-7 w-7 fill-current" aria-hidden="true" />
          <span>{copy.btnStart}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            audioEngine.unlock();
            onStartGuided();
          }}
          className="pixel-btn pixel-btn-outline-gold inline-flex min-h-[74px] min-w-[270px] flex-1 items-center justify-center gap-3 px-10 py-5 font-display text-2xl font-bold whitespace-nowrap sm:flex-none sm:text-3xl"
        >
          <Compass className="h-7 w-7 text-[#D6B26E]" aria-hidden="true" />
          <span>{copy.btnGuidedStart}</span>
        </button>
      </div>

      {(stats.roundsPlayed > 0 || !soundEnabled) && (
        <div className="mt-7 flex flex-wrap items-center justify-center gap-6 text-lg font-semibold text-[#F3EFE6] drop-shadow-[0_2px_0_rgba(7,12,30,0.9)]">
          {stats.roundsPlayed > 0 && (
            <span className="font-display tabular-nums">
              {stats.roundsPlayed} {copy.roundsLabel}
            </span>
          )}
          {!soundEnabled && (
            <span className="text-[#FCA5A5]">{copy.soundMutedHint}</span>
          )}
        </div>
      )}
    </main>
  );
}
