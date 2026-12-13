import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bell,
  BookOpen,
  Check,
  Copy,
  Dices,
  EyeOff,
  FastForward,
  Flag,
  Hand,
  Maximize2,
  Moon,
  Pause,
  Play,
  Plus,
  QrCode,
  Radio,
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
  Volume2,
  Vote,
  XOctagon,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getGnosiaDeck,
  getGnosiaDigitalDeck,
  GNOSIA_COPY,
  rollSecretPhantomRole,
} from '../data/gnosiaData';
import { UI_COPY } from '../data/gameData';
import {
  createGnosiaRoom,
  generateRoomId,
  getPublicJoinBaseUrl,
  GnosiaCardSelection,
  GnosiaRoomPlayerDoc,
  GnosiaRoomVoteDoc,
  shuffleList,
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
  PlayMode,
  RoleId,
} from '../types/game';
import { audioEngine } from '../utils/audioEngine';
import {
  GnosiaIconRole,
  GnosiaRoleIcon,
  mapCardSelectionToGnosiaIcon,
} from './GnosiaRoleIcon';
import { QrZoomModal } from './QrZoomModal';
import { RoleCardArt } from './RoleCardArt';

const GNOSIA_LOGO_SRC = '/images/gnosia-logo.png?v=2';
const GNOSIA_VOTING_BG_SRC = '/assets/aistudio/grafik_60b0afad.png';
const GNOSIA_PHASE_BG_SRC = '/assets/aistudio/grafik_758696eb.png';
const GNOSIA_SPECIAL_PHASE_BG_SRC = '/assets/aistudio/grafik_5c451dae.png';
const GNOSIA_DOCTOR_PHASE_BG_SRC = '/assets/aistudio/grafik_bee87d96.png';
const GNOSIA_NIGHT_CABIN_BG_SRC = '/assets/aistudio/grafik_d782741f.png';
const GNOSIA_COLD_SLEEP_BG_SRC = '/assets/aistudio/grafik_f638d4ab.png';

function GnosiaSceneBackdrop({
  src,
  tone = 'voting',
  invert = false,
}: {
  src: string;
  tone?: 'voting' | 'night' | 'gnosia';
  invert?: boolean;
}) {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <img
        src={src}
        alt=""
        className={`h-full w-full scale-[1.01] object-cover object-center ${
          invert ? 'invert' : ''
        }`}
      />
      <div
        className={
          tone === 'gnosia'
            ? 'absolute inset-0 bg-gradient-to-b from-[#1A0410]/45 via-[#120414]/25 to-[#1A0410]/52'
            : tone === 'night'
            ? 'absolute inset-0 bg-gradient-to-b from-[#040B16]/58 via-[#07162A]/38 to-[#040B16]/64'
            : 'absolute inset-0 bg-gradient-to-b from-[#07182B]/38 via-[#0B253E]/22 to-[#061322]/46'
        }
      />
    </div>
  );
}

interface GnosiaModeViewProps {
  lang: Language;
  soundEnabled: boolean;
  abortRequestNonce?: number;
  onBackToSplash: () => void;
  onInspectRole: (roleId: RoleId) => void;
  onPlayModeChange?: (playMode: PlayMode) => void;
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
  | 'LORE_INTRO'
  | 'NIGHT'
  | 'MORNING'
  | 'DAY'
  | 'VOTE_COUNTDOWN'
  | 'ANONYMOUS_VOTE'
  | 'PHONE_VOTE'
  | 'VOTE_TALLY'
  | 'COLD_SLEEP_SELECT'
  | 'COLD_SLEEP_SCAN'
  | 'POST_VOTE'
  | 'OUTCOME'
  | 'SUMMARY';

type GnosiaNightStepId =
  | 'NIGHT_FALL'
  | 'GUARD_DUTY'
  | 'ENGINEER'
  | 'DOCTOR'
  | 'PHANTOM_THIEF'
  | 'GNOSIA';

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

const PHYSICAL_PLAYER_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8];
const DISCUSSION_MINUTES_OPTIONS = [2, 3, 5];
const DIGITAL_MAX_PLAYERS = 12;
const LOBBY_FULL_COUNTDOWN_SECONDS = 10;
const INTERMISSION_SECONDS = 5;
const VOTE_COUNTDOWN_START = 5;
const COLD_SLEEP_SCAN_FILL_MS = 6000;
const COLD_SLEEP_SCAN_HOLD_MS = 1800;
const COLD_SLEEP_SCAN_TOTAL_MS = COLD_SLEEP_SCAN_FILL_MS + COLD_SLEEP_SCAN_HOLD_MS;
const COLD_SLEEP_SCAN_SECONDS = 6;

const GERMAN_SPOKEN_NUMBERS: Record<number, string> = {
  0: 'null',
  1: 'eins',
  2: 'zwei',
  3: 'drei',
  4: 'vier',
  5: 'fünf',
  6: 'sechs',
  7: 'sieben',
  8: 'acht',
  9: 'neun',
  10: 'zehn',
  11: 'elf',
  12: 'zwölf',
};

function toGermanSpokenNumber(n: number): string {
  return GERMAN_SPOKEN_NUMBERS[n] ?? String(n);
}

function resolveGnosiaPhoneAttackTally(
  roomPlayers: GnosiaRoomPlayerDoc[],
  cycle: number
): {
  topTargetIds: number[];
  confirmedCount: number;
  aliveGnosiaCount: number;
} {
  const aliveGnosia = roomPlayers.filter(
    (rp) => rp.cardRole === 'werewolf' && rp.status === 'ALIVE'
  );
  const confirmedVotes = aliveGnosia.filter(
    (rp) => rp.nightActionCycle === cycle && rp.nightTargetId > 0
  );
  const tally: Record<number, number> = {};
  confirmedVotes.forEach((voter) => {
    tally[voter.nightTargetId] = (tally[voter.nightTargetId] ?? 0) + 1;
  });
  const maxVotes = Math.max(0, ...Object.values(tally));
  const topTargetIds = Object.entries(tally)
    .filter(([, count]) => count === maxVotes && maxVotes > 0)
    .map(([id]) => Number(id));
  return {
    topTargetIds,
    confirmedCount: confirmedVotes.length,
    aliveGnosiaCount: aliveGnosia.length,
  };
}

interface LeviLoreBeat {
  id: 'ALERT' | 'BIOSCAN' | 'PROTOCOL' | 'READY';
  code: string;
  title: string;
  highlight?: string;
  body: string;
  voice: string;
  accent: 'crimson' | 'cyan';
}

function getLeviLoreBeats(lang: Language, gnosiaAmount: number): LeviLoreBeat[] {
  const safeCount = Math.max(1, gnosiaAmount);
  if (lang === 'de') {
    return [
      {
        id: 'ALERT',
        code: 'ÜBERTRAGUNG 01 // NOTFALL-ALARM',
        title: 'NOTFALLPROTOKOLL — SCHIFFS-KI LeVi',
        body: 'Ihr treibt an Bord eines Raumschiffs im tiefen All. Plötzlich unterbricht die Schiffs-KI LeVi alle Systeme und ruft den Notstand wegen der Gnosia-Seuche aus.',
        voice:
          'Achtung Besatzung. Hier spricht die Schiffs-KI Levi. Notfallprotokoll aktiviert. An Bord dieses treibenden Raumschiffs wurde die Gnosia-Seuche registriert.',
        accent: 'crimson',
      },
      {
        id: 'BIOSCAN',
        code: 'ÜBERTRAGUNG 02 // BIOSCAN-BERICHT',
        title: 'INFIZIERTE ENTITÄTEN ENTDECKT',
        highlight:
          safeCount === 1
            ? '1 GNOSIA AN BORD DES RAUMSCHIFFS'
            : `${safeCount} GNOSIA AN BORD DES RAUMSCHIFFS`,
        body:
          safeCount === 1
            ? 'Ein Besatzungsmitglied ist mit der Gnosia-Entität infiziert. Sie ahmt Menschen perfekt nach — und eliminiert jede Nacht jemanden im Schutz der Dunkelheit.'
            : `${safeCount} Besatzungsmitglieder sind mit der Gnosia-Entität infiziert. Sie ahmen Menschen perfekt nach — und eliminieren jede Nacht ein Opfer im Schutz der Dunkelheit.`,
        voice:
          safeCount === 1
            ? 'Lebenszeichen-Prüfung abgeschlossen. Es befindet sich ein Gnosia an Bord dieses Raumschiffs. Die Gnosia-Entität ahmt Menschen perfekt nach und eliminiert sie bei Nacht.'
            : `Lebenszeichen-Prüfung abgeschlossen. Es befinden sich ${safeCount} Gnosia an Bord dieses Raumschiffs. Die infizierten Besatzungsmitglieder ahmen Menschen perfekt nach und eliminieren sie bei Nacht.`,
        accent: 'crimson',
      },
      {
        id: 'PROTOCOL',
        code: 'ÜBERTRAGUNG 03 // KÄLTESCHLAF-ABKOMMEN',
        title: 'SELBSTZERSTÖRUNG AUSGESETZT',
        body: 'Um den Ausbruch einzudämmen, droht KI LeVi mit dem Selbstzerstörungsprotokoll. Stattdessen einigt sich die Besatzung: Jeden Tag debattiert ihr gemeinsam und schickt eine Person per Abstimmung in den Kälteschlaf.',
        voice:
          'Um den Ausbruch einzudämmen, stünde das Selbstzerstörungsprotokoll bereit. Statt das Schiff zu vernichten, einigt sich die Besatzung: Jeden Tag beratet ihr gemeinsam und schickt eine Person per Abstimmung in den Kälteschlaf.',
        accent: 'cyan',
      },
      {
        id: 'READY',
        code: 'ÜBERTRAGUNG 04 // ISOLATION AKTIV',
        title: 'NACHT 0 STEHT BEVOR',
        body: 'Hört genau hin und prüft jede Aussage: Nur Gnosia und AC-Anhänger dürfen lügen — alle Besatzungsrollen sagen die Wahrheit. Macht euch bereit, die Lichter an Bord erlöschen gleich.',
        voice:
          'Isolationsprotokoll aktiv. Denkt daran: Nur Gnosia und A-C-Anhänger dürfen lügen. Macht euch bereit. Nacht Null beginnt jetzt.',
        accent: 'cyan',
      },
    ];
  }

  return [
    {
      id: 'ALERT',
      code: 'TRANSMISSION 01 // EMERGENCY ALERT',
      title: 'EMERGENCY PROTOCOL — SHIP AI LeVi',
      body: "You are aboard a drifting spaceship in deep space. Suddenly, the ship's AI, LeVi, overrides all systems and declares an emergency over the Gnosia plague.",
      voice:
        'Attention crew. This is ship AI Levi. Emergency protocol engaged. You are aboard a drifting spaceship, and the Gnosia plague has been detected.',
      accent: 'crimson',
    },
    {
      id: 'BIOSCAN',
      code: 'TRANSMISSION 02 // BIOSCAN REPORT',
      title: 'INFECTED ENTITIES DETECTED',
      highlight:
        safeCount === 1
          ? '1 GNOSIA ON THE SPACESHIP'
          : `${safeCount} GNOSIA ON THE SPACESHIP`,
      body:
        safeCount === 1
          ? 'One crew member is infected with the Gnosia entity, which mimics humans perfectly — and eliminates them one by one at night.'
          : `${safeCount} crew members are infected with the Gnosia entity, which mimics humans perfectly — and eliminates them one by one at night.`,
      voice:
        safeCount === 1
          ? 'Bioscan complete. There is one Gnosia on the spaceship. The Gnosia entity mimics humans and eliminates them at night.'
          : `Bioscan complete. There are ${safeCount} Gnosia on the spaceship. Infected crew members mimic humans and eliminate them at night.`,
      accent: 'crimson',
    },
    {
      id: 'PROTOCOL',
      code: 'TRANSMISSION 03 // CONTAINMENT PACT',
      title: 'SELF-DESTRUCT SUSPENDED',
      body: 'Rather than letting AI LeVi trigger the self-destruct protocol to contain the outbreak, the crew agrees to debate each day and vote one suspect into Cold Sleep.',
      voice:
        'Rather than letting AI Levi trigger the self-destruct protocol to contain the outbreak, the crew agrees to debate each day and vote one person into cold sleep.',
      accent: 'cyan',
    },
    {
      id: 'READY',
      code: 'TRANSMISSION 04 // ISOLATION ACTIVE',
      title: 'NIGHT 0 IMMINENT',
      body: 'Watch every claim closely: only Gnosia and AC Followers can tell lies — all Crew roles speak the truth. Prepare yourselves as the cabin lights go dark.',
      voice:
        'Containment protocol active. Remember: only Gnosia and AC Followers can tell lies. Prepare yourselves. Night Zero begins now.',
      accent: 'cyan',
    },
  ];
}

