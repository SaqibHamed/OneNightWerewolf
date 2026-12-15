/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import QRCode from 'qrcode';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CrewStatusDrawer } from './components/CrewStatusDrawer';
import { DawnConfirmView } from './components/DawnConfirmView';
import { DayPhaseView } from './components/DayPhaseView';
import { FloatingControls } from './components/FloatingControls';
import { GnosiaModeView } from './components/GnosiaModeView';
import { GnosiaPhoneClientView } from './components/GnosiaPhoneClientView';
import { GnosiaTitleBackdrop } from './components/GnosiaTitleBackdrop';
import { LayoutModal } from './components/LayoutModal';
import { NightPhaseView } from './components/NightPhaseView';
import { OnwPhoneClientView } from './components/OnwPhoneClientView';
import { OnwPixelSkyBackdrop } from './components/OnwPixelSkyBackdrop';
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
import { detectRegionLanguage, isSupportedLanguage, tr } from './utils/i18n';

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
  langManual: boolean;
  soundEnabled: boolean;
  playerCount: number;
  nightPhaseSeconds: number;
} {
  const autoLang = detectRegionLanguage();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_PREFS);
    if (!raw) {
      return {
        lang: autoLang,
        langManual: false,
        soundEnabled: true,
        playerCount: 4,
        nightPhaseSeconds: 10,
      };
    }
    const parsed = JSON.parse(raw);
    const hasManualLang = parsed.langManual === true && isSupportedLanguage(parsed.lang);
    return {
      lang: hasManualLang ? parsed.lang : autoLang,
      langManual: hasManualLang,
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
    return {
      lang: autoLang,
      langManual: false,
      soundEnabled: true,
      playerCount: 4,
      nightPhaseSeconds: 10,
    };
  }
}

