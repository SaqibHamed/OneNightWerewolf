import { BookOpen, Home, LayoutGrid, Maximize2, Minimize2, Users, Volume2, VolumeX, XOctagon } from 'lucide-react';
import { UI_COPY } from '../data/gameData';
import { GameMode, GameScreen, Language } from '../types/game';
import { tr } from '../utils/i18n';
import { LanguageDropdown } from './LanguageDropdown';

interface FloatingControlsProps {
  gameMode: GameMode;
  screen: GameScreen;
  lang: Language;
  soundEnabled: boolean;
  isFullscreen: boolean;
  showCrewStatus?: boolean;
  canAbortSession?: boolean;
  crewAliveCount?: number;
  crewTotalCount?: number;
  onGoHome: () => void;
  onSwitchMode: (mode: GameMode) => void;
  onOpenRoles: () => void;
  onOpenCrewStatus?: () => void;
  onAbortSession?: () => void;
  onOpenLayout: () => void;
  onToggleSound: () => void;
  onToggleFullscreen: () => void;
  onSelectLang: (lang: Language) => void;
}

export function FloatingControls({
  gameMode,
  screen,
  lang,
  soundEnabled,
  isFullscreen,
  showCrewStatus = false,
  canAbortSession = false,
  crewAliveCount = 0,
  crewTotalCount = 0,
  onGoHome,
  onSwitchMode,
  onOpenRoles,
  onOpenCrewStatus,
  onAbortSession,
  onOpenLayout,
  onToggleSound,
  onToggleFullscreen,
  onSelectLang,
}: FloatingControlsProps) {
  const copy = UI_COPY[lang];
  const isGnosia = gameMode === 'GNOSIA';

  const homeLabel = tr(lang, {
    de: 'Startseite',
    en: 'Home',
    fr: 'Accueil',
    ja: 'ホーム',
    it: 'Home',
    es: 'Inicio',
  });

  const abortTitle = tr(lang, {
    de: 'Spielrunde abbrechen (Gnosia gewinnen)',
    en: 'Abort Session (Gnosia Win)',
    fr: 'Interrompre la partie',
    ja: 'セッションを中断',
    it: 'Interrompi partita',
    es: 'Interrumpir partida',
  });

  const abortLabel = tr(lang, {
    de: 'Abbrechen',
    en: 'Abort',
    fr: 'Arrêter',
    ja: '中断',
    it: 'Interrompi',
    es: 'Abortar',
  });

  const crewStatusLabel = tr(lang, {
    de: 'Crewstatus',
    en: 'Crew Status',
    fr: 'Équipage',
    ja: '乗員状況',
    it: 'Equipaggio',
    es: 'Tripulación',
  });

  return (
    <>
      {/* Top-Left: Home (off splash) OR Mode Switch Button (only on splash) */}
      <div className="fixed left-4 top-4 z-30 flex items-center gap-2.5 sm:left-6 sm:top-5">
        {screen !== 'SPLASH' ? (
          <button
            type="button"
            onClick={onGoHome}
            aria-label={homeLabel}
            title={homeLabel}
            className="pixel-btn inline-flex h-13 w-13 items-center justify-center text-[#F3EFE6]"
          >
            <Home className="h-5 w-5" aria-hidden="true" />
          </button>
        ) : isGnosia ? (
          <button
            type="button"
            onClick={() => onSwitchMode('ONE_NIGHT')}
            className="pixel-btn pixel-btn-outline-gold inline-flex h-13 items-center justify-center px-5 font-display text-sm font-bold text-[#F3EFE6] whitespace-nowrap sm:text-base"
          >
            One Night Werewolf
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onSwitchMode('GNOSIA')}
            className="pixel-btn pixel-btn-cyan inline-flex h-13 items-center justify-center px-5 font-display text-sm font-bold whitespace-nowrap sm:text-base"
          >
            Gnosia
          </button>
        )}
      </div>

      {/* Top-Right: Crewstatus & Abort (active Gnosia), Roles, Layout (One Night), Sound, Fullscreen, Language Dropdown */}
      <div className="fixed right-4 top-4 z-30 flex items-center gap-2.5 sm:right-6 sm:top-5">
        {isGnosia && screen !== 'SPLASH' && canAbortSession && onAbortSession && (
          <button
            type="button"
            onClick={onAbortSession}
            title={abortTitle}
            className="pixel-btn pixel-btn-primary inline-flex h-13 items-center gap-2 px-4 text-base font-bold whitespace-nowrap sm:px-5 sm:text-lg"
          >
            <XOctagon className="h-5 w-5" aria-hidden="true" />
            <span className="hidden sm:inline">{abortLabel}</span>
          </button>
        )}

        {isGnosia && screen !== 'SPLASH' && showCrewStatus && onOpenCrewStatus && (
          <button
            type="button"
            onClick={onOpenCrewStatus}
            className="pixel-btn pixel-btn-cyan inline-flex h-13 items-center gap-2 px-4 text-base font-bold whitespace-nowrap sm:px-5 sm:text-lg"
          >
            <Users className="h-5 w-5" aria-hidden="true" />
            <span>{crewStatusLabel}</span>
            {crewTotalCount > 0 && (
              <span className="font-mono text-sm opacity-90">
                ({crewAliveCount}/{crewTotalCount})
              </span>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={onOpenRoles}
          className="pixel-btn pixel-btn-outline-gold inline-flex h-13 items-center gap-2 px-5 text-base font-bold text-[#F3EFE6] whitespace-nowrap sm:text-lg"
        >
          <BookOpen className="h-5 w-5 text-[#D6B26E]" aria-hidden="true" />
          <span>{copy.navRoles}</span>
        </button>

        {!isGnosia && (
          <button
            type="button"
            onClick={onOpenLayout}
            aria-label={copy.navLayout}
            title={copy.navLayout}
            className="pixel-btn inline-flex h-13 w-13 items-center justify-center text-[#F3EFE6]"
          >
            <LayoutGrid className="h-5 w-5" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          onClick={onToggleSound}
          aria-pressed={soundEnabled}
          aria-label={soundEnabled ? copy.navSoundOn : copy.navSoundOff}
          title={soundEnabled ? copy.navSoundOn : copy.navSoundOff}
          className="pixel-btn inline-flex h-13 w-13 items-center justify-center"
        >
          {soundEnabled ? (
            <Volume2 className="h-5 w-5 text-[#D6B26E]" aria-hidden="true" />
          ) : (
            <VolumeX className="h-5 w-5 text-[#C93B34]" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-pressed={isFullscreen}
          aria-label={isFullscreen ? copy.navExitFullscreen : copy.navFullscreen}
          title={isFullscreen ? copy.navExitFullscreen : copy.navFullscreen}
          className="pixel-btn inline-flex h-13 w-13 items-center justify-center text-[#F3EFE6]"
        >
          {isFullscreen ? (
            <Minimize2 className="h-5 w-5 text-[#D6B26E]" aria-hidden="true" />
          ) : (
            <Maximize2 className="h-5 w-5" aria-hidden="true" />
          )}
        </button>

        <LanguageDropdown
          lang={lang}
          onSelectLang={onSelectLang}
          tone={isGnosia ? 'gnosia' : 'onw'}
        />
      </div>
    </>
  );
}
