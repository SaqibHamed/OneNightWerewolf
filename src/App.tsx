/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { CrewStatusDrawer } from './components/CrewStatusDrawer';
import { DawnConfirmView } from './components/DawnConfirmView';
import { DayPhaseView } from './components/DayPhaseView';
import { FloatingControls } from './components/FloatingControls';
import { GnosiaModeView } from './components/GnosiaModeView';
import { GnosiaPhoneClientView } from './components/GnosiaPhoneClientView';
import { LayoutModal } from './components/LayoutModal';
import { NightPhaseView } from './components/NightPhaseView';
import { OutcomeAndSummaryView } from './components/OutcomeAndSummaryView';
import { RoleGuideDrawer } from './components/RoleGuideDrawer';
import { SetupFlow } from './components/SetupFlow';
import { SplashScreen } from './components/SplashScreen';
import {
  GameMode,
  GameScreen,
  GnosiaCycleLogEntry,
  GnosiaPlayer,
  Language,
  OutcomeType,
  RoleId,
  SessionStats,
} from './types/game';
import { audioEngine } from './utils/audioEngine';

const STORAGE_KEY_STATS = 'onw_helper_stats_v1';
const STORAGE_KEY_PREFS = 'onw_helper_prefs_v2';

const DEFAULT_STATS: SessionStats = {
  roundsPlayed: 0,
  villageWins: 0,
  werewolfWins: 0,
  peacefulVillage: 0,
};

function loadStats(): SessionStats {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_STATS);
    if (!raw) return DEFAULT_STATS;
    const parsed = JSON.parse(raw) as Partial<SessionStats>;
    return {
      roundsPlayed: Number(parsed.roundsPlayed) || 0,
      villageWins: Number(parsed.villageWins) || 0,
      werewolfWins: Number(parsed.werewolfWins) || 0,
      peacefulVillage: Number(parsed.peacefulVillage) || 0,
    };
  } catch {
    return DEFAULT_STATS;
  }
}

function loadPrefs(): {
  lang: Language;
  soundEnabled: boolean;
  playerCount: number;
  nightPhaseSeconds: number;
} {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_PREFS);
    if (!raw) {
      return { lang: 'de', soundEnabled: true, playerCount: 4, nightPhaseSeconds: 10 };
    }
    const parsed = JSON.parse(raw);
    return {
      lang: parsed.lang === 'en' ? 'en' : 'de',
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      playerCount:
        typeof parsed.playerCount === 'number' && parsed.playerCount >= 3 && parsed.playerCount <= 7
          ? parsed.playerCount
          : 4,
      nightPhaseSeconds:
        typeof parsed.nightPhaseSeconds === 'number' && parsed.nightPhaseSeconds >= 10
          ? parsed.nightPhaseSeconds
          : 10,
    };
  } catch {
    return { lang: 'de', soundEnabled: true, playerCount: 4, nightPhaseSeconds: 10 };
  }
}

