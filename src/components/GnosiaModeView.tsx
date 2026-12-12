import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Check,
  Copy,
  EyeOff,
  FastForward,
  Flag,
  Hand,
  Moon,
  Pause,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldCheck,
  SkipForward,
  Skull,
  Smartphone,
  Snowflake,
  Sun,
  UserCheck,
  Users,
  Vote,
  XOctagon,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getGnosiaDeck,
  GNOSIA_COPY,
  rollSecretPhantomRole,
} from '../data/gnosiaData';
import { UI_COPY } from '../data/gameData';
import {
  createGnosiaRoom,
  generateRoomId,
  GnosiaRoomPlayerDoc,
  GnosiaRoomVoteDoc,
  subscribeRoomPlayers,
  subscribeRoomVotes,
  updateGnosiaRoom,
  updateRoomPlayerByHost,
} from '../services/gnosiaRoomService';
import {
  GnosiaCycleLogEntry,
  GnosiaPlayer,
  GnosiaVoteMode,
  GnosiaWinner,
  Language,
  PhantomSecretRole,
  RoleId,
} from '../types/game';
import { audioEngine } from '../utils/audioEngine';
import { RoleCardArt } from './RoleCardArt';

const GNOSIA_LOGO_SRC = '/images/gnosia-logo.png?v=2';

function getPublicJoinBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  const origin = window.location.origin;
  if (/^https:\/\/ais-dev-/i.test(origin)) {
    return origin.replace(/^https:\/\/ais-dev-/i, 'https://ais-pre-');
  }
  return origin;
}

interface GnosiaModeViewProps {
  lang: Language;
  soundEnabled: boolean;
  abortRequestNonce?: number;
  onBackToSplash: () => void;
  onInspectRole: (roleId: RoleId) => void;
  onCrewStatusChange?: (
    active: boolean,
    players: GnosiaPlayer[],
    cycleLog: GnosiaCycleLogEntry[],
    canAbort?: boolean
  ) => void;
}

type GnosiaWinReason = 'MANUAL' | 'ALL_GNOSIA_FROZEN' | 'GNOSIA_MAJORITY' | 'ABORTED';

type GnosiaScreen =
  | 'SETUP'
  | 'DEAL'
  | 'NIGHT'
  | 'MORNING'
  | 'DAY'
  | 'VOTE_COUNTDOWN'
  | 'ANONYMOUS_VOTE'
  | 'PHONE_VOTE'
  | 'VOTE_TALLY'
  | 'COLD_SLEEP_SELECT'
  | 'POST_VOTE'
  | 'OUTCOME'
  | 'SUMMARY';

type GnosiaNightStepId = 'NIGHT_FALL' | 'ENGINEER' | 'PHANTOM_THIEF' | 'GNOSIA';

interface GnosiaNightStep {
  id: GnosiaNightStepId;
  durationSec: number;
}

interface GnosiaNightTimerState {
  stepIndex: number;
  stage: 'ACTIVE' | 'INTERMISSION';
  timeLeft: number;
  totalDuration: number;
  completed: boolean;
}

const PLAYER_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8];
const DISCUSSION_MINUTES_OPTIONS = [2, 3, 5];
const INTERMISSION_SECONDS = 5;
const VOTE_COUNTDOWN_START = 5;

