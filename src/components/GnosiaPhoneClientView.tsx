import {
  Check,
  Eye,
  EyeOff,
  Loader2,
  Moon,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Skull,
  Snowflake,
  Stethoscope,
  Sun,
  Users,
  Vote,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  castSmartphoneVote,
  getOrCreateDeviceId,
  GnosiaCardSelection,
  GnosiaRoomDoc,
  GnosiaRoomPlayerDoc,
  GnosiaRoomVoteDoc,
  joinGnosiaRoom,
  submitPlayerNightTarget,
  subscribeRoom,
  subscribeRoomPlayers,
  subscribeRoomVotes,
  updatePlayerCardRole,
} from '../services/gnosiaRoomService';
import { Language, RoleId } from '../types/game';
import { GnosiaRoleIcon, mapCardSelectionToGnosiaIcon } from './GnosiaRoleIcon';
import { RoleCardArt } from './RoleCardArt';

const GNOSIA_LOGO_SRC = '/images/gnosia-logo.png?v=2';
const GNOSIA_VOTING_BG_SRC = '/assets/aistudio/grafik_60b0afad.png';
const GNOSIA_PHASE_BG_SRC = '/assets/aistudio/grafik_758696eb.png';
const GNOSIA_SPECIAL_PHASE_BG_SRC = '/assets/aistudio/grafik_5c451dae.png';
const GNOSIA_DOCTOR_PHASE_BG_SRC = '/assets/aistudio/grafik_bee87d96.png';
const GNOSIA_NIGHT_CABIN_BG_SRC = '/assets/aistudio/grafik_d782741f.png';
const GNOSIA_COLD_SLEEP_BG_SRC = '/assets/aistudio/grafik_f638d4ab.png';

interface GnosiaPhoneClientViewProps {
  roomId: string;
  lang: Language;
  onToggleLang: () => void;
}

const CARD_CHOICES: {
  roleId: RoleId;
  deTitle: string;
  enTitle: string;
  deSub: string;
  enSub: string;
}[] = [
  {
    roleId: 'werewolf',
    deTitle: 'Werwolf',
    enTitle: 'Werewolf',
    deSub: 'Gnosia',
    enSub: 'Gnosia',
  },
  {
    roleId: 'fortune_teller',
    deTitle: 'Zauberer',
    enTitle: 'Sorcerer',
    deSub: 'Ingenieur',
    enSub: 'Engineer',
  },
  {
    roleId: 'phantom_thief',
    deTitle: 'Phantomdieb',
    enTitle: 'Phantom Thief',
    deSub: 'Geheimrolle',
    enSub: 'Secret Role',
  },
  {
    roleId: 'villager',
    deTitle: 'Dorfbewohner',
    enTitle: 'Villager',
    deSub: 'Crew',
    enSub: 'Crew',
  },
];

