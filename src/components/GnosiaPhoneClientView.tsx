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
import { RoleCardArt } from './RoleCardArt';

const GNOSIA_LOGO_SRC = '/images/gnosia-logo.png?v=2';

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
    deSub: 'Engineer',
    enSub: 'Engineer',
  },
  {
    roleId: 'phantom_thief',
    deTitle: 'Phantom Thief',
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
  const [engineerScans, setEngineerScans] = useState<
    Record<number, { targetId: number; targetName: string; isGnosia: boolean }>
  >({});

  const [playersSubRetry, setPlayersSubRetry] = useState(0);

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

  // Subscribe to active voting round
  const activeVoteRoundKey = room?.phase === 'VOTING' ? room.voteRoundKey : '';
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

  // Reset engineer scan history when a new game starts (cycle 0 / lobby)
  useEffect(() => {
    if (room?.phase === 'LOBBY' || (room?.phase === 'NIGHT' && room.cycle === 0)) {
      setEngineerScans({});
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
    setSavingAction(true);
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
        </div>
      </div>
    );
  }

  // ==================== VIEW 2: CONNECTED PLAYER DASHBOARD ====================
  const myCard = myPlayer.cardRole;
  const isGnosia = myCard === 'werewolf';
  const isEngineer = myCard === 'fortune_teller';
  const isPhantom = myCard === 'phantom_thief';
  const isGuardianAngel = isPhantom && room.secretPhantomRole === 'GUARDIAN_ANGEL';
  const isAcFollower = isPhantom && room.secretPhantomRole === 'AC_FOLLOWER';

  const fellowGnosia = roomPlayers.filter(
    (p) => p.cardRole === 'werewolf' && p.slotId !== myPlayer.slotId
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

  const showRoleSelection = myCard === 'NONE' || room.phase === 'LOBBY';

  return (
    <div className="theme-gnosia min-h-[100dvh] px-4 pt-5 pb-10">
      <div className="mx-auto max-w-lg space-y-4">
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
                  ? 'Du befindest dich im Cold Sleep'
                  : 'You are in Cold Sleep'
                : lang === 'de'
                ? 'Du wurdest eliminiert'
                : 'You have been eliminated'}
            </p>
          </div>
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
                    ? 'Karte gespeichert — warte bis der Host Nacht 0 startet…'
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
                <div className="w-16 shrink-0 overflow-hidden border-2 border-[#0F2440]/20 bg-[#090D16]">
                  <RoleCardArt roleId={myCard} showFooterBar={false} />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-2xl font-bold text-[#0F2440]">
                    {isGnosia
                      ? lang === 'de'
                        ? 'Werwolf (Gnosia)'
                        : 'Werewolf (Gnosia)'
                      : isGuardianAngel
                      ? 'Guardian Angel'
                      : isAcFollower
                      ? 'AC Follower'
                      : isEngineer
                      ? 'Engineer (Zauberer)'
                      : lang === 'de'
                      ? 'Crew (Dorfbewohner)'
                      : 'Crew (Villager)'}
                  </h2>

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
                        'Du bist der einzige Werwolf (Gnosia) in dieser Runde.'
                      ) : (
                        'You are the sole Werewolf (Gnosia) this round.'
                      )}
                    </div>
                  )}

                  {isGuardianAngel && (
                    <p className="mt-2 text-sm leading-relaxed text-[#2D4360]">
                      {lang === 'de'
                        ? 'Du bist heimlich der Guardian Angel! Schütze ab Nacht 1 jede Nacht 1 anderen aktiven Spieler auf deinem Handy vor dem Werwolf-Angriff.'
                        : 'You are secretly the Guardian Angel! Starting Night 1, protect 1 other active player on your phone each night.'}
                    </p>
                  )}

                  {isAcFollower && (
                    <p className="mt-2 text-sm leading-relaxed text-[#2D4360]">
                      {lang === 'de'
                        ? 'Du bist heimlich der AC Follower! Du bist ein Mensch (Engineer sieht dich als Mensch), spielst aber für die Werwölfe — stifte tagsüber Verwirrung und hilf ihnen zu gewinnen.'
                        : 'You are secretly the AC Follower! You scan as Human to the Engineer, but win with the Werewolves — sow chaos and protect them.'}
                    </p>
                  )}

                  {isEngineer && (
                    <p className="mt-2 text-sm leading-relaxed text-[#2D4360]">
                      {lang === 'de'
                        ? 'Ab Nacht 1 darfst du jede Nacht 1 aktiven Spieler scannen, um zu sehen, ob er Mensch oder Werwolf ist.'
                        : 'Starting Night 1, scan 1 active player each night to see whether they are Human or Werewolf.'}
                    </p>
                  )}

                  {myCard === 'villager' && (
                    <p className="mt-2 text-sm leading-relaxed text-[#2D4360]">
                      {lang === 'de'
                        ? 'Diskutiere tagsüber mit der Crew und schicke alle Werwölfe per Abstimmung in den Cold Sleep.'
                        : 'Debate with the Crew during the day and vote all Werewolves into Cold Sleep.'}
                    </p>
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
                  ? `Tag ${room.cycle} — Cold Sleep Abstimmung`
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
                    ? 'Wähle geheim eine Person für den Cold Sleep:'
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

        {/* STEP D: LIVE NIGHT ACTIONS (NIGHT 1+) */}
        {room.phase === 'NIGHT' && room.cycle >= 1 && isAlive && (
          <section className="pixel-box pixel-box-blue p-5">
            <div className="flex items-center gap-2.5">
              <Moon className="h-6 w-6 text-[#0284C7]" aria-hidden="true" />
              <h2 className="font-display text-2xl font-bold text-[#0F2440]">
                {lang === 'de' ? `Nacht ${room.cycle} — Aktion` : `Night ${room.cycle} — Action`}
              </h2>
            </div>

            {/* Guardian Angel: Protect 1 other alive player */}
            {isGuardianAngel && (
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
                      const picked = hasPickedNightTarget && myPlayer.nightTargetId === p.slotId;
                      return (
                        <button
                          key={p.slotId}
                          type="button"
                          disabled={savingAction}
                          onClick={() => handleNightPick(p.slotId)}
                          className={`pixel-btn min-h-[58px] px-3 py-3 font-display text-lg font-bold ${
                            picked ? 'pixel-btn-cyan' : ''
                          }`}
                        >
                          {p.name}
                        </button>
                      );
                    })}
                </div>
                {hasPickedNightTarget && (
                  <p className="mt-3 text-sm font-bold text-[#0284C7]">
                    {lang === 'de'
                      ? `✓ Schutz gesendet für ${currentNightTargetName}`
                      : `✓ Protection sent for ${currentNightTargetName}`}
                  </p>
                )}
              </div>
            )}

            {/* AC Follower: Cover tap */}
            {isAcFollower && (
              <div className="mt-3">
                <p className="text-base font-semibold text-[#C93B34]">
                  {lang === 'de'
                    ? 'Tarn-Auswahl (kein Effekt — täuscht Tippen vor):'
                    : 'Cover selection (no effect — blends in):'}
                </p>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  {selectableNightTargets.map((p) => {
                      const picked = hasPickedNightTarget && myPlayer.nightTargetId === p.slotId;
                      return (
                        <button
                          key={p.slotId}
                          type="button"
                          disabled={savingAction}
                          onClick={() => handleNightPick(p.slotId)}
                          className={`pixel-btn min-h-[58px] px-3 py-3 font-display text-lg font-bold ${
                            picked ? 'pixel-btn-primary' : ''
                          }`}
                        >
                          {p.name}
                        </button>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Werewolf / Gnosia: Choose elimination target */}
            {isGnosia && (
              <div className="mt-3">
                <p className="flex items-center gap-2 text-base font-semibold text-[#C93B34]">
                  <Skull className="h-5 w-5" aria-hidden="true" />
                  <span>
                    {lang === 'de'
                      ? 'Wen sollen die Werwölfe heute Nacht eliminieren?'
                      : 'Who should the Werewolves eliminate tonight?'}
                  </span>
                </p>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  {gnosiaNightTargets.map((p) => {
                      const picked = hasPickedNightTarget && myPlayer.nightTargetId === p.slotId;
                      return (
                        <button
                          key={p.slotId}
                          type="button"
                          disabled={savingAction}
                          onClick={() => handleNightPick(p.slotId)}
                          className={`pixel-btn min-h-[58px] px-3 py-3 font-display text-lg font-bold ${
                            picked ? 'pixel-btn-primary' : ''
                          }`}
                        >
                          {p.name}
                        </button>
                      );
                    })}
                </div>
                {hasPickedNightTarget && (
                  <p className="mt-3 text-sm font-bold text-[#C93B34]">
                    {lang === 'de'
                      ? `✓ Ziel gesendet: ${currentNightTargetName}`
                      : `✓ Target sent: ${currentNightTargetName}`}
                  </p>
                )}
              </div>
            )}

            {/* Engineer: 1 scan per night directly on smartphone */}
            {isEngineer && (
              <div className="mt-3">
                <p className="flex items-center gap-2 text-base font-semibold text-[#0284C7]">
                  <Search className="h-5 w-5" aria-hidden="true" />
                  <span>
                    {lang === 'de'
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
                        ? lang === 'de'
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

            {/* Crew: Sleep quietly */}
            {myCard === 'villager' && (
              <p className="mt-3 text-base text-[#47607E]">
                {lang === 'de'
                  ? 'Du hast keine Nachtaktion — halte die Augen geschlossen, bis die Glocke läutet.'
                  : 'You have no night action — keep your eyes closed until the morning bell.'}
              </p>
            )}
          </section>
        )}

        {/* STEP E: PHASE STATUS CARD (Night 0 / Morning / Day / Outcome / Summary) */}
        {room.phase !== 'LOBBY' && room.phase !== 'VOTING' && !(room.phase === 'NIGHT' && room.cycle >= 1 && isAlive) && (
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
                <p className="mt-2 text-base font-semibold text-[#0284C7]">
                  {lang === 'de' ? 'Geheime Phantom-Thief-Rolle: ' : 'Secret Phantom Thief role: '}
                  {room.secretPhantomRole === 'GUARDIAN_ANGEL' ? 'Guardian Angel' : 'AC Follower'}
                </p>
              </>
            ) : (
              <>
                {room.phase === 'NIGHT' ? (
                  <Moon className="mx-auto h-8 w-8 text-[#0284C7]" aria-hidden="true" />
                ) : (
                  <Sun className="mx-auto h-8 w-8 text-[#B47A18]" aria-hidden="true" />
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
