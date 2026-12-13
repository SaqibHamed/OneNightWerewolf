/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import QRCode from 'qrcode';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CrewStatusDrawer } from './components/CrewStatusDrawer';
import { DawnConfirmView } from './components/DawnConfirmView';
import { DayPhaseView } from './components/DayPhaseView';
import { FloatingControls } from './components/FloatingControls';
import { GnosiaModeView } from './components/GnosiaModeView';
import { GnosiaPhoneClientView } from './components/GnosiaPhoneClientView';
import { LayoutModal } from './components/LayoutModal';
import { NightPhaseView } from './components/NightPhaseView';
import { OnwPhoneClientView } from './components/OnwPhoneClientView';
import { OutcomeAndSummaryView } from './components/OutcomeAndSummaryView';
import { RoleGuideDrawer } from './components/RoleGuideDrawer';
import { SetupFlow } from './components/SetupFlow';
import { SplashScreen } from './components/SplashScreen';
import { getDeckComposition } from './data/gameData';
import { getPublicJoinBaseUrl, shuffleList } from './services/gnosiaRoomService';
import {
  computeOnwEvaluation,
  createOnwRoom,
  generateOnwRoomId,
  OnwDigitalEvaluation,
  OnwRoomDoc,
  OnwRoomNightStep,
  OnwRoomPlayerDoc,
  OnwRoomVoteDoc,
  subscribeOnwPlayers,
  subscribeOnwRoom,
  subscribeOnwVotes,
  updateOnwPlayerByHost,
  updateOnwRoom,
} from './services/onwRoomService';
import {
  GameMode,
  GameScreen,
  GnosiaCycleLogEntry,
  GnosiaPlayer,
  Language,
  OutcomeType,
  PlayMode,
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
        typeof parsed.playerCount === 'number' && parsed.playerCount >= 2 && parsed.playerCount <= 7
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
  const [onwPlayMode, setOnwPlayMode] = useState<PlayMode>('PHYSICAL');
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
  const [gnosiaPlayMode, setGnosiaPlayMode] = useState<PlayMode>('PHYSICAL');
  const [gnosiaCrewActive, setGnosiaCrewActive] = useState(false);
  const [gnosiaCanAbort, setGnosiaCanAbort] = useState(false);
  const [gnosiaAbortNonce, setGnosiaAbortNonce] = useState(0);
  const [gnosiaCrewPlayers, setGnosiaCrewPlayers] = useState<GnosiaPlayer[]>([]);
  const [gnosiaCrewLog, setGnosiaCrewLog] = useState<GnosiaCycleLogEntry[]>([]);

  // One Night Werewolf Digital Mode (QR) Host State
  const [onwRoomId, setOnwRoomId] = useState<string | null>(null);
  const [onwRoomReady, setOnwRoomReady] = useState(false);
  const [onwRoom, setOnwRoom] = useState<OnwRoomDoc | null>(null);
  const [onwPlayers, setOnwPlayers] = useState<OnwRoomPlayerDoc[]>([]);
  const [onwVotes, setOnwVotes] = useState<OnwRoomVoteDoc[]>([]);
  const [onwQrDataUrl, setOnwQrDataUrl] = useState('');
  const [onwJoinUrl, setOnwJoinUrl] = useState('');
  const [onwRoundNumber, setOnwRoundNumber] = useState(1);
  const [onwDigitalBusy, setOnwDigitalBusy] = useState(false);
  const [onwDigitalError, setOnwDigitalError] = useState<string | null>(null);
  const [onwDigitalEvaluation, setOnwDigitalEvaluation] = useState<OnwDigitalEvaluation | null>(
    null
  );
  const [onwActiveNightStep, setOnwActiveNightStep] = useState<OnwRoomNightStep>('NONE');

  // Check if opened via Gnosia Smartphone QR Code link (?room=<roomId>)
  const [phoneRoomId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const r = params.get('room');
    return r && /^[a-zA-Z0-9_-]{12,64}$/.test(r) ? r : null;
  });

  // Check if opened via One Night Werewolf Digital Mode QR link (?onw=<roomId>)
  const [onwPhoneRoomId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const r = params.get('onw');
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

  // Subscribe to ONW Digital Mode room/players/votes once parent doc exists
  useEffect(() => {
    if (!onwRoomId || !onwRoomReady) return;
    let active = true;
    let retryTimer: number | null = null;
    let unsubRoom = () => {};
    let unsubPlayers = () => {};
    let unsubVotes = () => {};

    const attach = () => {
      if (!active) return;
      unsubRoom();
      unsubPlayers();
      unsubVotes();
      unsubRoom = subscribeOnwRoom(onwRoomId, (docData) => {
        if (docData) setOnwRoom(docData);
      });
      unsubPlayers = subscribeOnwPlayers(
        onwRoomId,
        (list) => setOnwPlayers(list),
        () => {
          if (active && retryTimer === null) {
            retryTimer = window.setTimeout(() => {
              retryTimer = null;
              attach();
            }, 900);
          }
        }
      );
      unsubVotes = subscribeOnwVotes(onwRoomId, (list) => setOnwVotes(list));
    };

    attach();
    return () => {
      active = false;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      unsubRoom();
      unsubPlayers();
      unsubVotes();
    };
  }, [onwRoomId, onwRoomReady]);

  // Generate QR code whenever ONW room ID changes
  useEffect(() => {
    if (!onwRoomId) {
      setOnwQrDataUrl('');
      setOnwJoinUrl('');
      return;
    }
    const url = `${getPublicJoinBaseUrl()}/?onw=${encodeURIComponent(onwRoomId)}`;
    setOnwJoinUrl(url);
    QRCode.toDataURL(url, { width: 560, margin: 1 })
      .then((dataUrl) => setOnwQrDataUrl(dataUrl))
      .catch(() => {});
  }, [onwRoomId]);

  const ensureOnwDigitalRoom = useCallback(
    async (targetCount: number, forceFresh = false) => {
      setOnwDigitalError(null);
      if (!forceFresh && onwRoomId && onwRoomReady) {
        try {
          await updateOnwRoom(onwRoomId, {
            playerCount: Math.max(2, Math.min(7, targetCount)),
            phase: 'LOBBY',
            nightStep: 'NONE',
            centerRoles: [],
            thiefActorSlotId: 0,
            thiefSwapSlotId: 0,
            seerDone: false,
            outcome: 'NONE',
          });
          return;
        } catch {
          // Fall through to create a fresh room
        }
      }

      const freshId = generateOnwRoomId();
      setOnwRoomReady(false);
      setOnwRoom(null);
      setOnwPlayers([]);
      setOnwVotes([]);
      setOnwRoundNumber(1);
      setOnwRoomId(freshId);
      try {
        await createOnwRoom(freshId, targetCount, 1);
        setOnwRoomReady(true);
      } catch {
        setOnwDigitalError(
          lang === 'de'
            ? 'Digital-Raum konnte nicht erstellt werden. Bitte versuche es erneut.'
            : 'Could not create digital room. Please try again.'
        );
      }
    },
    [onwRoomId, onwRoomReady, lang]
  );

  const handleDealOnwDigitalRoles = useCallback(async () => {
    if (!onwRoomId || !onwRoomReady || onwPlayers.length < 2) return;
    setOnwDigitalBusy(true);
    setOnwDigitalError(null);
    try {
      const activeCount = Math.min(7, Math.max(2, onwPlayers.length));
      setPlayerCount(activeCount);
      const deck = getDeckComposition(activeCount);
      const cards: RoleId[] = [
        ...Array<RoleId>(deck.counts.werewolf).fill('werewolf'),
        ...Array<RoleId>(deck.counts.fortune_teller).fill('fortune_teller'),
        ...Array<RoleId>(deck.counts.phantom_thief).fill('phantom_thief'),
        ...Array<RoleId>(deck.counts.villager).fill('villager'),
      ];
      const shuffled = shuffleList(cards);
      const centerRoles = shuffled.slice(activeCount, activeCount + 2);

      await Promise.all(
        onwPlayers.slice(0, activeCount).map((p, idx) =>
          updateOnwPlayerByHost(onwRoomId, p.slotId, {
            initialRole: shuffled[idx],
            ready: false,
          })
        )
      );

      await updateOnwRoom(onwRoomId, {
        playerCount: activeCount,
        phase: 'DEALT',
        nightStep: 'NONE',
        centerRoles,
        thiefActorSlotId: 0,
        thiefSwapSlotId: 0,
        seerDone: false,
        outcome: 'NONE',
      });
    } catch {
      setOnwDigitalError(
        lang === 'de'
          ? 'Rollen konnten nicht ausgelost werden. Bitte erneut versuchen.'
          : 'Could not deal roles. Please try again.'
      );
    } finally {
      setOnwDigitalBusy(false);
    }
  }, [onwRoomId, onwRoomReady, onwPlayers, lang]);

  const handleOnwNightStepChange = useCallback(
    (step: OnwRoomNightStep) => {
      setOnwActiveNightStep(step);
      if (onwPlayMode === 'DIGITAL' && onwRoomId && onwRoomReady) {
        updateOnwRoom(onwRoomId, { phase: 'NIGHT', nightStep: step }).catch(() => {});
      }
    },
    [onwPlayMode, onwRoomId, onwRoomReady]
  );

  const onwNightStatusNote = useMemo(() => {
    if (onwPlayMode !== 'DIGITAL' || !onwRoom) return null;
    if (onwActiveNightStep === 'FORTUNE_TELLER') {
      return onwRoom.seerDone
        ? lang === 'de'
          ? 'Zauberer hat seine Karte(n) am Handy angesehen ✓'
          : 'Sorcerer inspected card(s) on phone ✓'
        : lang === 'de'
        ? 'Zauberer wählt geheim auf dem Handy…'
        : 'Sorcerer is choosing secretly on phone…';
    }
    if (onwActiveNightStep === 'WEREWOLF') {
      return lang === 'de'
        ? 'Werwölfe sehen ihr Rudel auf dem Handy & halten Blickkontakt.'
        : 'Werewolves see their pack on phone & make eye contact.';
    }
    if (onwActiveNightStep === 'PHANTOM_THIEF') {
      return onwRoom.thiefActorSlotId > 0
        ? lang === 'de'
          ? 'Phantomdieb hat seinen Zug am Handy gespeichert ✓'
          : 'Phantom Thief saved their move on phone ✓'
        : lang === 'de'
        ? 'Phantomdieb führt seinen Zug geheim auf dem Handy aus…'
        : 'Phantom Thief is acting secretly on phone…';
    }
    return null;
  }, [onwPlayMode, onwRoom, onwActiveNightStep, lang]);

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
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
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
    setOnwDigitalEvaluation(null);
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
    setOnwDigitalEvaluation(null);
    setScreen('SPLASH');
  };

  const handleStartDirect = () => {
    enterFullscreenSafely();
    setGameMode('ONE_NIGHT');
    setGuidedMode(false);
    setSelectedOutcome(null);
    setOnwDigitalEvaluation(null);
    setScreen('SETUP');
  };

  const handleStartGuided = () => {
    enterFullscreenSafely();
    setGameMode('ONE_NIGHT');
    setGuidedMode(true);
    setSelectedOutcome(null);
    setOnwDigitalEvaluation(null);
    setScreen('SETUP');
  };

  const handleStartGnosia = () => {
    enterFullscreenSafely();
    setGameMode('GNOSIA');
    setGuidedMode(false);
    setSelectedOutcome(null);
    setScreen('SETUP');
  };

  const handleContinueToDeal = () => {
    setOnwDigitalEvaluation(null);
    setScreen('DEAL_AND_LAYOUT');
    if (onwPlayMode === 'DIGITAL') {
      ensureOnwDigitalRoom(7, !onwRoomId || !onwRoomReady);
    }
  };

  const handleStartNight = () => {
    setRoundNonce((prev) => prev + 1);
    setOnwActiveNightStep('NIGHT_FALL');
    if (onwPlayMode === 'DIGITAL' && onwRoomId && onwRoomReady) {
      updateOnwRoom(onwRoomId, { phase: 'NIGHT', nightStep: 'NIGHT_FALL' }).catch(() => {});
    }
    setScreen('NIGHT');
  };

  const handleSelectOutcome = useCallback((outcome: OutcomeType) => {
    setSelectedOutcome(outcome);
    setStats((prev) => ({
      roundsPlayed: prev.roundsPlayed + 1,
      villageWins: prev.villageWins + (outcome === 'WEREWOLVES_DEFEATED' ? 1 : 0),
      werewolfWins: prev.werewolfWins + (outcome === 'WEREWOLVES_WIN' ? 1 : 0),
      peacefulVillage: prev.peacefulVillage + (outcome === 'PEACEFUL_VILLAGE' ? 1 : 0),
    }));
    setScreen('SUMMARY');
  }, []);

  const handleStartDigitalVoting = useCallback(() => {
    if (onwPlayMode === 'DIGITAL' && onwRoomId && onwRoomReady) {
      updateOnwRoom(onwRoomId, { phase: 'VOTING', nightStep: 'NONE' }).catch(() => {});
    }
  }, [onwPlayMode, onwRoomId, onwRoomReady]);

  const handleFinalizeDigitalVote = useCallback(() => {
    if (!onwRoom || !onwRoomId) {
      setScreen('OUTCOME');
      return;
    }
    const evalResult = computeOnwEvaluation(onwRoom, onwPlayers, onwVotes, lang);
    setOnwDigitalEvaluation(evalResult);
    audioEngine.playBellChime(
      evalResult.outcome === 'WEREWOLVES_WIN' ? 'night' : 'dawn',
      soundEnabled
    );
    updateOnwRoom(onwRoomId, {
      phase: 'SUMMARY',
      nightStep: 'NONE',
      outcome: evalResult.outcome,
    }).catch(() => {});

    const eliminatedNames = evalResult.eliminatedSlotIds
      .map((id) => onwPlayers.find((p) => p.slotId === id)?.name ?? `#${id}`)
      .join(lang === 'de' ? ' und ' : ' and ');
    const spokenOutcome =
      evalResult.outcome === 'WEREWOLVES_DEFEATED'
        ? lang === 'de'
          ? `Automatische Auswertung: ${eliminatedNames} wurde verbannt — ein Werwolf wurde enttarnt! Das Dorf gewinnt!`
          : `Automatic result: ${eliminatedNames} was eliminated — a Werewolf was caught! The Village wins!`
        : evalResult.outcome === 'PEACEFUL_VILLAGE'
        ? lang === 'de'
          ? 'Automatische Auswertung: Niemand wurde verbannt und alle Werwölfe lagen in der Mitte — Friedliches Dorf! Die Menschen gewinnen!'
          : 'Automatic result: No one was eliminated and both Werewolves were in the center — Peaceful Village! Humans win!'
        : eliminatedNames
        ? lang === 'de'
          ? `Automatische Auswertung: ${eliminatedNames} wurde verbannt — kein Werwolf wurde getroffen! Die Werwölfe gewinnen!`
          : `Automatic result: ${eliminatedNames} was eliminated — no Werewolf was caught! The Werewolves win!`
        : lang === 'de'
        ? 'Automatische Auswertung: Niemand wurde verbannt, aber ein Werwolf war unter den Spielern! Die Werwölfe gewinnen!'
        : 'Automatic result: No one was eliminated, but a Werewolf was among the players! The Werewolves win!';

    window.setTimeout(() => {
      audioEngine.speak(spokenOutcome, lang, soundEnabled);
    }, 900);

    handleSelectOutcome(evalResult.outcome);
  }, [onwRoom, onwRoomId, onwPlayers, onwVotes, lang, soundEnabled, handleSelectOutcome]);

  const handleReplaySamePlayers = () => {
    audioEngine.stopSpeech();
    setSelectedOutcome(null);
    setOnwDigitalEvaluation(null);
    setRoundNonce((prev) => prev + 1);

    if (onwPlayMode === 'DIGITAL' && onwRoomId && onwRoomReady) {
      const nextRound = Math.min(99, onwRoundNumber + 1);
      setOnwRoundNumber(nextRound);
      Promise.all(
        onwPlayers.map((p) =>
          updateOnwPlayerByHost(onwRoomId, p.slotId, {
            initialRole: 'NONE',
            ready: false,
          })
        )
      )
        .then(() =>
          updateOnwRoom(onwRoomId, {
            phase: 'LOBBY',
            nightStep: 'NONE',
            playerCount: 7,
            roundNumber: nextRound,
            centerRoles: [],
            thiefActorSlotId: 0,
            thiefSwapSlotId: 0,
            seerDone: false,
            outcome: 'NONE',
          })
        )
        .catch(() => {});
    }

    setScreen('DEAL_AND_LAYOUT');
  };

  const handleChangePlayers = () => {
    audioEngine.stopSpeech();
    setSelectedOutcome(null);
    setOnwDigitalEvaluation(null);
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

  // Dedicated Mobile Smartphone Client View when scanning an ONW Digital Mode QR Code
  if (onwPhoneRoomId) {
    return (
      <OnwPhoneClientView
        roomId={onwPhoneRoomId}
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
          onPlayModeChange={setGnosiaPlayMode}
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
          playMode={onwPlayMode}
          playerCount={playerCount}
          nightPhaseSeconds={nightPhaseSeconds}
          digitalQrDataUrl={onwQrDataUrl}
          digitalJoinUrl={onwJoinUrl}
          digitalPlayers={onwPlayers}
          digitalDealt={onwRoom?.phase === 'DEALT'}
          digitalBusy={onwDigitalBusy}
          digitalError={onwDigitalError}
          onChangePlayMode={(nextPlayMode) => {
            setOnwPlayMode(nextPlayMode);
            if (nextPlayMode === 'PHYSICAL' && playerCount < 3) {
              setPlayerCount(3);
            }
          }}
          onSelectPlayers={setPlayerCount}
          onChangeNightSeconds={setNightPhaseSeconds}
          onContinueToDeal={handleContinueToDeal}
          onBackToSetup={() => setScreen('SETUP')}
          onBackToSplash={handleGoHome}
          onDealDigitalRoles={handleDealOnwDigitalRoles}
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
          playMode={onwPlayMode}
          digitalStatusNote={onwNightStatusNote}
          onStepChange={handleOnwNightStepChange}
          onNightComplete={() => {
            if (onwPlayMode === 'DIGITAL' && onwRoomId && onwRoomReady) {
              updateOnwRoom(onwRoomId, { phase: 'DAWN', nightStep: 'NONE' }).catch(() => {});
            }
            setScreen('DAWN_CONFIRM');
          }}
        />
      )}

      {gameMode === 'ONE_NIGHT' && screen === 'DAWN_CONFIRM' && (
        <DawnConfirmView
          lang={lang}
          soundEnabled={soundEnabled}
          onConfirmStartDay={() => {
            if (onwPlayMode === 'DIGITAL' && onwRoomId && onwRoomReady) {
              updateOnwRoom(onwRoomId, { phase: 'DAY', nightStep: 'NONE' }).catch(() => {});
            }
            setScreen('DAY');
          }}
        />
      )}

      {gameMode === 'ONE_NIGHT' && screen === 'DAY' && (
        <DayPhaseView
          key={`day-${roundNonce}`}
          lang={lang}
          soundEnabled={soundEnabled}
          playerCount={playerCount}
          playMode={onwPlayMode}
          digitalPlayers={onwPlayers}
          digitalVotes={onwVotes}
          digitalRoundNumber={onwRoom?.roundNumber ?? onwRoundNumber}
          onStartDigitalVoting={handleStartDigitalVoting}
          onFinalizeDigitalVote={handleFinalizeDigitalVote}
          onProceedToOutcome={() => setScreen('OUTCOME')}
        />
      )}

      {gameMode === 'ONE_NIGHT' && (screen === 'OUTCOME' || screen === 'SUMMARY') && (
        <OutcomeAndSummaryView
          mode={screen}
          lang={lang}
          selectedOutcome={selectedOutcome}
          stats={stats}
          playerCount={onwPlayMode === 'DIGITAL' && onwPlayers.length > 0 ? onwPlayers.length : playerCount}
          digitalEvaluation={onwPlayMode === 'DIGITAL' ? onwDigitalEvaluation : null}
          digitalPlayers={onwPlayMode === 'DIGITAL' ? onwPlayers : []}
          onSelectOutcome={handleSelectOutcome}
          onReplaySamePlayers={handleReplaySamePlayers}
          onChangePlayers={handleChangePlayers}
        />
      )}

      <RoleGuideDrawer
        open={rolesOpen}
        gameMode={gameMode}
        gnosiaPlayMode={gnosiaPlayMode}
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