export default function App() {
  const initialPrefs = loadPrefs();

  const [gameMode, setGameMode] = useState<GameMode>('ONE_NIGHT');
  const [screen, setScreen] = useState<GameScreen>('SPLASH');
  const [guidedMode, setGuidedMode] = useState(false);
  const [lang, setLang] = useState<Language>(initialPrefs.lang);
  const [langManual, setLangManual] = useState<boolean>(initialPrefs.langManual);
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
  const [onwDaySkyProgress, setOnwDaySkyProgress] = useState(0);
  const [onwSkyResetNonce, setOnwSkyResetNonce] = useState(0);
  const [blackFadeMounted, setBlackFadeMounted] = useState(false);
  const [blackFadeVisible, setBlackFadeVisible] = useState(false);
  const fadeTimersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      fadeTimersRef.current.forEach((id) => window.clearTimeout(id));
      fadeTimersRef.current = [];
    };
  }, []);

  const runWithBlackFadeReset = useCallback((action: () => void) => {
    fadeTimersRef.current.forEach((id) => window.clearTimeout(id));
    fadeTimersRef.current = [];

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setOnwActiveNightStep('NONE');
      setOnwDaySkyProgress(0);
      setOnwSkyResetNonce((prev) => prev + 1);
      action();
      return;
    }

    setBlackFadeMounted(true);
    // Double rAF guarantees opacity-0 is painted before fading to opacity-100
    const startTimer = window.setTimeout(() => {
      setBlackFadeVisible(true);
    }, 16);

    const swapTimer = window.setTimeout(() => {
      setOnwActiveNightStep('NONE');
      setOnwDaySkyProgress(0);
      setOnwSkyResetNonce((prev) => prev + 1);
      action();
    }, 310);

    const fadeInTimer = window.setTimeout(() => {
      setBlackFadeVisible(false);
    }, 410);

    const cleanupTimer = window.setTimeout(() => {
      setBlackFadeMounted(false);
    }, 760);

    fadeTimersRef.current = [startTimer, swapTimer, fadeInTimer, cleanupTimer];
  }, []);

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
          tr(lang, {
            de: 'Digital-Raum konnte nicht erstellt werden. Bitte versuche es erneut.',
            en: 'Could not create digital room. Please try again.',
            fr: 'Impossible de créer la salle numérique. Veuillez réessayer.',
            ja: 'デジタルルームを作成できませんでした。もう一度お試しください。',
            it: 'Impossibile creare la stanza digitale. Riprova.',
            es: 'No se pudo crear la sala digital. Inténtalo de nuevo.',
          })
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
        tr(lang, {
          de: 'Rollen konnten nicht ausgelost werden. Bitte erneut versuchen.',
          en: 'Could not deal roles. Please try again.',
          fr: 'Impossible de distribuer les rôles. Veuillez réessayer.',
          ja: '役職を配布できませんでした。もう一度お試しください。',
          it: 'Impossibile distribuire i ruoli. Riprova.',
          es: 'No se pudieron repartir los roles. Inténtalo de nuevo.',
        })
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
        ? tr(lang, {
            de: 'Zauberer hat seine Karte(n) am Handy angesehen ✓',
            en: 'Sorcerer inspected card(s) on phone ✓',
            fr: 'Le Voyant a consulté sa/ses carte(s) sur téléphone ✓',
            ja: '占い師がスマホでカードを確認しました ✓',
            it: 'Il Veggente ha controllato le carte sul telefono ✓',
            es: 'El Vidente revisó sus cartas en el teléfono ✓',
          })
        : tr(lang, {
            de: 'Zauberer wählt geheim auf dem Handy…',
            en: 'Sorcerer is choosing secretly on phone…',
            fr: 'Le Voyant choisit secrètement sur téléphone…',
            ja: '占い師がスマホで秘密裏に選択中…',
            it: 'Il Veggente sta scegliendo in segreto sul telefono…',
            es: 'El Vidente está eligiendo en secreto en el teléfono…',
          });
    }
    if (onwActiveNightStep === 'WEREWOLF') {
      return tr(lang, {
        de: 'Werwölfe sehen ihr Rudel auf dem Handy & halten Blickkontakt.',
        en: 'Werewolves see their pack on phone & make eye contact.',
        fr: 'Les Loups-Garous voient leur meute sur téléphone et se reconnaissent.',
        ja: '人狼がスマホで仲間を確認し、アイコンタクトをとっています。',
        it: 'I Lupi Mannari vedono il branco sul telefono e incrociano lo sguardo.',
        es: 'Los Hombres Lobo ven a su manada en el teléfono y se miran.',
      });
    }
    if (onwActiveNightStep === 'PHANTOM_THIEF') {
      return onwRoom.thiefActorSlotId > 0
        ? tr(lang, {
            de: 'Phantomdieb hat seinen Zug am Handy gespeichert ✓',
            en: 'Phantom Thief saved their move on phone ✓',
            fr: 'Le Voleur Fantôme a enregistré son action sur téléphone ✓',
            ja: '怪盗がスマホで行動を確定しました ✓',
            it: 'Il Ladro Fantasma ha salvato la mossa sul telefono ✓',
            es: 'El Ladrón Fantasma guardó su jugada en el teléfono ✓',
          })
        : tr(lang, {
            de: 'Phantomdieb führt seinen Zug geheim auf dem Handy aus…',
            en: 'Phantom Thief is acting secretly on phone…',
            fr: 'Le Voleur Fantôme agit secrètement sur téléphone…',
            ja: '怪盗がスマホで秘密裏に行動中…',
            it: 'Il Ladro Fantasma agisce in segreto sul telefono…',
            es: 'El Ladrón Fantasma actúa en secreto en el teléfono…',
          });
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
        JSON.stringify({ lang, langManual, soundEnabled, playerCount, nightPhaseSeconds })
      );
    } catch {
      // Ignore storage quota issues
    }
  }, [lang, langManual, soundEnabled, playerCount, nightPhaseSeconds]);

  const handleSelectLang = useCallback((nextLang: Language) => {
    setLangManual(true);
    setLang(nextLang);
  }, []);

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
    const shouldBlackFade =
      gameMode === 'ONE_NIGHT' &&
      screen !== 'SPLASH' &&
      screen !== 'SETUP' &&
      screen !== 'DEAL_AND_LAYOUT';

    const resetToSplash = () => {
      setCrewStatusOpen(false);
      setGnosiaCrewActive(false);
      setGnosiaCanAbort(false);
      setScreen('SPLASH');
      setSelectedOutcome(null);
      setOnwDigitalEvaluation(null);
    };

    if (shouldBlackFade) {
      runWithBlackFadeReset(resetToSplash);
    } else {
      resetToSplash();
    }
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
    setOnwDaySkyProgress(0);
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

    const listJoiner = tr(lang, {
      de: ' und ',
      en: ' and ',
      fr: ' et ',
      ja: 'と',
      it: ' e ',
      es: ' y ',
    });
    const eliminatedNames = evalResult.eliminatedSlotIds
      .map((id) => onwPlayers.find((p) => p.slotId === id)?.name ?? `#${id}`)
      .join(listJoiner);
    const spokenOutcome =
      evalResult.outcome === 'WEREWOLVES_DEFEATED'
        ? tr(lang, {
            de: `Automatische Auswertung: ${eliminatedNames} wurde verbannt — ein Werwolf wurde enttarnt! Das Dorf gewinnt!`,
            en: `Automatic result: ${eliminatedNames} was eliminated — a Werewolf was caught! The Village wins!`,
            fr: `Résultat automatique : ${eliminatedNames} a été éliminé — un Loup-Garou a été démasqué ! Le Village gagne !`,
            ja: `自動判定：${eliminatedNames}が追放され、人狼が見つかりました！村人陣営の勝利です！`,
            it: `Risultato automatico: ${eliminatedNames} è stato eliminato — un Lupo Mannaro è stato scoperto! Vince il Villaggio!`,
            es: `Resultado automático: ${eliminatedNames} fue eliminado — ¡un Hombre Lobo fue descubierto! ¡Gana la Aldea!`,
          })
        : evalResult.outcome === 'PEACEFUL_VILLAGE'
        ? tr(lang, {
            de: 'Automatische Auswertung: Niemand wurde verbannt und alle Werwölfe lagen in der Mitte — Friedliches Dorf! Die Menschen gewinnen!',
            en: 'Automatic result: No one was eliminated and both Werewolves were in the center — Peaceful Village! Humans win!',
            fr: 'Résultat automatique : personne n’a été éliminé et les deux Loups-Garous étaient au centre — Village paisible ! Les Humains gagnent !',
            ja: '自動判定：誰も追放されず、人狼はすべて中央にありました。平和村成立！村人陣営の勝利です！',
            it: 'Risultato automatico: nessuno è stato eliminato ed entrambi i Lupi Mannari erano al centro — Villaggio Pacifico! Vincono gli Umani!',
            es: 'Resultado automático: nadie fue eliminado y ambos Hombres Lobo estaban en el centro — ¡Aldea Pacífica! ¡Ganan los Humanos!',
          })
        : eliminatedNames
        ? tr(lang, {
            de: `Automatische Auswertung: ${eliminatedNames} wurde verbannt — kein Werwolf wurde getroffen! Die Werwölfe gewinnen!`,
            en: `Automatic result: ${eliminatedNames} was eliminated — no Werewolf was caught! The Werewolves win!`,
            fr: `Résultat automatique : ${eliminatedNames} a été éliminé — aucun Loup-Garou n’a été pris ! Les Loups-Garous gagnent !`,
            ja: `自動判定：${eliminatedNames}が追放されましたが、人狼ではありませんでした！人狼陣営の勝利です！`,
            it: `Risultato automatico: ${eliminatedNames} è stato eliminato — nessun Lupo Mannaro è stato colpito! Vincono i Lupi Mannari!`,
            es: `Resultado automático: ${eliminatedNames} fue eliminado — ¡ningún Hombre Lobo fue descubierto! ¡Ganan los Hombres Lobo!`,
          })
        : tr(lang, {
            de: 'Automatische Auswertung: Niemand wurde verbannt, aber ein Werwolf war unter den Spielern! Die Werwölfe gewinnen!',
            en: 'Automatic result: No one was eliminated, but a Werewolf was among the players! The Werewolves win!',
            fr: 'Résultat automatique : personne n’a été éliminé, mais un Loup-Garou était parmi les joueurs ! Les Loups-Garous gagnent !',
            ja: '自動判定：誰も追放されませんでしたが、プレイヤーの中に人狼がいました！人狼陣営の勝利です！',
            it: 'Risultato automatico: nessuno è stato eliminato, ma c’era un Lupo Mannaro tra i giocatori! Vincono i Lupi Mannari!',
            es: 'Resultado automático: nadie fue eliminado, pero había un Hombre Lobo entre los jugadores. ¡Ganan los Hombres Lobo!',
          });

    window.setTimeout(() => {
      audioEngine.speak(spokenOutcome, lang, soundEnabled);
    }, 900);

    handleSelectOutcome(evalResult.outcome);
  }, [onwRoom, onwRoomId, onwPlayers, onwVotes, lang, soundEnabled, handleSelectOutcome]);

  const handleReplaySamePlayers = () => {
    audioEngine.stopSpeech();
    runWithBlackFadeReset(() => {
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
    });
  };

  const handleChangePlayers = () => {
    audioEngine.stopSpeech();
    runWithBlackFadeReset(() => {
      setSelectedOutcome(null);
      setOnwDigitalEvaluation(null);
      setRoundNonce((prev) => prev + 1);
      setScreen('SETUP');
    });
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
        onSelectLang={handleSelectLang}
      />
    );
  }

  // Dedicated Mobile Smartphone Client View when scanning an ONW Digital Mode QR Code
  if (onwPhoneRoomId) {
    return (
      <OnwPhoneClientView
        roomId={onwPhoneRoomId}
        lang={lang}
        onSelectLang={handleSelectLang}
      />
    );
  }

  const crewAliveCount = gnosiaCrewPlayers.filter((p) => p.status === 'ALIVE').length;

  // Gradual ONW sky timeline: 0.0 (midnight) -> 0.5 (late night) -> 0.64 (dawn) -> 0.70..0.92 (discussion) -> 1.0 (voting / first light sunrise)
  let onwSkyProgress = 1.0;
  if (screen === 'SPLASH' || screen === 'SETUP' || screen === 'DEAL_AND_LAYOUT') {
    onwSkyProgress = 0;
  } else if (screen === 'NIGHT') {
    switch (onwActiveNightStep) {
      case 'NIGHT_FALL':
        onwSkyProgress = 0.08;
        break;
      case 'FORTUNE_TELLER':
        onwSkyProgress = 0.22;
        break;
      case 'WEREWOLF':
        onwSkyProgress = 0.36;
        break;
      case 'PHANTOM_THIEF':
        onwSkyProgress = 0.5;
        break;
      default:
        onwSkyProgress = 0.54;
        break;
    }
  } else if (screen === 'DAWN_CONFIRM') {
    onwSkyProgress = 0.64;
  } else if (screen === 'DAY') {
    onwSkyProgress = 0.7 + onwDaySkyProgress * 0.3;
  }

  return (
    <div
      className={`relative min-h-[100dvh] ${
        gameMode === 'GNOSIA'
          ? 'theme-gnosia text-[#0F2440]'
          : 'bg-[#070C1E] text-[#F3EFE6]'
      }`}
    >
      {gameMode === 'ONE_NIGHT' && (
        <OnwPixelSkyBackdrop skyProgress={onwSkyProgress} resetNonce={onwSkyResetNonce} />
      )}
      {gameMode === 'GNOSIA' && screen === 'SPLASH' && <GnosiaTitleBackdrop />}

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
        onSelectLang={handleSelectLang}
      />

      <div className="relative z-10">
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
            setOnwDaySkyProgress(0);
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
          onDaySkyProgressChange={setOnwDaySkyProgress}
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
      </div>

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

      {blackFadeMounted && (
        <div
          aria-hidden="true"
          className={`pointer-events-none fixed inset-0 z-[100] bg-black transition-opacity duration-300 ease-in-out ${
            blackFadeVisible ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
}