function getNightSequence(
  cycle: number,
  includeDoctor = false,
  includeSpecialStep = true,
  includeGuardDuty = false,
  includeEngineer = true
): GnosiaNightStep[] {
  if (cycle === 0) {
    // Night 0: Awakening only (Guard Duty pair recognizes each other, Gnosia meet, special roles learn secret roles)
    const steps: GnosiaNightStep[] = [{ id: 'NIGHT_FALL', durationSec: 5 }];
    if (includeGuardDuty) {
      steps.push({ id: 'GUARD_DUTY', durationSec: 14 });
    }
    steps.push({ id: 'GNOSIA', durationSec: 12 });
    if (includeSpecialStep) {
      steps.push({ id: 'PHANTOM_THIEF', durationSec: 14 });
    }
    return steps;
  }
  // Night 1+: Engineer scans -> Doctor checks Cold Sleep (Digital only) -> Guardian Angel / Phantom Thief -> Gnosia eliminates
  const steps: GnosiaNightStep[] = [{ id: 'NIGHT_FALL', durationSec: 5 }];
  if (includeEngineer) {
    steps.push({ id: 'ENGINEER', durationSec: 15 });
  }
  if (includeDoctor) {
    steps.push({ id: 'DOCTOR', durationSec: 15 });
  }
  if (includeSpecialStep) {
    steps.push({ id: 'PHANTOM_THIEF', durationSec: 15 });
  }
  steps.push({ id: 'GNOSIA', durationSec: 15 });
  return steps;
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
  onPlayModeChange,
  onCrewStatusChange,
}: GnosiaModeViewProps) {
  const copy = GNOSIA_COPY[lang];
  const ui = UI_COPY[lang];

  // Setup state
  const [screen, setScreen] = useState<GnosiaScreen>('SETUP');
  const [playMode, setPlayMode] = useState<PlayMode>('PHYSICAL');
  const [playerCount, setPlayerCount] = useState(6);
  const [gnosiaCount, setGnosiaCount] = useState(2);
  const [physicalHasEngineer, setPhysicalHasEngineer] = useState(true);
  const [physicalHasPhantom, setPhysicalHasPhantom] = useState(true);
  const [digitalHasEngineer, setDigitalHasEngineer] = useState(true);
  const [digitalHasDoctor, setDigitalHasDoctor] = useState(true);
  const [digitalHasGuardDuty, setDigitalHasGuardDuty] = useState(true);
  const [digitalHasGuardianAngel, setDigitalHasGuardianAngel] = useState(true);
  const [digitalHasAcFollower, setDigitalHasAcFollower] = useState(true);
  const [discussionMinutes, setDiscussionMinutes] = useState(3);
  const [voteMode, setVoteMode] = useState<GnosiaVoteMode>('QR_PHONE');
  const [loreEnabled, setLoreEnabled] = useState(false);
  const [loreStepIndex, setLoreStepIndex] = useState(0);
  const [lobbyFullCountdown, setLobbyFullCountdown] = useState<number | null>(null);
  const [lobbyAutoStartCancelled, setLobbyAutoStartCancelled] = useState(false);
  const loreCueTimerRef = useRef<number | null>(null);
  const loreAdvanceTimerRef = useRef<number | null>(null);
  const lobbyAutoStartFiredRef = useRef(false);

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
  const [coldSleepScanSeconds, setColdSleepScanSeconds] = useState(COLD_SLEEP_SCAN_SECONDS);
  const [coldSleepScanProgress, setColdSleepScanProgress] = useState(0);
  const pendingColdSleepResultRef = useRef<{
    frozenName: string;
    rolesKnown: boolean;
    winner: GnosiaWinner | null;
    reason: GnosiaWinReason | null;
    manualAutoEnd: boolean;
  } | null>(null);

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
  const [qrZoomOpen, setQrZoomOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [roomPlayers, setRoomPlayers] = useState<GnosiaRoomPlayerDoc[]>([]);
  const [phoneVoteRoundKey, setPhoneVoteRoundKey] = useState('');
  const [phoneVoteRunoffIndex, setPhoneVoteRunoffIndex] = useState(0);
  const [phoneVotes, setPhoneVotes] = useState<GnosiaRoomVoteDoc[]>([]);
  const [lastVoteBreakdown, setLastVoteBreakdown] = useState<
    { voterName: string; targetId: number }[]
  >([]);
  const phoneVoteFinalizedRef = useRef(false);
  const handledAbortNonceRef = useRef(abortRequestNonce);

  const deck = getGnosiaDeck(playerCount, gnosiaCount, physicalHasEngineer, physicalHasPhantom);
  const digitalEffectivePlayerCount =
    playMode === 'DIGITAL'
      ? screen === 'SETUP'
        ? Math.max(6, gnosiaCount * 3)
        : Math.max(1, screen === 'DEAL' ? roomPlayers.length : players.length)
      : playerCount;
  const digitalDeck = getGnosiaDigitalDeck(
    digitalEffectivePlayerCount,
    gnosiaCount,
    digitalHasGuardianAngel,
    digitalHasAcFollower,
    digitalHasDoctor,
    digitalHasGuardDuty,
    digitalHasEngineer
  );
  const activeGnosiaCount =
    playMode === 'DIGITAL'
      ? screen === 'SETUP'
        ? gnosiaCount
        : digitalDeck.gnosiaCount
      : deck.counts.werewolf;
  const includeEngineerNightStep =
    playMode === 'DIGITAL'
      ? digitalHasEngineer && digitalDeck.engineerCount > 0
      : deck.counts.fortune_teller > 0;
  const includeDoctorNightStep =
    playMode === 'DIGITAL' && digitalHasDoctor && digitalDeck.doctorCount > 0;
  const includeGuardDutyNightStep =
    playMode === 'DIGITAL' && digitalHasGuardDuty && digitalDeck.guardDutyCount >= 2;
  const includeSpecialNightStep =
    playMode === 'PHYSICAL'
      ? deck.counts.phantom_thief > 0
      : (digitalHasGuardianAngel && digitalDeck.guardianAngelCount > 0) ||
        (digitalHasAcFollower && digitalDeck.acFollowerCount > 0);
  const alivePlayers = players.filter((p) => p.status === 'ALIVE');
  const roomPlayersRef = useRef<GnosiaRoomPlayerDoc[]>(roomPlayers);
  roomPlayersRef.current = roomPlayers;
  const roomIdRef = useRef<string | null>(roomId);
  roomIdRef.current = roomId;
  const playModeRef = useRef<PlayMode>(playMode);
  playModeRef.current = playMode;
  const screenRef = useRef<GnosiaScreen>(screen);
  screenRef.current = screen;
  const digitalRolesRef = useRef<Record<number, GnosiaCardSelection>>({});

  const hasKnownQrRoles =
    (playMode === 'DIGITAL' && players.length > 0) ||
    (voteMode === 'QR_PHONE' &&
      roomPlayers.length > 0 &&
      (roomPlayers.filter((rp) => rp.cardRole !== 'NONE').length >= players.length ||
        roomPlayers.filter((rp) => rp.cardRole === 'werewolf').length >= activeGnosiaCount));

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
      const resolveRole = (slotId: number): GnosiaCardSelection => {
        const remoteRole = connected.find((rp) => rp.slotId === slotId)?.cardRole;
        if (remoteRole && remoteRole !== 'NONE') return remoteRole;
        return digitalRolesRef.current[slotId] ?? 'NONE';
      };

      const hasLocalDigitalRoles =
        playMode === 'DIGITAL' && Object.keys(digitalRolesRef.current).length > 0;

      if (
        (voteMode !== 'QR_PHONE' && playMode !== 'DIGITAL') ||
        (connected.length === 0 && !hasLocalDigitalRoles)
      ) {
        return { rolesKnown: false, winner: null, reason: null };
      }

      const registeredCount = nextPlayers.filter((p) => resolveRole(p.id) !== 'NONE').length;
      const registeredWerewolves = nextPlayers.filter((p) => resolveRole(p.id) === 'werewolf').length;
      const rolesKnown =
        hasLocalDigitalRoles ||
        registeredCount >= nextPlayers.length ||
        registeredWerewolves >= activeGnosiaCount;

      if (!rolesKnown) {
        return { rolesKnown: false, winner: null, reason: null };
      }

      const alive = nextPlayers.filter((p) => p.status === 'ALIVE');
      const aliveGnosia = alive.filter((p) => resolveRole(p.id) === 'werewolf').length;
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
    [voteMode, playMode, activeGnosiaCount]
  );

  const clearNightVoiceTimer = useCallback(() => {
    if (nightVoiceTimerRef.current !== null) {
      window.clearTimeout(nightVoiceTimerRef.current);
      nightVoiceTimerRef.current = null;
    }
  }, []);

  const handleAbortSession = useCallback(
    (outcome: 'GNOSIA' | 'CREW' = 'GNOSIA') => {
      audioEngine.unlock();
      clearNightVoiceTimer();
      audioEngine.stopAllSfx();
      audioEngine.stopSpeech();
      setConfirmAbortOpen(false);
      setWinner(outcome);
      setWinReason(outcome === 'CREW' ? 'ALL_GNOSIA_FROZEN' : 'ABORTED');
      setCycleLog((prev) => [
        ...prev,
        {
          cycle,
          phase: 'COLD_SLEEP',
          text:
            outcome === 'CREW'
              ? lang === 'de'
                ? 'Spielrunde beendet — alle Gnosia wurden besiegt (Crew gewinnt)!'
                : 'Session ended — all Gnosia were defeated (Crew wins)!'
              : playModeRef.current === 'DIGITAL'
              ? lang === 'de'
                ? 'Spielrunde abgebrochen — die Gnosia leben noch und gewinnen!'
                : 'Session aborted — the Gnosia are still alive and win!'
              : lang === 'de'
              ? 'Spielrunde abgebrochen — Gnosia / Werwölfe leben noch und gewinnen!'
              : 'Session aborted — Gnosia / Werewolves are still alive and win!',
        },
      ]);
      if (roomIdRef.current) {
        updateGnosiaRoom(roomIdRef.current, {
          phase: 'SUMMARY',
          nightStep: 'NONE',
          winner: outcome,
        }).catch(() => {});
      }
      audioEngine.playGnosiaAuswertung(soundEnabledRef.current);
      audioEngine.speak(
        outcome === 'CREW'
          ? lang === 'de'
            ? 'Alle Gnosia wurden besiegt — die Crew gewinnt!'
            : 'All Gnosia have been defeated — Crew wins!'
          : playModeRef.current === 'DIGITAL'
          ? lang === 'de'
            ? 'Spielrunde abgebrochen. Da die Gnosia noch leben, gewinnen die Gnosia!'
            : 'Session aborted. Since the Gnosia are still alive, Gnosia win!'
          : lang === 'de'
          ? 'Spielrunde abgebrochen. Da die Werwölfe noch leben, gewinnen die Gnosia!'
          : 'Session aborted. Since the Werewolves are still alive, Gnosia win!',
        lang,
        soundEnabledRef.current
      );
      setScreen('SUMMARY');
    },
    [clearNightVoiceTimer, cycle, lang]
  );

  // Open abort confirmation when user taps Topbar "Abbrechen"
  useEffect(() => {
    if (abortRequestNonce !== handledAbortNonceRef.current) {
      handledAbortNonceRef.current = abortRequestNonce;
      if (
        screen !== 'SETUP' &&
        screen !== 'DEAL' &&
        screen !== 'LORE_INTRO' &&
        screen !== 'SUMMARY'
      ) {
        setConfirmAbortOpen(true);
      }
    }
  }, [abortRequestNonce, screen]);

  // Push Crewstatus & Abort availability updates to topbar
  useEffect(() => {
    const isActiveSession = screen !== 'SETUP' && screen !== 'DEAL' && screen !== 'LORE_INTRO';
    const canAbort = isActiveSession && screen !== 'SUMMARY';
    onCrewStatusChange?.(isActiveSession, players, cycleLog, canAbort);
  }, [screen, players, cycleLog, onCrewStatusChange]);

  const clearLoreTimers = useCallback(() => {
    if (loreCueTimerRef.current !== null) {
      window.clearTimeout(loreCueTimerRef.current);
      loreCueTimerRef.current = null;
    }
    if (loreAdvanceTimerRef.current !== null) {
      window.clearTimeout(loreAdvanceTimerRef.current);
      loreAdvanceTimerRef.current = null;
    }
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearNightVoiceTimer();
      clearLoreTimers();
      audioEngine.stopAllSfx();
      audioEngine.stopSpeech();
      onCrewStatusChange?.(false, [], [], false);
    };
  }, [clearNightVoiceTimer, clearLoreTimers, onCrewStatusChange]);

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
          if (playModeRef.current === 'DIGITAL') {
            if (screenRef.current === 'SETUP' || screenRef.current === 'DEAL') {
              return [...list]
                .sort((a, b) => a.slotId - b.slotId)
                .map((rp) => {
                  const existing = prev.find((p) => p.id === rp.slotId);
                  return {
                    id: rp.slotId,
                    name:
                      rp.name.trim() ||
                      existing?.name ||
                      `${lang === 'de' ? 'Spieler' : 'Player'} ${rp.slotId}`,
                    status: existing?.status ?? 'ALIVE',
                  };
                });
            }
            return prev.map((p) => {
              const remote = list.find((rp) => rp.slotId === p.id);
              if (!remote || !remote.name.trim()) return p;
              return { ...p, name: remote.name };
            });
          }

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

    const angelActive =
      playMode === 'DIGITAL' ? digitalHasGuardianAngel : secretPhantomRole === 'GUARDIAN_ANGEL';
    if (angelActive) {
      const angel = roomPlayers.find(
        (rp) =>
          (rp.cardRole === 'guardian_angel' ||
            (rp.cardRole === 'phantom_thief' && secretPhantomRole === 'GUARDIAN_ANGEL')) &&
          rp.status === 'ALIVE' &&
          rp.nightActionCycle === cycle &&
          rp.nightTargetId > 0
      );
      if (angel && angel.nightTargetId !== protectedRef.current) {
        setProtectedPlayerId(angel.nightTargetId);
      }
    }

    const gnosiaTally = resolveGnosiaPhoneAttackTally(roomPlayers, cycle);
    if (gnosiaTally.topTargetIds.length === 1) {
      const clearTarget = gnosiaTally.topTargetIds[0];
      if (clearTarget !== attackedRef.current) {
        setAttackedPlayerId(clearTarget);
      }
    }
  }, [screen, cycle, playMode, digitalHasGuardianAngel, secretPhantomRole, roomPlayers]);

  // Sync current nightStep to Firestore room so phones know the live step
  useEffect(() => {
    if (!roomId || screen !== 'NIGHT' || nightState.completed) return;
    const seq = getNightSequence(
      cycle,
      includeDoctorNightStep,
      includeSpecialNightStep,
      includeGuardDutyNightStep,
      includeEngineerNightStep
    );
    const step = seq[nightState.stepIndex];
    if (!step) return;
    updateGnosiaRoom(roomId, {
      phase: 'NIGHT',
      nightStep: step.id,
      cycle,
    }).catch(() => {});
  }, [
    roomId,
    screen,
    cycle,
    nightState.stepIndex,
    nightState.completed,
    includeDoctorNightStep,
    includeSpecialNightStep,
    includeGuardDutyNightStep,
    includeEngineerNightStep,
  ]);

  const handleSelectPlayMode = (nextMode: PlayMode) => {
    setPlayMode(nextMode);
    onPlayModeChange?.(nextMode);
    if (nextMode === 'DIGITAL') {
      setVoteMode('QR_PHONE');
    } else {
      const clampedCount = Math.min(8, playerCount);
      if (playerCount > 8) setPlayerCount(clampedCount);
      if (clampedCount >= 8) {
        setGnosiaCount(2);
        setPhysicalHasEngineer(true);
        setPhysicalHasPhantom(true);
      } else if (gnosiaCount > 2) {
        setGnosiaCount(2);
      }
    }
  };

  const handleSelectPlayerCount = (count: number) => {
    setPlayerCount(count);
    if (count <= 1) {
      setGnosiaCount(1);
    } else if (playMode === 'PHYSICAL' && count >= 8) {
      // Physical cardset has max 4 Villagers -> 8 players requires 2 Gnosia + both special roles
      setGnosiaCount(2);
      setPhysicalHasEngineer(true);
      setPhysicalHasPhantom(true);
    } else if (playMode === 'PHYSICAL' && gnosiaCount > 2) {
      setGnosiaCount(2);
    } else if (playMode === 'DIGITAL' && count < 6 && gnosiaCount > 2) {
      setGnosiaCount(2);
    } else if (count >= 9 && playMode === 'DIGITAL' && gnosiaCount < 3) {
      setGnosiaCount(3);
    } else if (count >= 6 && gnosiaCount < 2) {
      setGnosiaCount(2);
    }
  };

  type RolledSetupOverride = {
    gnosiaCount: number;
    hasGuardianAngel: boolean;
    hasAcFollower: boolean;
    hasDoctor: boolean;
    hasGuardDuty: boolean;
  };

  const rollRandomSetupValues = (): RolledSetupOverride | null => {
    audioEngine.unlock();
    audioEngine.playTick(false, soundEnabledRef.current);

    if (playMode === 'DIGITAL') {
      const combos: {
        g: number;
        eng: boolean;
        doc: boolean;
        gd: boolean;
        ga: boolean;
        ac: boolean;
      }[] = [];
      for (const g of [1, 2, 3]) {
        for (const eng of [false, true]) {
          for (const doc of [false, true]) {
            for (const gd of [false, true]) {
              for (const ga of [false, true]) {
                for (const ac of [false, true]) {
                  // Keep at least 1 special role active for an interesting Digital match
                  if (!eng && !doc && !gd && !ga && !ac) continue;
                  combos.push({ g, eng, doc, gd, ga, ac });
                }
              }
            }
          }
        }
      }
      const nonIdentical = combos.filter(
        (c) =>
          c.g !== gnosiaCount ||
          c.eng !== digitalHasEngineer ||
          c.doc !== digitalHasDoctor ||
          c.gd !== digitalHasGuardDuty ||
          c.ga !== digitalHasGuardianAngel ||
          c.ac !== digitalHasAcFollower
      );
      const pool = nonIdentical.length > 0 ? nonIdentical : combos;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      if (!pick) return null;
      setGnosiaCount(pick.g);
      setDigitalHasEngineer(pick.eng);
      setDigitalHasDoctor(pick.doc);
      setDigitalHasGuardDuty(pick.gd);
      setDigitalHasGuardianAngel(pick.ga);
      setDigitalHasAcFollower(pick.ac);
      return {
        gnosiaCount: pick.g,
        hasGuardianAngel: pick.ga,
        hasAcFollower: pick.ac,
        hasDoctor: pick.doc,
        hasGuardDuty: pick.gd,
      };
    }

    // Physical Mode: roll valid (gnosiaCount, engineer, phantom) strictly obeying the 8-card box (max 4 Villagers, 1 Gnosia only up to 7 players)
    const minG = playerCount >= 8 ? 2 : 1;
    const maxG = playerCount <= 1 ? 1 : 2;
    const validCombos: { g: number; eng: boolean; phan: boolean }[] = [];
    for (let g = minG; g <= maxG; g++) {
      for (const eng of [false, true]) {
        for (const phan of [false, true]) {
          const specialCount = (eng ? 1 : 0) + (phan ? 1 : 0);
          const remaining = playerCount - g;
          const villagers = remaining - specialCount;
          if (villagers >= 0 && villagers <= 4) {
            validCombos.push({ g, eng, phan });
          }
        }
      }
    }
    const nonIdentical = validCombos.filter(
      (c) =>
        c.g !== deck.counts.werewolf ||
        c.eng !== (deck.counts.fortune_teller > 0) ||
        c.phan !== (deck.counts.phantom_thief > 0)
    );
    const pool = nonIdentical.length > 0 ? nonIdentical : validCombos;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (!pick) return null;
    setGnosiaCount(pick.g);
    setPhysicalHasEngineer(pick.eng);
    setPhysicalHasPhantom(pick.phan);
    return {
      gnosiaCount: pick.g,
      hasGuardianAngel: pick.phan && secretPhantomRole === 'GUARDIAN_ANGEL',
      hasAcFollower: pick.phan && secretPhantomRole === 'AC_FOLLOWER',
      hasDoctor: false,
      hasGuardDuty: false,
    };
  };

  const handleRandomizeSetup = () => {
    const rolled = rollRandomSetupValues();
    if (rolled && screen === 'DEAL' && roomId && roomReady) {
      updateGnosiaRoom(roomId, {
        gnosiaCount: rolled.gnosiaCount,
        hasGuardianAngel: rolled.hasGuardianAngel,
        hasAcFollower: rolled.hasAcFollower,
        hasDoctor: rolled.hasDoctor,
        hasGuardDuty: rolled.hasGuardDuty,
      }).catch(() => {});
    }
  };

  const handleProceedToDeal = (override?: RolledSetupOverride | null) => {
    if (playMode === 'DIGITAL') {
      setPlayers(
        [...roomPlayers]
          .sort((a, b) => a.slotId - b.slotId)
          .map((rp) => ({
            id: rp.slotId,
            name: rp.name.trim() || `${lang === 'de' ? 'Spieler' : 'Player'} ${rp.slotId}`,
            status: 'ALIVE',
          }))
      );
    } else {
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
    }

    const activeRoomId = roomId ?? generateRoomId();
    const rolledPreview = secretPhantomRole;
    const lobbyCapacity = playMode === 'DIGITAL' ? 12 : playerCount;
    const targetGnosiaCount = override ? override.gnosiaCount : activeGnosiaCount;
    const targetHasGuardianAngel = override
      ? override.hasGuardianAngel
      : playMode === 'DIGITAL'
      ? digitalHasGuardianAngel
      : deck.counts.phantom_thief > 0 && rolledPreview === 'GUARDIAN_ANGEL';
    const targetHasAcFollower = override
      ? override.hasAcFollower
      : playMode === 'DIGITAL'
      ? digitalHasAcFollower
      : deck.counts.phantom_thief > 0 && rolledPreview === 'AC_FOLLOWER';
    const targetHasDoctor = override
      ? override.hasDoctor
      : playMode === 'DIGITAL'
      ? digitalHasDoctor
      : false;
    const targetHasGuardDuty = override
      ? override.hasGuardDuty
      : playMode === 'DIGITAL'
      ? digitalHasGuardDuty
      : false;

    if (!roomId || !roomReady) {
      setRoomReady(false);
      setRoomSubRetry(0);
      setRoomId(activeRoomId);
      createGnosiaRoom({
        roomId: activeRoomId,
        playMode,
        playerCount: lobbyCapacity,
        gnosiaCount: targetGnosiaCount,
        secretPhantomRole: rolledPreview,
        hasGuardianAngel: targetHasGuardianAngel,
        hasAcFollower: targetHasAcFollower,
        hasDoctor: targetHasDoctor,
        hasGuardDuty: targetHasGuardDuty,
      })
        .then(() => {
          setRoomReady(true);
        })
        .catch(() => {});
    } else {
      updateGnosiaRoom(activeRoomId, {
        playMode,
        phase: 'LOBBY',
        nightStep: 'NONE',
        cycle: 0,
        playerCount: lobbyCapacity,
        gnosiaCount: targetGnosiaCount,
        hasGuardianAngel: targetHasGuardianAngel,
        hasAcFollower: targetHasAcFollower,
        hasDoctor: targetHasDoctor,
        hasGuardDuty: targetHasGuardDuty,
        winner: 'NONE',
      }).catch(() => {});
    }

    if (typeof window !== 'undefined') {
      const joinUrl = `${getPublicJoinBaseUrl()}/?room=${activeRoomId}`;
      QRCode.toDataURL(joinUrl, {
        width: 560,
        margin: 2,
        color: { dark: '#0F2440', light: '#FFFFFF' },
      })
        .then((url) => setQrDataUrl(url))
        .catch(() => {});
    }

    setLobbyFullCountdown(null);
    setLobbyAutoStartCancelled(false);
    lobbyAutoStartFiredRef.current = false;
    setScreen('DEAL');
  };

  const handleStartRandomMode = () => {
    const rolled = rollRandomSetupValues();
    handleProceedToDeal(rolled);
  };

  const startNightCycle = useCallback(
    (targetCycle: number) => {
      const seq = getNightSequence(
        targetCycle,
        includeDoctorNightStep,
        includeSpecialNightStep,
        includeGuardDutyNightStep,
        includeEngineerNightStep
      );
      nightCompletedFiredRef.current = false;
      setProtectedPlayerId(null);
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
    },
    [
      includeDoctorNightStep,
      includeSpecialNightStep,
      includeGuardDutyNightStep,
      includeEngineerNightStep,
    ]
  );

  const launchMatchDirectly = () => {
    clearLoreTimers();
    audioEngine.unlock();
    audioEngine.stopAllSfx();
    audioEngine.stopSpeech();
    setLobbyFullCountdown(null);
    const rolled = rollSecretPhantomRole();
    setSecretPhantomRole(rolled);
    setWinReason('MANUAL');
    setConfirmAbortOpen(false);
    setCycleLog([]);
    setLastMorningEliminated(null);
    setLastColdSleepName(null);
    setPhoneVoteRunoffIndex(0);

    const joinedSorted = [...roomPlayers].sort((a, b) => a.slotId - b.slotId);
    if (playMode === 'DIGITAL' && joinedSorted.length > 0) {
      setPlayerCount(joinedSorted.length);
      setPlayers(
        joinedSorted.map((rp) => {
          const existing = players.find((p) => p.id === rp.slotId);
          return {
            id: rp.slotId,
            name:
              existing?.name?.trim() ||
              rp.name.trim() ||
              `${lang === 'de' ? 'Spieler' : 'Player'} ${rp.slotId}`,
            status: 'ALIVE',
          };
        })
      );
    } else {
      setPlayers((prev) => prev.map((p) => ({ ...p, status: 'ALIVE' })));
    }

    if (roomId) {
      const digitalAssignments = new Map<number, GnosiaCardSelection>();
      let lockedPlayerCount = playerCount;
      let lockedGnosiaCount = activeGnosiaCount;
      let lockedHasGuardianAngel =
        playMode === 'DIGITAL'
          ? digitalHasGuardianAngel
          : deck.counts.phantom_thief > 0 && rolled === 'GUARDIAN_ANGEL';
      let lockedHasAcFollower =
        playMode === 'DIGITAL'
          ? digitalHasAcFollower
          : deck.counts.phantom_thief > 0 && rolled === 'AC_FOLLOWER';
      let lockedHasDoctor = playMode === 'DIGITAL' ? digitalHasDoctor : false;
      let lockedHasGuardDuty = playMode === 'DIGITAL' ? digitalHasGuardDuty : false;

      if (playMode === 'DIGITAL' && joinedSorted.length > 0) {
        lockedPlayerCount = joinedSorted.length;
        const effectiveDeck = getGnosiaDigitalDeck(
          joinedSorted.length,
          gnosiaCount,
          digitalHasGuardianAngel,
          digitalHasAcFollower,
          digitalHasDoctor,
          digitalHasGuardDuty,
          digitalHasEngineer
        );
        lockedGnosiaCount = effectiveDeck.gnosiaCount;
        lockedHasGuardianAngel = effectiveDeck.guardianAngelCount > 0;
        lockedHasAcFollower = effectiveDeck.acFollowerCount > 0;
        lockedHasDoctor = effectiveDeck.doctorCount > 0;
        lockedHasGuardDuty = effectiveDeck.guardDutyCount >= 2;

        const rolePool: GnosiaCardSelection[] = [
          ...Array<GnosiaCardSelection>(effectiveDeck.gnosiaCount).fill('werewolf'),
          ...Array<GnosiaCardSelection>(effectiveDeck.engineerCount).fill('fortune_teller'),
          ...Array<GnosiaCardSelection>(effectiveDeck.doctorCount).fill('doctor'),
          ...Array<GnosiaCardSelection>(effectiveDeck.guardDutyCount).fill('guard_duty'),
          ...Array<GnosiaCardSelection>(effectiveDeck.guardianAngelCount).fill('guardian_angel'),
          ...Array<GnosiaCardSelection>(effectiveDeck.acFollowerCount).fill('ac_follower'),
          ...Array<GnosiaCardSelection>(effectiveDeck.crewCount).fill('villager'),
        ];
        const shuffled = shuffleList(rolePool);
        const localRoleMap: Record<number, GnosiaCardSelection> = {};
        joinedSorted.forEach((rp, idx) => {
          const role = shuffled[idx] ?? 'villager';
          digitalAssignments.set(rp.slotId, role);
          localRoleMap[rp.slotId] = role;
        });
        digitalRolesRef.current = localRoleMap;
      } else {
        digitalRolesRef.current = {};
      }

      updateGnosiaRoom(roomId, {
        playMode,
        phase: 'NIGHT',
        nightStep: 'NIGHT_FALL',
        cycle: 0,
        playerCount: lockedPlayerCount,
        gnosiaCount: lockedGnosiaCount,
        secretPhantomRole: rolled,
        hasGuardianAngel: lockedHasGuardianAngel,
        hasAcFollower: lockedHasAcFollower,
        hasDoctor: lockedHasDoctor,
        hasGuardDuty: lockedHasGuardDuty,
        voteRoundKey: '',
        voteCandidateIds: [],
        lastMorningEliminated: '',
        lastColdSleepName: '',
        winner: 'NONE',
      }).catch(() => {});

      joinedSorted.forEach((rp) => {
        const assigned = digitalAssignments.get(rp.slotId);
        updateRoomPlayerByHost(roomId, rp.slotId, {
          status: 'ALIVE',
          ...(assigned ? { cardRole: assigned } : {}),
          nightActionCycle: 0,
          nightTargetId: 0,
        }).catch(() => {});
      });
    }

    startNightCycle(0);
  };

  const handleStartMatch = () => {
    audioEngine.unlock();
    audioEngine.stopAllSfx();
    setLobbyFullCountdown(null);
    if (loreEnabled) {
      setLoreStepIndex(0);
      setScreen('LORE_INTRO');
      return;
    }
    launchMatchDirectly();
  };

  const launchMatchRef = useRef(launchMatchDirectly);
  launchMatchRef.current = launchMatchDirectly;
  const handleStartMatchRef = useRef(handleStartMatch);
  handleStartMatchRef.current = handleStartMatch;

  // Trigger 10-second full-lobby auto-start countdown when 12 players join Digital Mode lobby
  useEffect(() => {
    if (screen !== 'DEAL' || playMode !== 'DIGITAL') {
      if (lobbyFullCountdown !== null) setLobbyFullCountdown(null);
      lobbyAutoStartFiredRef.current = false;
      return;
    }
    if (roomPlayers.length >= DIGITAL_MAX_PLAYERS && !lobbyAutoStartCancelled) {
      if (lobbyFullCountdown === null && !lobbyAutoStartFiredRef.current) {
        setLobbyFullCountdown(LOBBY_FULL_COUNTDOWN_SECONDS);
      }
    } else {
      if (lobbyFullCountdown !== null) setLobbyFullCountdown(null);
      lobbyAutoStartFiredRef.current = false;
    }
  }, [screen, playMode, roomPlayers.length, lobbyAutoStartCancelled, lobbyFullCountdown]);

  // Tick down the 10-second full-lobby countdown and launch automatically at 0
  useEffect(() => {
    if (
      screen !== 'DEAL' ||
      playMode !== 'DIGITAL' ||
      lobbyFullCountdown === null ||
      lobbyAutoStartCancelled
    ) {
      return;
    }
    if (lobbyFullCountdown <= 0) {
      if (!lobbyAutoStartFiredRef.current) {
        lobbyAutoStartFiredRef.current = true;
        handleStartMatchRef.current();
      }
      return;
    }
    if (lobbyFullCountdown <= 5) {
      audioEngine.playTick(lobbyFullCountdown <= 3, soundEnabledRef.current);
    }
    const timer = window.setTimeout(() => {
      setLobbyFullCountdown((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [screen, playMode, lobbyFullCountdown, lobbyAutoStartCancelled]);

  // AI LeVi immersive text + voiceover intro playback
  useEffect(() => {
    if (screen !== 'LORE_INTRO') {
      clearLoreTimers();
      return;
    }

    clearLoreTimers();
    const loreGnosiaAmount =
      playMode === 'DIGITAL' ? digitalDeck.gnosiaCount : activeGnosiaCount;
    const beats = getLeviLoreBeats(lang, loreGnosiaAmount);
    const beat = beats[loreStepIndex];
    if (!beat) {
      launchMatchRef.current();
      return;
    }

    const advanceToNext = () => {
      loreAdvanceTimerRef.current = window.setTimeout(() => {
        loreAdvanceTimerRef.current = null;
        if (loreStepIndex < beats.length - 1) {
          setLoreStepIndex((prev) => prev + 1);
        } else {
          launchMatchRef.current();
        }
      }, 900);
    };

    if (loreStepIndex === 0) {
      audioEngine.playLeviAlert(soundEnabledRef.current);
    } else {
      audioEngine.playLeviBeep(soundEnabledRef.current);
    }

    const startDelay = loreStepIndex === 0 ? 850 : 280;
    loreCueTimerRef.current = window.setTimeout(() => {
      loreCueTimerRef.current = null;
      if (soundEnabledRef.current) {
        audioEngine.speak(beat.voice, lang, true, advanceToNext);
      } else {
        // Muted fallback: comfortable reading time per beat
        loreAdvanceTimerRef.current = window.setTimeout(() => {
          loreAdvanceTimerRef.current = null;
          if (loreStepIndex < beats.length - 1) {
            setLoreStepIndex((prev) => prev + 1);
          } else {
            launchMatchRef.current();
          }
        }, 4800);
      }
    }, startDelay);

    return () => {
      clearLoreTimers();
      audioEngine.stopSpeech();
    };
  }, [
    screen,
    loreStepIndex,
    lang,
    playMode,
    digitalDeck.gnosiaCount,
    activeGnosiaCount,
    clearLoreTimers,
  ]);

  const handleRematch = () => {
    clearLoreTimers();
    audioEngine.unlock();
    audioEngine.stopAllSfx();
    audioEngine.stopSpeech();
    setLobbyFullCountdown(null);
    setLobbyAutoStartCancelled(false);
    lobbyAutoStartFiredRef.current = false;
    digitalRolesRef.current = {};
    if (roomId && roomPlayers.length > 0) {
      // Reset connected phones to Lobby so players pick their newly dealt physical cards or join freely in Digital Mode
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
        ...(playMode === 'DIGITAL' ? { playerCount: 12 } : {}),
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
      const seq = getNightSequence(
        currentCycle,
        includeDoctorNightStep,
        includeSpecialNightStep,
        includeGuardDutyNightStep,
        includeEngineerNightStep
      );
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
    [
      includeDoctorNightStep,
      includeSpecialNightStep,
      includeGuardDutyNightStep,
      includeEngineerNightStep,
    ]
  );

  // Night audio & voice announcements (NEVER reveals Guardian Angel vs AC Follower aloud in Physical Mode!)
  useEffect(() => {
    if (screen !== 'NIGHT' || nightState.completed) return;

    clearNightVoiceTimer();
    const seq = getNightSequence(
      cycle,
      includeDoctorNightStep,
      includeSpecialNightStep,
      includeGuardDutyNightStep,
      includeEngineerNightStep
    );
    const step = seq[nightState.stepIndex];
    if (!step) return;

    const isDigital = playMode === 'DIGITAL';

    if (nightState.stage === 'INTERMISSION') {
      const closingSpeech: Record<GnosiaNightStepId, string> = {
        NIGHT_FALL: '',
        GUARD_DUTY:
          lang === 'de'
            ? 'Wachdienst, schließt eure Augen.'
            : 'Guard Duty, close your eyes.',
        ENGINEER: isDigital
          ? lang === 'de'
            ? 'Ingenieur, schließe deine Augen.'
            : 'Engineer, close your eyes.'
          : lang === 'de'
          ? 'Zauberer, schließe deine Augen.'
          : 'Sorcerer, close your eyes.',
        DOCTOR: lang === 'de' ? 'Doktor, schließe deine Augen.' : 'Doctor, close your eyes.',
        PHANTOM_THIEF: isDigital
          ? lang === 'de'
            ? 'Schutzengel und A-C-Anhänger, schließt eure Augen.'
            : 'Guardian Angel and AC Follower, close your eyes.'
          : lang === 'de'
          ? 'Phantomdieb, schließe deine Augen.'
          : 'Phantom Thief, close your eyes.',
        GNOSIA: isDigital
          ? lang === 'de'
            ? 'Gnosia, schließt eure Augen.'
            : 'Gnosia, close your eyes.'
          : lang === 'de'
          ? 'Werwölfe, schließt eure Augen.'
          : 'Werewolves, close your eyes.',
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
          ? `Nacht ${toGermanSpokenNumber(cycle)} beginnt. Alle schließen die Augen.`
          : `Night ${cycle} begins. Everyone, close your eyes.`,
      GUARD_DUTY:
        lang === 'de'
          ? 'Wachdienst, öffnet eure Augen, erkennt euren Partner auf dem Handy und bestätigt den Wachdienst. Denkt daran: Ihr müsst in Nacht Null oder an Tag Eins melden, dass ihr Wachdienst seid.'
          : 'Guard Duty, open your eyes, recognize your partner on your phone, and confirm Guard Duty. Remember: you must declare Guard Duty on Night Zero or Day One.',
      ENGINEER: isDigital
        ? lang === 'de'
          ? 'Ingenieur, öffne deine Augen.'
          : 'Engineer, open your eyes.'
        : lang === 'de'
        ? 'Zauberer, öffne deine Augen.'
        : 'Sorcerer, open your eyes.',
      DOCTOR:
        lang === 'de'
          ? 'Doktor, öffne deine Augen und prüfe den Kälteschlaf-Befund auf deinem Handy.'
          : 'Doctor, open your eyes and check the Cold Sleep report on your phone.',
      PHANTOM_THIEF: isDigital
        ? cycle === 0
          ? lang === 'de'
            ? 'Schutzengel und A-C-Anhänger, prüft eure Rolle auf dem Handy.'
            : 'Guardian Angel and AC Follower, check your roles on your phones.'
          : lang === 'de'
          ? 'Schutzengel, öffne deine Augen und wähle deinen Schutz auf dem Handy.'
          : 'Guardian Angel, open your eyes and choose who to protect on your phone.'
        : lang === 'de'
        ? 'Phantomdieb, öffne deine Augen und prüfe deine Rolle auf dem Bildschirm.'
        : 'Phantom Thief, open your eyes and check your role on the screen.',
      GNOSIA: isDigital
        ? lang === 'de'
          ? 'Gnosia, öffnet eure Augen.'
          : 'Gnosia, open your eyes.'
        : lang === 'de'
        ? 'Werwölfe, öffnet eure Augen.'
        : 'Werewolves, open your eyes.',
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
  }, [
    screen,
    cycle,
    playMode,
    includeDoctorNightStep,
    includeSpecialNightStep,
    includeGuardDutyNightStep,
    includeEngineerNightStep,
    nightState.stepIndex,
    nightState.stage,
    nightState.completed,
    lang,
    clearNightVoiceTimer,
  ]);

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

    // Resolve Gnosia attack (confirmed majority vote; random tie-break if tied) vs. Guardian Angel protection
    const gnosiaPhoneTally = resolveGnosiaPhoneAttackTally(roomPlayersRef.current, cycle);
    const targetId =
      gnosiaPhoneTally.topTargetIds.length === 1
        ? gnosiaPhoneTally.topTargetIds[0]
        : gnosiaPhoneTally.topTargetIds.length > 1
        ? gnosiaPhoneTally.topTargetIds[
            Math.floor(Math.random() * gnosiaPhoneTally.topTargetIds.length)
          ]
        : attackedRef.current;
    const angelEnabled =
      playMode === 'DIGITAL' ? digitalHasGuardianAngel : secretPhantomRole === 'GUARDIAN_ANGEL';
    const savedId = angelEnabled ? protectedRef.current : null;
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
            playMode === 'DIGITAL'
              ? lang === 'de'
                ? `Nacht ${cycle}: ${victimName} wurde von den Gnosia eliminiert`
                : `Night ${cycle}: ${victimName} was eliminated by Gnosia`
              : lang === 'de'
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
      const quietAutoOutcome = evaluateQrAutoOutcome(
        playersRef.current,
        roomPlayersRef.current,
        false
      );
      if (quietAutoOutcome.rolesKnown && quietAutoOutcome.winner) {
        setWinner(quietAutoOutcome.winner);
        setWinReason(quietAutoOutcome.reason ?? 'GNOSIA_MAJORITY');
        if (roomIdRef.current) {
          updateGnosiaRoom(roomIdRef.current, {
            phase: 'SUMMARY',
            nightStep: 'NONE',
            cycle: cycle + 1,
            lastMorningEliminated: '',
            winner: quietAutoOutcome.winner,
          }).catch(() => {});
        }
        audioEngine.playGnosiaAuswertung(soundEnabledRef.current);
        setCycle((prev) => prev + 1);
        setScreen('SUMMARY');
        window.setTimeout(() => {
          audioEngine.speak(
            quietAutoOutcome.winner === 'CREW'
              ? lang === 'de'
                ? 'Alle Gnosia sind besiegt — die Crew gewinnt!'
                : 'All Gnosia are defeated — Crew wins!'
              : lang === 'de'
              ? 'Die Gnosia sind in der Überzahl — Gnosia gewinnen!'
              : 'Gnosia hold majority — Gnosia win!',
            lang,
            soundEnabledRef.current
          );
        }, 1200);
        return;
      }

      const shouldAutoEndQuiet =
        !quietAutoOutcome.rolesKnown && playersRef.current.length > 1 && remainingAlive <= 1;
      if (roomIdRef.current) {
        updateGnosiaRoom(roomIdRef.current, {
          phase: shouldAutoEndQuiet ? 'OUTCOME' : 'MORNING',
          nightStep: 'NONE',
          cycle: cycle + 1,
          lastMorningEliminated: '',
        }).catch(() => {});
      }
      if (shouldAutoEndQuiet) {
        setCycle((prev) => prev + 1);
        setScreen('OUTCOME');
        return;
      }
    }

    audioEngine.playGnosiaBell(soundEnabledRef.current);
    setCycle((prev) => prev + 1);
    setScreen('MORNING');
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

  // Day discussion announcement (pure Gnosia terms in Digital Mode; card-aligned in Physical Mode)
  useEffect(() => {
    if (screen !== 'DAY') return;
    audioEngine.playGnosiaPhase(soundEnabledRef.current);
    const guardDutyCue =
      playMode === 'DIGITAL' && cycle === 1 && includeGuardDutyNightStep
        ? lang === 'de'
          ? ' Wachdienst, meldet euch jetzt!'
          : ' Guard Duty, declare yourselves now!'
        : '';
    const timer = window.setTimeout(() => {
      audioEngine.speak(
        playMode === 'DIGITAL'
          ? lang === 'de'
            ? `Tag ${toGermanSpokenNumber(cycle)}. Die Diskussionsphase beginnt. Findet die Gnosia!${guardDutyCue}`
            : `Day ${cycle}. The discussion phase begins. Find the Gnosia!${guardDutyCue}`
          : lang === 'de'
          ? `Tag ${toGermanSpokenNumber(cycle)}. Die Diskussionsphase beginnt. Findet die Werwölfe!`
          : `Day ${cycle}. The discussion phase begins. Find the Werewolves!`,
        lang,
        soundEnabledRef.current
      );
    }, 450);

    return () => window.clearTimeout(timer);
  }, [screen, cycle, lang, playMode, includeGuardDutyNightStep]);

  const finalizePhoneVotes = useCallback(
    (votesList: GnosiaRoomVoteDoc[], candidateIds: number[]) => {
      const tally: Record<number, number> = {};
      const breakdown: { voterName: string; targetId: number }[] = [];
      [...votesList]
        .sort((a, b) => a.voterSlotId - b.voterSlotId)
        .forEach((v) => {
          tally[v.targetSlotId] = (tally[v.targetSlotId] ?? 0) + 1;
          const voterPlayer = playersRef.current.find((p) => p.id === v.voterSlotId);
          breakdown.push({
            voterName:
              voterPlayer?.name ?? `${lang === 'de' ? 'Spieler' : 'Player'} ${v.voterSlotId}`,
            targetId: v.targetSlotId,
          });
        });
      setAnonTally(tally);
      setLastVoteBreakdown(breakdown);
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
        setLastVoteBreakdown([]);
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
        setLastVoteBreakdown([]);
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
            ? 'Kälteschlaf-Abstimmung! Stimmt jetzt geheim auf euren Handys ab.'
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
      setLastVoteBreakdown([]);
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
          ? `Abstimmung für den Kälteschlaf! ${voteSeconds}`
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
              ? `Tag ${cycle}: ${name} → Kälteschlaf`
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
              ? `Tag ${cycle}: Niemand im Kälteschlaf`
              : `Day ${cycle}: Nobody entered Cold Sleep`,
        },
      ]);
    }

    // Evaluate win/loss silently, then run the LeVi Bioscan suspense sequence before revealing!
    const autoOutcome = evaluateQrAutoOutcome(
      nextPlayers,
      roomPlayersRef.current,
      playerId === null
    );
    const manualAutoEnd = players.length > 1 && remainingAlive <= 1;

    pendingColdSleepResultRef.current = {
      frozenName,
      rolesKnown: autoOutcome.rolesKnown,
      winner: autoOutcome.winner,
      reason: autoOutcome.reason,
      manualAutoEnd,
    };

    audioEngine.unlock();
    audioEngine.stopSpeech();
    audioEngine.playTick(false, soundEnabledRef.current);
    audioEngine.speak(
      lang === 'de' ? 'Führe einen Bioscan aus.' : 'Running bioscan.',
      lang,
      soundEnabledRef.current
    );

    setColdSleepScanSeconds(COLD_SLEEP_SCAN_SECONDS);
    setColdSleepScanProgress(0);
    setScreen('COLD_SLEEP_SCAN');
  };

  // Drive the LeVi Bioscan suspense countdown (6s bar fill + 1.8s tense hold at 100%) after every Cold Sleep vote
  useEffect(() => {
    if (screen !== 'COLD_SLEEP_SCAN') return;

    const startTime = Date.now();
    let lastWholeSecond = COLD_SLEEP_SCAN_SECONDS;
    let holdCueFired = false;
    let finished = false;

    const finalizeScan = () => {
      if (finished) return;
      finished = true;
      const pending = pendingColdSleepResultRef.current;
      pendingColdSleepResultRef.current = null;
      if (!pending) {
        setScreen('POST_VOTE');
        return;
      }

      const { frozenName, rolesKnown, winner: nextWinner, reason, manualAutoEnd } = pending;
      const activeRoomId = roomIdRef.current;
      const activePlayMode = playModeRef.current;

      if (rolesKnown && nextWinner) {
        setWinner(nextWinner);
        setWinReason(reason ?? 'ALL_GNOSIA_FROZEN');
        if (activeRoomId) {
          updateGnosiaRoom(activeRoomId, {
            phase: 'SUMMARY',
            nightStep: 'NONE',
            lastColdSleepName: frozenName,
            winner: nextWinner,
          }).catch(() => {});
        }
        audioEngine.playGnosiaAuswertung(soundEnabledRef.current);
        audioEngine.speak(
          nextWinner === 'CREW'
            ? activePlayMode === 'DIGITAL'
              ? lang === 'de'
                ? 'Scan abgeschlossen. Alle Gnosia wurden eingefroren — die Crew gewinnt!'
                : 'Scan complete. All Gnosia have been frozen — Crew wins!'
              : lang === 'de'
              ? 'Scan abgeschlossen. Alle Werwölfe wurden eingefroren — die Crew gewinnt!'
              : 'Scan complete. All Werewolves have been frozen — Crew wins!'
            : activePlayMode === 'DIGITAL'
            ? lang === 'de'
              ? 'Scan abgeschlossen. Die Gnosia haben die Überzahl erreicht — Gnosia gewinnen!'
              : 'Scan complete. The Gnosia hold majority — Gnosia win!'
            : lang === 'de'
            ? 'Scan abgeschlossen. Die Werwölfe haben die Überzahl erreicht — Gnosia gewinnen!'
            : 'Scan complete. The Werewolves hold majority — Gnosia win!',
          lang,
          soundEnabledRef.current
        );
        setScreen('SUMMARY');
        return;
      }

      if (rolesKnown) {
        audioEngine.playTick(true, soundEnabledRef.current);
        audioEngine.speak(
          activePlayMode === 'DIGITAL'
            ? lang === 'de'
              ? 'Warnung: Es sind noch Gnosia an Bord — weiter zur nächsten Nacht.'
              : 'Warning: Gnosia still remain aboard — proceed to the next night.'
            : lang === 'de'
            ? 'Warnung: Es sind noch Werwölfe an Bord — weiter zur nächsten Nacht.'
            : 'Warning: Werewolves still remain aboard — proceed to the next night.',
          lang,
          soundEnabledRef.current
        );
        if (activeRoomId) {
          updateGnosiaRoom(activeRoomId, {
            phase: 'POST_VOTE',
            lastColdSleepName: frozenName,
          }).catch(() => {});
        }
        setScreen('POST_VOTE');
        return;
      }

      audioEngine.playTick(true, soundEnabledRef.current);
      if (manualAutoEnd) {
        audioEngine.speak(
          lang === 'de'
            ? 'Nur noch ein Spieler ist übrig — die Runde ist beendet!'
            : 'Only one player remains — the game is over!',
          lang,
          soundEnabledRef.current
        );
      }
      if (activeRoomId) {
        updateGnosiaRoom(activeRoomId, {
          phase: manualAutoEnd ? 'OUTCOME' : 'POST_VOTE',
          lastColdSleepName: frozenName,
        }).catch(() => {});
      }
      setScreen(manualAutoEnd ? 'OUTCOME' : 'POST_VOTE');
    };

    const intervalId = window.setInterval(() => {
      const elapsed = Date.now() - startTime;
      const pct = Math.min(100, Math.round((elapsed / COLD_SLEEP_SCAN_FILL_MS) * 100));
      setColdSleepScanProgress(pct);

      const remainingFillSec = Math.max(
        0,
        Math.ceil((COLD_SLEEP_SCAN_FILL_MS - elapsed) / 1000)
      );
      if (remainingFillSec < lastWholeSecond) {
        lastWholeSecond = remainingFillSec;
        setColdSleepScanSeconds(remainingFillSec);
        if (remainingFillSec > 0) {
          audioEngine.playTick(remainingFillSec <= 1, soundEnabledRef.current);
        }
      }

      if (elapsed >= COLD_SLEEP_SCAN_FILL_MS && !holdCueFired) {
        holdCueFired = true;
        audioEngine.playTick(true, soundEnabledRef.current);
      }

      if (elapsed >= COLD_SLEEP_SCAN_TOTAL_MS) {
        window.clearInterval(intervalId);
        finalizeScan();
      }
    }, 60);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [screen, lang]);

  // ==================== SESSION ABORT CONFIRMATION ====================
  if (confirmAbortOpen) {
    return (
      <main className="mx-auto flex min-h-[100dvh] w-full max-w-[960px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8">
        <div className="pixel-box pixel-box-crimson p-8 text-center sm:p-12">
          <XOctagon className="mx-auto h-16 w-16 text-[#C93B34]" aria-hidden="true" />
          <h1 className="mt-5 font-display text-3xl font-bold text-[#F3EFE6] sm:text-5xl">
            {lang === 'de' ? 'Spielrunde abbrechen?' : 'Abort Session?'}
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-xl leading-relaxed text-[#E2DDD2] sm:text-2xl">
            {playMode === 'DIGITAL'
              ? lang === 'de'
                ? 'Bei einem Abbruch leben die Gnosia noch — deshalb gewinnen automatisch die Gnosia!'
                : 'If you abort the session, the Gnosia are still alive — so Gnosia win automatically!'
              : lang === 'de'
              ? 'Wähle, ob die Gnosia besiegt wurden (Crew gewinnt) oder ob abgebrochen wird (Gnosia gewinnen).'
              : 'Choose whether the Gnosia were defeated (Crew wins) or abort the match (Gnosia win).'}
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
            {playMode === 'PHYSICAL' && (
              <button
                type="button"
                onClick={() => handleAbortSession('CREW')}
                className="pixel-btn pixel-btn-cyan inline-flex min-h-[68px] items-center justify-center gap-3 px-8 py-4 font-display text-xl font-bold"
              >
                <ShieldCheck className="h-6 w-6" aria-hidden="true" />
                <span>
                  {lang === 'de'
                    ? 'Gnosia wurden besiegt'
                    : 'Gnosia Were Defeated'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleAbortSession('GNOSIA')}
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
    const playerOptions = PHYSICAL_PLAYER_OPTIONS;
    const gnosiaOptions = playMode === 'DIGITAL' ? [1, 2, 3] : [1, 2];

    const cardRows: {
      key: string;
      roleId: RoleId;
      gnosiaIcon: GnosiaIconRole;
      label: string;
      sub: string;
      countDisplay: string;
      canLie?: boolean;
    }[] =
      playMode === 'DIGITAL'
        ? [
            {
              key: 'gnosia',
              roleId: 'werewolf',
              gnosiaIcon: 'gnosia',
              label: 'Gnosia',
              sub: lang === 'de' ? 'Eliminiert jede Nacht 1 Person' : 'Eliminates 1 human each night',
              countDisplay: `${gnosiaCount}×`,
              canLie: true,
            },
            ...(digitalHasEngineer
              ? [
                  {
                    key: 'engineer',
                    roleId: 'fortune_teller' as RoleId,
                    gnosiaIcon: 'engineer' as GnosiaIconRole,
                    label: lang === 'de' ? 'Ingenieur' : 'Engineer',
                    sub:
                      lang === 'de'
                        ? 'Prüft jede Nacht 1 aktiven Spieler'
                        : 'Scans 1 active player each night',
                    countDisplay: '1×',
                  },
                ]
              : []),
            ...(digitalHasDoctor
              ? [
                  {
                    key: 'doctor',
                    roleId: 'fortune_teller' as RoleId,
                    gnosiaIcon: 'doctor' as GnosiaIconRole,
                    label: lang === 'de' ? 'Doktor' : 'Doctor',
                    sub:
                      lang === 'de'
                        ? 'Prüft Kälteschlaf-Patienten (Mensch / Gnosia)'
                        : 'Checks Cold Sleep players (Human / Gnosia)',
                    countDisplay: '1×',
                  },
                ]
              : []),
            ...(digitalHasGuardDuty
              ? [
                  {
                    key: 'guard_duty',
                    roleId: 'villager' as RoleId,
                    gnosiaIcon: 'guard_duty' as GnosiaIconRole,
                    label: lang === 'de' ? 'Wachdienst' : 'Guard Duty',
                    sub:
                      lang === 'de'
                        ? '2 Spieler · Bestätigen sich als Menschen (Pflicht in Nacht 0)'
                        : '2 players · Vouch for each other as Humans (mandatory Night 0)',
                    countDisplay: '2×',
                  },
                ]
              : []),
            ...(digitalHasGuardianAngel
              ? [
                  {
                    key: 'guardian_angel',
                    roleId: 'phantom_thief' as RoleId,
                    gnosiaIcon: 'guardian_angel' as GnosiaIconRole,
                    label: lang === 'de' ? 'Schutzengel' : 'Guardian Angel',
                    sub: lang === 'de' ? 'Crew-Team · Schützt 1 Spieler' : 'Crew Team · Protects 1 player',
                    countDisplay: '1×',
                  },
                ]
              : []),
            ...(digitalHasAcFollower
              ? [
                  {
                    key: 'ac_follower',
                    roleId: 'phantom_thief' as RoleId,
                    gnosiaIcon: 'ac_follower' as GnosiaIconRole,
                    label: lang === 'de' ? 'AC-Anhänger' : 'AC Follower',
                    sub: lang === 'de' ? 'Gnosia-Helfer · Gilt als Mensch' : 'Gnosia Ally · Scans as Human',
                    countDisplay: '1×',
                    canLie: true,
                  },
                ]
              : []),
            {
              key: 'crew',
              roleId: 'villager',
              gnosiaIcon: 'crew',
              label: lang === 'de' ? 'Crew' : 'Crew Member',
              sub:
                lang === 'de'
                  ? 'Alle übrigen beigetretenen Spieler'
                  : 'All remaining joined players',
              countDisplay: lang === 'de' ? 'Rest' : 'Rest',
            },
          ]
        : [
            {
              key: 'gnosia',
              roleId: 'werewolf',
              gnosiaIcon: 'gnosia',
              label: 'Gnosia',
              sub: lang === 'de' ? 'Karte: Werwolf' : 'Card: Werewolf',
              countDisplay: `${deck.counts.werewolf}×`,
              canLie: true,
            },
            ...(deck.counts.fortune_teller > 0
              ? [
                  {
                    key: 'engineer',
                    roleId: 'fortune_teller' as RoleId,
                    gnosiaIcon: 'engineer' as GnosiaIconRole,
                    label: lang === 'de' ? 'Ingenieur' : 'Engineer',
                    sub: lang === 'de' ? 'Karte: Zauberer' : 'Card: Sorcerer',
                    countDisplay: `${deck.counts.fortune_teller}×`,
                  },
                ]
              : []),
            ...(deck.counts.phantom_thief > 0
              ? [
                  {
                    key: 'phantom',
                    roleId: 'phantom_thief' as RoleId,
                    gnosiaIcon: 'guardian_angel' as GnosiaIconRole,
                    label: lang === 'de' ? 'Phantomdieb' : 'Phantom Thief',
                    sub:
                      lang === 'de'
                        ? 'Zufällig: Schutzengel / AC-Anhänger'
                        : 'Random: Guardian Angel / AC Follower',
                    countDisplay: `${deck.counts.phantom_thief}×`,
                  },
                ]
              : []),
            {
              key: 'crew',
              roleId: 'villager',
              gnosiaIcon: 'crew',
              label: 'Crew',
              sub: lang === 'de' ? 'Karte: Dorfbewohner' : 'Card: Villager',
              countDisplay: `${deck.counts.villager}×`,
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
          {/* Left: Session Settings */}
          <div className="pixel-box pixel-box-blue flex flex-col justify-between gap-4 p-6 sm:p-8 md:col-span-7">
            {/* Row 0: Spielart (Physische Karten vs Digital QR-Code) + Zufalls-Setting */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-[#F3EFE6] sm:text-xl">
                  {lang === 'de' ? 'Spielart' : 'Play Mode'}
                </h2>
                <button
                  type="button"
                  onClick={handleRandomizeSetup}
                  className="pixel-btn pixel-btn-outline-gold inline-flex min-h-[42px] items-center gap-2 px-3.5 py-1.5 font-display text-sm font-bold sm:text-base"
                >
                  <Dices className="h-4 w-4 text-[#0284C7]" aria-hidden="true" />
                  <span>{lang === 'de' ? 'Zufalls-Setting' : 'Random Setup'}</span>
                </button>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => handleSelectPlayMode('PHYSICAL')}
                  aria-pressed={playMode === 'PHYSICAL'}
                  className={`pixel-btn flex min-h-[60px] items-center justify-center gap-2.5 px-3 py-2 text-left ${
                    playMode === 'PHYSICAL' ? 'pixel-btn-cyan' : 'text-[#B6C0D2]'
                  }`}
                >
                  <Users className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="truncate font-display text-base font-bold sm:text-lg">
                      {lang === 'de' ? 'Mit Karten' : 'Physical Cards'}
                    </div>
                    <div className="truncate text-xs opacity-85">
                      {lang === 'de' ? 'Bis 8 Spieler' : 'Up to 8 players'}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectPlayMode('DIGITAL')}
                  aria-pressed={playMode === 'DIGITAL'}
                  className={`pixel-btn flex min-h-[60px] items-center justify-center gap-2.5 px-3 py-2 text-left ${
                    playMode === 'DIGITAL' ? 'pixel-btn-cyan' : 'text-[#B6C0D2]'
                  }`}
                >
                  <QrCode className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="truncate font-display text-base font-bold sm:text-lg">
                      {lang === 'de' ? 'Digitalmodus (QR)' : 'Digital Mode (QR)'}
                    </div>
                    <div className="truncate text-xs opacity-85">
                      {lang === 'de' ? 'Ohne Karten · bis 12 Spieler' : 'No cards · up to 12 players'}
                    </div>
                  </div>
                </button>
              </div>
            </div>

            {/* Row 1 (Physical Mode Only): Spieleranzahl — Digital Mode uses flexible lobby join */}
            {playMode === 'PHYSICAL' && (
              <div className="border-t-2 border-[#E5D6B3]/16 pt-3.5">
                <h1 className="font-display text-lg font-bold text-[#F3EFE6] sm:text-xl">
                  {copy.setupPlayers}
                </h1>
                <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-8">
                  {playerOptions.map((count) => {
                    const active = count === playerCount;
                    const isTestCount = count <= 3;
                    return (
                      <button
                        key={count}
                        type="button"
                        onClick={() => handleSelectPlayerCount(count)}
                        aria-pressed={active}
                        className={`pixel-btn flex min-h-[52px] items-center justify-center transition-opacity sm:min-h-[56px] ${
                          active ? 'pixel-btn-gold' : 'text-[#B6C0D2]'
                        } ${isTestCount ? (active ? 'opacity-85' : 'opacity-40 hover:opacity-75') : ''}`}
                      >
                        <span className="font-display text-xl font-bold tabular-nums sm:text-2xl">
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {playerCount <= 3 && (
                  <div
                    role="alert"
                    className="mt-3 flex items-start gap-2.5 border-2 border-[#D97706] bg-[#FEF3C7] px-3.5 py-2.5 text-sm font-semibold text-[#92400E]"
                  >
                    <AlertTriangle
                      className="mt-0.5 h-5 w-5 shrink-0 text-[#D97706]"
                      aria-hidden="true"
                    />
                    <span>
                      {lang === 'de'
                        ? 'Warnung: 1–3 Spieler sind nur für Testzwecke gedacht. Für eine reguläre Gnosia-Runde werden mindestens 4 Spieler empfohlen.'
                        : 'Warning: 1–3 players are intended for testing & debugging only. At least 4 players are recommended for a regular Gnosia match.'}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Row 1 (Digital) / Row 2 (Physical): Anzahl Gnosia & Diskussionszeit */}
            <div
              className={
                playMode === 'DIGITAL'
                  ? 'flex flex-col gap-4 border-t-2 border-[#E5D6B3]/16 pt-3.5'
                  : 'grid gap-4 border-t-2 border-[#E5D6B3]/16 pt-3.5 sm:grid-cols-2'
              }
            >
              <div>
                <h2 className="font-display text-lg font-bold text-[#F3EFE6] sm:text-xl">
                  {copy.setupGnosiaCount}
                </h2>
                <div className={`mt-2 grid gap-2.5 ${gnosiaOptions.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
                  {gnosiaOptions.map((num) => {
                    const disabled =
                      playMode === 'PHYSICAL' &&
                      ((num === 1 && playerCount >= 8) ||
                        (num === 2 && playerCount <= 1) ||
                        (num === 3 && playerCount < 6));
                    const active = activeGnosiaCount === num;
                    return (
                      <button
                        key={num}
                        type="button"
                        disabled={disabled}
                        onClick={() => setGnosiaCount(num)}
                        aria-pressed={active}
                        className={`pixel-btn flex min-h-[54px] items-center justify-center ${
                          active ? 'pixel-btn-primary' : 'text-[#B6C0D2]'
                        }`}
                      >
                        <span className="font-display text-2xl font-bold tabular-nums">
                          {num}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {playMode === 'PHYSICAL' && playerCount >= 8 && (
                  <p className="mt-1.5 text-xs font-semibold text-[#4C688A]">
                    {lang === 'de'
                      ? '1 Gnosia ist mit Karten nur bis 7 Spieler möglich (max. 4 Dorfbewohner-Karten).'
                      : '1 Gnosia with cards is only allowed up to 7 players (max 4 Villager cards).'}
                  </p>
                )}
              </div>

              <div className={playMode === 'DIGITAL' ? 'border-t-2 border-[#E5D6B3]/16 pt-3.5' : ''}>
                <h2 className="font-display text-lg font-bold text-[#F3EFE6] sm:text-xl">
                  {copy.setupDiscussionTime}
                </h2>
                <div className="mt-2 grid grid-cols-3 gap-2.5">
                  {DISCUSSION_MINUTES_OPTIONS.map((mins) => {
                    const active = discussionMinutes === mins;
                    return (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setDiscussionMinutes(mins)}
                        aria-pressed={active}
                        className={`pixel-btn flex min-h-[54px] items-center justify-center ${
                          active ? 'pixel-btn-gold' : 'text-[#B6C0D2]'
                        }`}
                      >
                        <span className="font-display text-xl font-bold tabular-nums sm:text-2xl">
                          {mins}m
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Row 3: Digital Special Roles OR Physical Special Roles + Vote Mode */}
            {playMode === 'DIGITAL' ? (
              <div className="border-t-2 border-[#E5D6B3]/16 pt-3.5">
                <h2 className="font-display text-lg font-bold text-[#F3EFE6] sm:text-xl">
                  {lang === 'de'
                    ? 'Spezialrollen (Digitalmodus)'
                    : 'Special Roles (Digital Mode)'}
                </h2>
                <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setDigitalHasEngineer((prev) => !prev)}
                    aria-pressed={digitalHasEngineer}
                    className={`pixel-btn flex min-h-[58px] items-center justify-center gap-2 px-3 py-2 ${
                      digitalHasEngineer ? 'pixel-btn-cyan' : 'text-[#B6C0D2]'
                    }`}
                  >
                    <span className="h-7 w-7 shrink-0">
                      <GnosiaRoleIcon role="engineer" variant="icon" />
                    </span>
                    <span className="font-display text-base font-bold">
                      {lang === 'de' ? 'Ingenieur' : 'Engineer'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDigitalHasDoctor((prev) => !prev)}
                    aria-pressed={digitalHasDoctor}
                    className={`pixel-btn flex min-h-[58px] items-center justify-center gap-2 px-3 py-2 ${
                      digitalHasDoctor ? 'pixel-btn-cyan' : 'text-[#B6C0D2]'
                    }`}
                  >
                    <span className="h-7 w-7 shrink-0">
                      <GnosiaRoleIcon role="doctor" variant="icon" />
                    </span>
                    <span className="font-display text-base font-bold">
                      {lang === 'de' ? 'Doktor' : 'Doctor'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDigitalHasGuardDuty((prev) => !prev)}
                    aria-pressed={digitalHasGuardDuty}
                    className={`pixel-btn flex min-h-[58px] items-center justify-center gap-2 px-3 py-2 ${
                      digitalHasGuardDuty ? 'pixel-btn-cyan' : 'text-[#B6C0D2]'
                    }`}
                  >
                    <span className="h-7 w-7 shrink-0">
                      <GnosiaRoleIcon role="guard_duty" variant="icon" />
                    </span>
                    <span className="font-display text-base font-bold">
                      {lang === 'de' ? 'Wachdienst (2×)' : 'Guard Duty (2×)'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDigitalHasGuardianAngel((prev) => !prev)}
                    aria-pressed={digitalHasGuardianAngel}
                    className={`pixel-btn flex min-h-[58px] items-center justify-center gap-2 px-3 py-2 ${
                      digitalHasGuardianAngel ? 'pixel-btn-cyan' : 'text-[#B6C0D2]'
                    }`}
                  >
                    <span className="h-7 w-7 shrink-0">
                      <GnosiaRoleIcon role="guardian_angel" variant="icon" />
                    </span>
                    <span className="font-display text-base font-bold">
                      {lang === 'de' ? 'Schutzengel' : 'Guardian Angel'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDigitalHasAcFollower((prev) => !prev)}
                    aria-pressed={digitalHasAcFollower}
                    className={`pixel-btn flex min-h-[58px] items-center justify-center gap-2 px-3 py-2 sm:col-span-2 ${
                      digitalHasAcFollower ? 'pixel-btn-primary' : 'text-[#B6C0D2]'
                    }`}
                  >
                    <span className="h-7 w-7 shrink-0">
                      <GnosiaRoleIcon role="ac_follower" variant="icon" />
                    </span>
                    <span className="font-display text-base font-bold">
                      {lang === 'de' ? 'AC-Anhänger' : 'AC Follower'}
                    </span>
                  </button>
                </div>

                <div className="mt-3.5 flex items-start gap-2.5 border-2 border-[#0284C7]/35 bg-[#E0F2FE]/70 px-3.5 py-2.5 text-sm font-semibold text-[#0F2440]">
                  <Users className="mt-0.5 h-5 w-5 shrink-0 text-[#0284C7]" aria-hidden="true" />
                  <span>
                    {lang === 'de'
                      ? 'Flexible Spieleranzahl (bis 12 Spieler): Alle treten per QR-Code in der Lobby bei — du bestätigst und startest, sobald alle da sind.'
                      : 'Flexible player count (up to 12 players): Everyone joins via QR code in the lobby — confirm and start once everyone is in.'}
                  </span>
                </div>
              </div>
            ) : (
              <>
                {(() => {
                  const remainingCards = playerCount - deck.counts.werewolf;
                  const minRequiredSpecials = Math.max(0, remainingCards - 4);
                  const activeEngineer = deck.counts.fortune_teller > 0;
                  const activePhantom = deck.counts.phantom_thief > 0;
                  const activeSpecialCount = (activeEngineer ? 1 : 0) + (activePhantom ? 1 : 0);
                  const canToggleEngineerOff = activeSpecialCount - 1 >= minRequiredSpecials;
                  const canTogglePhantomOff = activeSpecialCount - 1 >= minRequiredSpecials;
                  const canToggleEngineerOn = activeSpecialCount + 1 <= Math.min(2, remainingCards);
                  const canTogglePhantomOn = activeSpecialCount + 1 <= Math.min(2, remainingCards);
                  const engineerDisabled = activeEngineer ? !canToggleEngineerOff : !canToggleEngineerOn;
                  const phantomDisabled = activePhantom ? !canTogglePhantomOff : !canTogglePhantomOn;

                  return (
                    <div className="border-t-2 border-[#E5D6B3]/16 pt-3.5">
                      <h2 className="font-display text-lg font-bold text-[#F3EFE6] sm:text-xl">
                        {lang === 'de' ? 'Spezialrollen (Mit Karten)' : 'Special Roles (Physical Cards)'}
                      </h2>
                      <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <button
                          type="button"
                          disabled={engineerDisabled}
                          onClick={() => setPhysicalHasEngineer(!activeEngineer)}
                          aria-pressed={activeEngineer}
                          className={`pixel-btn flex min-h-[58px] items-center justify-center gap-2 px-3 py-2 ${
                            activeEngineer ? 'pixel-btn-cyan' : 'text-[#B6C0D2]'
                          }`}
                        >
                          <span className="h-7 w-7 shrink-0">
                            <GnosiaRoleIcon role="engineer" variant="icon" />
                          </span>
                          <span className="font-display text-base font-bold">
                            {lang === 'de' ? 'Ingenieur (Zauberer)' : 'Engineer (Sorcerer)'}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={phantomDisabled}
                          onClick={() => setPhysicalHasPhantom(!activePhantom)}
                          aria-pressed={activePhantom}
                          className={`pixel-btn flex min-h-[58px] items-center justify-center gap-2 px-3 py-2 ${
                            activePhantom ? 'pixel-btn-cyan' : 'text-[#B6C0D2]'
                          }`}
                        >
                          <span className="h-7 w-7 shrink-0">
                            <GnosiaRoleIcon role="guardian_angel" variant="icon" />
                          </span>
                          <span className="font-display text-base font-bold">
                            {lang === 'de' ? 'Phantomdieb (Schutz./AC)' : 'Phantom Thief (GA/AC)'}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })()}

                <div className="border-t-2 border-[#E5D6B3]/16 pt-3.5">
                  <h2 className="font-display text-lg font-bold text-[#F3EFE6] sm:text-xl">
                    {copy.setupVoteMode}
                  </h2>
                  <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <button
                      type="button"
                      onClick={() => setVoteMode('POINTING')}
                      aria-pressed={voteMode === 'POINTING'}
                      className={`pixel-btn flex min-h-[64px] items-center justify-center gap-2.5 px-3 py-2 text-left ${
                        voteMode === 'POINTING' ? 'pixel-btn-cyan' : 'text-[#B6C0D2]'
                      }`}
                    >
                      <Hand className="h-5 w-5 shrink-0" aria-hidden="true" />
                      <div className="min-w-0">
                        <div className="truncate font-display text-base font-bold leading-tight">
                          {copy.voteModePointing}
                        </div>
                        <div className="truncate text-xs opacity-85">{copy.voteModePointingSub}</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setVoteMode('ANONYMOUS')}
                      aria-pressed={voteMode === 'ANONYMOUS'}
                      className={`pixel-btn flex min-h-[64px] items-center justify-center gap-2.5 px-3 py-2 text-left ${
                        voteMode === 'ANONYMOUS' ? 'pixel-btn-cyan' : 'text-[#B6C0D2]'
                      }`}
                    >
                      <Vote className="h-5 w-5 shrink-0" aria-hidden="true" />
                      <div className="min-w-0">
                        <div className="truncate font-display text-base font-bold leading-tight">
                          {copy.voteModeAnonymous}
                        </div>
                        <div className="truncate text-xs opacity-85">{copy.voteModeAnonymousSub}</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setVoteMode('QR_PHONE')}
                      aria-pressed={voteMode === 'QR_PHONE'}
                      className={`pixel-btn flex min-h-[64px] items-center justify-center gap-2.5 px-3 py-2 text-left ${
                        voteMode === 'QR_PHONE' ? 'pixel-btn-cyan' : 'text-[#B6C0D2]'
                      }`}
                    >
                      <QrCode className="h-5 w-5 shrink-0" aria-hidden="true" />
                      <div className="min-w-0">
                        <div className="truncate font-display text-base font-bold leading-tight">
                          {copy.voteModeQr}
                        </div>
                        <div className="truncate text-xs opacity-85">{copy.voteModeQrSub}</div>
                      </div>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Right: Cardset Overview */}
          <div className="pixel-box flex flex-col justify-between p-7 sm:p-9 md:col-span-5">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#F3EFE6] sm:text-3xl">
                {playMode === 'DIGITAL'
                  ? lang === 'de'
                    ? 'Digitales Rollen-Setup'
                    : 'Digital Role Setup'
                  : copy.setupDeckTitle}
              </h2>

              <div className="mt-5 divide-y divide-[#E5D6B3]/14">
                {cardRows.map((row) => (
                  <button
                    key={row.key}
                    type="button"
                    onClick={() => onInspectRole(row.roleId)}
                    className="gnosia-row-hover -mx-2 flex w-full items-center gap-4 px-2 py-2.5 text-left transition-colors"
                  >
                    {playMode === 'DIGITAL' ? (
                      <div className="w-13 shrink-0 sm:w-14">
                        <GnosiaRoleIcon role={row.gnosiaIcon} variant="card" lang={lang} />
                      </div>
                    ) : (
                      <div className="w-12 shrink-0 overflow-hidden border-2 border-[#E5D6B3]/35 bg-[#090D16] sm:w-14">
                        <RoleCardArt roleId={row.roleId} showFooterBar={false} />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-lg font-semibold text-[#F3EFE6] sm:text-xl">
                          {row.label}
                        </span>
                        {row.canLie && (
                          <span className="border border-[#C93B34] bg-[#FEE2E2] px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#B91C1C]">
                            {lang === 'de' ? 'Darf lügen' : 'Can tell lies'}
                          </span>
                        )}
                      </div>
                      <div className="truncate text-sm text-[#9AA6BC]">{row.sub}</div>
                    </div>
                    <span className="font-display text-2xl font-bold tabular-nums text-[#38BDF8] sm:text-3xl">
                      {row.countDisplay}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <p className="mt-5 border-t border-[#E5D6B3]/16 pt-4 text-base leading-relaxed text-[#7DD3FC]">
              {playMode === 'DIGITAL'
                ? lang === 'de'
                  ? 'Digitalmodus: Keine physischen Karten nötig! Rollen werden geheim aufs Handy ausgelost — inkl. Doktor, Wachdienst (2×), Schutzengel & AC-Anhänger.'
                  : 'Digital Mode: No physical cards needed! Roles are secretly dealt to phones — including Doctor, Guard Duty (2×), Guardian Angel & AC Follower.'
                : copy.secretRuleNote}
            </p>
          </div>
        </div>

        {/* Bottom Action Bar: Lore Intro Toggle + Continue CTA + Zufall Modus */}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-stretch lg:mt-8">
          <button
            type="button"
            onClick={() => setLoreEnabled((prev) => !prev)}
            aria-pressed={loreEnabled}
            className={`pixel-btn inline-flex min-h-[72px] shrink-0 items-center justify-center gap-2.5 px-6 py-4 font-display text-lg font-bold whitespace-nowrap ${
              loreEnabled ? 'pixel-btn-gold' : 'text-[#475569] opacity-80'
            }`}
          >
            <BookOpen className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>
              {lang === 'de'
                ? `LeVi Lore-Intro: ${loreEnabled ? 'AN' : 'AUS'}`
                : `LeVi Lore Intro: ${loreEnabled ? 'ON' : 'OFF'}`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleProceedToDeal()}
            className="pixel-btn pixel-btn-cyan inline-flex min-h-[72px] flex-1 items-center justify-center gap-3.5 px-8 py-4 font-display text-xl font-bold sm:text-2xl whitespace-nowrap"
          >
            <span>
              {playMode === 'DIGITAL'
                ? lang === 'de'
                  ? 'Weiter zur QR-Lobby'
                  : 'Continue to QR Lobby'
                : copy.continueToDeal}
            </span>
            <ArrowRight className="h-7 w-7" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handleStartRandomMode}
            className="pixel-btn pixel-btn-outline-gold inline-flex min-h-[72px] shrink-0 items-center justify-center gap-2.5 px-6 py-4 font-display text-lg font-bold sm:text-xl whitespace-nowrap"
          >
            <Dices className="h-6 w-6 shrink-0 text-[#0284C7]" aria-hidden="true" />
            <span>{lang === 'de' ? 'Zufall Modus' : 'Random Mode'}</span>
          </button>
        </div>
      </main>
    );
  }

  // ==================== SCREEN 2: DEAL & PLAYER NAMES ====================
  if (screen === 'DEAL') {
    const isDigitalLobbyFull =
      playMode === 'DIGITAL' && roomPlayers.length >= DIGITAL_MAX_PLAYERS;

    return (
      <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1440px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              setLobbyFullCountdown(null);
              setScreen('SETUP');
            }}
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

        {/* Full Lobby (12/12) Auto-Start 10s Countdown Banner */}
        {isDigitalLobbyFull && (
          <div
            role="status"
            aria-live="polite"
            className="mb-6 border-2 border-[#0284C7] bg-[#061326] p-5 text-[#F8FAFC] shadow-[0_6px_0_rgba(2,132,199,0.28)] sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center border-2 border-[#38BDF8] bg-[#0B2340] font-display text-3xl font-bold tabular-nums text-[#38BDF8]">
                  {lobbyFullCountdown !== null && !lobbyAutoStartCancelled
                    ? `${lobbyFullCountdown}s`
                    : '12'}
                </div>
                <div>
                  <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#38BDF8]">
                    <Radio className="h-4 w-4 animate-pulse" aria-hidden="true" />
                    <span>
                      {lang === 'de' ? 'LOBBY VOLL · 12 / 12 SPIELER' : 'LOBBY FULL · 12 / 12 PLAYERS'}
                    </span>
                  </div>
                  <div className="mt-1 font-display text-xl font-bold text-white sm:text-2xl">
                    {lobbyFullCountdown !== null && !lobbyAutoStartCancelled
                      ? lang === 'de'
                        ? `Session startet automatisch in ${lobbyFullCountdown} Sekunden…`
                        : `Session starting automatically in ${lobbyFullCountdown} seconds…`
                      : lang === 'de'
                      ? 'Alle 12 Plätze belegt — automatischer Start pausiert.'
                      : 'All 12 seats filled — auto-start paused.'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleStartMatch}
                  className="inline-flex min-h-[48px] items-center gap-2 border-2 border-[#38BDF8] bg-[#0284C7] px-5 py-2 font-display text-base font-bold text-white transition-colors hover:bg-[#0369A1]"
                >
                  <Play className="h-4 w-4" aria-hidden="true" />
                  <span>{lang === 'de' ? 'Jetzt starten' : 'Start Now'}</span>
                </button>

                {!lobbyAutoStartCancelled ? (
                  <button
                    type="button"
                    onClick={() => {
                      setLobbyAutoStartCancelled(true);
                      setLobbyFullCountdown(null);
                    }}
                    className="inline-flex min-h-[48px] items-center gap-2 border-2 border-white/30 bg-white/10 px-4 py-2 font-display text-base font-bold text-white transition-colors hover:bg-white/20"
                  >
                    <Pause className="h-4 w-4" aria-hidden="true" />
                    <span>{lang === 'de' ? 'Countdown stoppen' : 'Stop Countdown'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      lobbyAutoStartFiredRef.current = false;
                      setLobbyAutoStartCancelled(false);
                      setLobbyFullCountdown(LOBBY_FULL_COUNTDOWN_SECONDS);
                    }}
                    className="inline-flex min-h-[48px] items-center gap-2 border-2 border-white/30 bg-white/10 px-4 py-2 font-display text-base font-bold text-white transition-colors hover:bg-white/20"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>{lang === 'de' ? '10s-Countdown neu starten' : 'Restart 10s Countdown'}</span>
                  </button>
                )}
              </div>
            </div>

            {lobbyFullCountdown !== null && !lobbyAutoStartCancelled && (
              <div className="mt-4 h-2.5 w-full overflow-hidden bg-[#0F2440]">
                <div
                  className="h-full bg-[#38BDF8] transition-all duration-1000 ease-linear"
                  style={{
                    width: `${Math.max(0, (lobbyFullCountdown / LOBBY_FULL_COUNTDOWN_SECONDS) * 100)}%`,
                  }}
                />
              </div>
            )}
          </div>
        )}

        <div className="grid items-stretch gap-6 md:grid-cols-12 lg:gap-8">
          {/* Left: Player Names + Live Phone Connection Status */}
          <div className="pixel-box pixel-box-blue flex flex-col justify-between p-7 sm:p-9 md:col-span-7">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="font-display text-2xl font-bold text-[#F3EFE6] sm:text-3xl lg:text-4xl">
                  {playMode === 'DIGITAL'
                    ? lang === 'de'
                      ? 'QR-Lobby · Spieler beitreten'
                      : 'QR Lobby · Join Players'
                    : copy.dealTitle}
                </h1>
                {playMode === 'DIGITAL' && (
                  <span className="border-2 border-[#0284C7] bg-[#E0F2FE] px-3 py-1 font-display text-base font-bold tabular-nums text-[#0369A1]">
                    {lang === 'de'
                      ? `${roomPlayers.length} / max. 12 beigetreten`
                      : `${roomPlayers.length} / max 12 joined`}
                  </span>
                )}
              </div>

              <p className="mt-2.5 text-lg text-[#B6C0D2] sm:text-xl">
                {playMode === 'DIGITAL'
                  ? lang === 'de'
                    ? 'Alle scannen den QR-Code und geben ihren Namen ein. Sobald alle beigetreten sind, startest du unten.'
                    : 'Everyone scans the QR code and enters their name. Once everyone has joined, start below.'
                  : copy.dealSubtitle}
              </p>

              {playMode === 'DIGITAL' ? (
                <>
                  {players.length === 0 ? (
                    <div className="mt-6 flex min-h-[168px] flex-col items-center justify-center border-2 border-dashed border-[#0284C7]/45 bg-[#EFF6FF]/60 p-6 text-center">
                      <Smartphone
                        className="h-10 w-10 text-[#0284C7]"
                        aria-hidden="true"
                      />
                      <div className="mt-3 font-display text-xl font-bold text-[#0F2440]">
                        {lang === 'de'
                          ? 'Warte auf beitretende Spieler…'
                          : 'Waiting for players to join…'}
                      </div>
                      <p className="mt-1 text-sm font-medium text-[#475569]">
                        {lang === 'de'
                          ? 'Rechts den QR-Code scannen oder den Beitritts-Link teilen.'
                          : 'Scan the QR code on the right or share the join link.'}
                      </p>
                    </div>
                  ) : (
                    <div className="mt-5 grid grid-cols-2 gap-3.5">
                      {players.map((player) => (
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
                            <span
                              title={lang === 'de' ? 'Handy verbunden' : 'Phone connected'}
                              className="inline-flex shrink-0 items-center gap-1 bg-[#0284C7] px-2 py-0.5 text-xs font-bold text-white"
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            </span>
                          </div>
                        </label>
                      ))}
                    </div>
                  )}

                  {roomPlayers.length > 0 && roomPlayers.length <= 3 && (
                    <div
                      role="alert"
                      className="mt-4 flex items-start gap-2.5 border-2 border-[#D97706] bg-[#FEF3C7] px-3.5 py-2.5 text-sm font-semibold text-[#92400E]"
                    >
                      <AlertTriangle
                        className="mt-0.5 h-5 w-5 shrink-0 text-[#D97706]"
                        aria-hidden="true"
                      />
                      <span>
                        {lang === 'de'
                          ? 'Hinweis: 1–3 Spieler sind für Testzwecke gedacht. Reguläre Gnosia-Runden starten ab 4 Spielern.'
                          : 'Note: 1–3 players are for testing. Regular Gnosia matches start at 4+ players.'}
                      </span>
                    </div>
                  )}
                </>
              ) : (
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
              )}
            </div>

            {(playMode === 'PHYSICAL' || roomPlayers.length > 0) && (
              <div className="mt-5 border-t-2 border-[#0284C7]/20 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                    {playMode === 'DIGITAL'
                      ? lang === 'de'
                        ? `Rollenverteilung für ${roomPlayers.length} Spieler`
                        : `Role distribution for ${roomPlayers.length} ${roomPlayers.length === 1 ? 'player' : 'players'}`
                      : lang === 'de'
                      ? `Karten für ${playerCount} Spieler`
                      : `Cards for ${playerCount} ${playerCount === 1 ? 'player' : 'players'}`}
                  </div>
                  <button
                    type="button"
                    onClick={handleRandomizeSetup}
                    className="inline-flex items-center gap-1.5 border border-[#0284C7]/45 bg-white px-2.5 py-1 text-xs font-bold text-[#0284C7] transition-colors hover:bg-[#E0F2FE]"
                  >
                    <Dices className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{lang === 'de' ? 'Neu würfeln' : 'Re-roll'}</span>
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {(playMode === 'DIGITAL'
                    ? [
                        {
                          key: 'gnosia',
                          icon: 'gnosia' as GnosiaIconRole,
                          label: 'Gnosia',
                          count: digitalDeck.gnosiaCount,
                        },
                        {
                          key: 'engineer',
                          icon: 'engineer' as GnosiaIconRole,
                          label: lang === 'de' ? 'Ingenieur' : 'Engineer',
                          count: digitalDeck.engineerCount,
                        },
                        {
                          key: 'doctor',
                          icon: 'doctor' as GnosiaIconRole,
                          label: lang === 'de' ? 'Doktor' : 'Doctor',
                          count: digitalDeck.doctorCount,
                        },
                        {
                          key: 'guard_duty',
                          icon: 'guard_duty' as GnosiaIconRole,
                          label: lang === 'de' ? 'Wachdienst' : 'Guard Duty',
                          count: digitalDeck.guardDutyCount,
                        },
                        {
                          key: 'guardian_angel',
                          icon: 'guardian_angel' as GnosiaIconRole,
                          label: lang === 'de' ? 'Schutzengel' : 'Guardian Angel',
                          count: digitalDeck.guardianAngelCount,
                        },
                        {
                          key: 'ac_follower',
                          icon: 'ac_follower' as GnosiaIconRole,
                          label: lang === 'de' ? 'AC-Anhänger' : 'AC Follower',
                          count: digitalDeck.acFollowerCount,
                        },
                        {
                          key: 'crew',
                          icon: 'crew' as GnosiaIconRole,
                          label: 'Crew',
                          count: digitalDeck.crewCount,
                        },
                      ]
                    : [
                        {
                          key: 'werewolf',
                          icon: 'gnosia' as GnosiaIconRole,
                          label: lang === 'de' ? 'Werwolf (Gnosia)' : 'Werewolf (Gnosia)',
                          count: deck.counts.werewolf,
                        },
                        {
                          key: 'fortune_teller',
                          icon: 'engineer' as GnosiaIconRole,
                          label: lang === 'de' ? 'Zauberer (Ingenieur)' : 'Sorcerer (Engineer)',
                          count: deck.counts.fortune_teller,
                        },
                        {
                          key: 'phantom_thief',
                          icon: 'guardian_angel' as GnosiaIconRole,
                          label: lang === 'de' ? 'Phantomdieb (Schutz./AC)' : 'Phantom Thief (GA/AC)',
                          count: deck.counts.phantom_thief,
                        },
                        {
                          key: 'villager',
                          icon: 'crew' as GnosiaIconRole,
                          label: lang === 'de' ? 'Dorfbewohner (Crew)' : 'Villager (Crew)',
                          count: deck.counts.villager,
                        },
                      ]
                  )
                    .filter((item) => item.count > 0)
                    .map((item) => (
                      <div
                        key={item.key}
                        className="inline-flex items-center gap-1.5 border border-[#0284C7]/35 bg-white px-2.5 py-1 text-sm font-bold text-[#0F2440]"
                      >
                        <span className="h-5 w-5 shrink-0">
                          <GnosiaRoleIcon role={item.icon} variant="icon" />
                        </span>
                        <span>{item.label}</span>
                        <span className="font-display tabular-nums text-[#0284C7]">
                          {item.count}×
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: Live Smartphone QR Code Lobby */}
          <div className="pixel-box pixel-box-slate flex flex-col items-center justify-between p-6 text-center sm:p-8 md:col-span-5">
            <div>
              <div className="inline-flex items-center gap-2 font-display text-2xl font-bold text-[#334155]">
                <QrCode className="h-6 w-6" aria-hidden="true" />
                <span>{lang === 'de' ? 'Per Handy beitreten' : 'Join on Phone'}</span>
              </div>
              <p className="mt-2 text-base leading-snug text-[#475569]">
                {playMode === 'DIGITAL'
                  ? lang === 'de'
                    ? 'QR-Code scannen & Namen eingeben — beim Spielstart werden alle Rollen automatisch & geheim auf jedes Handy ausgelost!'
                    : 'Scan QR code & enter your name — when the match starts, roles are automatically and secretly dealt to each phone!'
                  : lang === 'de'
                  ? 'QR-Code scannen, Name eingeben & gezogene Karte wählen — dann sieht jeder seine Tag-0-Rolle, schützt als Schutzengel & stimmt direkt am Handy ab.'
                  : 'Scan QR code, enter your name & pick your dealt card — see your Day 0 role, protect as Guardian Angel & vote live on your phone.'}
              </p>
            </div>

            {qrDataUrl && (
              <button
                type="button"
                onClick={() => setQrZoomOpen(true)}
                title={lang === 'de' ? 'QR-Code vergrößern' : 'Enlarge QR code'}
                className="group relative my-4 cursor-zoom-in border-2 border-[#94A3B8]/55 bg-white p-3 shadow-sm transition-transform hover:scale-[1.03] hover:border-[#0284C7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7]"
              >
                <img
                  src={qrDataUrl}
                  alt="Gnosia Join QR Code"
                  className="h-44 w-44 object-contain sm:h-48 sm:w-48"
                />
                <span className="mt-2 inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[#0284C7] group-hover:underline">
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{lang === 'de' ? 'Zum Vergrößern klicken' : 'Click to enlarge'}</span>
                </span>
              </button>
            )}

            <div className="w-full space-y-2.5">
              <div className="flex items-center justify-center gap-4 text-sm font-bold text-[#0F2440]">
                <span className={isDigitalLobbyFull ? 'text-[#0284C7]' : ''}>
                  {playMode === 'DIGITAL'
                    ? isDigitalLobbyFull
                      ? lang === 'de'
                        ? 'Lobby voll · 12/12'
                        : 'Lobby Full · 12/12'
                      : lang === 'de'
                      ? `Beigetreten: ${roomPlayers.length} (max. 12)`
                      : `Joined: ${roomPlayers.length} (max 12)`
                    : lang === 'de'
                    ? `Handys: ${roomPlayers.length}/${playerCount}`
                    : `Phones: ${roomPlayers.length}/${playerCount}`}
                </span>
                {playMode === 'PHYSICAL' && (
                  <>
                    <span>·</span>
                    <span className="text-[#0284C7]">
                      {lang === 'de'
                        ? `Karten bereit: ${roomPlayers.filter((rp) => rp.cardRole !== 'NONE').length}/${playerCount}`
                        : `Cards ready: ${roomPlayers.filter((rp) => rp.cardRole !== 'NONE').length}/${playerCount}`}
                    </span>
                  </>
                )}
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

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-stretch lg:mt-8">
          <button
            type="button"
            onClick={() => setLoreEnabled((prev) => !prev)}
            aria-pressed={loreEnabled}
            className={`pixel-btn inline-flex min-h-[74px] shrink-0 items-center justify-center gap-2.5 px-6 py-4 font-display text-lg font-bold whitespace-nowrap ${
              loreEnabled ? 'pixel-btn-gold' : 'text-[#475569] opacity-80'
            }`}
          >
            <BookOpen className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>
              {lang === 'de'
                ? `Lore-Intro: ${loreEnabled ? 'AN' : 'AUS'}`
                : `Lore Intro: ${loreEnabled ? 'ON' : 'OFF'}`}
            </span>
          </button>

          <button
            type="button"
            disabled={playMode === 'DIGITAL' && roomPlayers.length === 0}
            onClick={handleStartMatch}
            className="pixel-btn pixel-btn-primary inline-flex min-h-[74px] flex-1 items-center justify-center gap-3.5 px-8 py-4 font-display text-xl font-bold sm:text-2xl whitespace-nowrap"
          >
            <Moon className="h-7 w-7" aria-hidden="true" />
            <span>
              {playMode === 'DIGITAL'
                ? roomPlayers.length === 0
                  ? lang === 'de'
                    ? 'Warte auf Spieler in der QR-Lobby…'
                    : 'Waiting for Players in QR Lobby…'
                  : lang === 'de'
                  ? `Alle da — mit ${roomPlayers.length} ${roomPlayers.length === 1 ? 'Spieler' : 'Spielern'} starten`
                  : `Everyone Ready — Start with ${roomPlayers.length} ${roomPlayers.length === 1 ? 'Player' : 'Players'}`
                : copy.startNightZero}
            </span>
          </button>
        </div>

        <QrZoomModal
          open={qrZoomOpen}
          qrDataUrl={qrDataUrl ?? ''}
          joinUrl={roomId ? `${getPublicJoinBaseUrl()}/?room=${roomId}` : ''}
          lang={lang}
          theme="gnosia"
          onClose={() => setQrZoomOpen(false)}
        />
      </main>
    );
  }

  // ==================== SCREEN 2.5: IMMERSIVE AI LeVi LORE INTRO ====================
  if (screen === 'LORE_INTRO') {
    const loreGnosiaAmount =
      playMode === 'DIGITAL' ? digitalDeck.gnosiaCount : activeGnosiaCount;
    const beats = getLeviLoreBeats(lang, loreGnosiaAmount);
    const beat = beats[loreStepIndex] ?? beats[0];
    const isCrimson = beat.accent === 'crimson';

    return (
      <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1100px] flex-col justify-center px-5 pt-20 pb-10 sm:px-8">
        <div
          className={`relative overflow-hidden border-2 bg-[#060E1D] p-7 text-[#F1F5F9] shadow-[0_12px_40px_rgba(2,12,28,0.45)] sm:p-11 ${
            isCrimson ? 'border-[#E11D48]' : 'border-[#38BDF8]'
          }`}
        >
          {/* Subtle Sci-Fi Scanline Overlay (pure CSS, zero assets) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-15"
            style={{
              backgroundImage:
                'repeating-linear-gradient(0deg, transparent, transparent 3px, rgba(148,163,184,0.22) 3px, rgba(148,163,184,0.22) 4px)',
            }}
          />

          <div className="relative z-10">
            {/* Top AI LeVi Terminal Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-4">
              <div className="flex items-center gap-2.5">
                <span
                  className={`inline-flex h-3 w-3 rounded-full animate-pulse ${
                    isCrimson ? 'bg-[#F43F5E]' : 'bg-[#38BDF8]'
                  }`}
                />
                <span
                  className={`font-mono text-xs font-bold uppercase tracking-[0.2em] sm:text-sm ${
                    isCrimson ? 'text-[#FDA4AF]' : 'text-[#7DD3FC]'
                  }`}
                >
                  {lang === 'de' ? 'KI-SYSTEM: LeVi' : 'AI-SYSTEM: LeVi'} // {beat.code}
                </span>
              </div>

              <div className="flex items-center gap-2 font-mono text-xs font-bold text-[#94A3B8]">
                {soundEnabled && (
                  <span className="inline-flex items-center gap-1.5 border border-[#38BDF8]/40 bg-[#0C213D] px-2.5 py-1 text-[#7DD3FC]">
                    <Volume2 className="h-3.5 w-3.5 animate-pulse" aria-hidden="true" />
                    <span>{lang === 'de' ? 'STIMME' : 'VOICE'}</span>
                  </span>
                )}
                <span className="border border-white/20 px-2.5 py-1 tabular-nums text-white">
                  0{loreStepIndex + 1} / 0{beats.length}
                </span>
              </div>
            </div>

            {/* Progress Bars */}
            <div className="mt-5 grid grid-cols-4 gap-2">
              {beats.map((b, idx) => (
                <div
                  key={b.id}
                  className={`h-1.5 transition-colors duration-300 ${
                    idx < loreStepIndex
                      ? 'bg-[#38BDF8]'
                      : idx === loreStepIndex
                      ? isCrimson
                        ? 'bg-[#F43F5E]'
                        : 'bg-[#38BDF8]'
                      : 'bg-white/15'
                  }`}
                />
              ))}
            </div>

            {/* Central Visual Emblem + Transmission Text */}
            <div className="mt-8 flex flex-col items-center text-center sm:mt-10">
              {beat.id === 'ALERT' && (
                <div className="flex h-20 w-20 items-center justify-center border-2 border-[#F43F5E] bg-[#3B0A18] text-[#FDA4AF]">
                  <Radio className="h-10 w-10 animate-pulse" aria-hidden="true" />
                </div>
              )}

              {beat.id === 'BIOSCAN' && (
                <div className="h-24 w-24">
                  <GnosiaRoleIcon role="gnosia" variant="card" lang={lang} />
                </div>
              )}

              {beat.id === 'PROTOCOL' && (
                <div className="flex h-20 w-20 items-center justify-center border-2 border-[#38BDF8] bg-[#0B2340] text-[#7DD3FC]">
                  <Snowflake className="h-10 w-10" aria-hidden="true" />
                </div>
              )}

              {beat.id === 'READY' && (
                <div className="flex items-center gap-4">
                  <div className="h-16 w-16">
                    <GnosiaRoleIcon role="crew" variant="card" lang={lang} />
                  </div>
                  <div className="h-16 w-16">
                    <GnosiaRoleIcon role="gnosia" variant="card" lang={lang} />
                  </div>
                </div>
              )}

              <h1
                className={`mt-6 font-display text-2xl font-bold tracking-wide sm:text-4xl ${
                  isCrimson ? 'text-[#FDA4AF]' : 'text-[#7DD3FC]'
                }`}
              >
                {beat.title}
              </h1>

              {beat.highlight && (
                <div className="mt-4 border-2 border-[#F43F5E] bg-[#3B0A18]/90 px-5 py-2.5 font-display text-xl font-bold tracking-wider text-white sm:text-3xl">
                  {beat.highlight}
                </div>
              )}

              <p className="mt-6 max-w-2xl text-xl leading-relaxed font-medium text-[#E2E8F0] sm:text-2xl sm:leading-relaxed">
                {beat.body}
              </p>
            </div>

            {/* Controls */}
            <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-6">
              <button
                type="button"
                onClick={() => {
                  clearLoreTimers();
                  audioEngine.stopSpeech();
                  setLobbyAutoStartCancelled(true);
                  setLobbyFullCountdown(null);
                  setScreen('DEAL');
                }}
                className="inline-flex min-h-[52px] items-center gap-2 border-2 border-white/25 bg-white/5 px-5 py-2.5 text-base font-bold text-[#CBD5E1] transition-colors hover:bg-white/15"
              >
                <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                <span>{lang === 'de' ? 'Zurück zur Lobby' : 'Back to Lobby'}</span>
              </button>

              <div className="flex flex-wrap items-center gap-3">
                {loreStepIndex < beats.length - 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      clearLoreTimers();
                      audioEngine.stopSpeech();
                      setLoreStepIndex((prev) => prev + 1);
                    }}
                    className="inline-flex min-h-[52px] items-center gap-2 border-2 border-[#38BDF8] bg-[#0B2340] px-6 py-2.5 font-display text-base font-bold text-[#7DD3FC] transition-colors hover:bg-[#0E2F56]"
                  >
                    <span>{lang === 'de' ? 'Weiter' : 'Next'}</span>
                    <ArrowRight className="h-5 w-5" aria-hidden="true" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={launchMatchDirectly}
                  className="inline-flex min-h-[52px] items-center gap-2 border-2 border-[#38BDF8] bg-[#0284C7] px-6 py-2.5 font-display text-base font-bold text-white transition-colors hover:bg-[#0369A1]"
                >
                  <SkipForward className="h-5 w-5" aria-hidden="true" />
                  <span>
                    {loreStepIndex < beats.length - 1
                      ? lang === 'de'
                        ? 'Intro überspringen → Nacht 0'
                        : 'Skip Intro → Night 0'
                      : lang === 'de'
                      ? 'Nacht 0 jetzt starten'
                      : 'Start Night 0 Now'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    );
  }

  // ==================== SCREEN 3: NIGHT PHASE (NIGHT 0 & NIGHT X) ====================
  if (screen === 'NIGHT') {
    const seq = getNightSequence(
      cycle,
      includeDoctorNightStep,
      includeSpecialNightStep,
      includeGuardDutyNightStep,
      includeEngineerNightStep
    );
    const step = seq[nightState.stepIndex] ?? seq[seq.length - 1];
    const isIntermission = nightState.stage === 'INTERMISSION';
    const isGuardDutyActive = !isIntermission && step.id === 'GUARD_DUTY';
    const isPhantomActive = !isIntermission && step.id === 'PHANTOM_THIEF';
    const isGnosiaActive = !isIntermission && step.id === 'GNOSIA';
    const isEngineerActive = !isIntermission && step.id === 'ENGINEER';
    const isDoctorActive = !isIntermission && step.id === 'DOCTOR';

    const progress =
      nightState.totalDuration > 0
        ? Math.max(0, Math.min(1, nightState.timeLeft / nightState.totalDuration))
        : 0;
    const radius = 84;
    const circumference = 2 * Math.PI * radius;
    const strokeDashoffset = circumference * (1 - progress);

    const ringStroke = isIntermission
      ? '#9AA6BC'
      : isGuardDutyActive
      ? '#38C946'
      : isDoctorActive
      ? '#8878C3'
      : isGnosiaActive || (playMode === 'PHYSICAL' && isPhantomActive && secretPhantomRole === 'AC_FOLLOWER')
      ? '#C93B34'
      : isPhantomActive && secretPhantomRole === 'GUARDIAN_ANGEL'
      ? '#38BDF8'
      : '#0284C7';

    const boxAccent = isIntermission
      ? 'pixel-box'
      : isGuardDutyActive
      ? 'pixel-box pixel-box-blue'
      : isGnosiaActive || (playMode === 'PHYSICAL' && isPhantomActive && secretPhantomRole === 'AC_FOLLOWER')
      ? 'pixel-box pixel-box-crimson'
      : isPhantomActive && secretPhantomRole === 'GUARDIAN_ANGEL'
      ? 'pixel-box pixel-box-blue'
      : 'pixel-box pixel-box-gold';

    const activeCardRole: RoleId | 'unknown' = isIntermission
      ? 'unknown'
      : step.id === 'GUARD_DUTY'
      ? 'villager'
      : step.id === 'ENGINEER' || step.id === 'DOCTOR'
      ? 'fortune_teller'
      : step.id === 'GNOSIA'
      ? 'werewolf'
      : step.id === 'PHANTOM_THIEF'
      ? 'phantom_thief'
      : 'unknown';

    const activeGnosiaIcon: GnosiaIconRole = isIntermission
      ? 'unknown'
      : step.id === 'GUARD_DUTY'
      ? 'guard_duty'
      : step.id === 'ENGINEER'
      ? 'engineer'
      : step.id === 'DOCTOR'
      ? 'doctor'
      : step.id === 'GNOSIA'
      ? 'gnosia'
      : step.id === 'PHANTOM_THIEF'
      ? digitalHasGuardianAngel
        ? 'guardian_angel'
        : 'ac_follower'
      : 'unknown';

    const heading = isIntermission
      ? copy.closeEyesHeading
      : step.id === 'NIGHT_FALL'
      ? cycle === 0
        ? copy.nightZeroTitle
        : copy.nightTitle(cycle)
      : step.id === 'GUARD_DUTY'
      ? lang === 'de'
        ? 'Wachdienst (2×)'
        : 'Guard Duty (2×)'
      : step.id === 'ENGINEER'
      ? playMode === 'DIGITAL'
        ? lang === 'de'
          ? 'Ingenieur'
          : 'Engineer'
        : lang === 'de'
        ? 'Zauberer (Ingenieur)'
        : 'Sorcerer (Engineer)'
      : step.id === 'DOCTOR'
      ? lang === 'de'
        ? 'Doktor'
        : 'Doctor'
      : step.id === 'GNOSIA'
      ? playMode === 'DIGITAL'
        ? 'Gnosia'
        : lang === 'de'
        ? 'Werwölfe (Gnosia)'
        : 'Werewolves (Gnosia)'
      : playMode === 'DIGITAL'
      ? digitalHasGuardianAngel && digitalHasAcFollower && cycle === 0
        ? lang === 'de'
          ? 'Schutzengel & AC-Anhänger'
          : 'Guardian Angel & AC Follower'
        : digitalHasGuardianAngel
        ? copy.guardianAngelName
        : digitalHasAcFollower
        ? copy.acFollowerName
        : copy.guardianAngelName
      : lang === 'de'
      ? 'Phantomdieb'
      : 'Phantom Thief';

    return (
      <>
        {cycle === 0 ? (
          isGnosiaActive ? (
            <GnosiaSceneBackdrop src={GNOSIA_NIGHT_CABIN_BG_SRC} tone="gnosia" invert />
          ) : (
            <GnosiaSceneBackdrop src={GNOSIA_NIGHT_CABIN_BG_SRC} tone="night" />
          )
        ) : isGnosiaActive ? (
          <GnosiaSceneBackdrop src={GNOSIA_PHASE_BG_SRC} tone="gnosia" invert />
        ) : isPhantomActive || isEngineerActive ? (
          <GnosiaSceneBackdrop src={GNOSIA_SPECIAL_PHASE_BG_SRC} tone="night" />
        ) : isDoctorActive ? (
          <GnosiaSceneBackdrop src={GNOSIA_DOCTOR_PHASE_BG_SRC} tone="night" />
        ) : (
          <GnosiaSceneBackdrop src={GNOSIA_NIGHT_CABIN_BG_SRC} tone="night" />
        )}
        <main className="relative z-10 mx-auto flex min-h-[100dvh] w-full max-w-[1440px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
        <div
          className={`${boxAccent} grid items-center gap-8 p-7 sm:p-10 md:grid-cols-12 lg:gap-12 lg:p-12`}
        >
          {/* Left: Card Art (Physical) or Gnosia Role Icon (Digital) + Compact Timer Ring */}
          <div className="flex flex-col items-center gap-6 md:col-span-4">
            <div className="pixel-box pixel-box-gold relative w-full max-w-[230px] p-2 sm:max-w-[270px]">
              {playMode === 'DIGITAL' ? (
                <GnosiaRoleIcon role={activeGnosiaIcon} variant="card" showLabel lang={lang} />
              ) : (
                <RoleCardArt roleId={activeCardRole} />
              )}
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
            {isPhantomActive && playMode === 'DIGITAL' && (
              <div className="pixel-box pixel-box-blue mt-5 p-5 sm:p-6">
                <div className="flex flex-wrap items-center gap-3">
                  <Smartphone className="h-7 w-7 text-[#0284C7]" aria-hidden="true" />
                  <span className="font-display text-2xl font-bold text-[#F3EFE6] sm:text-3xl">
                    {digitalHasGuardianAngel && digitalHasAcFollower
                      ? lang === 'de'
                        ? 'Schutzengel & AC-Anhänger'
                        : 'Guardian Angel & AC Follower'
                      : digitalHasGuardianAngel
                      ? copy.guardianAngelName
                      : copy.acFollowerName}
                  </span>
                </div>
                <p className="mt-3 text-lg leading-relaxed text-[#E2DDD2] sm:text-xl">
                  {cycle === 0
                    ? lang === 'de'
                      ? 'Digitalmodus: Schutzengel und AC-Anhänger prüfen ihre Rolle und Infos geheim auf ihrem Handy.'
                      : 'Digital Mode: Guardian Angel and AC Follower privately review their roles on their phones.'
                    : lang === 'de'
                    ? 'Digitalmodus: Der Schutzengel wählt jetzt geheim auf seinem Handy, wen er diese Nacht schützt.'
                    : 'Digital Mode: The Guardian Angel now privately chooses who to protect on their phone.'}
                </p>
              </div>
            )}

            {isPhantomActive && playMode === 'PHYSICAL' && (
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
                  : isGuardDutyActive
                  ? copy.guardDutyZeroPrompt
                  : isDoctorActive
                  ? copy.doctorNightPrompt
                  : isEngineerActive
                  ? playMode === 'DIGITAL'
                    ? lang === 'de'
                      ? 'Digitalmodus: Der Ingenieur prüft jetzt geheim auf seinem Handy 1 aktiven Spieler (Mensch oder Gnosia).'
                      : 'Digital Mode: The Engineer now privately scans 1 active player on their phone (Human or Gnosia).'
                    : copy.engineerNightPrompt
                  : isGnosiaActive && cycle === 0
                  ? copy.gnosiaZeroPrompt
                  : copy.gnosiaAttackPrompt}
              </p>
            )}

            {/* GUARD DUTY NIGHT 0 LIVE CONFIRMATION BADGE (Digital Mode) */}
            {isGuardDutyActive && playMode === 'DIGITAL' && (() => {
              const guardPlayers = roomPlayers.filter((rp) => rp.cardRole === 'guard_duty');
              const confirmedCount = guardPlayers.filter(
                (rp) => rp.nightActionCycle === 0 && rp.nightTargetId > 0
              ).length;
              return (
                <div className="mt-5 border-2 border-[#38C946]/55 bg-[#DCFCE7] px-4 py-3 text-base font-bold text-[#14532D]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {lang === 'de'
                        ? 'Pflichtregel: Beide Wachdienst-Spieler müssen sich in Nacht 0 / Tag 1 melden!'
                        : 'Mandatory Rule: Both Guard Duty players must declare themselves on Night 0 / Day 1!'}
                    </span>
                    <span className="border border-[#15803D]/40 bg-white px-2.5 py-0.5 font-mono text-sm tabular-nums text-[#15803D]">
                      {lang === 'de'
                        ? `Bestätigt: ${confirmedCount}/${Math.max(2, guardPlayers.length)}`
                        : `Confirmed: ${confirmedCount}/${Math.max(2, guardPlayers.length)}`}
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* INTERACTIVE TARGET PICKER FOR PHANTOM THIEF / GUARDIAN ANGEL (NIGHT 1+) */}
            {isPhantomActive &&
              cycle >= 1 &&
              (playMode === 'DIGITAL'
                ? digitalHasGuardianAngel
                : secretPhantomRole === 'GUARDIAN_ANGEL') && (
                <div className="mt-6">
                  {roomPlayers.some(
                    (rp) =>
                      (rp.cardRole === 'phantom_thief' || rp.cardRole === 'guardian_angel') &&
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
                    {copy.guardianProtectPrompt}
                  </p>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {alivePlayers.map((p) => {
                      const selected = protectedPlayerId === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setProtectedPlayerId(p.id)}
                          className={`pixel-btn min-h-[58px] px-4 py-3 text-lg font-bold ${
                            selected ? 'pixel-btn-cyan' : 'text-[#F3EFE6]'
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
                {(() => {
                  const gnosiaTally = resolveGnosiaPhoneAttackTally(roomPlayers, cycle);
                  if (gnosiaTally.confirmedCount === 0) return null;
                  return (
                    <p className="mb-3 inline-flex items-center gap-2 border-2 border-[#C93B34]/45 bg-[#FEE2E2] px-4 py-2 text-base font-bold text-[#C93B34]">
                      <Smartphone className="h-5 w-5" aria-hidden="true" />
                      <span>
                        {gnosiaTally.aliveGnosiaCount > 1
                          ? lang === 'de'
                            ? `Bestätigte Gnosia-Stimmen: ${gnosiaTally.confirmedCount}/${gnosiaTally.aliveGnosiaCount} ✓`
                            : `Confirmed Gnosia votes: ${gnosiaTally.confirmedCount}/${gnosiaTally.aliveGnosiaCount} ✓`
                          : lang === 'de'
                          ? 'Ziel vom Handy empfangen ✓'
                          : 'Target received from phone ✓'}
                      </span>
                    </p>
                  );
                })()}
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
      </>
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
                    <span>{lang === 'de' ? 'Spielrunde abbrechen' : 'Abort Session'}</span>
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
      <>
        <GnosiaSceneBackdrop src={GNOSIA_VOTING_BG_SRC} tone="voting" />
        <main className="relative z-10 mx-auto flex min-h-[100dvh] w-full max-w-[1440px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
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
                  ? 'Bei 0 zeigen alle gleichzeitig auf die Person für den Kälteschlaf!'
                  : 'At 0 everyone points simultaneously at who enters Cold Sleep!'
                : lang === 'de'
                ? 'Diskutiert und findet die Gnosia. Niemand darf Karten oder sein Handy vorzeigen!'
                : 'Debate and uncover the Gnosia. No showing cards or phones!'}
            </p>

            {!isVoting && (() => {
              const startingGnosiaCount =
                playMode === 'DIGITAL' ? digitalDeck.gnosiaCount : activeGnosiaCount;
              return (
                <>
                  <div className="mt-4 inline-flex items-center gap-2.5 border-2 border-[#0284C7]/45 bg-[#EFF6FF]/90 px-4 py-2 text-left text-base font-bold text-[#0F2440] sm:text-lg">
                    <span className="h-6 w-6 shrink-0">
                      <GnosiaRoleIcon role="gnosia" variant="icon" />
                    </span>
                    <span className="font-display tabular-nums">
                      {lang === 'de'
                        ? `Anwesende Gnosia: ${startingGnosiaCount}`
                        : `Gnosia Aboard: ${startingGnosiaCount}`}
                    </span>
                  </div>

                  <div className="mt-3 flex items-start gap-2.5 border-2 border-[#C93B34]/35 bg-[#FEE2E2]/70 px-4 py-2.5 text-left text-sm font-semibold text-[#7F1D1D] sm:text-base">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#C93B34]" aria-hidden="true" />
                    <span>
                      {lang === 'de'
                        ? 'Diskussionsregel: Nur Gnosia & AC-Anhänger dürfen lügen (falsche Rollen oder Berichte angeben). Alle Crew-Rollen sagen die Wahrheit.'
                        : 'Discussion Rule: Only Gnosia & AC Follower can tell lies (fake role claims or reports). All Crew roles tell the truth.'}
                    </span>
                  </div>
                </>
              );
            })()}

            {!isVoting && cycle === 1 && includeGuardDutyNightStep && (
              <div className="mt-3 flex items-start gap-2.5 border-2 border-[#38C946]/55 bg-[#DCFCE7] px-4 py-2.5 text-left text-sm font-semibold text-[#14532D] sm:text-base">
                <span className="mt-0.5 h-6 w-6 shrink-0">
                  <GnosiaRoleIcon role="guard_duty" variant="icon" />
                </span>
                <span>
                  {lang === 'de'
                    ? 'Wachdienst-Pflicht (Tag 1): Beide Wachdienst-Spieler müssen jetzt melden, dass sie Wachdienst sind — sonst verliert ihr eure sichere Menschen-Bestätigung!'
                    : 'Guard Duty Rule (Day 1): Both Guard Duty players must declare Guard Duty now — otherwise you lose your guaranteed Human confirmation!'}
                </span>
              </div>
            )}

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
      </>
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
      const voterName =
        currentVoter?.name ?? `${lang === 'de' ? 'Spieler' : 'Player'} ${anonVoterIndex + 1}`;
      setAnonTally(nextTally);
      setLastVoteBreakdown((prev) => [
        ...prev,
        { voterName, targetId: anonSelectedTargetId },
      ]);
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
      <>
        <GnosiaSceneBackdrop src={GNOSIA_VOTING_BG_SRC} tone="voting" />
        <main className="relative z-10 mx-auto flex min-h-[100dvh] w-full max-w-[1200px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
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
      </>
    );
  }

  // ==================== SCREEN 5B-2: LIVE SMARTPHONE VOTING ====================
  if (screen === 'PHONE_VOTE') {
    const votedSlotIds = new Set(phoneVotes.map((v) => v.voterSlotId));

    return (
      <>
        <GnosiaSceneBackdrop src={GNOSIA_VOTING_BG_SRC} tone="voting" />
        <main className="relative z-10 mx-auto flex min-h-[100dvh] w-full max-w-[1200px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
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
      </>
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
      <>
        <GnosiaSceneBackdrop src={GNOSIA_VOTING_BG_SRC} tone="voting" />
        <main className="relative z-10 mx-auto flex min-h-[100dvh] w-full max-w-[1200px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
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

          {/* Ranked Vote Bars + Explicit Gnosia-style Who Voted for Whom Breakdown */}
          <div
            className={`mx-auto mt-8 text-left ${
              lastVoteBreakdown.length > 0
                ? 'grid max-w-5xl gap-6 lg:grid-cols-12'
                : 'max-w-2xl'
            }`}
          >
            {/* Left: Ranked Vote Tally */}
            <div className={lastVoteBreakdown.length > 0 ? 'space-y-3 lg:col-span-7' : 'space-y-3'}>
              <p className="font-display text-sm font-bold uppercase tracking-wider text-[#4C688A]">
                {lang === 'de' ? 'Stimmenverteilung' : 'Vote Tally'}
              </p>
              {rankedCandidates.map(({ player, votes }) => {
                const isTop = votes === maxVotes && maxVotes > 0;
                const pct = totalCast > 0 ? Math.round((votes / totalCast) * 100) : 0;
                const votersForThis = lastVoteBreakdown
                  .filter((b) => b.targetId === player.id)
                  .map((b) => b.voterName);
                return (
                  <div
                    key={player.id}
                    className={`border-2 p-4 ${
                      isTop
                        ? 'border-[#C93B34] bg-[#C93B34]/10'
                        : 'border-[#0284C7]/25 bg-white/75'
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
                    {votersForThis.length > 0 && (
                      <p className="mt-2 text-sm font-semibold text-[#365273]">
                        {lang === 'de' ? 'Stimmen von: ' : 'Voted by: '}
                        <span className="font-bold text-[#0F2440]">
                          {votersForThis.join(', ')}
                        </span>
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Right: Explicit Voter -> Target Overview (Gnosia style) */}
            {lastVoteBreakdown.length > 0 && (
              <div className="space-y-3 lg:col-span-5">
                <p className="font-display text-sm font-bold uppercase tracking-wider text-[#4C688A]">
                  {lang === 'de' ? 'Wer hat für wen gestimmt?' : 'Who Voted for Whom?'}
                </p>
                <div className="space-y-2">
                  {lastVoteBreakdown.map((entry, idx) => {
                    const targetPlayer = players.find((p) => p.id === entry.targetId);
                    const targetName =
                      targetPlayer?.name ??
                      `${lang === 'de' ? 'Spieler' : 'Player'} ${entry.targetId}`;
                    const targetIsTop =
                      maxVotes > 0 && (anonTally[entry.targetId] ?? 0) === maxVotes;
                    return (
                      <div
                        key={`${entry.voterName}-${entry.targetId}-${idx}`}
                        className="flex items-center justify-between gap-2 border-2 border-[#0284C7]/25 bg-white/85 px-4 py-2.5 text-base"
                      >
                        <span className="truncate font-bold text-[#0F2440]">{entry.voterName}</span>
                        <span className="shrink-0 font-bold text-[#64748B]" aria-hidden="true">
                          →
                        </span>
                        <span
                          className={`truncate font-display font-bold ${
                            targetIsTop ? 'text-[#C93B34]' : 'text-[#0284C7]'
                          }`}
                        >
                          {targetName}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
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
      </>
    );
  }

  // ==================== SCREEN 6: COLD SLEEP SELECTION ====================
  if (screen === 'COLD_SLEEP_SELECT') {
    return (
      <>
        <GnosiaSceneBackdrop src={GNOSIA_VOTING_BG_SRC} tone="voting" />
        <main className="relative z-10 mx-auto flex min-h-[100dvh] w-full max-w-[1280px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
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
      </>
    );
  }

  // ==================== SCREEN 6.5: LEVI BIOSCAN SUSPENSE SEQUENCE ====================
  if (screen === 'COLD_SLEEP_SCAN') {
    const scanSteps =
      lang === 'de'
        ? [
            {
              threshold: 0,
              label: lastColdSleepName
                ? `Kälteschlaf-Kapsel versiegelt — ${lastColdSleepName} eingefroren`
                : 'Abstimmung abgeschlossen — keine Person eingefroren',
            },
            {
              threshold: 32,
              label: 'Scanne verbleibende Besatzung auf Gnosia-Signaturen…',
            },
            {
              threshold: 68,
              label: 'Werte Kontaminationsstatus aus — Ergebnis steht unmittelbar bevor…',
            },
          ]
        : [
            {
              threshold: 0,
              label: lastColdSleepName
                ? `Cold Sleep pod sealed — ${lastColdSleepName} frozen`
                : 'Vote concluded — nobody entered Cold Sleep',
            },
            {
              threshold: 32,
              label: 'Scanning remaining crew for Gnosia signatures…',
            },
            {
              threshold: 68,
              label: 'Evaluating contamination status — result imminent…',
            },
          ];

    return (
      <>
        {lastColdSleepName ? (
          <GnosiaSceneBackdrop src={GNOSIA_COLD_SLEEP_BG_SRC} tone="night" />
        ) : (
          <GnosiaSceneBackdrop src={GNOSIA_VOTING_BG_SRC} tone="voting" />
        )}
        <main className="relative z-10 mx-auto flex min-h-[100dvh] w-full max-w-[1060px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8">
          <div className="relative overflow-hidden border-2 border-[#38BDF8] bg-[#060E1D]/92 p-7 text-[#F1F5F9] shadow-[0_16px_48px_rgba(2,12,28,0.68)] sm:p-11">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-15"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(0deg, transparent, transparent 3px, rgba(148,163,184,0.22) 3px, rgba(148,163,184,0.22) 4px)',
              }}
            />

            <div className="relative z-10">
              {/* Terminal Top Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-4">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-3 w-3 animate-pulse rounded-full bg-[#F43F5E]" />
                  <span className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#7DD3FC] sm:text-sm">
                    {lang === 'de'
                      ? 'KI-SYSTEM: LeVi // BIOSCAN-AUSWERTUNG'
                      : 'AI-SYSTEM: LeVi // BIOSCAN EVALUATION'}
                  </span>
                </div>
                <span className="border border-[#F43F5E]/60 bg-[#4C0519]/70 px-3 py-1 font-mono text-sm font-bold tabular-nums text-[#FDA4AF]">
                  {coldSleepScanSeconds > 0
                    ? `${coldSleepScanSeconds}s`
                    : lang === 'de'
                    ? 'AUSWERTUNG…'
                    : 'RESOLVING…'}
                </span>
              </div>

              {/* Center Countdown + Headline */}
              <div className="mt-8 flex flex-col items-center text-center">
                <div className="relative flex h-32 w-32 items-center justify-center sm:h-36 sm:w-36">
                  <div className="absolute inset-0 animate-ping rounded-full border-2 border-[#38BDF8]/30" />
                  <div
                    className={`flex h-28 w-28 flex-col items-center justify-center rounded-full border-2 bg-[#0B2340]/90 sm:h-32 sm:w-32 ${
                      coldSleepScanProgress >= 100
                        ? 'border-[#F43F5E] shadow-[0_0_36px_rgba(244,63,94,0.55)]'
                        : 'border-[#38BDF8] shadow-[0_0_28px_rgba(56,189,248,0.35)]'
                    }`}
                  >
                    <Snowflake
                      className={`h-6 w-6 ${
                        coldSleepScanProgress >= 100 ? 'text-[#FDA4AF]' : 'text-[#38BDF8]'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="mt-1 font-mono text-4xl font-bold tabular-nums text-white sm:text-5xl">
                      {coldSleepScanSeconds > 0 ? coldSleepScanSeconds : '…'}
                    </span>
                  </div>
                </div>

                <h1 className="mt-6 font-display text-3xl font-bold leading-tight text-white sm:text-5xl">
                  {lastColdSleepName
                    ? lang === 'de'
                      ? `${lastColdSleepName} → Kälteschlaf`
                      : `${lastColdSleepName} → Cold Sleep`
                    : lang === 'de'
                    ? 'Schiffsstatus wird geprüft…'
                    : 'Checking Ship Status…'}
                </h1>

                <p className="mt-2 font-mono text-sm uppercase tracking-[0.18em] text-[#FDA4AF] sm:text-base">
                  {coldSleepScanProgress >= 100
                    ? lang === 'de'
                      ? 'Bioscan bei 100% — Ergebnis wird übertragen…'
                      : 'Bioscan at 100% — transmitting result…'
                    : lang === 'de'
                    ? 'Prüfe, ob noch Gnosia an Bord aktiv sind…'
                    : 'Checking whether Gnosia still remain aboard…'}
                </p>
              </div>

              {/* Smooth Loading Progress Bar */}
              <div className="mt-7">
                <div className="flex items-center justify-between font-mono text-xs font-bold uppercase tracking-wider text-[#7DD3FC]">
                  <span>{lang === 'de' ? 'BIOSCAN-FORTSCHRITT' : 'BIOSCAN PROGRESS'}</span>
                  <span className="tabular-nums">{coldSleepScanProgress}%</span>
                </div>
                <div className="mt-2 h-3.5 w-full overflow-hidden border border-[#38BDF8]/50 bg-[#0B1C34]">
                  <div
                    className="h-full bg-gradient-to-r from-[#0284C7] via-[#38BDF8] to-[#F43F5E] transition-[width] duration-75 ease-linear"
                    style={{ width: `${coldSleepScanProgress}%` }}
                  />
                </div>
              </div>

              {/* Sequential Tension Status Lines */}
              <div className="mt-6 space-y-2.5 font-mono text-sm sm:text-base">
                {scanSteps.map((s, idx) => {
                  const reached = coldSleepScanProgress >= s.threshold;
                  const nextThreshold = scanSteps[idx + 1]?.threshold ?? 101;
                  const isCurrent = reached && coldSleepScanProgress < nextThreshold;
                  return (
                    <div
                      key={s.label}
                      className={`flex items-center gap-3 border px-3.5 py-2.5 transition-all duration-300 ${
                        isCurrent
                          ? 'border-[#38BDF8]/70 bg-[#0C2444]/85 text-white'
                          : reached
                          ? 'border-white/15 bg-white/5 text-[#94A3B8]'
                          : 'border-white/5 bg-transparent text-[#475569] opacity-50'
                      }`}
                    >
                      <span
                        className={`inline-flex h-2.5 w-2.5 shrink-0 rounded-full ${
                          isCurrent
                            ? 'animate-pulse bg-[#F43F5E]'
                            : reached
                            ? 'bg-[#38BDF8]'
                            : 'bg-[#334155]'
                        }`}
                      />
                      <span>{s.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </main>
      </>
    );
  }

  // ==================== SCREEN 7: POST-VOTE (NEXT NIGHT OR END GAME) ====================
  if (screen === 'POST_VOTE') {
    return (
      <>
        {lastColdSleepName ? (
          <GnosiaSceneBackdrop src={GNOSIA_COLD_SLEEP_BG_SRC} tone="night" />
        ) : (
          <GnosiaSceneBackdrop src={GNOSIA_VOTING_BG_SRC} tone="voting" />
        )}
        <main className="relative z-10 mx-auto flex min-h-[100dvh] w-full max-w-[1200px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
        <div className="pixel-box pixel-box-blue p-9 text-center sm:p-14">
          <Snowflake className="mx-auto h-14 w-14 text-[#38BDF8]" aria-hidden="true" />

          <h1 className="mt-5 font-display text-3xl leading-tight text-[#F3EFE6] sm:text-5xl">
            {lastColdSleepName
              ? lang === 'de'
                ? `${lastColdSleepName} ist im Kälteschlaf`
                : `${lastColdSleepName} entered Cold Sleep`
              : lang === 'de'
              ? 'Niemand ging in den Kälteschlaf'
              : 'Nobody entered Cold Sleep'}
          </h1>

          <p className="mx-auto mt-4 max-w-2xl text-xl text-[#B6C0D2] sm:text-2xl">
            {hasKnownQrRoles
              ? playMode === 'DIGITAL'
                ? lang === 'de'
                  ? `Noch ${alivePlayers.length} aktive Spieler — es sind noch Gnosia an Bord! Geht weiter zu Nacht ${cycle}.`
                  : `${alivePlayers.length} active players remain — Gnosia are still aboard! Proceed to Night ${cycle}.`
                : lang === 'de'
                ? `Noch ${alivePlayers.length} aktive Spieler — es sind noch Werwölfe (Gnosia) an Bord! Geht weiter zu Nacht ${cycle}.`
                : `${alivePlayers.length} active players remain — Werewolves (Gnosia) are still aboard! Proceed to Night ${cycle}.`
              : lang === 'de'
              ? `Noch ${alivePlayers.length} aktive Spieler. Geht in Nacht ${cycle} weiter — oder beendet das Spiel, falls alle Gnosia weg sind oder die Mehrheit erreicht wurde.`
              : `${alivePlayers.length} active players remain. Proceed to Night ${cycle} — or end the game if all Gnosia are frozen or they hold majority.`}
          </p>

          {lastVoteBreakdown.length > 0 && (
            <div className="mx-auto mt-7 max-w-3xl border-2 border-[#0284C7]/25 bg-white/80 p-5 text-left">
              <p className="font-display text-sm font-bold uppercase tracking-wider text-[#0284C7]">
                {lang === 'de'
                  ? 'Abstimmung — Wer hat für wen gestimmt?'
                  : 'Vote Breakdown — Who Voted for Whom?'}
              </p>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {lastVoteBreakdown.map((entry, idx) => {
                  const targetPlayer = players.find((p) => p.id === entry.targetId);
                  const targetName =
                    targetPlayer?.name ??
                    `${lang === 'de' ? 'Spieler' : 'Player'} ${entry.targetId}`;
                  const isColdSlept = Boolean(lastColdSleepName && targetName === lastColdSleepName);
                  return (
                    <div
                      key={`post-${entry.voterName}-${entry.targetId}-${idx}`}
                      className="flex items-center justify-between gap-2 border border-[#0284C7]/25 bg-white px-3 py-2 text-sm"
                    >
                      <span className="truncate font-bold text-[#0F2440]">{entry.voterName}</span>
                      <span className="shrink-0 font-bold text-[#64748B]" aria-hidden="true">
                        →
                      </span>
                      <span
                        className={`truncate font-display font-bold ${
                          isColdSlept ? 'text-[#C93B34]' : 'text-[#0284C7]'
                        }`}
                      >
                        {targetName}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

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
                  <span>{lang === 'de' ? 'Spielrunde abbrechen' : 'Abort Match'}</span>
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
      </>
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
            {playMode === 'DIGITAL'
              ? lang === 'de'
                ? 'Alle geheimen Rollen werden im nächsten Schritt aufgelöst!'
                : 'All secret roles will be revealed in the next step!'
              : lang === 'de'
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
  const revealedPlayers =
    playMode === 'DIGITAL'
      ? players
          .map((p) => {
            const remote = roomPlayers.find((rp) => rp.slotId === p.id);
            const resolvedRole =
              remote && remote.cardRole !== 'NONE'
                ? remote.cardRole
                : digitalRolesRef.current[p.id] ?? 'NONE';
            return {
              slotId: p.id,
              name: remote?.name || p.name,
              cardRole: resolvedRole,
              status: p.status,
            };
          })
          .filter((rp) => rp.cardRole !== 'NONE')
      : roomPlayers.filter((rp) => rp.cardRole !== 'NONE');

  const winReasonText =
    winReason === 'ALL_GNOSIA_FROZEN'
      ? playMode === 'DIGITAL'
        ? lang === 'de'
          ? 'Automatische Auswertung: Alle Gnosia wurden in den Kälteschlaf geschickt!'
          : 'Automatic result: All Gnosia have been put into Cold Sleep!'
        : lang === 'de'
        ? 'Automatische Auswertung: Alle Werwölfe (Gnosia) wurden in den Kälteschlaf geschickt!'
        : 'Automatic result: All Werewolves (Gnosia) have been put into Cold Sleep!'
      : winReason === 'GNOSIA_MAJORITY'
      ? playMode === 'DIGITAL'
        ? lang === 'de'
          ? 'Automatische Auswertung: Die Gnosia haben die Überzahl erreicht!'
          : 'Automatic result: The Gnosia have reached majority!'
        : lang === 'de'
        ? 'Automatische Auswertung: Die Werwölfe (Gnosia) haben die Überzahl erreicht!'
        : 'Automatic result: The Werewolves (Gnosia) have reached majority!'
      : winReason === 'ABORTED'
      ? playMode === 'DIGITAL'
        ? lang === 'de'
          ? 'Spielrunde abgebrochen — die Gnosia leben noch und gewinnen automatisch!'
          : 'Session aborted — the Gnosia are still alive and win automatically!'
        : lang === 'de'
        ? 'Spielrunde abgebrochen — die Werwölfe (Gnosia) leben noch und gewinnen automatisch!'
        : 'Session aborted — the Werewolves (Gnosia) are still alive and win automatically!'
      : null;

  const formatCardRoleLabel = (cardRole: GnosiaRoomPlayerDoc['cardRole']) => {
    if (cardRole === 'werewolf') return playMode === 'DIGITAL' ? 'Gnosia' : lang === 'de' ? 'Werwolf (Gnosia)' : 'Werewolf (Gnosia)';
    if (cardRole === 'fortune_teller')
      return playMode === 'DIGITAL'
        ? lang === 'de'
          ? 'Ingenieur'
          : 'Engineer'
        : lang === 'de'
        ? 'Ingenieur (Zauberer)'
        : 'Engineer (Sorcerer)';
    if (cardRole === 'doctor') return lang === 'de' ? 'Doktor' : 'Doctor';
    if (cardRole === 'guard_duty') return lang === 'de' ? 'Wachdienst' : 'Guard Duty';
    if (cardRole === 'guardian_angel') return copy.guardianAngelName;
    if (cardRole === 'ac_follower') return copy.acFollowerName;
    if (cardRole === 'phantom_thief') {
      return secretPhantomRole === 'GUARDIAN_ANGEL'
        ? copy.guardianAngelName
        : copy.acFollowerName;
    }
    return playMode === 'DIGITAL'
      ? lang === 'de'
        ? 'Crew'
        : 'Crew Member'
      : lang === 'de'
      ? 'Crew (Dorfbewohner)'
      : 'Crew (Villager)';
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

            {/* DRAMATIC SECRET PHANTOM THIEF REVEAL (Physical Mode only; Digital shows explicit roles below) */}
            {playMode === 'PHYSICAL' && (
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
            )}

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
                      rp.cardRole === 'ac_follower' ||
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
                        <div className="flex min-w-0 items-center gap-3">
                          {playMode === 'DIGITAL' && (
                            <div className="h-10 w-10 shrink-0">
                              <GnosiaRoleIcon
                                role={mapCardSelectionToGnosiaIcon(rp.cardRole)}
                                variant="card"
                                lang={lang}
                              />
                            </div>
                          )}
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
                        </div>
                        <span className="shrink-0 text-xs font-bold uppercase text-[#47607E]">
                          {finalStatus === 'ALIVE'
                            ? lang === 'de'
                              ? 'Aktiv'
                              : 'Active'
                            : finalStatus === 'COLD_SLEEP'
                            ? copy.coldSleepLabel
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