function getNightSequence(cycle: number): GnosiaNightStep[] {
  if (cycle === 0) {
    // Night 0: Awakening only (Gnosia meet, Phantom Thief learns secret role)
    return [
      { id: 'NIGHT_FALL', durationSec: 5 },
      { id: 'GNOSIA', durationSec: 12 },
      { id: 'PHANTOM_THIEF', durationSec: 14 },
    ];
  }
  // Night 1+: Engineer scans -> Phantom Thief protects/covers -> Gnosia eliminates
  return [
    { id: 'NIGHT_FALL', durationSec: 5 },
    { id: 'ENGINEER', durationSec: 15 },
    { id: 'PHANTOM_THIEF', durationSec: 15 },
    { id: 'GNOSIA', durationSec: 15 },
  ];
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export function GnosiaModeView({
  lang,
  soundEnabled,
  abortRequestNonce = 0,
  onBackToSplash,
  onInspectRole,
  onCrewStatusChange,
}: GnosiaModeViewProps) {
  const copy = GNOSIA_COPY[lang];
  const ui = UI_COPY[lang];

  // Setup state
  const [screen, setScreen] = useState<GnosiaScreen>('SETUP');
  const [playerCount, setPlayerCount] = useState(6);
  const [gnosiaCount, setGnosiaCount] = useState(2);
  const [discussionMinutes, setDiscussionMinutes] = useState(3);
  const [voteMode, setVoteMode] = useState<GnosiaVoteMode>('QR_PHONE');

  // Match state
  const [players, setPlayers] = useState<GnosiaPlayer[]>([]);
  const [secretPhantomRole, setSecretPhantomRole] = useState<PhantomSecretRole>('GUARDIAN_ANGEL');
  const [cycle, setCycle] = useState(0); // 0 = Night 0 awakening; 1+ = Day 1 / Night 1 ...
  const [cycleLog, setCycleLog] = useState<GnosiaCycleLogEntry[]>([]);
  const [lastMorningEliminated, setLastMorningEliminated] = useState<string | null>(null);
  const [lastColdSleepName, setLastColdSleepName] = useState<string | null>(null);
  const [winner, setWinner] = useState<GnosiaWinner>('CREW');
  const [winReason, setWinReason] = useState<GnosiaWinReason>('MANUAL');
  const [confirmAbortOpen, setConfirmAbortOpen] = useState(false);

  // Night interactive action targets (stored per night, cleared at start of each night)
  const [protectedPlayerId, setProtectedPlayerId] = useState<number | null>(null);
  const [acCoverPlayerId, setAcCoverPlayerId] = useState<number | null>(null);
  const [attackedPlayerId, setAttackedPlayerId] = useState<number | null>(null);

  const protectedRef = useRef<number | null>(null);
  protectedRef.current = protectedPlayerId;
  const attackedRef = useRef<number | null>(null);
  attackedRef.current = attackedPlayerId;
  const playersRef = useRef<GnosiaPlayer[]>(players);
  playersRef.current = players;
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  // Night timer state (atomic to prevent phase skipping)
  const [nightState, setNightState] = useState<GnosiaNightTimerState>({
    stepIndex: 0,
    stage: 'ACTIVE',
    timeLeft: 5,
    totalDuration: 5,
    completed: false,
  });
  const [nightPaused, setNightPaused] = useState(false);
  const nightCompletedFiredRef = useRef(false);
  const nightVoiceTimerRef = useRef<number | null>(null);

  // Day timer & vote countdown state
  const [dayTimeLeft, setDayTimeLeft] = useState(180);
  const [dayTotalDuration, setDayTotalDuration] = useState(180);
  const [dayPaused, setDayPaused] = useState(false);
  const [voteSeconds, setVoteSeconds] = useState(VOTE_COUNTDOWN_START);

  // Anonymous Pass-the-Screen & Phone voting state
  const [anonVoterIndex, setAnonVoterIndex] = useState(0);
  const [anonSubStep, setAnonSubStep] = useState<'HANDOFF' | 'BALLOT'>('HANDOFF');
  const [anonCandidateIds, setAnonCandidateIds] = useState<number[]>([]);
  const [anonIsRunoff, setAnonIsRunoff] = useState(false);
  const [anonSelectedTargetId, setAnonSelectedTargetId] = useState<number | null>(null);
  const [anonTally, setAnonTally] = useState<Record<number, number>>({});

  // Live Firebase QR Room state
  const [roomId, setRoomId] = useState<string | null>(null);
  const [roomReady, setRoomReady] = useState(false);
  const [roomSubRetry, setRoomSubRetry] = useState(0);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [roomPlayers, setRoomPlayers] = useState<GnosiaRoomPlayerDoc[]>([]);
  const [phoneVoteRoundKey, setPhoneVoteRoundKey] = useState('');
  const [phoneVoteRunoffIndex, setPhoneVoteRunoffIndex] = useState(0);
  const [phoneVotes, setPhoneVotes] = useState<GnosiaRoomVoteDoc[]>([]);
  const phoneVoteFinalizedRef = useRef(false);
  const handledAbortNonceRef = useRef(abortRequestNonce);

  const deck = getGnosiaDeck(playerCount, gnosiaCount);
  const alivePlayers = players.filter((p) => p.status === 'ALIVE');
  const roomPlayersRef = useRef<GnosiaRoomPlayerDoc[]>(roomPlayers);
  roomPlayersRef.current = roomPlayers;
  const roomIdRef = useRef<string | null>(roomId);
  roomIdRef.current = roomId;

  const hasKnownQrRoles =
    voteMode === 'QR_PHONE' &&
    roomPlayers.length > 0 &&
    (roomPlayers.filter((rp) => rp.cardRole !== 'NONE').length >= players.length ||
      roomPlayers.filter((rp) => rp.cardRole === 'werewolf').length >= deck.counts.werewolf);

  const evaluateQrAutoOutcome = useCallback(
    (
      nextPlayers: GnosiaPlayer[],
      connected: GnosiaRoomPlayerDoc[],
      allowEmptyTieToContinue = false
    ): {
      rolesKnown: boolean;
      winner: GnosiaWinner | null;
      reason: GnosiaWinReason | null;
    } => {
      if (voteMode !== 'QR_PHONE' || connected.length === 0) {
        return { rolesKnown: false, winner: null, reason: null };
      }
      const registeredCount = connected.filter((rp) => rp.cardRole !== 'NONE').length;
      const registeredWerewolves = connected.filter((rp) => rp.cardRole === 'werewolf').length;
      const rolesKnown =
        registeredCount >= nextPlayers.length || registeredWerewolves >= deck.counts.werewolf;

      if (!rolesKnown) {
        return { rolesKnown: false, winner: null, reason: null };
      }

      const alive = nextPlayers.filter((p) => p.status === 'ALIVE');
      const aliveGnosia = alive.filter(
        (p) => connected.find((rp) => rp.slotId === p.id)?.cardRole === 'werewolf'
      ).length;
      const aliveNonGnosia = alive.length - aliveGnosia;

      if (aliveGnosia === 0) {
        return { rolesKnown: true, winner: 'CREW', reason: 'ALL_GNOSIA_FROZEN' };
      }

      // In 1-player debug testing or a 2-player 0-elimination tie, allow continuing so night actions can be tested
      if (nextPlayers.length === 1) {
        return { rolesKnown: true, winner: null, reason: null };
      }
      if (allowEmptyTieToContinue && nextPlayers.length === 2 && aliveNonGnosia > 0) {
        return { rolesKnown: true, winner: null, reason: null };
      }

      if (aliveGnosia >= aliveNonGnosia) {
        return { rolesKnown: true, winner: 'GNOSIA', reason: 'GNOSIA_MAJORITY' };
      }

      return { rolesKnown: true, winner: null, reason: null };
    },
    [voteMode, deck.counts.werewolf]
  );

  const clearNightVoiceTimer = useCallback(() => {
    if (nightVoiceTimerRef.current !== null) {
      window.clearTimeout(nightVoiceTimerRef.current);
      nightVoiceTimerRef.current = null;
    }
  }, []);

  const handleAbortSession = useCallback(() => {
    audioEngine.unlock();
    clearNightVoiceTimer();
    audioEngine.stopAllSfx();
    audioEngine.stopSpeech();
    setConfirmAbortOpen(false);
    setWinner('GNOSIA');
    setWinReason('ABORTED');
    setCycleLog((prev) => [
      ...prev,
      {
        cycle,
        phase: 'COLD_SLEEP',
        text:
          lang === 'de'
            ? 'Session abgebrochen — Gnosia / Werwölfe leben noch und gewinnen!'
            : 'Session aborted — Gnosia / Werewolves are still alive and win!',
      },
    ]);
    if (roomIdRef.current) {
      updateGnosiaRoom(roomIdRef.current, {
        phase: 'SUMMARY',
        nightStep: 'NONE',
        winner: 'GNOSIA',
      }).catch(() => {});
    }
    audioEngine.playGnosiaAuswertung(soundEnabledRef.current);
    audioEngine.speak(
      lang === 'de'
        ? 'Session abgebrochen. Da die Werwölfe noch leben, gewinnen die Gnosia!'
        : 'Session aborted. Since the Werewolves are still alive, Gnosia win!',
      lang,
      soundEnabledRef.current
    );
    setScreen('SUMMARY');
  }, [clearNightVoiceTimer, cycle, lang]);

  // Open abort confirmation when user taps Topbar "Abbrechen"
  useEffect(() => {
    if (abortRequestNonce !== handledAbortNonceRef.current) {
      handledAbortNonceRef.current = abortRequestNonce;
      if (screen !== 'SETUP' && screen !== 'DEAL' && screen !== 'SUMMARY') {
        setConfirmAbortOpen(true);
      }
    }
  }, [abortRequestNonce, screen]);

  // Push Crewstatus & Abort availability updates to topbar
  useEffect(() => {
    const isActiveSession = screen !== 'SETUP' && screen !== 'DEAL';
    const canAbort = isActiveSession && screen !== 'SUMMARY';
    onCrewStatusChange?.(isActiveSession, players, cycleLog, canAbort);
  }, [screen, players, cycleLog, onCrewStatusChange]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearNightVoiceTimer();
      audioEngine.stopAllSfx();
      audioEngine.stopSpeech();
      onCrewStatusChange?.(false, [], [], false);
    };
  }, [clearNightVoiceTimer, onCrewStatusChange]);

  // Subscribe to connected smartphone players ONLY once the Firestore room document exists
  useEffect(() => {
    if (!roomId || !roomReady) {
      if (!roomId) setRoomPlayers([]);
      return;
    }
    let retryTimer: number | null = null;
    const unsub = subscribeRoomPlayers(
      roomId,
      (list) => {
        setRoomPlayers(list);
        // Sync smartphone-entered player names into host player slots
        setPlayers((prev) => {
          const base =
            prev.length >= playerCount
              ? prev
              : Array.from({ length: playerCount }, (_, idx) => {
                  const id = idx + 1;
                  const existing = prev.find((p) => p.id === id);
                  return (
                    existing ?? {
                      id,
                      name: `${lang === 'de' ? 'Spieler' : 'Player'} ${id}`,
                      status: 'ALIVE' as const,
                    }
                  );
                });
          return base.map((p) => {
            const remote = list.find((rp) => rp.slotId === p.id);
            if (!remote || !remote.name.trim()) return p;
            return { ...p, name: remote.name };
          });
        });
      },
      () => {
        // Retry if room creation propagation briefly caused permission-denied
        if (roomSubRetry < 6) {
          retryTimer = window.setTimeout(() => {
            setRoomSubRetry((prev) => prev + 1);
          }, 1200);
        }
      }
    );
    return () => {
      unsub();
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
      }
    };
  }, [roomId, roomReady, roomSubRetry, playerCount, lang]);

  // Sync smartphone night picks (Guardian Angel protection & Gnosia attack) into host resolution state
  useEffect(() => {
    if (screen !== 'NIGHT' || cycle < 1) return;

    if (secretPhantomRole === 'GUARDIAN_ANGEL') {
      const angel = roomPlayers.find(
        (rp) =>
          rp.cardRole === 'phantom_thief' &&
          rp.status === 'ALIVE' &&
          rp.nightActionCycle === cycle &&
          rp.nightTargetId > 0
      );
      if (angel && angel.nightTargetId !== protectedRef.current) {
        setProtectedPlayerId(angel.nightTargetId);
      }
    }

    const werewolfVoter = roomPlayers.find(
      (rp) =>
        rp.cardRole === 'werewolf' &&
        rp.status === 'ALIVE' &&
        rp.nightActionCycle === cycle &&
        rp.nightTargetId > 0
    );
    if (werewolfVoter && werewolfVoter.nightTargetId !== attackedRef.current) {
      setAttackedPlayerId(werewolfVoter.nightTargetId);
    }
  }, [screen, cycle, secretPhantomRole, roomPlayers]);

  // Sync current nightStep to Firestore room so phones know the live step
  useEffect(() => {
    if (!roomId || screen !== 'NIGHT' || nightState.completed) return;
    const seq = getNightSequence(cycle);
    const step = seq[nightState.stepIndex];
    if (!step) return;
    updateGnosiaRoom(roomId, {
      phase: 'NIGHT',
      nightStep: step.id,
      cycle,
    }).catch(() => {});
  }, [roomId, screen, cycle, nightState.stepIndex, nightState.completed]);

  const handleSelectPlayerCount = (count: number) => {
    setPlayerCount(count);
    if (count <= 1) {
      setGnosiaCount(1);
    } else if (count >= 6 && gnosiaCount < 2) {
      setGnosiaCount(2);
    }
  };

  const handleProceedToDeal = () => {
    setPlayers((prev) => {
      const next: GnosiaPlayer[] = [];
      for (let i = 1; i <= playerCount; i++) {
        const remote = roomPlayers.find((rp) => rp.slotId === i);
        const existing = prev[i - 1];
        next.push({
          id: i,
          name:
            remote?.name ??
            (existing?.name?.trim() ? existing.name : `${lang === 'de' ? 'Spieler' : 'Player'} ${i}`),
          status: 'ALIVE',
        });
      }
      return next;
    });

    const activeRoomId = roomId ?? generateRoomId();
    const rolledPreview = secretPhantomRole;
    if (!roomId || !roomReady) {
      setRoomReady(false);
      setRoomSubRetry(0);
      setRoomId(activeRoomId);
      createGnosiaRoom({
        roomId: activeRoomId,
        playerCount,
        gnosiaCount: deck.counts.werewolf,
        secretPhantomRole: rolledPreview,
      })
        .then(() => {
          setRoomReady(true);
        })
        .catch(() => {});
    } else {
      updateGnosiaRoom(activeRoomId, {
        phase: 'LOBBY',
        nightStep: 'NONE',
        cycle: 0,
        playerCount,
        gnosiaCount: deck.counts.werewolf,
        winner: 'NONE',
      }).catch(() => {});
    }

    if (typeof window !== 'undefined') {
      const joinUrl = `${getPublicJoinBaseUrl()}/?room=${activeRoomId}`;
      QRCode.toDataURL(joinUrl, {
        width: 260,
        margin: 2,
        color: { dark: '#0F2440', light: '#FFFFFF' },
      })
        .then((url) => setQrDataUrl(url))
        .catch(() => {});
    }

    setScreen('DEAL');
  };

  const startNightCycle = useCallback((targetCycle: number) => {
    const seq = getNightSequence(targetCycle);
    nightCompletedFiredRef.current = false;
    setProtectedPlayerId(null);
    setAcCoverPlayerId(null);
    setAttackedPlayerId(null);
    setNightPaused(false);
    setCycle(targetCycle);
    setNightState({
      stepIndex: 0,
      stage: 'ACTIVE',
      timeLeft: seq[0].durationSec,
      totalDuration: seq[0].durationSec,
      completed: false,
    });
    setScreen('NIGHT');
  }, []);

  const handleStartMatch = () => {
    audioEngine.unlock();
    audioEngine.stopAllSfx();
    const rolled = rollSecretPhantomRole();
    setSecretPhantomRole(rolled);
    setWinReason('MANUAL');
    setConfirmAbortOpen(false);
    setPlayers((prev) => prev.map((p) => ({ ...p, status: 'ALIVE' })));
    setCycleLog([]);
    setLastMorningEliminated(null);
    setLastColdSleepName(null);
    setPhoneVoteRunoffIndex(0);

    if (roomId) {
      updateGnosiaRoom(roomId, {
        phase: 'NIGHT',
        nightStep: 'NIGHT_FALL',
        cycle: 0,
        secretPhantomRole: rolled,
        voteRoundKey: '',
        voteCandidateIds: [],
        lastMorningEliminated: '',
        lastColdSleepName: '',
        winner: 'NONE',
      }).catch(() => {});

      roomPlayers.forEach((rp) => {
        updateRoomPlayerByHost(roomId, rp.slotId, {
          status: 'ALIVE',
          nightActionCycle: 0,
          nightTargetId: 0,
        }).catch(() => {});
      });
    }

    startNightCycle(0);
  };

  const handleRematch = () => {
    audioEngine.unlock();
    audioEngine.stopAllSfx();
    if (roomId && roomPlayers.length > 0) {
      // Reset connected phones to Lobby so players pick their newly dealt physical cards without re-scanning QR
      setWinReason('MANUAL');
      setConfirmAbortOpen(false);
      setPlayers((prev) => prev.map((p) => ({ ...p, status: 'ALIVE' })));
      setCycleLog([]);
      setLastMorningEliminated(null);
      setLastColdSleepName(null);
      updateGnosiaRoom(roomId, {
        phase: 'LOBBY',
        nightStep: 'NONE',
        cycle: 0,
        voteRoundKey: '',
        voteCandidateIds: [],
        lastMorningEliminated: '',
        lastColdSleepName: '',
        winner: 'NONE',
      }).catch(() => {});
      roomPlayers.forEach((rp) => {
        updateRoomPlayerByHost(roomId, rp.slotId, {
          status: 'ALIVE',
          cardRole: 'NONE',
          nightActionCycle: 0,
          nightTargetId: 0,
        }).catch(() => {});
      });
      setScreen('DEAL');
    } else {
      handleStartMatch();
    }
  };

  const computeNextNightState = useCallback(
    (prev: GnosiaNightTimerState, currentCycle: number): GnosiaNightTimerState => {
      const seq = getNightSequence(currentCycle);
      const step = seq[prev.stepIndex];

      if (prev.stage === 'ACTIVE' && step.id === 'NIGHT_FALL') {
        const nextStep = seq[1];
        return {
          stepIndex: 1,
          stage: 'ACTIVE',
          timeLeft: nextStep.durationSec,
          totalDuration: nextStep.durationSec,
          completed: false,
        };
      }

      if (prev.stage === 'ACTIVE') {
        return {
          stepIndex: prev.stepIndex,
          stage: 'INTERMISSION',
          timeLeft: INTERMISSION_SECONDS,
          totalDuration: INTERMISSION_SECONDS,
          completed: false,
        };
      }

      if (prev.stepIndex < seq.length - 1) {
        const nextIdx = prev.stepIndex + 1;
        const nextStep = seq[nextIdx];
        return {
          stepIndex: nextIdx,
          stage: 'ACTIVE',
          timeLeft: nextStep.durationSec,
          totalDuration: nextStep.durationSec,
          completed: false,
        };
      }

      return { ...prev, timeLeft: 0, completed: true };
    },
    []
  );

  // Night audio & voice announcements (NEVER reveals Guardian Angel vs AC Follower aloud!)
  useEffect(() => {
    if (screen !== 'NIGHT' || nightState.completed) return;

    clearNightVoiceTimer();
    const seq = getNightSequence(cycle);
    const step = seq[nightState.stepIndex];

    if (nightState.stage === 'INTERMISSION') {
      const closingSpeech: Record<GnosiaNightStepId, string> = {
        NIGHT_FALL: '',
        ENGINEER: lang === 'de' ? 'Zauberer, schließe deine Augen.' : 'Sorcerer, close your eyes.',
        PHANTOM_THIEF:
          lang === 'de' ? 'Phantom Thief, schließe deine Augen.' : 'Phantom Thief, close your eyes.',
        GNOSIA: lang === 'de' ? 'Werwölfe, schließt eure Augen.' : 'Werewolves, close your eyes.',
      };
      const line = closingSpeech[step.id];
      if (line) {
        audioEngine.speak(line, lang, soundEnabledRef.current);
      }
      return () => {
        clearNightVoiceTimer();
        audioEngine.stopSpeech();
      };
    }

    const startSpeech: Record<GnosiaNightStepId, string> = {
      NIGHT_FALL:
        cycle === 0
          ? lang === 'de'
            ? 'Nacht Null beginnt. Alle schließen die Augen.'
            : 'Night zero begins. Everyone, close your eyes.'
          : lang === 'de'
          ? `Nacht ${cycle} beginnt. Alle schließen die Augen.`
          : `Night ${cycle} begins. Everyone, close your eyes.`,
      ENGINEER: lang === 'de' ? 'Zauberer, öffne deine Augen.' : 'Sorcerer, open your eyes.',
      PHANTOM_THIEF:
        lang === 'de'
          ? 'Phantom Thief, öffne deine Augen und prüfe deine Rolle auf dem Bildschirm.'
          : 'Phantom Thief, open your eyes and check your role on the screen.',
      GNOSIA: lang === 'de' ? 'Werwölfe, öffnet eure Augen.' : 'Werewolves, open your eyes.',
    };

    if (step.id === 'NIGHT_FALL') {
      audioEngine.playGnosiaPhase(soundEnabledRef.current);
      nightVoiceTimerRef.current = window.setTimeout(() => {
        audioEngine.speak(startSpeech[step.id], lang, soundEnabledRef.current);
      }, 650);
    } else {
      audioEngine.playGnosiaPhase(soundEnabledRef.current);
      nightVoiceTimerRef.current = window.setTimeout(() => {
        audioEngine.speak(startSpeech[step.id], lang, soundEnabledRef.current);
      }, 450);
    }

    return () => {
      clearNightVoiceTimer();
      audioEngine.stopSpeech();
    };
  }, [screen, cycle, nightState.stepIndex, nightState.stage, nightState.completed, lang, clearNightVoiceTimer]);

  // Night 1-second countdown loop
  useEffect(() => {
    if (screen !== 'NIGHT' || nightPaused || nightState.completed) return;

    const timer = window.setTimeout(() => {
      const next = nightState.timeLeft - 1;
      if (nightState.stage === 'ACTIVE' && next > 0 && next <= 3) {
        audioEngine.playTick(next === 1, soundEnabledRef.current);
      }
      setNightState((prev) => {
        if (prev.completed) return prev;
        if (prev.timeLeft <= 1) {
          return computeNextNightState(prev, cycle);
        }
        return { ...prev, timeLeft: prev.timeLeft - 1 };
      });
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [
    screen,
    cycle,
    nightPaused,
    nightState.stepIndex,
    nightState.stage,
    nightState.timeLeft,
    nightState.completed,
    computeNextNightState,
  ]);

  // Resolve Night when completed -> Gnosia Bell -> Morning Report (or Conclusion if <=1 alive)
  useEffect(() => {
    if (screen !== 'NIGHT' || !nightState.completed || nightCompletedFiredRef.current) return;
    nightCompletedFiredRef.current = true;
    clearNightVoiceTimer();
    audioEngine.stopSpeech();

    if (cycle === 0) {
      audioEngine.playGnosiaBell(soundEnabledRef.current);
      if (roomIdRef.current) {
        updateGnosiaRoom(roomIdRef.current, {
          phase: 'MORNING',
          nightStep: 'NONE',
          cycle: 1,
          lastMorningEliminated: '',
        }).catch(() => {});
      }
      setLastMorningEliminated(null);
      setCycle(1);
      setScreen('MORNING');
      return;
    }

    // Resolve Gnosia attack vs. Guardian Angel protection
    const targetId = attackedRef.current;
    const savedId = secretPhantomRole === 'GUARDIAN_ANGEL' ? protectedRef.current : null;
    let remainingAlive = playersRef.current.filter((p) => p.status === 'ALIVE').length;

    if (targetId !== null && targetId !== savedId) {
      const victim = playersRef.current.find((p) => p.id === targetId);
      const victimName = victim?.name ?? `${lang === 'de' ? 'Spieler' : 'Player'} ${targetId}`;
      const nextPlayers: GnosiaPlayer[] = playersRef.current.map((p) =>
        p.id === targetId ? { ...p, status: 'ELIMINATED' } : p
      );
      remainingAlive = nextPlayers.filter((p) => p.status === 'ALIVE').length;
      setPlayers(nextPlayers);
      if (roomIdRef.current && roomPlayersRef.current.some((rp) => rp.slotId === targetId)) {
        updateRoomPlayerByHost(roomIdRef.current, targetId, { status: 'ELIMINATED' }).catch(() => {});
      }
      setLastMorningEliminated(victimName);
      setCycleLog((prev) => [
        ...prev,
        {
          cycle,
          phase: 'NIGHT_KILL',
          text:
            lang === 'de'
              ? `Nacht ${cycle}: ${victimName} wurde von den Werwölfen eliminiert`
              : `Night ${cycle}: ${victimName} was eliminated by Werewolves`,
        },
      ]);

      // Auto-evaluate win/loss in QR-Code mode where roles are known
      const autoOutcome = evaluateQrAutoOutcome(nextPlayers, roomPlayersRef.current, false);
      if (autoOutcome.rolesKnown && autoOutcome.winner) {
        setWinner(autoOutcome.winner);
        setWinReason(autoOutcome.reason ?? 'GNOSIA_MAJORITY');
        if (roomIdRef.current) {
          updateGnosiaRoom(roomIdRef.current, {
            phase: 'SUMMARY',
            nightStep: 'NONE',
            cycle: cycle + 1,
            lastMorningEliminated: victimName,
            winner: autoOutcome.winner,
          }).catch(() => {});
        }
        audioEngine.playGnosiaAuswertung(soundEnabledRef.current);
        setCycle((prev) => prev + 1);
        setScreen('SUMMARY');
        window.setTimeout(() => {
          audioEngine.speak(
            autoOutcome.winner === 'CREW'
              ? lang === 'de'
                ? `${victimName} wurde letzte Nacht eliminiert. Alle Gnosia sind besiegt — die Crew gewinnt!`
                : `${victimName} was eliminated last night. All Gnosia are defeated — Crew wins!`
              : lang === 'de'
              ? `${victimName} wurde letzte Nacht eliminiert. Die Gnosia sind in der Überzahl — Gnosia gewinnen!`
              : `${victimName} was eliminated last night. Gnosia now hold majority — Gnosia win!`,
            lang,
            soundEnabledRef.current
          );
        }, 1200);
        return;
      }

      const shouldAutoEnd = !autoOutcome.rolesKnown && playersRef.current.length > 1 && remainingAlive <= 1;
      if (shouldAutoEnd) {
        if (roomIdRef.current) {
          updateGnosiaRoom(roomIdRef.current, {
            phase: 'OUTCOME',
            nightStep: 'NONE',
            cycle: cycle + 1,
            lastMorningEliminated: victimName,
          }).catch(() => {});
        }
        setCycle((prev) => prev + 1);
        setScreen('OUTCOME');
        window.setTimeout(() => {
          audioEngine.speak(
            lang === 'de'
              ? `${victimName} wurde letzte Nacht eliminiert. Es ist nur noch ein Spieler übrig — die Runde ist beendet!`
              : `${victimName} was eliminated last night. Only one player remains — the game is over!`,
            lang,
            soundEnabledRef.current
          );
        }, 1800);
        return;
      }

      if (roomIdRef.current) {
        updateGnosiaRoom(roomIdRef.current, {
          phase: 'MORNING',
          nightStep: 'NONE',
          cycle: cycle + 1,
          lastMorningEliminated: victimName,
        }).catch(() => {});
      }
    } else {
      setLastMorningEliminated(null);
      setCycleLog((prev) => [
        ...prev,
        {
          cycle,
          phase: 'NIGHT_QUIET',
          text:
            lang === 'de'
              ? `Nacht ${cycle}: Niemand eliminiert`
              : `Night ${cycle}: Nobody eliminated`,
        },
      ]);
      const shouldAutoEndQuiet = playersRef.current.length > 1 && remainingAlive <= 1;
      if (roomIdRef.current) {
        updateGnosiaRoom(roomIdRef.current, {
          phase: shouldAutoEndQuiet ? 'OUTCOME' : 'MORNING',
          nightStep: 'NONE',
          cycle: cycle + 1,
          lastMorningEliminated: '',
        }).catch(() => {});
      }
    }

    const shouldAutoEndFinal = playersRef.current.length > 1 && remainingAlive <= 1;
    if (!shouldAutoEndFinal) {
      audioEngine.playGnosiaBell(soundEnabledRef.current);
    }
    setCycle((prev) => prev + 1);
    setScreen(shouldAutoEndFinal ? 'OUTCOME' : 'MORNING');
  }, [screen, nightState.completed, cycle, secretPhantomRole, lang, clearNightVoiceTimer, evaluateQrAutoOutcome]);

  // Play Gnosia Auswertung SFX & sync room when entering Conclusion / Auswertung screen
  useEffect(() => {
    if (screen !== 'OUTCOME') return;
    audioEngine.playGnosiaAuswertung(soundEnabledRef.current);
    if (roomIdRef.current) {
      updateGnosiaRoom(roomIdRef.current, {
        phase: 'OUTCOME',
        nightStep: 'NONE',
      }).catch(() => {});
    }
  }, [screen]);

  // Morning voice announcement (after rooster crow)
  useEffect(() => {
    if (screen !== 'MORNING') return;
    const timer = window.setTimeout(() => {
      const spoken =
        cycle === 1 && cycleLog.length === 0
          ? lang === 'de'
            ? 'Der Morgen graut. Alle öffnen jetzt ihre Augen. Alle kennen nun ihre Rollen — ihr seid bereit für Tag 1!'
            : 'Dawn breaks. Everyone, open your eyes. Everyone knows their roles now — ready for Day 1!'
          : lastMorningEliminated
          ? lang === 'de'
            ? `Der Morgen graut. Alle öffnen ihre Augen. ${lastMorningEliminated} wurde letzte Nacht eliminiert.`
            : `Dawn breaks. Everyone, open your eyes. ${lastMorningEliminated} was eliminated last night.`
          : lang === 'de'
          ? 'Der Morgen graut. Alle öffnen ihre Augen. Niemand wurde letzte Nacht eliminiert.'
          : 'Dawn breaks. Everyone, open your eyes. Nobody was eliminated last night.';
      audioEngine.speak(spoken, lang, soundEnabledRef.current);
    }, 2400);

    return () => {
      window.clearTimeout(timer);
      audioEngine.stopSpeech();
    };
  }, [screen, cycle, cycleLog.length, lastMorningEliminated, lang]);

  // Day discussion announcement (uses "Werwölfe" so card names stay clear and non-confusing)
  useEffect(() => {
    if (screen !== 'DAY') return;
    audioEngine.playGnosiaPhase(soundEnabledRef.current);
    const timer = window.setTimeout(() => {
      audioEngine.speak(
        lang === 'de'
          ? `Tag ${cycle}. Die Diskussionsphase beginnt. Findet die Werwölfe!`
          : `Day ${cycle}. The discussion phase begins. Find the Werewolves!`,
        lang,
        soundEnabledRef.current
      );
    }, 450);

    return () => window.clearTimeout(timer);
  }, [screen, cycle, lang]);

  const finalizePhoneVotes = useCallback(
    (votesList: GnosiaRoomVoteDoc[], candidateIds: number[]) => {
      const tally: Record<number, number> = {};
      votesList.forEach((v) => {
        tally[v.targetSlotId] = (tally[v.targetSlotId] ?? 0) + 1;
      });
      setAnonTally(tally);
      if (roomIdRef.current) {
        updateGnosiaRoom(roomIdRef.current, { phase: 'VOTE_TALLY' }).catch(() => {});
      }
      audioEngine.playGnosiaPhase(soundEnabledRef.current);
      const counts = candidateIds.map((id) => ({ id, votes: tally[id] ?? 0 }));
      const maxVotes = Math.max(0, ...counts.map((c) => c.votes));
      const winners = counts.filter((c) => c.votes === maxVotes && maxVotes > 0);
      if (winners.length === 1) {
        const topPlayer = playersRef.current.find((p) => p.id === winners[0].id);
        const name = topPlayer?.name ?? '';
        audioEngine.speak(
          lang === 'de'
            ? `Die Abstimmung ist beendet. ${name} hat die meisten Stimmen erhalten.`
            : `Voting is complete. ${name} received the most votes.`,
          lang,
          soundEnabledRef.current
        );
      } else {
        audioEngine.speak(
          lang === 'de'
            ? 'Die Abstimmung ist beendet. Es gibt einen Gleichstand!'
            : 'Voting is complete. The vote is tied!',
          lang,
          soundEnabledRef.current
        );
      }
      setScreen('VOTE_TALLY');
    },
    [lang]
  );

  // Subscribe to live smartphone votes when PHONE_VOTE screen is active
  useEffect(() => {
    if (screen !== 'PHONE_VOTE' || !roomId || !phoneVoteRoundKey) return;
    phoneVoteFinalizedRef.current = false;
    const unsub = subscribeRoomVotes(
      roomId,
      phoneVoteRoundKey,
      (votes) => {
        setPhoneVotes(votes);
      },
      () => {}
    );
    return () => unsub();
  }, [screen, roomId, phoneVoteRoundKey]);

  // Auto-finalize once all connected alive smartphone players have cast their vote
  useEffect(() => {
    if (screen !== 'PHONE_VOTE' || phoneVoteFinalizedRef.current) return;
    const connectedAliveCount = roomPlayers.filter((rp) => rp.status === 'ALIVE').length;
    if (
      connectedAliveCount > 0 &&
      connectedAliveCount >= alivePlayers.length &&
      phoneVotes.length >= connectedAliveCount
    ) {
      phoneVoteFinalizedRef.current = true;
      const timer = window.setTimeout(() => {
        finalizePhoneVotes(phoneVotes, anonCandidateIds);
      }, 650);
      return () => window.clearTimeout(timer);
    }
  }, [screen, phoneVotes, roomPlayers, alivePlayers.length, anonCandidateIds, finalizePhoneVotes]);

  const startColdSleepVoting = useCallback(
    (runoffCandidateIds?: number[]) => {
      audioEngine.unlock();
      setDayPaused(false);
      if (!runoffCandidateIds && voteMode === 'POINTING') {
        setVoteSeconds(VOTE_COUNTDOWN_START);
        setScreen('VOTE_COUNTDOWN');
        return;
      }

      const currentAlive = playersRef.current.filter((p) => p.status === 'ALIVE');
      const candidates = runoffCandidateIds ?? currentAlive.map((p) => p.id);

      // Use Live Smartphone Voting when QR_PHONE is selected and a room exists
      if (voteMode === 'QR_PHONE' && roomIdRef.current) {
        const nextRunoff = runoffCandidateIds ? phoneVoteRunoffIndex + 1 : 0;
        const roundKey = `c${cycle}_r${nextRunoff}`;
        setPhoneVoteRunoffIndex(nextRunoff);
        setPhoneVoteRoundKey(roundKey);
        setPhoneVotes([]);
        setAnonCandidateIds(candidates);
        setAnonIsRunoff(Boolean(runoffCandidateIds));
        setAnonTally({});
        phoneVoteFinalizedRef.current = false;

        updateGnosiaRoom(roomIdRef.current, {
          phase: 'VOTING',
          nightStep: 'NONE',
          voteRoundKey: roundKey,
          voteCandidateIds: candidates,
        }).catch(() => {});

        setScreen('PHONE_VOTE');
        audioEngine.playGnosiaPhase(soundEnabledRef.current);
        audioEngine.speak(
          runoffCandidateIds
            ? lang === 'de'
              ? 'Stichwahl! Stimmt jetzt erneut auf euren Handys ab.'
              : 'Runoff vote! Cast your votes again on your phones.'
            : lang === 'de'
            ? 'Cold Sleep Abstimmung! Stimmt jetzt geheim auf euren Handys ab.'
            : 'Cold Sleep vote! Cast your secret votes on your phones now.',
          lang,
          soundEnabledRef.current
        );
        return;
      }

      setAnonVoterIndex(0);
      setAnonSubStep('HANDOFF');
      setAnonCandidateIds(candidates);
      setAnonIsRunoff(Boolean(runoffCandidateIds));
      setAnonSelectedTargetId(null);
      setAnonTally({});
      setScreen('ANONYMOUS_VOTE');

      audioEngine.playGnosiaPhase(soundEnabledRef.current);
      audioEngine.speak(
        runoffCandidateIds
          ? lang === 'de'
            ? 'Stichwahl! Gebt das Gerät reihum weiter.'
            : 'Runoff vote! Pass the screen around again.'
          : lang === 'de'
          ? 'Die anonyme Abstimmung beginnt. Gebt das Gerät reihum weiter.'
          : 'Anonymous voting begins. Pass the screen around.',
        lang,
        soundEnabledRef.current
      );
    },
    [voteMode, lang, cycle, phoneVoteRunoffIndex]
  );

  // Day discussion countdown
  useEffect(() => {
    if (screen !== 'DAY' || dayPaused) return;
    if (dayTimeLeft <= 0) {
      startColdSleepVoting();
      return;
    }

    const timer = window.setTimeout(() => {
      const next = dayTimeLeft - 1;
      setDayTimeLeft(next);
      if (next > 0 && next <= 5) {
        audioEngine.playTick(next <= 2, soundEnabledRef.current);
      }
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [screen, dayTimeLeft, dayPaused, startColdSleepVoting]);

  // 5-second Vote Countdown -> Cold Sleep Selection
  useEffect(() => {
    if (screen !== 'VOTE_COUNTDOWN') return;

    if (voteSeconds === 0) {
      audioEngine.playBellChime('vote', soundEnabledRef.current);
      audioEngine.speak(
        lang === 'de' ? 'Zeigen!' : 'Point!',
        lang,
        soundEnabledRef.current
      );
      const nextTimer = window.setTimeout(() => {
        setScreen('COLD_SLEEP_SELECT');
      }, 1500);
      return () => window.clearTimeout(nextTimer);
    }

    if (voteSeconds === VOTE_COUNTDOWN_START) {
      audioEngine.playGnosiaPhase(soundEnabledRef.current);
    } else {
      audioEngine.playTick(voteSeconds <= 2, soundEnabledRef.current);
    }
    const spoken =
      voteSeconds === VOTE_COUNTDOWN_START
        ? lang === 'de'
          ? `Abstimmung für Cold Sleep! ${voteSeconds}`
          : `Vote for Cold Sleep! ${voteSeconds}`
        : String(voteSeconds);
    audioEngine.speak(spoken, lang, soundEnabledRef.current);

    const stepTimer = window.setTimeout(() => {
      setVoteSeconds((prev) => prev - 1);
    }, 1050);

    return () => window.clearTimeout(stepTimer);
  }, [screen, voteSeconds, lang]);

  const handleStartDay = () => {
    audioEngine.unlock();
    audioEngine.stopAllSfx();
    audioEngine.stopSpeech();
    const totalSec = discussionMinutes * 60;
    setDayTimeLeft(totalSec);
    setDayTotalDuration(totalSec);
    setDayPaused(false);
    if (roomId) {
      updateGnosiaRoom(roomId, {
        phase: 'DAY',
        nightStep: 'NONE',
        cycle,
      }).catch(() => {});
    }
    setScreen('DAY');
  };

  const handleSelectColdSleep = (playerId: number | null) => {
    audioEngine.unlock();
    const nextPlayers: GnosiaPlayer[] =
      playerId !== null
        ? players.map((p) => (p.id === playerId ? { ...p, status: 'COLD_SLEEP' } : p))
        : players;
    const remainingAlive = nextPlayers.filter((p) => p.status === 'ALIVE').length;

    let frozenName = '';
    if (playerId !== null) {
      const target = players.find((p) => p.id === playerId);
      const name = target?.name ?? `${lang === 'de' ? 'Spieler' : 'Player'} ${playerId}`;
      frozenName = name;
      setPlayers(nextPlayers);
      if (roomId && roomPlayers.some((rp) => rp.slotId === playerId)) {
        updateRoomPlayerByHost(roomId, playerId, { status: 'COLD_SLEEP' }).catch(() => {});
      }
      setLastColdSleepName(name);
      setCycleLog((prev) => [
        ...prev,
        {
          cycle,
          phase: 'COLD_SLEEP',
          text:
            lang === 'de'
              ? `Tag ${cycle}: ${name} → Cold Sleep`
              : `Day ${cycle}: ${name} → Cold Sleep`,
        },
      ]);
    } else {
      setLastColdSleepName(null);
      setCycleLog((prev) => [
        ...prev,
        {
          cycle,
          phase: 'COLD_SLEEP',
          text:
            lang === 'de'
              ? `Tag ${cycle}: Niemand in Cold Sleep`
              : `Day ${cycle}: Nobody entered Cold Sleep`,
        },
      ]);
    }

    // Automatic win/loss evaluation in QR-Code mode when smartphone roles are registered
    const autoOutcome = evaluateQrAutoOutcome(
      nextPlayers,
      roomPlayersRef.current,
      playerId === null
    );
    if (autoOutcome.rolesKnown && autoOutcome.winner) {
      setWinner(autoOutcome.winner);
      setWinReason(autoOutcome.reason ?? 'ALL_GNOSIA_FROZEN');
      if (roomId) {
        updateGnosiaRoom(roomId, {
          phase: 'SUMMARY',
          nightStep: 'NONE',
          lastColdSleepName: frozenName,
          winner: autoOutcome.winner,
        }).catch(() => {});
      }
      audioEngine.playGnosiaAuswertung(soundEnabledRef.current);
      const prefix = frozenName
        ? lang === 'de'
          ? `${frozenName} geht in den Cold Sleep. `
          : `${frozenName} enters Cold Sleep. `
        : '';
      audioEngine.speak(
        autoOutcome.winner === 'CREW'
          ? lang === 'de'
            ? `${prefix}Alle Werwölfe wurden eingefroren — die Crew gewinnt!`
            : `${prefix}All Werewolves have been frozen — Crew wins!`
          : lang === 'de'
          ? `${prefix}Die Werwölfe haben die Überzahl erreicht — Gnosia gewinnen!`
          : `${prefix}The Werewolves hold majority — Gnosia win!`,
        lang,
        soundEnabledRef.current
      );
      setScreen('SUMMARY');
      return;
    }

    if (autoOutcome.rolesKnown) {
      if (frozenName) {
        audioEngine.speak(
          lang === 'de'
            ? `${frozenName} geht in den Cold Sleep. Es sind noch Werwölfe an Bord — weiter zur nächsten Nacht.`
            : `${frozenName} enters Cold Sleep. Werewolves still remain — proceed to the next night.`,
          lang,
          soundEnabledRef.current
        );
      }
      if (roomId) {
        updateGnosiaRoom(roomId, {
          phase: 'POST_VOTE',
          lastColdSleepName: frozenName,
        }).catch(() => {});
      }
      setScreen('POST_VOTE');
      return;
    }

    // Fallback for non-QR / unregistered card sessions
    const manualAutoEnd = players.length > 1 && remainingAlive <= 1;
    if (frozenName) {
      audioEngine.speak(
        manualAutoEnd
          ? lang === 'de'
            ? `${frozenName} geht in den Cold Sleep. Nur noch ein Spieler ist übrig — die Runde ist beendet!`
            : `${frozenName} enters Cold Sleep. Only one player remains — the game is over!`
          : lang === 'de'
          ? `${frozenName} geht in den Cold Sleep.`
          : `${frozenName} enters Cold Sleep.`,
        lang,
        soundEnabledRef.current
      );
    }
    if (roomId) {
      updateGnosiaRoom(roomId, {
        phase: manualAutoEnd ? 'OUTCOME' : 'POST_VOTE',
        lastColdSleepName: frozenName,
      }).catch(() => {});
    }
    setScreen(manualAutoEnd ? 'OUTCOME' : 'POST_VOTE');
  };

  // ==================== SESSION ABORT CONFIRMATION ====================
  if (confirmAbortOpen) {
    return (
      <main className="mx-auto flex min-h-[100dvh] w-full max-w-[960px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8">
        <div className="pixel-box pixel-box-crimson p-8 text-center sm:p-12">
          <XOctagon className="mx-auto h-16 w-16 text-[#C93B34]" aria-hidden="true" />
          <h1 className="mt-5 font-display text-3xl font-bold text-[#F3EFE6] sm:text-5xl">
            {lang === 'de' ? 'Session abbrechen?' : 'Abort Session?'}
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-xl leading-relaxed text-[#E2DDD2] sm:text-2xl">
            {lang === 'de'
              ? 'Bei einem Sessionabbruch leben die Werwölfe (Gnosia) noch — deshalb gewinnen automatisch die Gnosia!'
              : 'If you abort the session, the Werewolves (Gnosia) are still alive — so Gnosia win automatically!'}
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={handleAbortSession}
              className="pixel-btn pixel-btn-primary inline-flex min-h-[68px] items-center justify-center gap-3 px-9 py-4 font-display text-xl font-bold"
            >
              <Skull className="h-6 w-6" aria-hidden="true" />
              <span>
                {lang === 'de'
                  ? 'Ja, abbrechen (Gnosia gewinnen)'
                  : 'Yes, Abort (Gnosia Win)'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setConfirmAbortOpen(false)}
              className="pixel-btn inline-flex min-h-[68px] items-center justify-center px-8 py-4 text-lg font-semibold text-[#F3EFE6]"
            >
              {lang === 'de' ? 'Weiterspielen' : 'Continue Playing'}
            </button>
          </div>
        </div>
      </main>
    );
  }

  // ==================== SCREEN 1: GNOSIA SETUP ====================
  if (screen === 'SETUP') {
    const cardRows: {
      roleId: RoleId;
      label: string;
      sub: string;
      count: number;
    }[] = [
      {
        roleId: 'werewolf',
        label: 'Gnosia',
        sub: lang === 'de' ? 'Karte: Werwolf' : 'Card: Werewolf',
        count: deck.counts.werewolf,
      },
      {
        roleId: 'fortune_teller',
        label: 'Engineer',
        sub: lang === 'de' ? 'Karte: Zauberer' : 'Card: Sorcerer',
        count: deck.counts.fortune_teller,
      },
      {
        roleId: 'phantom_thief',
        label: 'Phantom Thief',
        sub:
          lang === 'de'
            ? 'Zufällig: Guardian Angel / AC Follower'
            : 'Random: Guardian Angel / AC Follower',
        count: deck.counts.phantom_thief,
      },
      {
        roleId: 'villager',
        label: 'Crew',
        sub: lang === 'de' ? 'Karte: Dorfbewohner' : 'Card: Villager',
        count: deck.counts.villager,
      },
    ];

    return (
      <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1440px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackToSplash}
            className="pixel-btn inline-flex items-center gap-2.5 px-5 py-2.5 text-lg font-semibold text-[#F3EFE6]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            <span>{ui.back}</span>
          </button>

          <img
            src={GNOSIA_LOGO_SRC}
            alt="Gnosia Modus"
            className="h-12 w-auto object-contain sm:h-16"
          />
        </div>

        <div className="grid items-stretch gap-6 md:grid-cols-12 lg:gap-8">
          {/* Left: Session Settings — 4 clean stacked rows */}
          <div className="pixel-box pixel-box-blue flex flex-col justify-between gap-5 p-6 sm:p-8 md:col-span-7">
            {/* Row 1: Spieleranzahl (1-8 inkl. 1-2 Testmodus) */}
            <div>
              <h1 className="font-display text-xl font-bold text-[#F3EFE6] sm:text-2xl">
                {copy.setupPlayers}
              </h1>
              <div className="mt-2.5 grid grid-cols-4 gap-2.5 sm:grid-cols-8">
                {PLAYER_OPTIONS.map((count) => {
                  const active = count === playerCount;
                  return (
                    <button
                      key={count}
                      type="button"
                      onClick={() => handleSelectPlayerCount(count)}
                      aria-pressed={active}
                      className={`pixel-btn flex min-h-[58px] items-center justify-center sm:min-h-[64px] ${
                        active ? 'pixel-btn-gold' : 'text-[#B6C0D2]'
                      }`}
                    >
                      <span className="font-display text-2xl font-bold tabular-nums sm:text-3xl">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Row 2: Anzahl Gnosia */}
            <div className="border-t-2 border-[#E5D6B3]/16 pt-4">
              <h2 className="font-display text-xl font-bold text-[#F3EFE6] sm:text-2xl">
                {copy.setupGnosiaCount}
              </h2>
              <div className="mt-2.5 grid grid-cols-2 gap-3">
                {[1, 2].map((num) => {
                  const disabled = num === 2 && playerCount <= 1;
                  const active = deck.counts.werewolf === num;
                  return (
                    <button
                      key={num}
                      type="button"
                      disabled={disabled}
                      onClick={() => setGnosiaCount(num)}
                      aria-pressed={active}
                      className={`pixel-btn flex min-h-[60px] items-center justify-center sm:min-h-[68px] ${
                        active ? 'pixel-btn-primary' : 'text-[#B6C0D2]'
                      }`}
                    >
                      <span className="font-display text-2xl font-bold tabular-nums sm:text-3xl">
                        {num}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Row 3: Diskussionszeit */}
            <div className="border-t-2 border-[#E5D6B3]/16 pt-4">
              <h2 className="font-display text-xl font-bold text-[#F3EFE6] sm:text-2xl">
                {copy.setupDiscussionTime}
              </h2>
              <div className="mt-2.5 grid grid-cols-3 gap-3">
                {DISCUSSION_MINUTES_OPTIONS.map((mins) => {
                  const active = discussionMinutes === mins;
                  return (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setDiscussionMinutes(mins)}
                      aria-pressed={active}
                      className={`pixel-btn flex min-h-[60px] items-center justify-center sm:min-h-[68px] ${
                        active ? 'pixel-btn-gold' : 'text-[#B6C0D2]'
                      }`}
                    >
                      <span className="font-display text-2xl font-bold tabular-nums sm:text-3xl">
                        {mins}m
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Row 4: Abstimmung (Zeigefinger / Pass the Screen / QR-Code Handys) */}
            <div className="border-t-2 border-[#E5D6B3]/16 pt-4">
              <h2 className="font-display text-xl font-bold text-[#F3EFE6] sm:text-2xl">
                {copy.setupVoteMode}
              </h2>
              <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => setVoteMode('POINTING')}
                  aria-pressed={voteMode === 'POINTING'}
                  className={`pixel-btn flex min-h-[68px] items-center justify-center gap-2.5 px-3 py-2.5 text-left ${
                    voteMode === 'POINTING' ? 'pixel-btn-cyan' : 'text-[#B6C0D2]'
                  }`}
                >
                  <Hand className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="truncate font-display text-base font-bold leading-tight sm:text-lg">
                      {copy.voteModePointing}
                    </div>
                    <div className="truncate text-xs opacity-85">{copy.voteModePointingSub}</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setVoteMode('ANONYMOUS')}
                  aria-pressed={voteMode === 'ANONYMOUS'}
                  className={`pixel-btn flex min-h-[68px] items-center justify-center gap-2.5 px-3 py-2.5 text-left ${
                    voteMode === 'ANONYMOUS' ? 'pixel-btn-cyan' : 'text-[#B6C0D2]'
                  }`}
                >
                  <Vote className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="truncate font-display text-base font-bold leading-tight sm:text-lg">
                      {copy.voteModeAnonymous}
                    </div>
                    <div className="truncate text-xs opacity-85">{copy.voteModeAnonymousSub}</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setVoteMode('QR_PHONE')}
                  aria-pressed={voteMode === 'QR_PHONE'}
                  className={`pixel-btn flex min-h-[68px] items-center justify-center gap-2.5 px-3 py-2.5 text-left ${
                    voteMode === 'QR_PHONE' ? 'pixel-btn-cyan' : 'text-[#B6C0D2]'
                  }`}
                >
                  <QrCode className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="truncate font-display text-base font-bold leading-tight sm:text-lg">
                      {copy.voteModeQr}
                    </div>
                    <div className="truncate text-xs opacity-85">{copy.voteModeQrSub}</div>
                  </div>
                </button>
              </div>
            </div>
          </div>

          {/* Right: Cardset Overview */}
          <div className="pixel-box flex flex-col justify-between p-7 sm:p-9 md:col-span-5">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#F3EFE6] sm:text-3xl">
                {copy.setupDeckTitle}
              </h2>

              <div className="mt-5 divide-y divide-[#E5D6B3]/14">
                {cardRows.map((row) => (
                  <button
                    key={row.roleId}
                    type="button"
                    onClick={() => onInspectRole(row.roleId)}
                    className="gnosia-row-hover -mx-2 flex w-full items-center gap-4 px-2 py-3 text-left transition-colors"
                  >
                    <div className="w-13 shrink-0 overflow-hidden border-2 border-[#E5D6B3]/35 bg-[#090D16] sm:w-15">
                      <RoleCardArt roleId={row.roleId} showFooterBar={false} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xl font-semibold text-[#F3EFE6]">
                        {row.label}
                      </div>
                      <div className="truncate text-sm text-[#9AA6BC] sm:text-base">{row.sub}</div>
                    </div>
                    <span className="font-display text-3xl font-bold tabular-nums text-[#38BDF8]">
                      {row.count}×
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <p className="mt-5 border-t border-[#E5D6B3]/16 pt-4 text-base leading-relaxed text-[#7DD3FC]">
              {copy.secretRuleNote}
            </p>
          </div>
        </div>

        {/* Bottom Full-Width Continue CTA */}
        <div className="mt-6 lg:mt-8">
          <button
            type="button"
            onClick={handleProceedToDeal}
            className="pixel-btn pixel-btn-cyan inline-flex min-h-[72px] w-full items-center justify-center gap-3.5 px-8 py-4 font-display text-xl font-bold sm:text-2xl whitespace-nowrap"
          >
            <span>{copy.continueToDeal}</span>
            <ArrowRight className="h-7 w-7" aria-hidden="true" />
          </button>
        </div>
      </main>
    );
  }

  // ==================== SCREEN 2: DEAL & PLAYER NAMES ====================
  if (screen === 'DEAL') {
    return (
      <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1440px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setScreen('SETUP')}
            className="pixel-btn inline-flex items-center gap-2.5 px-5 py-2.5 text-lg font-semibold text-[#F3EFE6]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            <span>{ui.back}</span>
          </button>

          <img
            src={GNOSIA_LOGO_SRC}
            alt="Gnosia Modus"
            className="h-11 w-auto object-contain sm:h-14"
          />
        </div>

        <div className="grid items-stretch gap-6 md:grid-cols-12 lg:gap-8">
          {/* Left: Player Names + Live Phone Connection Status */}
          <div className="pixel-box pixel-box-blue p-7 sm:p-9 md:col-span-7">
            <h1 className="font-display text-2xl font-bold text-[#F3EFE6] sm:text-3xl lg:text-4xl">
              {copy.dealTitle}
            </h1>
            <p className="mt-2.5 text-lg text-[#B6C0D2] sm:text-xl">{copy.dealSubtitle}</p>

            <div className="mt-5 grid grid-cols-2 gap-3.5">
              {players.map((player) => {
                const remote = roomPlayers.find((rp) => rp.slotId === player.id);
                const cardReady = Boolean(remote && remote.cardRole !== 'NONE');
                return (
                  <label key={player.id} className="block">
                    <span className="sr-only">{player.name}</span>
                    <div className="gnosia-input-box flex items-center gap-2.5 border-2 px-3.5 py-2.5 focus-within:border-[#0284C7]">
                      <span className="font-display text-xl font-bold text-[#38BDF8]">
                        {player.id}
                      </span>
                      <input
                        type="text"
                        value={player.name}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPlayers((prev) =>
                            prev.map((p) => (p.id === player.id ? { ...p, name: val } : p))
                          );
                        }}
                        className="w-full min-w-0 bg-transparent text-lg font-semibold text-[#F3EFE6] outline-none sm:text-xl"
                      />
                      {remote && (
                        <span
                          title={
                            cardReady
                              ? lang === 'de'
                                ? 'Handy verbunden · Karte gewählt'
                                : 'Phone connected · Card chosen'
                              : lang === 'de'
                              ? 'Handy verbunden · wählt Karte…'
                              : 'Phone connected · choosing card…'
                          }
                          className={`inline-flex shrink-0 items-center gap-1 px-2 py-0.5 text-xs font-bold ${
                            cardReady
                              ? 'bg-[#0284C7] text-white'
                              : 'bg-[#0284C7]/15 text-[#0284C7]'
                          }`}
                        >
                          {cardReady ? (
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </span>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Right: Live Smartphone QR Code Lobby */}
          <div className="pixel-box pixel-box-gold flex flex-col items-center justify-between p-6 text-center sm:p-8 md:col-span-5">
            <div>
              <div className="inline-flex items-center gap-2 font-display text-2xl font-bold text-[#0284C7]">
                <QrCode className="h-6 w-6" aria-hidden="true" />
                <span>{lang === 'de' ? 'Per Handy beitreten' : 'Join on Phone'}</span>
              </div>
              <p className="mt-2 text-base leading-snug text-[#47607E]">
                {lang === 'de'
                  ? 'QR-Code scannen, Name eingeben & gezogene Karte wählen — dann sieht jeder seine Tag-0-Rolle, schützt als Guardian Angel & stimmt direkt am Handy ab.'
                  : 'Scan QR code, enter your name & pick your dealt card — see your Day 0 role, protect as Guardian Angel & vote live on your phone.'}
              </p>
            </div>

            {qrDataUrl && (
              <div className="my-4 border-2 border-[#0284C7]/35 bg-white p-3 shadow-sm">
                <img
                  src={qrDataUrl}
                  alt="Gnosia Join QR Code"
                  className="h-44 w-44 object-contain sm:h-48 sm:w-48"
                />
              </div>
            )}

            <div className="w-full space-y-2.5">
              <div className="flex items-center justify-center gap-4 text-sm font-bold text-[#0F2440]">
                <span>
                  {lang === 'de'
                    ? `Handys: ${roomPlayers.length}/${playerCount}`
                    : `Phones: ${roomPlayers.length}/${playerCount}`}
                </span>
                <span>·</span>
                <span className="text-[#0284C7]">
                  {lang === 'de'
                    ? `Karten bereit: ${roomPlayers.filter((rp) => rp.cardRole !== 'NONE').length}/${playerCount}`
                    : `Cards ready: ${roomPlayers.filter((rp) => rp.cardRole !== 'NONE').length}/${playerCount}`}
                </span>
              </div>

              {roomId && (
                <button
                  type="button"
                  onClick={() => {
                    const url = `${getPublicJoinBaseUrl()}/?room=${roomId}`;
                    navigator.clipboard?.writeText(url).catch(() => {});
                    setCopiedLink(true);
                    window.setTimeout(() => setCopiedLink(false), 2000);
                  }}
                  className="pixel-btn inline-flex min-h-[46px] w-full items-center justify-center gap-2 px-4 py-2 text-base font-bold"
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-4 w-4 text-[#0284C7]" aria-hidden="true" />
                      <span>{lang === 'de' ? 'Beitritts-Link kopiert!' : 'Join link copied!'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" aria-hidden="true" />
                      <span>{lang === 'de' ? 'Beitritts-Link kopieren' : 'Copy Join Link'}</span>
                    </>
                  )}
                </button>
              )}

              <p className="flex items-start justify-center gap-1.5 border border-[#0284C7]/25 bg-[#E0F2FE]/60 px-3 py-2 text-left text-xs font-semibold leading-snug text-[#1E3A5F]">
                <RefreshCw className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0284C7]" aria-hidden="true" />
                <span>
                  {lang === 'de'
                    ? 'Hinweis: Bitte die Website auf dem Handy neu laden, falls sich etwas nicht aktualisiert oder eine neue Runde startet.'
                    : 'Tip: Please reload the webpage on your phone if anything does not update or a new round starts.'}
                </span>
              </p>
            </div>
          </div>
        </div>

        <div className="mt-6 lg:mt-8">
          <button
            type="button"
            onClick={handleStartMatch}
            className="pixel-btn pixel-btn-primary inline-flex min-h-[74px] w-full items-center justify-center gap-3.5 px-8 py-4 font-display text-xl font-bold sm:text-2xl whitespace-nowrap"
          >
            <Moon className="h-7 w-7" aria-hidden="true" />
            <span>{copy.startNightZero}</span>
          </button>
        </div>
      </main>
    );
  }

  // ==================== SCREEN 3: NIGHT PHASE (NIGHT 0 & NIGHT X) ====================
  if (screen === 'NIGHT') {
    const seq = getNightSequence(cycle);
    const step = seq[nightState.stepIndex];
    const isIntermission = nightState.stage === 'INTERMISSION';
    const isPhantomActive = !isIntermission && step.id === 'PHANTOM_THIEF';
    const isGnosiaActive = !isIntermission && step.id === 'GNOSIA';
    const isEngineerActive = !isIntermission && step.id === 'ENGINEER';

    const progress =
      nightState.totalDuration > 0
        ? Math.max(0, Math.min(1, nightState.timeLeft / nightState.totalDuration))
        : 0;
    const radius = 84;
    const circumference = 2 * Math.PI * radius;
    const strokeDashoffset = circumference * (1 - progress);

    const ringStroke = isIntermission
      ? '#9AA6BC'
      : isGnosiaActive || (isPhantomActive && secretPhantomRole === 'AC_FOLLOWER')
      ? '#C93B34'
      : isPhantomActive && secretPhantomRole === 'GUARDIAN_ANGEL'
      ? '#38BDF8'
      : '#D6B26E';

    const boxAccent = isIntermission
      ? 'pixel-box'
      : isGnosiaActive || (isPhantomActive && secretPhantomRole === 'AC_FOLLOWER')
      ? 'pixel-box pixel-box-crimson'
      : isPhantomActive && secretPhantomRole === 'GUARDIAN_ANGEL'
      ? 'pixel-box pixel-box-blue'
      : 'pixel-box pixel-box-gold';

    const activeCardRole: RoleId | 'unknown' = isIntermission
      ? 'unknown'
      : step.id === 'ENGINEER'
      ? 'fortune_teller'
      : step.id === 'GNOSIA'
      ? 'werewolf'
      : step.id === 'PHANTOM_THIEF'
      ? 'phantom_thief'
      : 'unknown';

    const heading = isIntermission
      ? copy.closeEyesHeading
      : step.id === 'NIGHT_FALL'
      ? cycle === 0
        ? copy.nightZeroTitle
        : copy.nightTitle(cycle)
      : step.id === 'ENGINEER'
      ? lang === 'de'
        ? 'Zauberer (Engineer)'
        : 'Sorcerer (Engineer)'
      : step.id === 'GNOSIA'
      ? lang === 'de'
        ? 'Werwölfe (Gnosia)'
        : 'Werewolves (Gnosia)'
      : 'Phantom Thief';

    return (
      <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1440px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
        <div
          className={`${boxAccent} grid items-center gap-8 p-7 sm:p-10 md:grid-cols-12 lg:gap-12 lg:p-12`}
        >
          {/* Left: Card Art + Compact Timer Ring */}
          <div className="flex flex-col items-center gap-6 md:col-span-4">
            <div className="pixel-box pixel-box-gold relative w-full max-w-[230px] p-2 sm:max-w-[270px]">
              <RoleCardArt roleId={activeCardRole} />
              {step.id === 'NIGHT_FALL' && !isIntermission && (
                <div className="pixel-box pixel-box-gold absolute right-4 top-4 flex h-12 w-12 items-center justify-center">
                  <Bell className="h-6 w-6 text-[#D6B26E]" aria-hidden="true" />
                </div>
              )}
            </div>

            <div className="relative flex h-44 w-44 items-center justify-center">
              <svg className="h-full w-full -rotate-90" viewBox="0 0 192 192" aria-hidden="true">
                <circle
                  cx="96"
                  cy="96"
                  r={radius}
                  fill="none"
                  stroke="rgba(15, 36, 64, 0.14)"
                  strokeWidth="10"
                />
                <circle
                  cx="96"
                  cy="96"
                  r={radius}
                  fill="none"
                  stroke={ringStroke}
                  strokeWidth="10"
                  strokeLinecap="butt"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-[stroke-dashoffset] duration-700 ease-linear"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-mono text-5xl font-bold tabular-nums text-[#F3EFE6]">
                  {nightState.timeLeft}s
                </span>
              </div>
            </div>
          </div>

          {/* Right: Role Instructions, Secret Phantom Role Reveal & Night Target Picker */}
          <div className="flex flex-col md:col-span-8">
            <p className="font-display text-lg text-[#D6B26E]">
              {isIntermission
                ? copy.closeEyesSub
                : cycle === 0
                ? copy.nightZeroTitle
                : copy.nightTitle(cycle)}
            </p>

            <h1 className="mt-1 font-display text-3xl leading-tight text-[#F3EFE6] sm:text-5xl">
              {heading}
            </h1>

            {/* SECRET PHANTOM THIEF IDENTITY PANEL — ONLY VISIBLE WHILE PHANTOM THIEF HAS EYES OPEN */}
            {isPhantomActive && (
              <div
                className={`mt-5 p-5 sm:p-6 ${
                  secretPhantomRole === 'GUARDIAN_ANGEL'
                    ? 'pixel-box pixel-box-blue'
                    : 'pixel-box pixel-box-crimson'
                }`}
              >
                <div className="flex flex-wrap items-center gap-3">
                  {secretPhantomRole === 'GUARDIAN_ANGEL' ? (
                    <Shield className="h-7 w-7 text-[#38BDF8]" aria-hidden="true" />
                  ) : (
                    <Skull className="h-7 w-7 text-[#C93B34]" aria-hidden="true" />
                  )}
                  <span className="font-display text-2xl font-bold text-[#F3EFE6] sm:text-3xl">
                    {secretPhantomRole === 'GUARDIAN_ANGEL'
                      ? copy.guardianAngelName
                      : copy.acFollowerName}
                  </span>
                  <span
                    className={`font-display text-base ${
                      secretPhantomRole === 'GUARDIAN_ANGEL'
                        ? 'text-[#38BDF8]'
                        : 'text-[#F2726B]'
                    }`}
                  >
                    ·{' '}
                    {secretPhantomRole === 'GUARDIAN_ANGEL'
                      ? copy.guardianAngelTeam
                      : copy.acFollowerTeam}
                  </span>
                </div>

                <p className="mt-3 text-lg leading-relaxed text-[#E2DDD2] sm:text-xl">
                  {secretPhantomRole === 'GUARDIAN_ANGEL'
                    ? copy.guardianAngelDesc
                    : copy.acFollowerDesc}
                </p>

                {cycle === 0 && (
                  <p className="mt-3 font-display text-base text-[#D6B26E]">
                    {copy.phantomZeroPrompt}
                  </p>
                )}
              </div>
            )}

            {/* Regular prompt text for other steps */}
            {!isPhantomActive && (
              <p className="mt-4 text-xl leading-relaxed text-[#E2DDD2] sm:text-2xl">
                {isIntermission
                  ? lang === 'de'
                    ? 'Schließe deine Augen — kurze Pause vor der nächsten Rolle…'
                    : 'Close your eyes — short pause before the next role…'
                  : step.id === 'NIGHT_FALL'
                  ? lang === 'de'
                    ? 'Alle Spieler schließen ihre Augen.'
                    : 'All players close their eyes.'
                  : isEngineerActive
                  ? copy.engineerNightPrompt
                  : isGnosiaActive && cycle === 0
                  ? copy.gnosiaZeroPrompt
                  : copy.gnosiaAttackPrompt}
              </p>
            )}

            {/* INTERACTIVE TARGET PICKER FOR PHANTOM THIEF (NIGHT 1+) */}
            {isPhantomActive && cycle >= 1 && (
              <div className="mt-6">
                {roomPlayers.some(
                  (rp) =>
                    rp.cardRole === 'phantom_thief' &&
                    rp.nightActionCycle === cycle &&
                    rp.nightTargetId > 0
                ) && (
                  <p className="mb-3 inline-flex items-center gap-2 border-2 border-[#0284C7]/45 bg-[#E0F2FE] px-4 py-2 text-base font-bold text-[#0284C7]">
                    <Smartphone className="h-5 w-5" aria-hidden="true" />
                    <span>
                      {lang === 'de'
                        ? 'Auswahl geheim vom Handy empfangen ✓'
                        : 'Secret choice received from phone ✓'}
                    </span>
                  </p>
                )}
                <p className="mb-3 text-lg font-semibold text-[#F3EFE6]">
                  {secretPhantomRole === 'GUARDIAN_ANGEL'
                    ? copy.guardianProtectPrompt
                    : copy.acDummyPrompt}
                </p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {alivePlayers.map((p) => {
                    const selected =
                      secretPhantomRole === 'GUARDIAN_ANGEL'
                        ? protectedPlayerId === p.id
                        : acCoverPlayerId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          if (secretPhantomRole === 'GUARDIAN_ANGEL') {
                            setProtectedPlayerId(p.id);
                          } else {
                            setAcCoverPlayerId(p.id);
                          }
                        }}
                        className={`pixel-btn min-h-[58px] px-4 py-3 text-lg font-bold ${
                          selected
                            ? secretPhantomRole === 'GUARDIAN_ANGEL'
                              ? 'pixel-btn-cyan'
                              : 'pixel-btn-primary'
                            : 'text-[#F3EFE6]'
                        }`}
                      >
                        {p.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* INTERACTIVE TARGET PICKER FOR GNOSIA ATTACK (NIGHT 1+) */}
            {isGnosiaActive && cycle >= 1 && (
              <div className="mt-6">
                {roomPlayers.some(
                  (rp) =>
                    rp.cardRole === 'werewolf' &&
                    rp.nightActionCycle === cycle &&
                    rp.nightTargetId > 0
                ) && (
                  <p className="mb-3 inline-flex items-center gap-2 border-2 border-[#C93B34]/45 bg-[#FEE2E2] px-4 py-2 text-base font-bold text-[#C93B34]">
                    <Smartphone className="h-5 w-5" aria-hidden="true" />
                    <span>
                      {lang === 'de'
                        ? 'Ziel vom Handy empfangen ✓'
                        : 'Target received from phone ✓'}
                    </span>
                  </p>
                )}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {alivePlayers.map((p) => {
                    const selected = attackedPlayerId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setAttackedPlayerId(p.id)}
                        className={`pixel-btn min-h-[58px] px-4 py-3 text-lg font-bold ${
                          selected ? 'pixel-btn-primary' : 'text-[#F3EFE6]'
                        }`}
                      >
                        {p.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Compact Night Controls */}
            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                disabled={isIntermission}
                onClick={() =>
                  setNightState((prev) => ({
                    ...prev,
                    timeLeft: prev.timeLeft + 10,
                    totalDuration: prev.totalDuration + 10,
                  }))
                }
                className="pixel-btn pixel-btn-outline-gold inline-flex min-h-[56px] items-center gap-2 px-6 py-3 font-display text-lg text-[#F3EFE6]"
              >
                <Plus className="h-5 w-5 text-[#D6B26E]" aria-hidden="true" />
                <span>+10s</span>
              </button>

              <button
                type="button"
                onClick={() => setNightPaused((prev) => !prev)}
                className="pixel-btn inline-flex min-h-[56px] items-center gap-2 px-6 py-3 text-lg font-semibold text-[#F3EFE6]"
              >
                {nightPaused ? (
                  <>
                    <Play className="h-5 w-5 text-[#D6B26E]" aria-hidden="true" />
                    <span>{ui.resume}</span>
                  </>
                ) : (
                  <>
                    <Pause className="h-5 w-5 text-[#D6B26E]" aria-hidden="true" />
                    <span>{ui.pause}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  setNightState((prev) =>
                    prev.completed ? prev : computeNextNightState(prev, cycle)
                  )
                }
                className="pixel-btn inline-flex min-h-[56px] items-center gap-2 px-6 py-3 text-lg font-semibold text-[#E2DDD2]"
              >
                <SkipForward className="h-5 w-5 text-[#D6B26E]" aria-hidden="true" />
                <span>{copy.skipPhase}</span>
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  // ==================== SCREEN 4: MORNING REPORT ====================
  if (screen === 'MORNING') {
    const isFirstMorning = cycle === 1 && cycleLog.length === 0;
    const frameClass = lastMorningEliminated
      ? 'pixel-box pixel-box-crimson'
      : 'pixel-box pixel-box-gold';

    return (
      <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1200px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
        <div className={`${frameClass} p-9 text-center sm:p-14 lg:p-16`}>
          <div
            className={`${frameClass} mx-auto flex h-24 w-24 items-center justify-center sm:h-28 sm:w-28`}
          >
            {lastMorningEliminated ? (
              <Skull className="h-12 w-12 text-[#C93B34] sm:h-14 sm:w-14" aria-hidden="true" />
            ) : (
              <Sun className="h-12 w-12 text-[#D6B26E] sm:h-14 sm:w-14" aria-hidden="true" />
            )}
          </div>

          <p className="mt-6 font-display text-lg text-[#D6B26E] sm:text-xl">
            {copy.morningTitle(cycle)}
          </p>

          <h1 className="mt-3 font-display text-3xl leading-tight text-[#F3EFE6] sm:text-5xl">
            {isFirstMorning
              ? copy.morningNightZero
              : lastMorningEliminated
              ? copy.morningEliminated(lastMorningEliminated)
              : copy.morningProtected}
          </h1>

          {/* Active Crew Overview */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {players.map((p) => (
              <span
                key={p.id}
                className={`border-2 px-4 py-2 text-base font-semibold sm:text-lg ${
                  p.status === 'ALIVE'
                    ? 'gnosia-chip-alive'
                    : p.status === 'COLD_SLEEP'
                    ? 'gnosia-chip-cold line-through'
                    : 'gnosia-chip-dead line-through'
                }`}
              >
                {p.name}
                {p.status === 'COLD_SLEEP'
                  ? ` (${copy.coldSleepLabel})`
                  : p.status === 'ELIMINATED'
                  ? ` (${copy.eliminatedLabel})`
                  : ''}
              </span>
            ))}
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-5">
            <button
              type="button"
              onClick={handleStartDay}
              className="pixel-btn pixel-btn-gold inline-flex min-h-[70px] items-center justify-center gap-3 px-10 py-4 font-display text-xl font-bold sm:text-2xl whitespace-nowrap"
            >
              <Sun className="h-6 w-6" aria-hidden="true" />
              <span>{copy.startDayBtn(cycle)}</span>
            </button>

            {!isFirstMorning && (
              <button
                type="button"
                onClick={() => {
                  if (hasKnownQrRoles) {
                    setConfirmAbortOpen(true);
                  } else {
                    audioEngine.stopAllSfx();
                    audioEngine.stopSpeech();
                    setScreen('OUTCOME');
                  }
                }}
                className="pixel-btn inline-flex min-h-[70px] items-center justify-center gap-2.5 px-7 py-4 text-lg font-semibold text-[#F3EFE6] sm:text-xl whitespace-nowrap"
              >
                {hasKnownQrRoles ? (
                  <>
                    <XOctagon className="h-5 w-5 text-[#C93B34]" aria-hidden="true" />
                    <span>{lang === 'de' ? 'Session abbrechen' : 'Abort Session'}</span>
                  </>
                ) : (
                  <>
                    <Flag className="h-5 w-5 text-[#D6B26E]" aria-hidden="true" />
                    <span>{copy.endGameNow}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </main>
    );
  }

  // ==================== SCREEN 5: DAY DISCUSSION & 5s VOTE COUNTDOWN ====================
  if (screen === 'DAY' || screen === 'VOTE_COUNTDOWN') {
    const isVoting = screen === 'VOTE_COUNTDOWN';
    const progress = isVoting
      ? Math.max(0, Math.min(1, voteSeconds / VOTE_COUNTDOWN_START))
      : dayTotalDuration > 0
      ? Math.max(0, Math.min(1, dayTimeLeft / dayTotalDuration))
      : 0;

    const radius = 116;
    const circumference = 2 * Math.PI * radius;
    const strokeDashoffset = circumference * (1 - progress);
    const isUrgent = isVoting || dayTimeLeft <= 30;
    const ringColor = isUrgent ? '#C93B34' : '#38BDF8';

    return (
      <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1440px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
        <div
          className={`pixel-box ${
            isUrgent ? 'pixel-box-crimson' : 'pixel-box-blue'
          } grid items-center gap-8 p-7 sm:p-10 md:grid-cols-12 lg:gap-14 lg:p-14`}
        >
          {/* Left: Big Timer Ring */}
          <div className="flex flex-col items-center justify-center md:col-span-5">
            <div className="relative flex h-64 w-64 items-center justify-center sm:h-72 sm:w-72 lg:h-80 lg:w-80">
              <svg className="h-full w-full -rotate-90" viewBox="0 0 260 260" aria-hidden="true">
                <circle
                  cx="130"
                  cy="130"
                  r={radius}
                  fill="none"
                  stroke="rgba(15, 36, 64, 0.14)"
                  strokeWidth="13"
                />
                <circle
                  cx="130"
                  cy="130"
                  r={radius}
                  fill="none"
                  stroke={ringColor}
                  strokeWidth="13"
                  strokeLinecap="butt"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-[stroke-dashoffset] duration-700 ease-linear"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                {isVoting ? (
                  <span className="font-display text-5xl font-bold text-[#C93B34] sm:text-6xl">
                    {voteSeconds === 0 ? (lang === 'de' ? 'ZEIGEN!' : 'POINT!') : `${voteSeconds}s`}
                  </span>
                ) : (
                  <>
                    <span className="font-mono text-6xl font-bold tabular-nums text-[#F3EFE6] sm:text-7xl">
                      {formatClock(dayTimeLeft)}
                    </span>
                    {dayPaused && (
                      <span className="mt-2 font-display text-lg text-[#D6B26E]">
                        {lang === 'de' ? 'Pausiert' : 'Paused'}
                      </span>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Right: Title, Alive Crew Chips & Controls */}
          <div className="flex flex-col items-center text-center md:col-span-7 md:items-start md:text-left">
            <h1 className="font-display text-3xl leading-tight text-[#F3EFE6] sm:text-5xl lg:text-6xl">
              {isVoting ? copy.voteTitle(cycle) : copy.dayTitle(cycle)}
            </h1>

            <p className="mt-4 text-xl leading-relaxed text-[#E2DDD2] sm:text-2xl">
              {isVoting
                ? lang === 'de'
                  ? 'Bei 0 zeigen alle gleichzeitig auf die Person für den Cold Sleep!'
                  : 'At 0 everyone points simultaneously at who enters Cold Sleep!'
                : lang === 'de'
                ? 'Diskutiert und findet die Werwölfe. Niemand darf Karten vorzeigen!'
                : 'Debate and uncover the Werewolves. No showing cards!'}
            </p>

            {/* Live Crew Status Strip */}
            <div className="mt-6 flex flex-wrap justify-center gap-2.5 md:justify-start">
              {players.map((p) => (
                <span
                  key={p.id}
                  className={`border px-3.5 py-1.5 text-base font-medium ${
                    p.status === 'ALIVE'
                      ? 'gnosia-chip-alive'
                      : 'gnosia-chip-cold line-through opacity-75'
                  }`}
                >
                  {p.name}
                </span>
              ))}
            </div>

            {!isVoting ? (
              <div className="mt-8 flex w-full flex-wrap items-center justify-center gap-4 md:justify-start">
                <button
                  type="button"
                  onClick={() => startColdSleepVoting()}
                  className="pixel-btn pixel-btn-primary inline-flex min-h-[66px] items-center justify-center gap-3 px-8 py-4 font-display text-lg sm:text-xl whitespace-nowrap"
                >
                  <FastForward className="h-6 w-6" aria-hidden="true" />
                  <span>{copy.btnColdSleepVote}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDayPaused((prev) => !prev)}
                  className="pixel-btn inline-flex min-h-[66px] items-center justify-center gap-2.5 px-6 py-4 text-lg font-semibold text-[#F3EFE6] whitespace-nowrap"
                >
                  {dayPaused ? (
                    <>
                      <Play className="h-5 w-5 text-[#D6B26E]" aria-hidden="true" />
                      <span>{ui.resume}</span>
                    </>
                  ) : (
                    <>
                      <Pause className="h-5 w-5 text-[#D6B26E]" aria-hidden="true" />
                      <span>{ui.pause}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDayTimeLeft((prev) => prev + 30);
                    setDayTotalDuration((prev) => Math.max(prev, dayTimeLeft + 30));
                  }}
                  className="pixel-btn pixel-btn-outline-gold inline-flex min-h-[66px] items-center justify-center gap-2 px-5 py-4 font-display text-lg text-[#F3EFE6] whitespace-nowrap"
                >
                  <Plus className="h-5 w-5 text-[#D6B26E]" aria-hidden="true" />
                  <span>+30s</span>
                </button>
              </div>
            ) : (
              <div className="mt-8">
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.stopSpeech();
                    setScreen('COLD_SLEEP_SELECT');
                  }}
                  className="pixel-btn inline-flex min-h-[60px] items-center justify-center px-7 py-3.5 text-lg font-semibold text-[#E2DDD2]"
                >
                  {lang === 'de' ? 'Direkt zur Auswahl →' : 'Skip to Selection →'}
                </button>
              </div>
            )}
          </div>
        </div>
      </main>
    );
  }

  // ==================== SCREEN 5B: ANONYMOUS VOTE (PASS THE SCREEN) ====================
  if (screen === 'ANONYMOUS_VOTE') {
    const currentVoter = alivePlayers[anonVoterIndex];
    const eligibleCandidates = alivePlayers.filter(
      (p) => anonCandidateIds.includes(p.id) && p.id !== currentVoter?.id
    );
    const ballotCandidates =
      eligibleCandidates.length > 0
        ? eligibleCandidates
        : alivePlayers.filter((p) => anonCandidateIds.includes(p.id));

    const handleConfirmSecretVote = () => {
      if (anonSelectedTargetId === null) return;
      audioEngine.unlock();
      audioEngine.playTick(false, soundEnabledRef.current);

      const nextTally: Record<number, number> = {
        ...anonTally,
        [anonSelectedTargetId]: (anonTally[anonSelectedTargetId] ?? 0) + 1,
      };
      setAnonTally(nextTally);
      setAnonSelectedTargetId(null);

      if (anonVoterIndex + 1 < alivePlayers.length) {
        setAnonVoterIndex((prev) => prev + 1);
        setAnonSubStep('HANDOFF');
      } else {
        // All active players have voted -> reveal anonymous tally!
        audioEngine.playGnosiaPhase(soundEnabledRef.current);
        const counts = anonCandidateIds.map((id) => ({
          id,
          votes: nextTally[id] ?? 0,
        }));
        const maxVotes = Math.max(0, ...counts.map((c) => c.votes));
        const winners = counts.filter((c) => c.votes === maxVotes && maxVotes > 0);
        if (winners.length === 1) {
          const topPlayer = players.find((p) => p.id === winners[0].id);
          const name = topPlayer?.name ?? '';
          audioEngine.speak(
            lang === 'de'
              ? `Die Abstimmung ist beendet. ${name} hat die meisten Stimmen erhalten.`
              : `Voting is complete. ${name} received the most votes.`,
            lang,
            soundEnabledRef.current
          );
        } else {
          audioEngine.speak(
            lang === 'de'
              ? 'Die Abstimmung ist beendet. Es gibt einen Gleichstand!'
              : 'Voting is complete. The vote is tied!',
            lang,
            soundEnabledRef.current
          );
        }
        setScreen('VOTE_TALLY');
      }
    };

    return (
      <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1200px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
        <div className="pixel-box pixel-box-blue p-8 text-center sm:p-12">
          <div className="flex flex-wrap items-center justify-center gap-3">
            <span className="font-display text-lg font-bold text-[#0284C7] sm:text-xl">
              {copy.voteTitle(cycle)}
            </span>
            {anonIsRunoff && (
              <span className="border-2 border-[#C93B34] px-3 py-0.5 font-display text-base font-bold text-[#C93B34]">
                {copy.anonRunoffBadge}
              </span>
            )}
            <span className="font-display text-lg text-[#566C87] sm:text-xl">
              · {copy.anonProgress(anonVoterIndex + 1, alivePlayers.length)}
            </span>
          </div>

          {anonSubStep === 'HANDOFF' ? (
            <div className="py-8 sm:py-12">
              <div className="pixel-box pixel-box-blue mx-auto flex h-24 w-24 items-center justify-center">
                <EyeOff className="h-12 w-12 text-[#0284C7]" aria-hidden="true" />
              </div>

              <p className="mt-7 text-xl text-[#566C87] sm:text-2xl">{copy.anonHandoffTitle}</p>
              <h1 className="mt-2 font-display text-4xl font-bold text-[#F3EFE6] sm:text-6xl">
                {currentVoter?.name}
              </h1>

              <div className="mt-10 flex flex-col items-center gap-4">
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.unlock();
                    setAnonSelectedTargetId(null);
                    setAnonSubStep('BALLOT');
                  }}
                  className="pixel-btn pixel-btn-cyan inline-flex min-h-[76px] items-center justify-center gap-3 px-10 py-4 font-display text-xl font-bold sm:text-2xl"
                >
                  <Vote className="h-7 w-7" aria-hidden="true" />
                  <span>{copy.anonHandoffBtn(currentVoter?.name ?? '')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    audioEngine.stopSpeech();
                    setScreen('COLD_SLEEP_SELECT');
                  }}
                  className="mt-2 text-base font-semibold text-[#566C87] underline underline-offset-4 hover:text-[#0F2440]"
                >
                  {copy.anonSwitchManual}
                </button>
              </div>
            </div>
          ) : (
            <div className="pt-6">
              <h1 className="font-display text-2xl font-bold text-[#F3EFE6] sm:text-4xl">
                {copy.anonBallotPrompt(currentVoter?.name ?? '')}
              </h1>

              <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3">
                {ballotCandidates.map((candidate) => {
                  const selected = anonSelectedTargetId === candidate.id;
                  return (
                    <button
                      key={candidate.id}
                      type="button"
                      onClick={() => setAnonSelectedTargetId(candidate.id)}
                      className={`pixel-btn flex min-h-[74px] items-center justify-center gap-2.5 px-5 py-4 font-display text-xl font-bold sm:text-2xl ${
                        selected ? 'pixel-btn-primary' : 'text-[#F3EFE6]'
                      }`}
                    >
                      {selected && <Check className="h-6 w-6 shrink-0" aria-hidden="true" />}
                      <span className="truncate">{candidate.name}</span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
                <button
                  type="button"
                  disabled={anonSelectedTargetId === null}
                  onClick={handleConfirmSecretVote}
                  className="pixel-btn pixel-btn-cyan inline-flex min-h-[72px] items-center justify-center gap-3 px-10 py-4 font-display text-xl font-bold sm:text-2xl"
                >
                  <Check className="h-6 w-6" aria-hidden="true" />
                  <span>{copy.anonConfirmVote}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    );
  }

  // ==================== SCREEN 5B-2: LIVE SMARTPHONE VOTING ====================
  if (screen === 'PHONE_VOTE') {
    const votedSlotIds = new Set(phoneVotes.map((v) => v.voterSlotId));

    return (
      <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1200px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
        <div className="pixel-box pixel-box-blue p-8 text-center sm:p-12">
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Smartphone className="h-7 w-7 text-[#0284C7]" aria-hidden="true" />
            <span className="font-display text-xl font-bold text-[#0284C7]">
              {copy.voteTitle(cycle)}
            </span>
            {anonIsRunoff && (
              <span className="border-2 border-[#C93B34] px-3 py-0.5 font-display text-base font-bold text-[#C93B34]">
                {copy.anonRunoffBadge}
              </span>
            )}
          </div>

          <h1 className="mt-3 font-display text-3xl font-bold text-[#F3EFE6] sm:text-5xl">
            {lang === 'de'
              ? 'Abstimmung auf den Handys läuft…'
              : 'Smartphone voting in progress…'}
          </h1>

          <p className="mt-3 font-display text-2xl font-bold text-[#0284C7]">
            {lang === 'de'
              ? `${phoneVotes.length} von ${alivePlayers.length} Stimmen eingegangen`
              : `${phoneVotes.length} of ${alivePlayers.length} votes received`}
          </p>

          {/* Live voter completion checkmarks (never reveals who voted for whom!) */}
          <div className="mx-auto mt-8 grid max-w-3xl grid-cols-2 gap-3.5 sm:grid-cols-3">
            {alivePlayers.map((p) => {
              const hasVoted = votedSlotIds.has(p.id);
              return (
                <div
                  key={p.id}
                  className={`flex items-center justify-center gap-2.5 border-2 px-4 py-4 font-display text-xl font-bold ${
                    hasVoted
                      ? 'border-[#0284C7] bg-[#0284C7] text-white'
                      : 'border-[#0284C7]/25 bg-white/75 text-[#47607E]'
                  }`}
                >
                  {hasVoted && <Check className="h-5 w-5 shrink-0" aria-hidden="true" />}
                  <span className="truncate">{p.name}</span>
                </div>
              );
            })}
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              disabled={phoneVotes.length === 0}
              onClick={() => {
                phoneVoteFinalizedRef.current = true;
                finalizePhoneVotes(phoneVotes, anonCandidateIds);
              }}
              className="pixel-btn pixel-btn-primary inline-flex min-h-[68px] items-center justify-center gap-3 px-9 py-4 font-display text-xl font-bold"
            >
              <Vote className="h-6 w-6" aria-hidden="true" />
              <span>
                {lang === 'de' ? 'Jetzt auswerten' : 'Reveal Vote Results'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (roomId) {
                  updateGnosiaRoom(roomId, { phase: 'POST_VOTE' }).catch(() => {});
                }
                setScreen('COLD_SLEEP_SELECT');
              }}
              className="pixel-btn inline-flex min-h-[68px] items-center justify-center px-7 py-4 text-lg font-semibold"
            >
              {copy.anonSwitchManual}
            </button>
          </div>
        </div>
      </main>
    );
  }

  // ==================== SCREEN 5C: ANONYMOUS VOTE TALLY RESULT ====================
  if (screen === 'VOTE_TALLY') {
    const rankedCandidates = alivePlayers
      .filter((p) => anonCandidateIds.includes(p.id))
      .map((p) => ({
        player: p,
        votes: anonTally[p.id] ?? 0,
      }))
      .sort((a, b) => b.votes - a.votes);

    const maxVotes = rankedCandidates.length > 0 ? rankedCandidates[0].votes : 0;
    const topTied = rankedCandidates.filter((entry) => entry.votes === maxVotes && maxVotes > 0);
    const hasClearWinner = topTied.length === 1;
    const winnerPlayer = hasClearWinner ? topTied[0].player : null;
    const totalCast = rankedCandidates.reduce((sum, entry) => sum + entry.votes, 0);

    return (
      <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1200px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
        <div
          className={`pixel-box ${
            hasClearWinner ? 'pixel-box-crimson' : 'pixel-box-blue'
          } p-8 text-center sm:p-12`}
        >
          <p className="font-display text-lg font-bold text-[#0284C7] sm:text-xl">
            {copy.anonTallyTitle(cycle)}
            {anonIsRunoff ? ` · ${copy.anonRunoffBadge}` : ''}
          </p>

          <h1 className="mt-3 font-display text-3xl font-bold text-[#F3EFE6] sm:text-5xl">
            {winnerPlayer ? copy.anonClearWinner(winnerPlayer.name) : copy.anonTieHeading}
          </h1>

          {/* Anonymous Ranked Vote Bars */}
          <div className="mx-auto mt-8 max-w-2xl space-y-3 text-left">
            {rankedCandidates.map(({ player, votes }) => {
              const isTop = votes === maxVotes && maxVotes > 0;
              const pct = totalCast > 0 ? Math.round((votes / totalCast) * 100) : 0;
              return (
                <div
                  key={player.id}
                  className={`border-2 p-4 ${
                    isTop
                      ? 'border-[#C93B34] bg-[#C93B34]/10'
                      : 'border-[#0284C7]/25 bg-white/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-4">
                    <span className="font-display text-xl font-bold text-[#F3EFE6] sm:text-2xl">
                      {player.name}
                    </span>
                    <span
                      className={`font-display text-xl font-bold tabular-nums sm:text-2xl ${
                        isTop ? 'text-[#C93B34]' : 'text-[#0284C7]'
                      }`}
                    >
                      {copy.anonVotesUnit(votes)}
                    </span>
                  </div>
                  <div className="mt-2 h-3 w-full overflow-hidden bg-[#0F2440]/12">
                    <div
                      className={`h-full transition-all duration-500 ${
                        isTop ? 'bg-[#C93B34]' : 'bg-[#0284C7]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
            {winnerPlayer ? (
              <button
                type="button"
                onClick={() => handleSelectColdSleep(winnerPlayer.id)}
                className="pixel-btn pixel-btn-primary inline-flex min-h-[72px] items-center justify-center gap-3 px-10 py-4 font-display text-xl font-bold sm:text-2xl"
              >
                <Snowflake className="h-6 w-6" aria-hidden="true" />
                <span>{copy.anonSendToColdSleep(winnerPlayer.name)}</span>
              </button>
            ) : (
              <>
                {topTied.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => startColdSleepVoting(topTied.map((t) => t.player.id))}
                    className="pixel-btn pixel-btn-cyan inline-flex min-h-[72px] items-center justify-center gap-3 px-9 py-4 font-display text-xl font-bold sm:text-2xl"
                  >
                    <Vote className="h-6 w-6" aria-hidden="true" />
                    <span>{copy.anonStartRunoff}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleSelectColdSleep(null)}
                  className="pixel-btn inline-flex min-h-[72px] items-center justify-center px-8 py-4 text-lg font-semibold text-[#F3EFE6] sm:text-xl"
                >
                  {copy.noColdSleepOption}
                </button>
              </>
            )}
          </div>
        </div>
      </main>
    );
  }

  // ==================== SCREEN 6: COLD SLEEP SELECTION ====================
  if (screen === 'COLD_SLEEP_SELECT') {
    return (
      <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1280px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
        <div className="pixel-box pixel-box-blue p-8 text-center sm:p-12">
          <Snowflake className="mx-auto h-14 w-14 text-[#38BDF8]" aria-hidden="true" />
          <h1 className="mt-4 font-display text-3xl font-bold text-[#F3EFE6] sm:text-5xl">
            {copy.voteTitle(cycle)}
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-xl text-[#E2DDD2] sm:text-2xl">
            {copy.selectColdSleepPrompt}
          </p>

          <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {alivePlayers.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handleSelectColdSleep(p.id)}
                className="pixel-btn pixel-btn-cyan flex min-h-[76px] items-center justify-center gap-2.5 px-5 py-4 font-display text-xl font-bold sm:text-2xl"
              >
                <Snowflake className="h-5 w-5 shrink-0 text-[#38BDF8]" aria-hidden="true" />
                <span className="truncate">{p.name}</span>
              </button>
            ))}
          </div>

          <div className="mt-6 flex justify-center">
            <button
              type="button"
              onClick={() => handleSelectColdSleep(null)}
              className="pixel-btn min-h-[58px] px-8 py-3.5 text-lg font-semibold text-[#B6C0D2] hover:text-[#F3EFE6]"
            >
              {copy.noColdSleepOption}
            </button>
          </div>
        </div>
      </main>
    );
  }

  // ==================== SCREEN 7: POST-VOTE (NEXT NIGHT OR END GAME) ====================
  if (screen === 'POST_VOTE') {
    return (
      <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1200px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
        <div className="pixel-box pixel-box-blue p-9 text-center sm:p-14">
          <Snowflake className="mx-auto h-14 w-14 text-[#38BDF8]" aria-hidden="true" />

          <h1 className="mt-5 font-display text-3xl leading-tight text-[#F3EFE6] sm:text-5xl">
            {lastColdSleepName
              ? lang === 'de'
                ? `${lastColdSleepName} ist im Cold Sleep`
                : `${lastColdSleepName} entered Cold Sleep`
              : lang === 'de'
              ? 'Niemand ging in den Cold Sleep'
              : 'Nobody entered Cold Sleep'}
          </h1>

          <p className="mx-auto mt-4 max-w-2xl text-xl text-[#B6C0D2] sm:text-2xl">
            {hasKnownQrRoles
              ? lang === 'de'
                ? `Noch ${alivePlayers.length} aktive Spieler — es sind noch Werwölfe (Gnosia) an Bord! Geht weiter zu Nacht ${cycle}.`
                : `${alivePlayers.length} active players remain — Werewolves (Gnosia) are still aboard! Proceed to Night ${cycle}.`
              : lang === 'de'
              ? `Noch ${alivePlayers.length} aktive Spieler. Geht in Nacht ${cycle} weiter — oder beendet das Spiel, falls alle Gnosia weg sind oder die Mehrheit erreicht wurde.`
              : `${alivePlayers.length} active players remain. Proceed to Night ${cycle} — or end the game if all Gnosia are frozen or they hold majority.`}
          </p>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-5">
            <button
              type="button"
              onClick={() => startNightCycle(cycle)}
              className="pixel-btn pixel-btn-primary inline-flex min-h-[72px] items-center justify-center gap-3 px-10 py-4 font-display text-xl font-bold sm:text-2xl whitespace-nowrap"
            >
              <Moon className="h-6 w-6" aria-hidden="true" />
              <span>{copy.continueToNight(cycle)}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (hasKnownQrRoles) {
                  setConfirmAbortOpen(true);
                } else {
                  setScreen('OUTCOME');
                }
              }}
              className="pixel-btn pixel-btn-outline-gold inline-flex min-h-[72px] items-center justify-center gap-3 px-8 py-4 font-display text-xl text-[#F3EFE6] sm:text-2xl whitespace-nowrap"
            >
              {hasKnownQrRoles ? (
                <>
                  <XOctagon className="h-6 w-6 text-[#C93B34]" aria-hidden="true" />
                  <span>{lang === 'de' ? 'Session abbrechen' : 'Abort Session'}</span>
                </>
              ) : (
                <>
                  <Flag className="h-6 w-6 text-[#D6B26E]" aria-hidden="true" />
                  <span>{copy.endGameNow}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </main>
    );
  }

  // ==================== SCREEN 8: OUTCOME SELECTION (CONCLUSION) ====================
  if (screen === 'OUTCOME') {
    const onlyOneLeft = alivePlayers.length <= 1;
    const survivorName = alivePlayers[0]?.name;

    return (
      <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1280px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
        <div className="text-center">
          {onlyOneLeft && (
            <p className="mb-3 font-display text-xl font-bold text-[#0284C7] sm:text-2xl">
              {survivorName
                ? lang === 'de'
                  ? `Nur noch 1 Spieler übrig (${survivorName}) — Spiel beendet!`
                  : `Only 1 player remains (${survivorName}) — Game Over!`
                : lang === 'de'
                ? 'Keine aktiven Spieler mehr übrig — Spiel beendet!'
                : 'No active players remain — Game Over!'}
            </p>
          )}
          <h1 className="font-display text-4xl font-bold text-[#F3EFE6] sm:text-5xl">
            {copy.whoWonTitle}
          </h1>
          <p className="mt-3 text-xl text-[#B6C0D2] sm:text-2xl">
            {lang === 'de'
              ? 'Deckt jetzt alle Karten auf — danach wird auch die geheime Phantom-Thief-Rolle enthüllt!'
              : 'Flip all cards face-up — the secret Phantom Thief role will be revealed next!'}
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-2 lg:gap-8">
          <button
            type="button"
            onClick={() => {
              audioEngine.unlock();
              setWinner('CREW');
              if (roomId) {
                updateGnosiaRoom(roomId, { phase: 'SUMMARY', winner: 'CREW' }).catch(() => {});
              }
              setScreen('SUMMARY');
            }}
            className="pixel-box pixel-box-blue flex min-h-[260px] cursor-pointer flex-col justify-between p-9 text-left transition-transform hover:-translate-y-1"
          >
            <div>
              <ShieldCheck className="h-14 w-14 text-[#38BDF8]" aria-hidden="true" />
              <h2 className="mt-6 font-display text-3xl font-bold text-[#F3EFE6] sm:text-4xl">
                {copy.crewWinsBtn}
              </h2>
              <p className="mt-4 text-xl leading-relaxed text-[#E2DDD2]">{copy.crewWinsDesc}</p>
            </div>
            <span className="mt-8 font-display text-xl text-[#38BDF8]">
              {lang === 'de' ? 'Auswählen →' : 'Select →'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              audioEngine.unlock();
              setWinner('GNOSIA');
              if (roomId) {
                updateGnosiaRoom(roomId, { phase: 'SUMMARY', winner: 'GNOSIA' }).catch(() => {});
              }
              setScreen('SUMMARY');
            }}
            className="pixel-box pixel-box-crimson flex min-h-[260px] cursor-pointer flex-col justify-between p-9 text-left transition-transform hover:-translate-y-1"
          >
            <div>
              <Skull className="h-14 w-14 text-[#C93B34]" aria-hidden="true" />
              <h2 className="mt-6 font-display text-3xl font-bold text-[#F3EFE6] sm:text-4xl">
                {copy.gnosiaWinsBtn}
              </h2>
              <p className="mt-4 text-xl leading-relaxed text-[#E2DDD2]">{copy.gnosiaWinsDesc}</p>
            </div>
            <span className="mt-8 font-display text-xl text-[#F2726B]">
              {lang === 'de' ? 'Auswählen →' : 'Select →'}
            </span>
          </button>
        </div>
      </main>
    );
  }

  // ==================== SCREEN 9: FINAL SUMMARY & SECRET PHANTOM REVEAL ====================
  const isCrewWin = winner === 'CREW';
  const revealedPlayers = roomPlayers.filter((rp) => rp.cardRole !== 'NONE');

  const winReasonText =
    winReason === 'ALL_GNOSIA_FROZEN'
      ? lang === 'de'
        ? 'Automatische Auswertung: Alle Werwölfe (Gnosia) wurden in den Cold Sleep geschickt!'
        : 'Automatic result: All Werewolves (Gnosia) have been put into Cold Sleep!'
      : winReason === 'GNOSIA_MAJORITY'
      ? lang === 'de'
        ? 'Automatische Auswertung: Die Werwölfe (Gnosia) haben die Überzahl erreicht!'
        : 'Automatic result: The Werewolves (Gnosia) have reached majority!'
      : winReason === 'ABORTED'
      ? lang === 'de'
        ? 'Session abgebrochen — die Werwölfe (Gnosia) leben noch und gewinnen automatisch!'
        : 'Session aborted — the Werewolves (Gnosia) are still alive and win automatically!'
      : null;

  const formatCardRoleLabel = (cardRole: GnosiaRoomPlayerDoc['cardRole']) => {
    if (cardRole === 'werewolf') return lang === 'de' ? 'Werwolf (Gnosia)' : 'Werewolf (Gnosia)';
    if (cardRole === 'fortune_teller') return 'Engineer (Zauberer)';
    if (cardRole === 'phantom_thief') {
      return secretPhantomRole === 'GUARDIAN_ANGEL' ? 'Guardian Angel' : 'AC Follower';
    }
    return lang === 'de' ? 'Crew (Dorfbewohner)' : 'Crew (Villager)';
  };

  return (
    <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1360px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
      <div
        className={`pixel-box ${
          isCrewWin ? 'pixel-box-blue' : 'pixel-box-crimson'
        } p-8 sm:p-12`}
      >
        <div className="grid items-start gap-8 md:grid-cols-12">
          {/* Left: Winner, Reason & Secret Phantom Thief Reveal */}
          <div className="md:col-span-7">
            <img
              src={GNOSIA_LOGO_SRC}
              alt="Gnosia"
              className="h-10 w-auto object-contain sm:h-12"
            />

            <h1 className="mt-5 font-display text-4xl font-bold text-[#F3EFE6] sm:text-5xl lg:text-6xl">
              {isCrewWin ? copy.crewWinsBtn : copy.gnosiaWinsBtn}
            </h1>

            {winReasonText && (
              <p
                className={`mt-3 text-lg font-bold sm:text-xl ${
                  isCrewWin ? 'text-[#0284C7]' : 'text-[#C93B34]'
                }`}
              >
                {winReasonText}
              </p>
            )}

            {/* DRAMATIC SECRET PHANTOM THIEF REVEAL */}
            <div
              className={`mt-6 flex items-center gap-5 p-5 sm:p-6 ${
                secretPhantomRole === 'GUARDIAN_ANGEL'
                  ? 'pixel-box pixel-box-blue'
                  : 'pixel-box pixel-box-crimson'
              }`}
            >
              <div className="w-20 shrink-0 border-2 border-[#E5D6B3]/40 bg-[#090D16] sm:w-24">
                <RoleCardArt roleId="phantom_thief" showFooterBar={false} />
              </div>
              <div>
                <p className="text-base font-medium text-[#B6C0D2] sm:text-lg">
                  {copy.secretRevealLabel}
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-[#F3EFE6] sm:text-3xl">
                  {secretPhantomRole === 'GUARDIAN_ANGEL'
                    ? copy.guardianAngelName
                    : copy.acFollowerName}
                </p>
                <p
                  className={`mt-1 text-base font-semibold ${
                    secretPhantomRole === 'GUARDIAN_ANGEL' ? 'text-[#38BDF8]' : 'text-[#F2726B]'
                  }`}
                >
                  {secretPhantomRole === 'GUARDIAN_ANGEL'
                    ? copy.guardianAngelTeam
                    : copy.acFollowerTeam}
                </p>
              </div>
            </div>

            {/* Revealed Smartphone Roles */}
            {revealedPlayers.length > 0 && (
              <div className="mt-6">
                <h2 className="font-display text-lg font-bold text-[#0284C7] sm:text-xl">
                  {lang === 'de' ? 'Aufgedeckte Rollen' : 'Revealed Roles'}
                </h2>
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {revealedPlayers.map((rp) => {
                    const isEvil =
                      rp.cardRole === 'werewolf' ||
                      (rp.cardRole === 'phantom_thief' && secretPhantomRole === 'AC_FOLLOWER');
                    const hostPlayer = players.find((p) => p.id === rp.slotId);
                    const finalStatus = hostPlayer?.status ?? rp.status;
                    return (
                      <div
                        key={rp.slotId}
                        className={`flex items-center justify-between gap-3 border-2 px-3.5 py-2.5 ${
                          isEvil
                            ? 'border-[#C93B34]/45 bg-[#FEE2E2]/65'
                            : 'border-[#0284C7]/35 bg-[#E0F2FE]/55'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate font-display text-lg font-bold text-[#0F2440]">
                            {rp.name}
                          </div>
                          <div
                            className={`text-sm font-bold ${
                              isEvil ? 'text-[#B91C1C]' : 'text-[#0369A1]'
                            }`}
                          >
                            {formatCardRoleLabel(rp.cardRole)}
                          </div>
                        </div>
                        <span className="shrink-0 text-xs font-bold uppercase text-[#47607E]">
                          {finalStatus === 'ALIVE'
                            ? lang === 'de'
                              ? 'Aktiv'
                              : 'Active'
                            : finalStatus === 'COLD_SLEEP'
                            ? 'Cold Sleep'
                            : lang === 'de'
                            ? 'Eliminiert'
                            : 'Eliminated'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right: Cycle Log */}
          <div className="pixel-box p-6 md:col-span-5">
            <h2 className="flex items-center gap-2.5 font-display text-xl font-bold text-[#D6B26E] sm:text-2xl">
              <UserCheck className="h-5 w-5" aria-hidden="true" />
              <span>{copy.logTitle}</span>
            </h2>
            {cycleLog.length === 0 ? (
              <p className="mt-4 text-lg text-[#9AA6BC]">
                {lang === 'de' ? 'Keine Ereignisse protokolliert.' : 'No events recorded.'}
              </p>
            ) : (
              <ul className="mt-4 max-h-60 space-y-2.5 overflow-y-auto text-base text-[#E2DDD2] sm:text-lg">
                {cycleLog.map((entry, idx) => (
                  <li key={idx} className="border-b border-[#E5D6B3]/12 pb-2 last:border-b-0">
                    {entry.text}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="mt-9 flex flex-wrap items-center justify-center gap-5 md:justify-start">
          <button
            type="button"
            onClick={handleRematch}
            className="pixel-btn pixel-btn-primary inline-flex min-h-[68px] items-center justify-center gap-3 px-9 py-4 font-display text-lg font-bold sm:text-xl whitespace-nowrap"
          >
            <RotateCcw className="h-6 w-6" aria-hidden="true" />
            <span>{copy.replayGnosia}</span>
          </button>

          <button
            type="button"
            onClick={() => setScreen('SETUP')}
            className="pixel-btn pixel-btn-outline-gold inline-flex min-h-[68px] items-center justify-center gap-3 px-8 py-4 font-display text-lg text-[#F3EFE6] sm:text-xl whitespace-nowrap"
          >
            <Users className="h-6 w-6 text-[#D6B26E]" aria-hidden="true" />
            <span>{copy.backToSetup}</span>
          </button>
        </div>
      </div>
    </main>
  );
}