export function GnosiaPhoneClientView({
  roomId,
  lang,
  onToggleLang,
}: GnosiaPhoneClientViewProps) {
  const [deviceId] = useState(() => getOrCreateDeviceId());
  const [room, setRoom] = useState<GnosiaRoomDoc | null>(null);
  const [roomLoaded, setRoomLoaded] = useState(false);
  const [roomPlayers, setRoomPlayers] = useState<GnosiaRoomPlayerDoc[]>([]);
  const [roomVotes, setRoomVotes] = useState<GnosiaRoomVoteDoc[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [nameInput, setNameInput] = useState('');
  const [joining, setJoining] = useState(false);
  const [savingAction, setSavingAction] = useState(false);

  // Privacy toggle so neighbors cannot peek over shoulder
  const [hideRole, setHideRole] = useState(false);
  const [selectedVoteTarget, setSelectedVoteTarget] = useState<number | null>(null);
  const [draftNightTarget, setDraftNightTarget] = useState<number | null>(null);
  const [engineerScans, setEngineerScans] = useState<
    Record<number, { targetId: number; targetName: string; isGnosia: boolean }>
  >({});
  const [doctorChecks, setDoctorChecks] = useState<
    Record<number, { targetId: number; targetName: string; isGnosia: boolean }>
  >({});

  const [playersSubRetry, setPlayersSubRetry] = useState(0);

  // Reset local unconfirmed night draft when moving to a new cycle or phase
  useEffect(() => {
    setDraftNightTarget(null);
  }, [room?.cycle, room?.phase]);

  // Subscribe to Room document
  useEffect(() => {
    setRoomLoaded(false);
    setErrorMsg(null);
    const unsubRoom = subscribeRoom(
      roomId,
      (data) => {
        setRoom(data);
        setRoomLoaded(true);
      },
      () => {
        setRoomLoaded(true);
        setErrorMsg(
          lang === 'de'
            ? 'Verbindung zum Raum fehlgeschlagen. Bitte QR-Code erneut scannen.'
            : 'Failed to connect to room. Please scan the QR code again.'
        );
      }
    );

    return () => {
      unsubRoom();
    };
  }, [roomId, lang]);

  // Subscribe to Room Players ONLY once room exists so Firestore roomExists() never rejects the listener
  const hasRoom = Boolean(room);
  useEffect(() => {
    if (!hasRoom) {
      setRoomPlayers([]);
      return;
    }
    let retryTimer: number | null = null;
    const unsubPlayers = subscribeRoomPlayers(
      roomId,
      (playersList) => {
        setRoomPlayers(playersList);
      },
      () => {
        if (playersSubRetry < 6) {
          retryTimer = window.setTimeout(() => {
            setPlayersSubRetry((prev) => prev + 1);
          }, 1200);
        }
      }
    );
    return () => {
      unsubPlayers();
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
      }
    };
  }, [roomId, hasRoom, playersSubRetry]);

  // Subscribe to active voting round AND keep votes visible during tally / post-vote reveal
  const isVoteRevealPhase =
    room?.phase === 'VOTE_TALLY' || room?.phase === 'POST_VOTE';
  const activeVoteRoundKey =
    room?.phase === 'VOTING' || isVoteRevealPhase ? room?.voteRoundKey ?? '' : '';
  useEffect(() => {
    setSelectedVoteTarget(null);
    if (!activeVoteRoundKey) {
      setRoomVotes([]);
      return;
    }
    const unsubVotes = subscribeRoomVotes(
      roomId,
      activeVoteRoundKey,
      (votes) => setRoomVotes(votes),
      () => {}
    );
    return () => unsubVotes();
  }, [roomId, activeVoteRoundKey]);

  const myPlayer = useMemo(
    () => roomPlayers.find((p) => p.deviceId === deviceId) ?? null,
    [roomPlayers, deviceId]
  );

  const alivePlayers = useMemo(
    () => roomPlayers.filter((p) => p.status === 'ALIVE'),
    [roomPlayers]
  );

  const myVoteCast = useMemo(() => {
    if (!myPlayer || !activeVoteRoundKey) return null;
    return roomVotes.find((v) => v.voterSlotId === myPlayer.slotId) ?? null;
  }, [roomVotes, myPlayer, activeVoteRoundKey]);

  // Reset engineer & doctor scan history when a new game starts (cycle 0 / lobby)
  useEffect(() => {
    if (room?.phase === 'LOBBY' || (room?.phase === 'NIGHT' && room.cycle === 0)) {
      setEngineerScans({});
      setDoctorChecks({});
    }
  }, [room?.phase, room?.cycle]);

  const handleJoinSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!room || !nameInput.trim() || joining) return;
    setJoining(true);
    setErrorMsg(null);
    try {
      await joinGnosiaRoom({
        roomId,
        playerCount: room.playerCount,
        name: nameInput.trim(),
        deviceId,
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'ROOM_FULL') {
        setErrorMsg(
          lang === 'de'
            ? 'Dieser Raum ist bereits voll.'
            : 'This room is already full.'
        );
      } else {
        setErrorMsg(
          lang === 'de'
            ? 'Beitritt fehlgeschlagen. Bitte erneut versuchen.'
            : 'Could not join room. Please try again.'
        );
      }
    } finally {
      setJoining(false);
    }
  };

  const handleSelectCard = async (roleId: GnosiaCardSelection) => {
    if (!myPlayer || savingAction) return;
    setSavingAction(true);
    try {
      await updatePlayerCardRole(roomId, myPlayer.slotId, roleId);
    } catch {
      setErrorMsg(lang === 'de' ? 'Karte konnte nicht gespeichert werden.' : 'Could not save card.');
    } finally {
      setSavingAction(false);
    }
  };

  const handleNightPick = async (targetSlotId: number) => {
    if (!myPlayer || !room || savingAction) return;
    // Skip no-op writes to protect daily Firestore write quota
    if (myPlayer.nightActionCycle === room.cycle && myPlayer.nightTargetId === targetSlotId) {
      return;
    }
    setSavingAction(true);
    setErrorMsg(null);
    try {
      await submitPlayerNightTarget(roomId, myPlayer.slotId, room.cycle, targetSlotId);
    } catch {
      setErrorMsg(lang === 'de' ? 'Auswahl konnte nicht gesendet werden.' : 'Could not send choice.');
    } finally {
      setSavingAction(false);
    }
  };

  const handleCastVote = async () => {
    if (!myPlayer || !room || selectedVoteTarget === null || savingAction) return;
    setSavingAction(true);
    setErrorMsg(null);
    try {
      await castSmartphoneVote({
        roomId,
        voteRoundKey: room.voteRoundKey,
        voterSlotId: myPlayer.slotId,
        targetSlotId: selectedVoteTarget,
        deviceId,
      });
    } catch {
      setErrorMsg(
        lang === 'de'
          ? 'Stimme konnte nicht gesendet werden.'
          : 'Could not submit vote.'
      );
    } finally {
      setSavingAction(false);
    }
  };

  // Loading / Room not found
  if (!roomLoaded) {
    return (
      <div className="theme-gnosia flex min-h-[100dvh] flex-col items-center justify-center p-6 text-center">
        <img src={GNOSIA_LOGO_SRC} alt="Gnosia" className="h-14 w-auto object-contain" />
        <Loader2 className="mt-6 h-10 w-10 animate-spin text-[#0284C7]" aria-hidden="true" />
        <p className="mt-3 text-lg font-semibold text-[#47607E]">
          {lang === 'de' ? 'Verbinde mit Gnosia-Raum…' : 'Connecting to Gnosia room…'}
        </p>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="theme-gnosia flex min-h-[100dvh] flex-col items-center justify-center p-6 text-center">
        <div className="pixel-box pixel-box-crimson max-w-md p-8">
          <img src={GNOSIA_LOGO_SRC} alt="Gnosia" className="mx-auto h-12 w-auto object-contain" />
          <h1 className="mt-5 font-display text-2xl font-bold text-[#0F2440]">
            {lang === 'de' ? 'Raum nicht gefunden' : 'Room Not Found'}
          </h1>
          <p className="mt-3 text-base text-[#47607E]">
            {errorMsg ||
              (lang === 'de'
                ? 'Bitte scanne den aktuellen QR-Code auf dem Hauptbildschirm.'
                : 'Please scan the active QR code on the host screen.')}
          </p>
        </div>
      </div>
    );
  }

  // ==================== VIEW 1: ENTER PLAYER NAME ====================
  if (!myPlayer) {
    return (
      <div className="theme-gnosia flex min-h-[100dvh] flex-col items-center justify-center p-5">
        <div className="w-full max-w-md">
          <div className="mb-4 flex items-center justify-between">
            <img src={GNOSIA_LOGO_SRC} alt="Gnosia" className="h-11 w-auto object-contain" />
            <button
              type="button"
              onClick={onToggleLang}
              className="pixel-btn px-3.5 py-2 text-sm font-bold"
            >
              {lang.toUpperCase()}
            </button>
          </div>

          {room.playMode === 'DIGITAL' && roomPlayers.length >= 12 ? (
            <div className="pixel-box pixel-box-crimson p-7 text-center">
              <h1 className="font-display text-2xl font-bold text-[#0F2440]">
                {lang === 'de' ? 'Lobby voll (12 / 12)' : 'Lobby Full (12 / 12)'}
              </h1>
              <p className="mt-2.5 text-base text-[#47607E]">
                {lang === 'de'
                  ? 'Alle 12 Plätze sind bereits belegt — die Session startet in wenigen Sekunden auf dem Hauptbildschirm.'
                  : 'All 12 seats are already taken — the session is starting in a few seconds on the main screen.'}
              </p>
            </div>
          ) : (
            <form onSubmit={handleJoinSubmit} className="pixel-box pixel-box-blue p-7">
              <h1 className="font-display text-2xl font-bold text-[#0F2440]">
                {lang === 'de' ? 'Gnosia-Runde beitreten' : 'Join Gnosia Session'}
              </h1>
              <p className="mt-2 text-base text-[#47607E]">
                {lang === 'de'
                  ? `Plätze belegt: ${roomPlayers.length} / ${room.playerCount}`
                  : `Seats taken: ${roomPlayers.length} / ${room.playerCount}`}
              </p>

              <label className="mt-5 block">
                <span className="text-sm font-bold text-[#2D4360]">
                  {lang === 'de' ? 'Dein Spielername' : 'Your Player Name'}
                </span>
                <input
                  type="text"
                  required
                  maxLength={30}
                  autoFocus
                  placeholder={lang === 'de' ? 'z. B. Alex' : 'e.g. Alex'}
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="gnosia-input-box mt-2 w-full border-2 px-4 py-3.5 text-xl font-semibold outline-none focus:border-[#0284C7]"
                />
              </label>

              {errorMsg && (
                <p className="mt-3 text-sm font-semibold text-[#C93B34]">{errorMsg}</p>
              )}

              <button
                type="submit"
                disabled={joining || !nameInput.trim()}
                className="pixel-btn pixel-btn-cyan mt-6 inline-flex min-h-[60px] w-full items-center justify-center gap-2.5 font-display text-xl font-bold"
              >
                {joining && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
                <span>{lang === 'de' ? 'Beitreten' : 'Join'}</span>
              </button>

              <p className="mt-4 flex items-start gap-2 border border-[#0284C7]/25 bg-[#E0F2FE]/60 px-3 py-2 text-xs font-semibold leading-snug text-[#1E3A5F]">
                <RefreshCw className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0284C7]" aria-hidden="true" />
                <span>
                  {lang === 'de'
                    ? 'Hinweis: Bitte lade die Website auf dem Handy kurz neu, falls sich etwas nicht sofort aktualisiert.'
                    : 'Tip: Please reload the webpage on your phone if anything does not update immediately.'}
                </span>
              </p>
            </form>
          )}
        </div>
      </div>
    );
  }

  // ==================== VIEW 2: CONNECTED PLAYER DASHBOARD ====================
  const myCard = myPlayer.cardRole;
  const isDigitalRoom = room.playMode === 'DIGITAL';
  const isGnosia = myCard === 'werewolf';
  const isEngineer = myCard === 'fortune_teller';
  const isDoctor = myCard === 'doctor';
  const isGuardDuty = myCard === 'guard_duty';
  const isPhantom = myCard === 'phantom_thief';
  const isGuardianAngel =
    myCard === 'guardian_angel' || (isPhantom && room.secretPhantomRole === 'GUARDIAN_ANGEL');
  const isAcFollower =
    myCard === 'ac_follower' || (isPhantom && room.secretPhantomRole === 'AC_FOLLOWER');
  const canTellLies = isGnosia || isAcFollower;
  const myCardArtId: RoleId =
    myCard === 'guardian_angel' || myCard === 'ac_follower'
      ? 'phantom_thief'
      : myCard === 'doctor'
      ? 'fortune_teller'
      : myCard === 'guard_duty' || myCard === 'NONE'
      ? 'villager'
      : myCard;

  const coldSleepPlayers = roomPlayers.filter((p) => p.status === 'COLD_SLEEP');
  const savedDoctorReports = Object.values(doctorChecks);
  const savedEngineerReports = Object.values(engineerScans);

  const fellowGnosia = roomPlayers.filter(
    (p) => p.cardRole === 'werewolf' && p.slotId !== myPlayer.slotId
  );
  const fellowGuardDuty = roomPlayers.filter(
    (p) => p.cardRole === 'guard_duty' && p.slotId !== myPlayer.slotId
  );

  const isAlive = myPlayer.status === 'ALIVE';
  const hasPickedNightTarget =
    myPlayer.nightActionCycle === room.cycle && myPlayer.nightTargetId > 0;
  const currentNightTargetName =
    roomPlayers.find((p) => p.slotId === myPlayer.nightTargetId)?.name ?? '';

  const myCycleScan = engineerScans[room.cycle] ?? null;

  const otherAliveVoteCandidates = alivePlayers.filter(
    (p) => room.voteCandidateIds.includes(p.slotId) && p.slotId !== myPlayer.slotId
  );
  const eligibleVoteCandidates =
    otherAliveVoteCandidates.length > 0
      ? otherAliveVoteCandidates
      : alivePlayers.filter((p) => room.voteCandidateIds.includes(p.slotId));

  const otherAlivePlayers = alivePlayers.filter((p) => p.slotId !== myPlayer.slotId);
  const selectableNightTargets =
    otherAlivePlayers.length > 0 ? otherAlivePlayers : alivePlayers;
  const nonWerewolfTargets = alivePlayers.filter((p) => p.cardRole !== 'werewolf');
  const gnosiaNightTargets =
    nonWerewolfTargets.length > 0 ? nonWerewolfTargets : alivePlayers;

  const showRoleSelection = !isDigitalRoom && (myCard === 'NONE' || room.phase === 'LOBBY');

  const isColdSleepBackdrop =
    room.phase === 'POST_VOTE' && Boolean(room.lastColdSleepName);
  const isVotingBackdrop =
    room.phase === 'DAY' ||
    room.phase === 'VOTING' ||
    room.phase === 'VOTE_TALLY' ||
    (room.phase === 'POST_VOTE' && !room.lastColdSleepName);
  const isNightZero = room.phase === 'NIGHT' && room.cycle === 0;
  const isNightZeroGnosiaBackdrop = isNightZero && room.nightStep === 'GNOSIA';
  const isGnosiaNightBackdrop =
    room.phase === 'NIGHT' && room.cycle >= 1 && room.nightStep === 'GNOSIA';
  const isSpecialNightBackdrop =
    room.phase === 'NIGHT' &&
    room.cycle >= 1 &&
    (room.nightStep === 'PHANTOM_THIEF' || room.nightStep === 'ENGINEER');
  const isDoctorNightBackdrop =
    room.phase === 'NIGHT' && room.cycle >= 1 && room.nightStep === 'DOCTOR';
  const isDefaultNightBackdrop =
    room.phase === 'NIGHT' &&
    !isNightZeroGnosiaBackdrop &&
    !isGnosiaNightBackdrop &&
    !isSpecialNightBackdrop &&
    !isDoctorNightBackdrop;

  return (
    <div className="theme-gnosia relative min-h-[100dvh] px-4 pt-5 pb-10">
      {isColdSleepBackdrop && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <img
            src={GNOSIA_COLD_SLEEP_BG_SRC}
            alt=""
            className="h-full w-full scale-[1.01] object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#040B16]/50 via-[#07162A]/30 to-[#040B16]/58" />
        </div>
      )}
      {isVotingBackdrop && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <img
            src={GNOSIA_VOTING_BG_SRC}
            alt=""
            className="h-full w-full scale-[1.01] object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#07182B]/42 via-[#0B253E]/28 to-[#061322]/52" />
        </div>
      )}
      {isNightZeroGnosiaBackdrop && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <img
            src={GNOSIA_NIGHT_CABIN_BG_SRC}
            alt=""
            className="h-full w-full scale-[1.01] object-cover object-center invert"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#1A0410]/48 via-[#120414]/28 to-[#1A0410]/55" />
        </div>
      )}
      {isGnosiaNightBackdrop && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <img
            src={GNOSIA_PHASE_BG_SRC}
            alt=""
            className="h-full w-full scale-[1.01] object-cover object-center invert"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#1A0410]/48 via-[#120414]/28 to-[#1A0410]/55" />
        </div>
      )}
      {isSpecialNightBackdrop && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <img
            src={GNOSIA_SPECIAL_PHASE_BG_SRC}
            alt=""
            className="h-full w-full scale-[1.01] object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#040B16]/52 via-[#07162A]/32 to-[#040B16]/58" />
        </div>
      )}
      {isDoctorNightBackdrop && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <img
            src={GNOSIA_DOCTOR_PHASE_BG_SRC}
            alt=""
            className="h-full w-full scale-[1.01] object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#040B16]/50 via-[#07162A]/30 to-[#040B16]/56" />
        </div>
      )}
      {isDefaultNightBackdrop && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <img
            src={GNOSIA_NIGHT_CABIN_BG_SRC}
            alt=""
            className="h-full w-full scale-[1.01] object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#040B16]/54 via-[#07162A]/34 to-[#040B16]/60" />
        </div>
      )}
      <div className="relative z-10 mx-auto max-w-lg space-y-4">
        {/* Top Mobile Header */}
        <header className="flex items-center justify-between gap-3">
          <img src={GNOSIA_LOGO_SRC} alt="Gnosia" className="h-10 w-auto object-contain" />
          <div className="flex items-center gap-2">
            <span className="border-2 border-[#0284C7]/35 bg-white/85 px-3 py-1.5 text-sm font-bold text-[#0F2440]">
              {myPlayer.name}
            </span>
            <button
              type="button"
              onClick={() => window.location.reload()}
              title={lang === 'de' ? 'Website neu laden' : 'Reload webpage'}
              aria-label={lang === 'de' ? 'Website neu laden' : 'Reload webpage'}
              className="pixel-btn inline-flex items-center justify-center p-2"
            >
              <RefreshCw className="h-4 w-4 text-[#0284C7]" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onToggleLang}
              className="pixel-btn px-3 py-1.5 text-sm font-bold"
            >
              {lang.toUpperCase()}
            </button>
          </div>
        </header>

        {/* Reload Info Strip */}
        <div className="flex items-center justify-between gap-2.5 border border-[#0284C7]/30 bg-white/80 px-3.5 py-2 text-xs font-semibold text-[#1E3A5F]">
          <span>
            {lang === 'de'
              ? 'Hinweis: Falls sich der Status nicht aktualisiert, bitte die Website auf dem Handy neu laden.'
              : 'Tip: If the screen does not update, please reload the webpage on your phone.'}
          </span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex shrink-0 items-center gap-1 border border-[#0284C7]/45 bg-[#E0F2FE] px-2.5 py-1 text-xs font-bold text-[#0369A1]"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            <span>{lang === 'de' ? 'Neu laden' : 'Reload'}</span>
          </button>
        </div>

        {errorMsg && (
          <div className="pixel-box pixel-box-crimson p-4 text-sm font-semibold text-[#C93B34]">
            {errorMsg}
          </div>
        )}

        {/* Status Banner if player is eliminated or in Cold Sleep */}
        {!isAlive && (
          <div
            className={`pixel-box p-4 text-center ${
              myPlayer.status === 'COLD_SLEEP' ? 'pixel-box-blue' : 'pixel-box-crimson'
            }`}
          >
            <p className="font-display text-lg font-bold">
              {myPlayer.status === 'COLD_SLEEP'
                ? lang === 'de'
                  ? 'Du befindest dich im Kälteschlaf'
                  : 'You are in Cold Sleep'
                : lang === 'de'
                ? 'Du wurdest eliminiert'
                : 'You have been eliminated'}
            </p>
          </div>
        )}

        {/* DIGITAL MODE LOBBY WAITING CARD */}
        {isDigitalRoom && room.phase === 'LOBBY' && (
          <section className="pixel-box pixel-box-blue p-6 text-center">
            <Check className="mx-auto h-10 w-10 text-[#0284C7]" aria-hidden="true" />
            <h1 className="mt-3 font-display text-2xl font-bold text-[#0F2440]">
              {roomPlayers.length >= 12
                ? lang === 'de'
                  ? 'Lobby voll (12 / 12)!'
                  : 'Lobby Full (12 / 12)!'
                : lang === 'de'
                ? 'Du bist dabei!'
                : 'You Are In!'}
            </h1>
            {roomPlayers.length >= 12 && (
              <div className="mt-2 inline-block border border-[#0284C7] bg-[#E0F2FE] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#0369A1]">
                {lang === 'de'
                  ? 'Countdown läuft — Session startet gleich!'
                  : 'Countdown active — session starting soon!'}
              </div>
            )}
            <p className="mt-2 text-base text-[#47607E]">
              {lang === 'de'
                ? `Digitalmodus aktiv (${roomPlayers.length} ${
                    roomPlayers.length === 1 ? 'Spieler' : 'Spieler'
                  } beigetreten). Sobald alle bereit sind und die Runde startet, erscheint deine geheime Rolle automatisch auf deinem Handy.`
                : `Digital Mode active (${roomPlayers.length} ${
                    roomPlayers.length === 1 ? 'player' : 'players'
                  } joined). Once everyone is ready and the host starts, your secret role will be dealt automatically to your phone.`}
            </p>
          </section>
        )}

        {/* STEP A: REGISTER PHYSICAL CARD DRAWN */}
        {showRoleSelection && (
          <section className="pixel-box pixel-box-blue p-5">
            <h1 className="font-display text-xl font-bold text-[#0F2440]">
              {lang === 'de' ? 'Welche Karte hast du gezogen?' : 'Which card did you draw?'}
            </h1>
            <p className="mt-1 text-sm text-[#47607E]">
              {lang === 'de'
                ? 'Tippe geheim deine gezogene physische Karte an, damit Tag 0 & Nachtaktionen auf deinem Handy funktionieren.'
                : 'Privately tap the physical card you drew so Day 0 info & night actions work on your phone.'}
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3">
              {CARD_CHOICES.map((choice) => {
                const selected = myCard === choice.roleId;
                return (
                  <button
                    key={choice.roleId}
                    type="button"
                    disabled={savingAction}
                    onClick={() => handleSelectCard(choice.roleId)}
                    className={`pixel-btn flex flex-col items-center gap-2 p-3 text-center ${
                      selected ? 'pixel-btn-cyan' : ''
                    }`}
                  >
                    <div className="w-16 overflow-hidden border-2 border-[#0F2440]/20 bg-[#090D16]">
                      <RoleCardArt roleId={choice.roleId} showFooterBar={false} />
                    </div>
                    <div>
                      <div className="font-display text-base font-bold leading-tight">
                        {lang === 'de' ? choice.deTitle : choice.enTitle}
                      </div>
                      <div className="text-xs opacity-80">
                        {lang === 'de' ? choice.deSub : choice.enSub}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {myCard !== 'NONE' && room.phase === 'LOBBY' && (
              <p className="mt-4 flex items-center justify-center gap-2 text-center text-sm font-bold text-[#0284C7]">
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>
                  {lang === 'de'
                    ? 'Karte gespeichert — warte bis Nacht 0 gestartet wird…'
                    : 'Card saved — waiting for host to start Night 0…'}
                </span>
              </p>
            )}
          </section>
        )}

        {/* STEP B: PRIVATE DAY 0 / ROLE INFO CARD (visible once game started & card chosen) */}
        {room.phase !== 'LOBBY' && myCard !== 'NONE' && (
          <section
            className={`pixel-box p-5 ${
              isGnosia || isAcFollower ? 'pixel-box-crimson' : 'pixel-box-blue'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-sm font-bold uppercase tracking-wider text-[#0284C7]">
                {lang === 'de' ? 'Deine geheime Rolle' : 'Your Secret Role'}
              </span>
              <button
                type="button"
                onClick={() => setHideRole((prev) => !prev)}
                className="inline-flex items-center gap-1.5 border border-[#0284C7]/35 bg-white/80 px-3 py-1 text-xs font-bold text-[#0F2440]"
              >
                {hideRole ? (
                  <>
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{lang === 'de' ? 'Anzeigen' : 'Show'}</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{lang === 'de' ? 'Verbergen' : 'Hide'}</span>
                  </>
                )}
              </button>
            </div>

            {hideRole ? (
              <p className="mt-4 py-4 text-center text-base font-semibold text-[#566C87]">
                {lang === 'de'
                  ? 'Rollen-Info verborgen (tippe auf „Anzeigen“).'
                  : 'Role info hidden (tap “Show”).'}
              </p>
            ) : (
              <div className="mt-3 flex items-start gap-4">
                {isDigitalRoom ? (
                  <div className="w-20 shrink-0">
                    <GnosiaRoleIcon
                      role={mapCardSelectionToGnosiaIcon(myCard)}
                      variant="card"
                      lang={lang}
                    />
                  </div>
                ) : (
                  <div className="w-16 shrink-0 overflow-hidden border-2 border-[#0F2440]/20 bg-[#090D16]">
                    <RoleCardArt roleId={myCardArtId} showFooterBar={false} />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-2xl font-bold text-[#0F2440]">
                    {isGnosia
                      ? isDigitalRoom
                        ? 'Gnosia'
                        : lang === 'de'
                        ? 'Werwolf (Gnosia)'
                        : 'Werewolf (Gnosia)'
                      : isDoctor
                      ? lang === 'de'
                        ? 'Doktor'
                        : 'Doctor'
                      : isGuardDuty
                      ? lang === 'de'
                        ? 'Wachdienst'
                        : 'Guard Duty'
                      : isGuardianAngel
                      ? lang === 'de'
                        ? 'Schutzengel'
                        : 'Guardian Angel'
                      : isAcFollower
                      ? lang === 'de'
                        ? 'AC-Anhänger'
                        : 'AC Follower'
                      : isEngineer
                      ? isDigitalRoom
                        ? lang === 'de'
                          ? 'Ingenieur'
                          : 'Engineer'
                        : lang === 'de'
                        ? 'Ingenieur (Zauberer)'
                        : 'Engineer (Sorcerer)'
                      : isDigitalRoom
                      ? lang === 'de'
                        ? 'Crew'
                        : 'Crew Member'
                      : lang === 'de'
                      ? 'Crew (Dorfbewohner)'
                      : 'Crew (Villager)'}
                  </h2>

                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <p
                      className={`text-sm font-bold ${
                        isGnosia || isAcFollower ? 'text-[#C93B34]' : 'text-[#0284C7]'
                      }`}
                    >
                      {isGnosia || isAcFollower
                        ? lang === 'de'
                          ? 'Gnosia-Team'
                          : 'Gnosia Team'
                        : lang === 'de'
                        ? 'Crew-Team'
                        : 'Crew Team'}
                    </p>
                    <span
                      className={`border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                        canTellLies
                          ? 'border-[#C93B34] bg-[#FEE2E2] text-[#B91C1C]'
                          : 'border-[#0284C7]/45 bg-[#E0F2FE] text-[#0369A1]'
                      }`}
                    >
                      {canTellLies
                        ? lang === 'de'
                          ? 'Darf lügen'
                          : 'Can tell lies'
                        : lang === 'de'
                        ? 'Sagt die Wahrheit'
                        : 'Tells the truth'}
                    </span>
                  </div>

                  {/* Day 0 Partner Info for Werwolf / Gnosia */}
                  {isGnosia && (
                    <div className="mt-2.5 border-2 border-[#C93B34]/35 bg-[#C93B34]/8 p-2.5 text-sm font-semibold text-[#8E1E19]">
                      {fellowGnosia.length > 0 ? (
                        <>
                          {lang === 'de' ? 'Dein Gnosia-Partner: ' : 'Your Gnosia partner: '}
                          <span className="font-bold">
                            {fellowGnosia.map((p) => p.name).join(', ')}
                          </span>
                        </>
                      ) : room.gnosiaCount > 1 ? (
                        lang === 'de'
                          ? 'Warte auf Partner-Kartenauswahl…'
                          : 'Waiting for partner card selection…'
                      ) : lang === 'de' ? (
                        'Du bist der einzige Gnosia in dieser Runde.'
                      ) : (
                        'You are the sole Gnosia this round.'
                      )}
                    </div>
                  )}

                  {isGuardDuty && (
                    <div className="mt-2.5 space-y-2">
                      <div className="border-2 border-[#38C946]/55 bg-[#DCFCE7] p-2.5 text-sm font-semibold text-[#14532D]">
                        {fellowGuardDuty.length > 0 ? (
                          <>
                            {lang === 'de'
                              ? 'Dein Wachdienst-Partner: '
                              : 'Your Guard Duty partner: '}
                            <span className="font-bold">
                              {fellowGuardDuty.map((p) => p.name).join(', ')}
                            </span>
                          </>
                        ) : lang === 'de' ? (
                          'Warte auf Wachdienst-Partner…'
                        ) : (
                          'Waiting for Guard Duty partner…'
                        )}
                      </div>
                      <p className="text-sm leading-relaxed text-[#2D4360]">
                        {lang === 'de'
                          ? 'Pflicht in Nacht 0 / Tag 1: Du musst melden, dass du Wachdienst bist! Ihr bestätigt euch gegenseitig als garantierte Menschen.'
                          : 'Mandatory on Night 0 / Day 1: You must declare that you are Guard Duty! You vouch for each other as guaranteed Humans.'}
                      </p>
                    </div>
                  )}

                  {isDoctor && (
                    <p className="mt-2 text-sm leading-relaxed text-[#2D4360]">
                      {lang === 'de'
                        ? 'Du bist der Doktor! Prüfe ab Nacht 1 den Status (Mensch oder Gnosia) von Spielern, die in den Kälteschlaf geschickt wurden.'
                        : 'You are the Doctor! Starting Night 1, check the Human/Gnosia status of players put into Cold Sleep.'}
                    </p>
                  )}

                  {isGuardianAngel && (
                    <p className="mt-2 text-sm leading-relaxed text-[#2D4360]">
                      {lang === 'de'
                        ? 'Du bist heimlich der Schutzengel! Schütze ab Nacht 1 jede Nacht 1 anderen aktiven Spieler auf deinem Handy vor dem Gnosia-Angriff.'
                        : 'You are secretly the Guardian Angel! Starting Night 1, protect 1 other active player on your phone each night.'}
                    </p>
                  )}

                  {isAcFollower && (
                    <div className="mt-2.5 space-y-2">
                      <div className="border-2 border-[#C93B34]/45 bg-[#FEE2E2]/80 p-2.5 text-sm font-bold text-[#991B1B]">
                        {lang === 'de'
                          ? 'Du darfst lügen! Dein Job ist es, Verwirrung zu stiften.'
                          : 'You are allowed to lie! Your job is to sow confusion.'}
                      </div>
                      <p className="text-sm leading-relaxed text-[#2D4360]">
                        {lang === 'de'
                          ? 'Du bist heimlich der AC-Anhänger! Du bist ein Mensch (Ingenieur & Doktor sehen dich als Mensch), spielst aber für die Gnosia — behaupte z. B. falsche Rollen oder Prüfergebnisse, lenke die Crew ab und hilf den Gnosia zu gewinnen.'
                          : 'You are secretly the AC Follower! You scan as Human to Engineer & Doctor, but win with the Gnosia — fake roles or reports during debates, mislead the Crew, and help the Gnosia win.'}
                      </p>
                    </div>
                  )}

                  {isEngineer && (
                    <p className="mt-2 text-sm leading-relaxed text-[#2D4360]">
                      {lang === 'de'
                        ? 'Ab Nacht 1 darfst du jede Nacht 1 aktiven Spieler prüfen, um zu sehen, ob er Mensch oder Gnosia ist.'
                        : 'Starting Night 1, scan 1 active player each night to see whether they are Human or Gnosia.'}
                    </p>
                  )}

                  {myCard === 'villager' && (
                    <p className="mt-2 text-sm leading-relaxed text-[#2D4360]">
                      {lang === 'de'
                        ? 'Diskutiere tagsüber mit der Crew und schicke alle Gnosia per Abstimmung in den Kälteschlaf.'
                        : 'Debate with the Crew during the day and vote all Gnosia into Cold Sleep.'}
                    </p>
                  )}

                  {/* Persistent Doctor / Engineer Lab Log inside private card so they can reference results during Day */}
                  {isDoctor && savedDoctorReports.length > 0 && (
                    <div className="mt-3 border border-[#8878C3]/55 bg-[#F5F3FF] p-2.5 text-xs">
                      <p className="font-bold uppercase tracking-wide text-[#5B4B9E]">
                        {lang === 'de' ? 'Deine Doktor-Befunde (Kälteschlaf):' : 'Your Doctor Reports (Cold Sleep):'}
                      </p>
                      <div className="mt-1.5 space-y-1">
                        {savedDoctorReports.map((rep) => (
                          <div key={rep.targetId} className="flex items-center justify-between gap-2 font-bold">
                            <span className="text-[#0F2440]">{rep.targetName}</span>
                            <span className={rep.isGnosia ? 'text-[#C93B34]' : 'text-[#0284C7]'}>
                              {rep.isGnosia
                                ? 'GNOSIA'
                                : lang === 'de'
                                ? 'MENSCH'
                                : 'HUMAN'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {isEngineer && savedEngineerReports.length > 0 && (
                    <div className="mt-3 border border-[#0284C7]/40 bg-[#E0F2FE]/70 p-2.5 text-xs">
                      <p className="font-bold uppercase tracking-wide text-[#0369A1]">
                        {lang === 'de' ? 'Deine Ingenieur-Scans:' : 'Your Engineer Scans:'}
                      </p>
                      <div className="mt-1.5 space-y-1">
                        {savedEngineerReports.map((rep, i) => (
                          <div key={`${rep.targetId}-${i}`} className="flex items-center justify-between gap-2 font-bold">
                            <span className="text-[#0F2440]">{rep.targetName}</span>
                            <span className={rep.isGnosia ? 'text-[#C93B34]' : 'text-[#0284C7]'}>
                              {rep.isGnosia
                                ? 'GNOSIA'
                                : lang === 'de'
                                ? 'MENSCH'
                                : 'HUMAN'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        )}

        {/* STEP C: LIVE COLD SLEEP VOTING */}
        {room.phase === 'VOTING' && (
          <section className="pixel-box pixel-box-crimson p-5">
            <div className="flex items-center gap-2.5">
              <Vote className="h-6 w-6 text-[#C93B34]" aria-hidden="true" />
              <h2 className="font-display text-2xl font-bold text-[#0F2440]">
                {lang === 'de'
                  ? `Tag ${room.cycle} — Kälteschlaf-Abstimmung`
                  : `Day ${room.cycle} — Cold Sleep Vote`}
              </h2>
            </div>

            {!isAlive ? (
              <p className="mt-3 text-base text-[#47607E]">
                {lang === 'de'
                  ? 'Du bist ausgeschieden und nimmst nicht an der Abstimmung teil.'
                  : 'You are out of the game and do not vote.'}
              </p>
            ) : myVoteCast ? (
              <div className="mt-4 border-2 border-[#0284C7]/35 bg-[#E0F2FE] p-4 text-center">
                <Check className="mx-auto h-8 w-8 text-[#0284C7]" aria-hidden="true" />
                <p className="mt-2 font-display text-xl font-bold text-[#0F2440]">
                  {lang === 'de' ? 'Stimme geheim abgegeben!' : 'Secret vote submitted!'}
                </p>
                <p className="mt-1 text-sm font-semibold text-[#47607E]">
                  {lang === 'de'
                    ? `${roomVotes.length} von ${alivePlayers.length} Stimmen eingegangen…`
                    : `${roomVotes.length} of ${alivePlayers.length} votes received…`}
                </p>
              </div>
            ) : (
              <div className="mt-4">
                <p className="text-base text-[#2D4360]">
                  {lang === 'de'
                    ? 'Wähle geheim eine Person für den Kälteschlaf:'
                    : 'Secretly pick someone for Cold Sleep:'}
                </p>

                <div className="mt-3 grid grid-cols-2 gap-3">
                  {eligibleVoteCandidates.map((cand) => {
                    const selected = selectedVoteTarget === cand.slotId;
                    return (
                      <button
                        key={cand.slotId}
                        type="button"
                        onClick={() => setSelectedVoteTarget(cand.slotId)}
                        className={`pixel-btn flex min-h-[60px] items-center justify-center gap-2 px-3 py-3 font-display text-lg font-bold ${
                          selected ? 'pixel-btn-primary' : ''
                        }`}
                      >
                        {selected && <Check className="h-5 w-5 shrink-0" aria-hidden="true" />}
                        <span className="truncate">{cand.name}</span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={selectedVoteTarget === null || savingAction}
                  onClick={handleCastVote}
                  className="pixel-btn pixel-btn-cyan mt-5 inline-flex min-h-[62px] w-full items-center justify-center gap-2.5 font-display text-xl font-bold"
                >
                  <Snowflake className="h-5 w-5" aria-hidden="true" />
                  <span>
                    {lang === 'de' ? 'Stimme geheim absenden' : 'Submit Secret Vote'}
                  </span>
                </button>
              </div>
            )}
          </section>
        )}

        {/* STEP C-2: POST-VOTING RESULT & WHO VOTED FOR WHOM (Gnosia-style reveal on phone) */}
        {isVoteRevealPhase && (() => {
          const sortedVotes = [...roomVotes].sort((a, b) => a.voterSlotId - b.voterSlotId);
          const tallyMap: Record<number, number> = {};
          sortedVotes.forEach((v) => {
            tallyMap[v.targetSlotId] = (tallyMap[v.targetSlotId] ?? 0) + 1;
          });
          const candidatePool =
            room.voteCandidateIds.length > 0
              ? roomPlayers.filter((p) => room.voteCandidateIds.includes(p.slotId))
              : alivePlayers;
          const ranked = candidatePool
            .map((p) => ({
              player: p,
              votes: tallyMap[p.slotId] ?? 0,
            }))
            .sort((a, b) => b.votes - a.votes);
          const maxVotes = ranked.length > 0 ? ranked[0].votes : 0;
          const topTied = ranked.filter((r) => r.votes === maxVotes && maxVotes > 0);
          const clearTop = topTied.length === 1 ? topTied[0].player : null;
          const totalCast = sortedVotes.length;

          return (
            <section
              className={`pixel-box p-5 ${
                room.phase === 'POST_VOTE' || clearTop ? 'pixel-box-crimson' : 'pixel-box-blue'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {room.phase === 'POST_VOTE' ? (
                  <Snowflake className="h-6 w-6 shrink-0 text-[#0284C7]" aria-hidden="true" />
                ) : (
                  <Vote className="h-6 w-6 shrink-0 text-[#C93B34]" aria-hidden="true" />
                )}
                <h2 className="font-display text-xl font-bold text-[#0F2440]">
                  {room.phase === 'POST_VOTE'
                    ? room.lastColdSleepName
                      ? lang === 'de'
                        ? `${room.lastColdSleepName} ist im Kälteschlaf`
                        : `${room.lastColdSleepName} entered Cold Sleep`
                      : lang === 'de'
                      ? 'Niemand ging in den Kälteschlaf'
                      : 'Nobody entered Cold Sleep'
                    : lang === 'de'
                    ? `Tag ${room.cycle} — Abstimmungsergebnis`
                    : `Day ${room.cycle} — Vote Result`}
                </h2>
              </div>

              {room.phase === 'VOTE_TALLY' && (
                <p className="mt-1.5 text-base font-bold text-[#C93B34]">
                  {clearTop
                    ? lang === 'de'
                      ? `${clearTop.name} hat die meisten Stimmen erhalten.`
                      : `${clearTop.name} received the most votes.`
                    : lang === 'de'
                    ? 'Gleichstand! Stichwahl oder kein Kälteschlaf.'
                    : 'Tie vote! Runoff or nobody enters Cold Sleep.'}
                </p>
              )}

              {/* Ranked Tally Bars */}
              {ranked.length > 0 && totalCast > 0 && (
                <div className="mt-4 space-y-2">
                  <p className="font-display text-xs font-bold uppercase tracking-wider text-[#4C688A]">
                    {lang === 'de' ? 'Stimmenverteilung' : 'Vote Tally'}
                  </p>
                  {ranked
                    .filter((r) => r.votes > 0 || ranked.length <= 6)
                    .map(({ player, votes }) => {
                      const isTop = votes === maxVotes && maxVotes > 0;
                      const pct = totalCast > 0 ? Math.round((votes / totalCast) * 100) : 0;
                      return (
                        <div
                          key={player.slotId}
                          className={`border-2 p-2.5 ${
                            isTop
                              ? 'border-[#C93B34] bg-[#C93B34]/10'
                              : 'border-[#0284C7]/25 bg-white/80'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-sm font-bold">
                            <span className="truncate text-[#0F2440]">{player.name}</span>
                            <span
                              className={`shrink-0 tabular-nums ${
                                isTop ? 'text-[#C93B34]' : 'text-[#0284C7]'
                              }`}
                            >
                              {votes}{' '}
                              {lang === 'de'
                                ? votes === 1
                                  ? 'Stimme'
                                  : 'Stimmen'
                                : votes === 1
                                ? 'vote'
                                : 'votes'}
                            </span>
                          </div>
                          <div className="mt-1.5 h-2 w-full overflow-hidden bg-[#0F2440]/12">
                            <div
                              className={isTop ? 'h-full bg-[#C93B34]' : 'h-full bg-[#0284C7]'}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}

              {/* Explicit Who Voted for Whom Breakdown */}
              {sortedVotes.length > 0 && (
                <div className="mt-4 space-y-2">
                  <p className="font-display text-xs font-bold uppercase tracking-wider text-[#4C688A]">
                    {lang === 'de' ? 'Wer hat für wen gestimmt?' : 'Who Voted for Whom?'}
                  </p>
                  <div className="space-y-1.5">
                    {sortedVotes.map((v) => {
                      const voter = roomPlayers.find((p) => p.slotId === v.voterSlotId);
                      const target = roomPlayers.find((p) => p.slotId === v.targetSlotId);
                      const voterName =
                        voter?.name ??
                        `${lang === 'de' ? 'Spieler' : 'Player'} ${v.voterSlotId}`;
                      const targetName =
                        target?.name ??
                        `${lang === 'de' ? 'Spieler' : 'Player'} ${v.targetSlotId}`;
                      const targetIsTop =
                        maxVotes > 0 && (tallyMap[v.targetSlotId] ?? 0) === maxVotes;
                      return (
                        <div
                          key={`${v.voteRoundKey}_${v.voterSlotId}`}
                          className="flex items-center justify-between gap-2 border border-[#0284C7]/25 bg-white/90 px-3 py-2 text-sm"
                        >
                          <span className="truncate font-bold text-[#0F2440]">{voterName}</span>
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
            </section>
          );
        })()}

        {/* STEP D-0: GUARD DUTY MANDATORY NIGHT 0 CONFIRMATION */}
        {room.phase === 'NIGHT' && room.cycle === 0 && isGuardDuty && isAlive && (
          <section className="pixel-box pixel-box-blue p-5">
            <div className="flex items-center gap-3">
              <span className="h-9 w-9 shrink-0">
                <GnosiaRoleIcon role="guard_duty" variant="icon" />
              </span>
              <h2 className="font-display text-2xl font-bold text-[#0F2440]">
                {lang === 'de' ? 'Nacht 0 — Wachdienst melden' : 'Night 0 — Declare Guard Duty'}
              </h2>
            </div>

            <p className="mt-3 text-base leading-relaxed text-[#2D4360]">
              {lang === 'de'
                ? 'Pflichtregel: Beide Wachdienst-Spieler müssen in der ersten Nacht bzw. an Tag 1 melden, dass sie Wachdienst sind — sonst gilt eure garantierte Menschen-Bestätigung nicht!'
                : 'Mandatory rule: Both Guard Duty players must declare Guard Duty on the first night / Day 1 — otherwise your guaranteed Human confirmation is forfeited!'}
            </p>

            {fellowGuardDuty.length > 0 && (
              <div className="mt-3 border-2 border-[#38C946]/55 bg-[#DCFCE7] px-3.5 py-2.5 text-sm font-bold text-[#14532D]">
                {lang === 'de' ? 'Dein Partner: ' : 'Your Partner: '}
                {fellowGuardDuty.map((p) => p.name).join(', ')}
              </div>
            )}

            {hasPickedNightTarget ? (
              <div className="mt-4 border-2 border-[#38C946] bg-[#DCFCE7] p-4 text-center">
                <Check className="mx-auto h-7 w-7 text-[#15803D]" aria-hidden="true" />
                <p className="mt-1.5 font-display text-lg font-bold text-[#14532D]">
                  {lang === 'de'
                    ? 'Wachdienst für Nacht 0 bestätigt!'
                    : 'Guard Duty confirmed for Night 0!'}
                </p>
                <p className="mt-1 text-xs font-semibold text-[#166534]">
                  {lang === 'de'
                    ? 'Denk daran, dich an Tag 1 auch laut in der Runde als Wachdienst zu melden.'
                    : 'Remember to also announce Guard Duty aloud during Day 1.'}
                </p>
              </div>
            ) : (
              <button
                type="button"
                disabled={savingAction}
                onClick={() => handleNightPick(fellowGuardDuty[0]?.slotId ?? myPlayer.slotId)}
                className="pixel-btn pixel-btn-cyan mt-4 inline-flex min-h-[60px] w-full items-center justify-center gap-2 font-display text-lg font-bold"
              >
                <Check className="h-5 w-5" aria-hidden="true" />
                <span>
                  {lang === 'de' ? 'Als Wachdienst bestätigen' : 'Confirm Guard Duty'}
                </span>
              </button>
            )}
          </section>
        )}

        {/* STEP D: LIVE NIGHT ACTIONS (NIGHT 1+) */}
        {room.phase === 'NIGHT' && room.cycle >= 1 && isAlive && (
          <section className="pixel-box pixel-box-blue p-5">
            <div className="flex items-center gap-2.5">
              <Moon className="h-6 w-6 text-[#0284C7]" aria-hidden="true" />
              <h2 className="font-display text-2xl font-bold text-[#0F2440]">
                {lang === 'de' ? `Nacht ${room.cycle} — Aktion` : `Night ${room.cycle} — Action`}
              </h2>
            </div>

            {/* Guardian Angel: Protect 1 other alive player (local draft -> 1 confirmed write) */}
            {isGuardianAngel && (() => {
              const effectiveSelection =
                draftNightTarget ?? (hasPickedNightTarget ? myPlayer.nightTargetId : null);
              const alreadyConfirmedSame =
                hasPickedNightTarget && effectiveSelection === myPlayer.nightTargetId;
              return (
                <div className="mt-3">
                  <p className="flex items-center gap-2 text-base font-semibold text-[#0284C7]">
                    <Shield className="h-5 w-5" aria-hidden="true" />
                    <span>
                      {lang === 'de'
                        ? 'Wen möchtest du heute Nacht schützen?'
                        : 'Who do you want to protect tonight?'}
                    </span>
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    {selectableNightTargets.map((p) => {
                      const selected = effectiveSelection === p.slotId;
                      return (
                        <button
                          key={p.slotId}
                          type="button"
                          disabled={savingAction}
                          onClick={() => setDraftNightTarget(p.slotId)}
                          className={`pixel-btn flex min-h-[58px] items-center justify-center gap-1.5 px-3 py-3 font-display text-lg font-bold ${
                            selected ? 'pixel-btn-cyan' : ''
                          }`}
                        >
                          {selected && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                          <span className="truncate">{p.name}</span>
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    disabled={effectiveSelection === null || alreadyConfirmedSame || savingAction}
                    onClick={() => {
                      if (effectiveSelection !== null) {
                        handleNightPick(effectiveSelection);
                      }
                    }}
                    className="pixel-btn pixel-btn-cyan mt-4 inline-flex min-h-[56px] w-full items-center justify-center gap-2 font-display text-lg font-bold"
                  >
                    <Check className="h-5 w-5" aria-hidden="true" />
                    <span>
                      {alreadyConfirmedSame
                        ? lang === 'de'
                          ? `Bestätigt: ${currentNightTargetName}`
                          : `Confirmed: ${currentNightTargetName}`
                        : hasPickedNightTarget
                        ? lang === 'de'
                          ? 'Neuen Schutz bestätigen'
                          : 'Confirm New Protection'
                        : lang === 'de'
                        ? 'Schutz bestätigen'
                        : 'Confirm Protection'}
                    </span>
                  </button>
                  {hasPickedNightTarget && (
                    <p className="mt-2.5 text-sm font-bold text-[#0284C7]">
                      {lang === 'de'
                        ? `✓ Schutz bestätigt für ${currentNightTargetName}`
                        : `✓ Protection confirmed for ${currentNightTargetName}`}
                    </p>
                  )}
                </div>
              );
            })()}

            {/* AC Follower: No night action — show role reminder only */}
            {isAcFollower && (
              <div className="mt-3 space-y-2.5">
                <div className="border-2 border-[#C93B34]/45 bg-[#FEE2E2]/80 px-3.5 py-2.5 text-sm font-bold text-[#991B1B]">
                  {lang === 'de'
                    ? 'Hinweis: Du darfst lügen — dein Job ist es, tagsüber Verwirrung zu stiften und den Gnosia zum Sieg zu verhelfen.'
                    : 'Tip: You are allowed to lie — your job is to sow confusion during the day and help the Gnosia win.'}
                </div>
                <p className="text-sm font-semibold text-[#475569]">
                  {lang === 'de'
                    ? 'Nachts hast du keine Aktion — warte einfach ruhig ab.'
                    : 'You have no night action — simply wait quietly.'}
                </p>
              </div>
            )}

            {/* Werewolf / Gnosia: Confirmed majority vote (0 extra reads, only writes on Confirm) */}
            {isGnosia && (() => {
              const aliveGnosiaPlayers = roomPlayers.filter(
                (rp) => rp.cardRole === 'werewolf' && rp.status === 'ALIVE'
              );
              const confirmedGnosiaVotes = aliveGnosiaPlayers.filter(
                (rp) => rp.nightActionCycle === room.cycle && rp.nightTargetId > 0
              );
              const voteCountByTarget: Record<number, number> = {};
              confirmedGnosiaVotes.forEach((voter) => {
                voteCountByTarget[voter.nightTargetId] =
                  (voteCountByTarget[voter.nightTargetId] ?? 0) + 1;
              });
              const maxGnosiaVotes = Math.max(0, ...Object.values(voteCountByTarget));
              const topTargetIds = Object.entries(voteCountByTarget)
                .filter(([, count]) => count === maxGnosiaVotes && maxGnosiaVotes > 0)
                .map(([id]) => Number(id));
              const isTied = topTargetIds.length > 1;
              const leadingTargetName =
                topTargetIds.length === 1
                  ? roomPlayers.find((p) => p.slotId === topTargetIds[0])?.name ?? ''
                  : '';

              const effectiveSelection =
                draftNightTarget ?? (hasPickedNightTarget ? myPlayer.nightTargetId : null);
              const alreadyConfirmedSame =
                hasPickedNightTarget && effectiveSelection === myPlayer.nightTargetId;

              return (
                <div className="mt-3">
                  <p className="flex items-center gap-2 text-base font-semibold text-[#C93B34]">
                    <Skull className="h-5 w-5" aria-hidden="true" />
                    <span>
                      {isDigitalRoom
                        ? lang === 'de'
                          ? 'Wen sollen die Gnosia heute Nacht eliminieren?'
                          : 'Who should the Gnosia eliminate tonight?'
                        : lang === 'de'
                        ? 'Wen sollen die Werwölfe heute Nacht eliminieren?'
                        : 'Who should the Werewolves eliminate tonight?'}
                    </span>
                  </p>

                  {/* Confirmed-only Gnosia team tally (shown when 2+ alive Gnosia) */}
                  {aliveGnosiaPlayers.length > 1 && (
                    <div className="mt-3 border-2 border-[#C93B34]/35 bg-[#FFF5F5] p-3 text-left">
                      <div className="flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-wide text-[#991B1B]">
                        <span>
                          {lang === 'de'
                            ? 'Bestätigte Gnosia-Stimmen'
                            : 'Confirmed Gnosia Votes'}
                        </span>
                        <span className="tabular-nums">
                          {confirmedGnosiaVotes.length} / {aliveGnosiaPlayers.length}
                        </span>
                      </div>

                      {confirmedGnosiaVotes.length === 0 ? (
                        <p className="mt-1.5 text-sm font-medium text-[#7F1D1D]/80">
                          {lang === 'de'
                            ? 'Noch keine Stimme bestätigt. Erst nach „Ziel bestätigen“ sichtbar.'
                            : 'No confirmed votes yet. Visible to partners only after confirming.'}
                        </p>
                      ) : (
                        <div className="mt-2 space-y-1">
                          {confirmedGnosiaVotes.map((voter) => {
                            const targetName =
                              roomPlayers.find((p) => p.slotId === voter.nightTargetId)?.name ??
                              `#${voter.nightTargetId}`;
                            return (
                              <div
                                key={voter.slotId}
                                className="flex items-center justify-between gap-2 text-sm font-bold text-[#7F1D1D]"
                              >
                                <span className="truncate">
                                  {voter.name}
                                  {voter.slotId === myPlayer.slotId
                                    ? lang === 'de'
                                      ? ' (Du)'
                                      : ' (You)'
                                    : ''}
                                </span>
                                <span className="shrink-0">→ {targetName}</span>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {confirmedGnosiaVotes.length > 0 && (
                        <p className="mt-2 border-t border-[#C93B34]/20 pt-2 text-xs font-bold text-[#991B1B]">
                          {isTied
                            ? lang === 'de'
                              ? 'Gleichstand — bei Zeitablauf entscheidet der Zufall unter den Spitzenzielen.'
                              : 'Tied — when time runs out, one of the tied targets is chosen at random.'
                            : lang === 'de'
                            ? `Aktuelle Mehrheit: ${leadingTargetName}`
                            : `Current majority: ${leadingTargetName}`}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="mt-3 grid grid-cols-2 gap-3">
                    {gnosiaNightTargets.map((p) => {
                      const selected = effectiveSelection === p.slotId;
                      const confirmedCount = voteCountByTarget[p.slotId] ?? 0;
                      return (
                        <button
                          key={p.slotId}
                          type="button"
                          disabled={savingAction}
                          onClick={() => setDraftNightTarget(p.slotId)}
                          className={`pixel-btn flex min-h-[58px] items-center justify-between gap-2 px-3 py-3 font-display text-lg font-bold ${
                            selected ? 'pixel-btn-primary' : ''
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-1.5">
                            {selected && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                            <span className="truncate">{p.name}</span>
                          </span>
                          {confirmedCount > 0 && (
                            <span
                              className={`shrink-0 border px-1.5 py-0.5 text-xs font-bold tabular-nums ${
                                selected
                                  ? 'border-white/60 bg-white/20 text-white'
                                  : 'border-[#C93B34]/50 bg-[#FEE2E2] text-[#991B1B]'
                              }`}
                            >
                              {confirmedCount}×
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    disabled={effectiveSelection === null || alreadyConfirmedSame || savingAction}
                    onClick={() => {
                      if (effectiveSelection !== null) {
                        handleNightPick(effectiveSelection);
                      }
                    }}
                    className="pixel-btn pixel-btn-primary mt-4 inline-flex min-h-[56px] w-full items-center justify-center gap-2 font-display text-lg font-bold"
                  >
                    <Skull className="h-5 w-5" aria-hidden="true" />
                    <span>
                      {alreadyConfirmedSame
                        ? lang === 'de'
                          ? `Bestätigt: ${currentNightTargetName}`
                          : `Confirmed: ${currentNightTargetName}`
                        : hasPickedNightTarget
                        ? lang === 'de'
                          ? 'Neues Ziel bestätigen'
                          : 'Confirm New Target'
                        : lang === 'de'
                        ? 'Ziel bestätigen'
                        : 'Confirm Target'}
                    </span>
                  </button>

                  {hasPickedNightTarget && (
                    <p className="mt-2.5 text-sm font-bold text-[#C93B34]">
                      {lang === 'de'
                        ? `✓ Dein bestätigtes Ziel: ${currentNightTargetName}`
                        : `✓ Your confirmed target: ${currentNightTargetName}`}
                    </p>
                  )}
                </div>
              );
            })()}

            {/* Engineer: 1 scan per night directly on smartphone */}
            {isEngineer && (
              <div className="mt-3">
                <p className="flex items-center gap-2 text-base font-semibold text-[#0284C7]">
                  <Search className="h-5 w-5" aria-hidden="true" />
                  <span>
                    {isDigitalRoom
                      ? lang === 'de'
                        ? 'Scanne 1 aktiven Spieler (Mensch oder Gnosia):'
                        : 'Scan 1 active player (Human or Gnosia):'
                      : lang === 'de'
                      ? 'Scanne 1 aktiven Spieler (Mensch oder Werwolf):'
                      : 'Scan 1 active player (Human or Werewolf):'}
                  </span>
                </p>

                {myCycleScan ? (
                  <div
                    className={`mt-4 border-2 p-4 text-center ${
                      myCycleScan.isGnosia
                        ? 'border-[#C93B34] bg-[#FEE2E2] text-[#8E1E19]'
                        : 'border-[#0284C7] bg-[#E0F2FE] text-[#075985]'
                    }`}
                  >
                    <p className="text-sm font-bold uppercase">
                      {lang === 'de' ? 'Scan-Ergebnis' : 'Scan Result'}
                    </p>
                    <p className="mt-1 font-display text-2xl font-bold">
                      {myCycleScan.targetName}:{' '}
                      {myCycleScan.isGnosia
                        ? isDigitalRoom
                          ? 'GNOSIA'
                          : lang === 'de'
                          ? 'WERWOLF (Gnosia)'
                          : 'WEREWOLF (Gnosia)'
                        : lang === 'de'
                        ? 'MENSCH (Crew)'
                        : 'HUMAN (Crew)'}
                    </p>
                  </div>
                ) : (
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    {selectableNightTargets.map((p) => (
                        <button
                          key={p.slotId}
                          type="button"
                          onClick={() =>
                            setEngineerScans((prev) => ({
                              ...prev,
                              [room.cycle]: {
                                targetId: p.slotId,
                                targetName: p.name,
                                isGnosia: p.cardRole === 'werewolf',
                              },
                            }))
                          }
                          className="pixel-btn min-h-[58px] px-3 py-3 font-display text-lg font-bold"
                        >
                          {p.name}
                        </button>
                      ))}
                  </div>
                )}
              </div>
            )}

            {/* Doctor (Digital Mode Only): Examine Cold Sleep patients */}
            {isDoctor && (
              <div className="mt-3">
                <p className="flex items-center gap-2 text-base font-semibold text-[#5B4B9E]">
                  <Stethoscope className="h-5 w-5" aria-hidden="true" />
                  <span>
                    {lang === 'de'
                      ? 'Kälteschlaf-Labor — Prüfe eingefrorene Personen (Mensch oder Gnosia):'
                      : 'Cold Sleep Lab — Inspect frozen players (Human or Gnosia):'}
                  </span>
                </p>

                {coldSleepPlayers.length === 0 ? (
                  <p className="mt-3 border border-[#8878C3]/35 bg-[#F5F3FF] p-3 text-sm font-semibold text-[#5B4B9E]">
                    {lang === 'de'
                      ? 'Noch befindet sich niemand im Kälteschlaf.'
                      : 'Nobody is in Cold Sleep yet.'}
                  </p>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    {coldSleepPlayers.map((patient) => {
                      const report = doctorChecks[patient.slotId];
                      if (report) {
                        return (
                          <div
                            key={patient.slotId}
                            className={`flex items-center justify-between gap-3 border-2 px-4 py-3 ${
                              report.isGnosia
                                ? 'border-[#C93B34] bg-[#FEE2E2] text-[#8E1E19]'
                                : 'border-[#8878C3] bg-[#F5F3FF] text-[#4C3D8F]'
                            }`}
                          >
                            <span className="font-display text-lg font-bold">{report.targetName}</span>
                            <span className="font-display text-lg font-bold uppercase">
                              {report.isGnosia
                                ? 'GNOSIA'
                                : lang === 'de'
                                ? 'MENSCH (Crew)'
                                : 'HUMAN (Crew)'}
                            </span>
                          </div>
                        );
                      }
                      return (
                        <button
                          key={patient.slotId}
                          type="button"
                          onClick={() =>
                            setDoctorChecks((prev) => ({
                              ...prev,
                              [patient.slotId]: {
                                targetId: patient.slotId,
                                targetName: patient.name,
                                isGnosia: patient.cardRole === 'werewolf',
                              },
                            }))
                          }
                          className="pixel-btn pixel-btn-cyan flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 font-display text-lg font-bold"
                        >
                          <span>{patient.name}</span>
                          <span className="text-sm">
                            {lang === 'de' ? 'Befund prüfen →' : 'Check Report →'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Crew & Guard Duty (Night 1+): Sleep quietly */}
            {(myCard === 'villager' || isGuardDuty) && (
              <p className="mt-3 text-base text-[#47607E]">
                {lang === 'de'
                  ? 'Du hast keine Nachtaktion — halte die Augen geschlossen, bis die Glocke läutet.'
                  : 'You have no night action — keep your eyes closed until the morning bell.'}
              </p>
            )}
          </section>
        )}

        {/* STEP E: PHASE STATUS CARD (Night 0 / Morning / Day / Outcome / Summary) */}
        {room.phase !== 'LOBBY' &&
          room.phase !== 'VOTING' &&
          !isVoteRevealPhase &&
          !(room.phase === 'NIGHT' && room.cycle >= 1 && isAlive) &&
          !(room.phase === 'NIGHT' && room.cycle === 0 && isGuardDuty && isAlive) && (
          <section className="pixel-box p-5 text-center">
            {room.phase === 'SUMMARY' || room.phase === 'OUTCOME' ? (
              <>
                <ShieldCheck className="mx-auto h-10 w-10 text-[#0284C7]" aria-hidden="true" />
                <h2 className="mt-2 font-display text-2xl font-bold text-[#0F2440]">
                  {room.winner === 'CREW'
                    ? lang === 'de'
                      ? 'Crew gewinnt!'
                      : 'Crew Wins!'
                    : room.winner === 'GNOSIA'
                    ? lang === 'de'
                      ? 'Gnosia gewinnen!'
                      : 'Gnosia Win!'
                    : lang === 'de'
                    ? 'Auflösung läuft…'
                    : 'Revealing outcome…'}
                </h2>
                {isDigitalRoom ? (
                  <div className="mt-4 flex flex-wrap justify-center gap-2 text-left">
                    {roomPlayers.map((p) => {
                      const roleLabel =
                        p.cardRole === 'werewolf'
                          ? 'Gnosia'
                          : p.cardRole === 'fortune_teller'
                          ? lang === 'de'
                            ? 'Ingenieur'
                            : 'Engineer'
                          : p.cardRole === 'doctor'
                          ? lang === 'de'
                            ? 'Doktor'
                            : 'Doctor'
                          : p.cardRole === 'guard_duty'
                          ? lang === 'de'
                            ? 'Wachdienst'
                            : 'Guard Duty'
                          : p.cardRole === 'guardian_angel'
                          ? lang === 'de'
                            ? 'Schutzengel'
                            : 'Guardian Angel'
                          : p.cardRole === 'ac_follower'
                          ? lang === 'de'
                            ? 'AC-Anhänger'
                            : 'AC Follower'
                          : 'Crew';
                      return (
                        <span
                          key={p.slotId}
                          className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs font-bold ${
                            p.cardRole === 'werewolf' || p.cardRole === 'ac_follower'
                              ? 'border-[#C93B34]/45 bg-[#FEE2E2] text-[#B91C1C]'
                              : 'border-[#0284C7]/35 bg-[#E0F2FE] text-[#0369A1]'
                          }`}
                        >
                          <span className="h-4 w-4 shrink-0">
                            <GnosiaRoleIcon
                              role={mapCardSelectionToGnosiaIcon(p.cardRole)}
                              variant="icon"
                            />
                          </span>
                          <span>
                            {p.name}: {roleLabel}
                          </span>
                        </span>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mt-2 text-base font-semibold text-[#0284C7]">
                    {lang === 'de' ? 'Geheime Phantomdieb-Rolle: ' : 'Secret Phantom Thief role: '}
                    {room.secretPhantomRole === 'GUARDIAN_ANGEL'
                      ? lang === 'de'
                        ? 'Schutzengel'
                        : 'Guardian Angel'
                      : lang === 'de'
                      ? 'AC-Anhänger'
                      : 'AC Follower'}
                  </p>
                )}
              </>
            ) : (
              <>
                {room.phase === 'NIGHT' ? (
                  <Moon className="mx-auto h-8 w-8 text-[#0284C7]" aria-hidden="true" />
                ) : (
                  <Sun className="mx-auto h-8 w-8 text-[#0284C7]" aria-hidden="true" />
                )}
                <p className="mt-2 font-display text-xl font-bold text-[#0F2440]">
                  {room.phase === 'NIGHT'
                    ? lang === 'de'
                      ? 'Nacht 0 — Prüfe deine Rolle oben'
                      : 'Night 0 — Check your role above'
                    : room.phase === 'MORNING'
                    ? room.lastMorningEliminated
                      ? lang === 'de'
                        ? `${room.lastMorningEliminated} wurde letzte Nacht eliminiert`
                        : `${room.lastMorningEliminated} was eliminated last night`
                      : lang === 'de'
                      ? `Morgen · Tag ${room.cycle}`
                      : `Morning · Day ${room.cycle}`
                    : room.phase === 'DAY'
                    ? lang === 'de'
                      ? `Tag ${room.cycle} — Diskussion läuft`
                      : `Day ${room.cycle} — Discussion in progress`
                    : lang === 'de'
                    ? 'Warte auf nächste Phase…'
                    : 'Waiting for next phase…'}
                </p>
                {room.phase === 'DAY' && (
                  <p className="mt-2.5 inline-block border-2 border-[#0284C7]/35 bg-[#EFF6FF]/90 px-3.5 py-1.5 font-display text-sm font-bold tabular-nums text-[#0F2440]">
                    {lang === 'de'
                      ? `Anwesende Gnosia: ${room.gnosiaCount}`
                      : `Gnosia Aboard: ${room.gnosiaCount}`}
                  </p>
                )}
              </>
            )}
          </section>
        )}

        {/* COMPACT LIVE CREWSTATUS ON PHONE */}
        <section className="pixel-box p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0284C7]">
            <Users className="h-4 w-4" aria-hidden="true" />
            <span>
              {lang === 'de'
                ? `Crewstatus (${alivePlayers.length}/${roomPlayers.length} aktiv)`
                : `Crew Status (${alivePlayers.length}/${roomPlayers.length} active)`}
            </span>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {roomPlayers.map((p) => (
              <span
                key={p.slotId}
                className={`border px-3 py-1 text-sm font-bold ${
                  p.status === 'ALIVE'
                    ? 'gnosia-chip-alive'
                    : p.status === 'COLD_SLEEP'
                    ? 'gnosia-chip-cold line-through'
                    : 'gnosia-chip-dead line-through'
                }`}
              >
                {p.name}
                {p.status === 'COLD_SLEEP'
                  ? ' ❄'
                  : p.status === 'ELIMINATED'
                  ? ' ☠'
                  : ''}
              </span>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