export default function App() {
  const initialPrefs = loadPrefs();

  const [gameMode, setGameMode] = useState<GameMode>('ONE_NIGHT');
  const [screen, setScreen] = useState<GameScreen>('SPLASH');
  const [guidedMode, setGuidedMode] = useState(false);
  const [lang, setLang] = useState<Language>(initialPrefs.lang);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(initialPrefs.soundEnabled);
  const [playerCount, setPlayerCount] = useState<number>(initialPrefs.playerCount);
  const [nightPhaseSeconds, setNightPhaseSeconds] = useState<number>(initialPrefs.nightPhaseSeconds);
  const [selectedOutcome, setSelectedOutcome] = useState<OutcomeType | null>(null);
  const [roundNonce, setRoundNonce] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const [rolesOpen, setRolesOpen] = useState(false);
  const [highlightedRole, setHighlightedRole] = useState<RoleId | null>(null);
  const [layoutModalOpen, setLayoutModalOpen] = useState(false);
  const [stats, setStats] = useState<SessionStats>(loadStats);

  // Active Gnosia Crewstatus drawer & session abort state
  const [crewStatusOpen, setCrewStatusOpen] = useState(false);
  const [gnosiaCrewActive, setGnosiaCrewActive] = useState(false);
  const [gnosiaCanAbort, setGnosiaCanAbort] = useState(false);
  const [gnosiaAbortNonce, setGnosiaAbortNonce] = useState(0);
  const [gnosiaCrewPlayers, setGnosiaCrewPlayers] = useState<GnosiaPlayer[]>([]);
  const [gnosiaCrewLog, setGnosiaCrewLog] = useState<GnosiaCycleLogEntry[]>([]);

  // Check if opened via Smartphone QR Code link (?room=<roomId>)
  const [phoneRoomId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const r = params.get('room');
    return r && /^[a-zA-Z0-9_-]{12,64}$/.test(r) ? r : null;
  });

  const handleCrewStatusChange = useCallback(
    (
      active: boolean,
      players: GnosiaPlayer[],
      cycleLog: GnosiaCycleLogEntry[],
      canAbort = false
    ) => {
      setGnosiaCrewActive(active);
      setGnosiaCanAbort(canAbort);
      setGnosiaCrewPlayers(players);
      setGnosiaCrewLog(cycleLog);
      if (!active) {
        setCrewStatusOpen(false);
      }
    },
    []
  );

  useEffect(() => {
    const syncFullscreen = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  const enterFullscreenSafely = useCallback(() => {
    if (typeof document === 'undefined' || document.fullscreenElement) return;
    const root = document.documentElement;
    if (typeof root.requestFullscreen === 'function') {
      root.requestFullscreen().catch(() => {
        // Ignore when browser or iframe blocks programmatic fullscreen
      });
    }
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (typeof document === 'undefined') return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      enterFullscreenSafely();
    }
  }, [enterFullscreenSafely]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY_PREFS,
        JSON.stringify({ lang, soundEnabled, playerCount, nightPhaseSeconds })
      );
    } catch {
      // Ignore storage quota issues
    }
  }, [lang, soundEnabled, playerCount, nightPhaseSeconds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_STATS, JSON.stringify(stats));
    } catch {
      // Ignore storage quota issues
    }
  }, [stats]);

  const handleGoHome = () => {
    audioEngine.stopAllSfx();
    audioEngine.stopSpeech();
    setCrewStatusOpen(false);
    setGnosiaCrewActive(false);
    setGnosiaCanAbort(false);
    setScreen('SPLASH');
    setSelectedOutcome(null);
  };

  const handleSwitchMode = (nextMode: GameMode) => {
    audioEngine.stopAllSfx();
    audioEngine.stopSpeech();
    setCrewStatusOpen(false);
    setGnosiaCrewActive(false);
    setGnosiaCanAbort(false);
    setGameMode(nextMode);
    setGuidedMode(false);
    setSelectedOutcome(null);
    setScreen('SPLASH');
  };

  const handleStartDirect = () => {
    enterFullscreenSafely();
    setGameMode('ONE_NIGHT');
    setGuidedMode(false);
    setSelectedOutcome(null);
    setScreen('SETUP');
  };

  const handleStartGuided = () => {
    enterFullscreenSafely();
    setGameMode('ONE_NIGHT');
    setGuidedMode(true);
    setSelectedOutcome(null);
    setScreen('SETUP');
  };

  const handleStartGnosia = () => {
    enterFullscreenSafely();
    setGameMode('GNOSIA');
    setGuidedMode(false);
    setSelectedOutcome(null);
    setScreen('SETUP');
  };

  const handleStartNight = () => {
    setRoundNonce((prev) => prev + 1);
    setScreen('NIGHT');
  };

  const handleSelectOutcome = (outcome: OutcomeType) => {
    setSelectedOutcome(outcome);
    setStats((prev) => ({
      roundsPlayed: prev.roundsPlayed + 1,
      villageWins: prev.villageWins + (outcome === 'WEREWOLVES_DEFEATED' ? 1 : 0),
      werewolfWins: prev.werewolfWins + (outcome === 'WEREWOLVES_WIN' ? 1 : 0),
      peacefulVillage: prev.peacefulVillage + (outcome === 'PEACEFUL_VILLAGE' ? 1 : 0),
    }));
    setScreen('SUMMARY');
  };

  const handleReplaySamePlayers = () => {
    audioEngine.stopSpeech();
    setSelectedOutcome(null);
    setRoundNonce((prev) => prev + 1);
    setScreen('DEAL_AND_LAYOUT');
  };

  const handleChangePlayers = () => {
    audioEngine.stopSpeech();
    setSelectedOutcome(null);
    setRoundNonce((prev) => prev + 1);
    setScreen('SETUP');
  };

  const handleInspectRole = (roleId: RoleId) => {
    setHighlightedRole(roleId);
    setRolesOpen(true);
  };

  // Dedicated Mobile Smartphone Client View when scanning a Gnosia QR Code
  if (phoneRoomId) {
    return (
      <GnosiaPhoneClientView
        roomId={phoneRoomId}
        lang={lang}
        onToggleLang={() => setLang((prev) => (prev === 'de' ? 'en' : 'de'))}
      />
    );
  }

  const crewAliveCount = gnosiaCrewPlayers.filter((p) => p.status === 'ALIVE').length;

  return (
    <div
      className={`min-h-[100dvh] ${
        gameMode === 'GNOSIA'
          ? 'theme-gnosia text-[#0F2440]'
          : 'bg-[#090D16] text-[#F3EFE6]'
      }`}
    >
      <FloatingControls
        gameMode={gameMode}
        screen={screen}
        lang={lang}
        soundEnabled={soundEnabled}
        isFullscreen={isFullscreen}
        showCrewStatus={gnosiaCrewActive}
        canAbortSession={gnosiaCanAbort}
        crewAliveCount={crewAliveCount}
        crewTotalCount={gnosiaCrewPlayers.length}
        onGoHome={handleGoHome}
        onSwitchMode={handleSwitchMode}
        onOpenRoles={() => {
          setHighlightedRole(null);
          setRolesOpen(true);
        }}
        onOpenCrewStatus={() => setCrewStatusOpen(true)}
        onAbortSession={() => setGnosiaAbortNonce((prev) => prev + 1)}
        onOpenLayout={() => setLayoutModalOpen(true)}
        onToggleSound={() => {
          audioEngine.unlock();
          setSoundEnabled((prev) => {
            const next = !prev;
            if (!next) {
              audioEngine.stopAllSfx();
              audioEngine.stopSpeech();
            }
            return next;
          });
        }}
        onToggleFullscreen={handleToggleFullscreen}
        onToggleLang={() => setLang((prev) => (prev === 'de' ? 'en' : 'de'))}
      />

      {screen === 'SPLASH' && (
        <SplashScreen
          gameMode={gameMode}
          lang={lang}
          soundEnabled={soundEnabled}
          stats={stats}
          onStartDirect={handleStartDirect}
          onStartGuided={handleStartGuided}
          onStartGnosia={handleStartGnosia}
        />
      )}

      {gameMode === 'GNOSIA' && screen !== 'SPLASH' && (
        <GnosiaModeView
          lang={lang}
          soundEnabled={soundEnabled}
          abortRequestNonce={gnosiaAbortNonce}
          onBackToSplash={handleGoHome}
          onInspectRole={handleInspectRole}
          onCrewStatusChange={handleCrewStatusChange}
        />
      )}

      {gameMode === 'ONE_NIGHT' && (screen === 'SETUP' || screen === 'DEAL_AND_LAYOUT') && (
        <SetupFlow
          key={`setup-${roundNonce}-${screen}`}
          mode={screen}
          guided={guidedMode}
          lang={lang}
          soundEnabled={soundEnabled}
          playerCount={playerCount}
          nightPhaseSeconds={nightPhaseSeconds}
          onSelectPlayers={setPlayerCount}
          onChangeNightSeconds={setNightPhaseSeconds}
          onContinueToDeal={() => setScreen('DEAL_AND_LAYOUT')}
          onBackToSetup={() => setScreen('SETUP')}
          onBackToSplash={handleGoHome}
          onStartNight={handleStartNight}
          onInspectRole={handleInspectRole}
        />
      )}

      {gameMode === 'ONE_NIGHT' && screen === 'NIGHT' && (
        <NightPhaseView
          key={`night-${roundNonce}`}
          guided={guidedMode}
          lang={lang}
          soundEnabled={soundEnabled}
          nightPhaseSeconds={nightPhaseSeconds}
          onNightComplete={() => setScreen('DAWN_CONFIRM')}
        />
      )}

      {gameMode === 'ONE_NIGHT' && screen === 'DAWN_CONFIRM' && (
        <DawnConfirmView
          lang={lang}
          soundEnabled={soundEnabled}
          onConfirmStartDay={() => setScreen('DAY')}
        />
      )}

      {gameMode === 'ONE_NIGHT' && screen === 'DAY' && (
        <DayPhaseView
          key={`day-${roundNonce}`}
          lang={lang}
          soundEnabled={soundEnabled}
          playerCount={playerCount}
          onProceedToOutcome={() => setScreen('OUTCOME')}
        />
      )}

      {gameMode === 'ONE_NIGHT' && (screen === 'OUTCOME' || screen === 'SUMMARY') && (
        <OutcomeAndSummaryView
          mode={screen}
          lang={lang}
          selectedOutcome={selectedOutcome}
          stats={stats}
          playerCount={playerCount}
          onSelectOutcome={handleSelectOutcome}
          onReplaySamePlayers={handleReplaySamePlayers}
          onChangePlayers={handleChangePlayers}
        />
      )}

      <RoleGuideDrawer
        open={rolesOpen}
        gameMode={gameMode}
        highlightedRole={highlightedRole}
        lang={lang}
        onClose={() => setRolesOpen(false)}
      />

      <CrewStatusDrawer
        open={crewStatusOpen}
        lang={lang}
        players={gnosiaCrewPlayers}
        cycleLog={gnosiaCrewLog}
        onClose={() => setCrewStatusOpen(false)}
      />

      <LayoutModal
        open={layoutModalOpen}
        playerCount={playerCount}
        lang={lang}
        onClose={() => setLayoutModalOpen(false)}
      />
    </div>
  );
}
