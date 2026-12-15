import {
  Check,
  Eye,
  EyeOff,
  Moon,
  RefreshCw,
  ShieldCheck,
  Skull,
  Sparkles,
  Sun,
  Users,
  Vote,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { OUTCOME_CONTENT, ROLES } from '../data/gameData';
import { getOrCreateDeviceId } from '../services/gnosiaRoomService';
import {
  castOnwVote,
  computeOnwEvaluation,
  joinOnwRoom,
  markOnwPlayerReady,
  OnwRoomDoc,
  OnwRoomPlayerDoc,
  OnwRoomVoteDoc,
  submitOnwSeerDone,
  submitOnwThiefSwap,
  subscribeOnwPlayers,
  subscribeOnwRoom,
  subscribeOnwVotes,
} from '../services/onwRoomService';
import { Language, RoleId } from '../types/game';
import { tr } from '../utils/i18n';
import { LanguageDropdown } from './LanguageDropdown';
import { OnwPixelSkyBackdrop } from './OnwPixelSkyBackdrop';
import { RoleCardArt } from './RoleCardArt';

interface OnwPhoneClientViewProps {
  roomId: string;
  lang: Language;
  onSelectLang: (lang: Language) => void;
}

type SeerInspection =
  | { kind: 'PLAYER'; slotId: number; name: string; role: RoleId }
  | { kind: 'CENTER'; roles: RoleId[] };

export function OnwPhoneClientView({
  roomId,
  lang,
  onSelectLang,
}: OnwPhoneClientViewProps) {
  const [room, setRoom] = useState<OnwRoomDoc | null>(null);
  const [roomLoading, setRoomLoading] = useState(true);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [players, setPlayers] = useState<OnwRoomPlayerDoc[]>([]);
  const [votes, setVotes] = useState<OnwRoomVoteDoc[]>([]);

  const [nameInput, setNameInput] = useState('');
  const [joining, setJoining] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [hideRole, setHideRole] = useState(false);
  const [seerInspection, setSeerInspection] = useState<SeerInspection | null>(null);
  const [thiefActedRound, setThiefActedRound] = useState<number>(0);
  const [phoneSkyResetNonce, setPhoneSkyResetNonce] = useState(0);
  const [phoneFadeMounted, setPhoneFadeMounted] = useState(false);
  const [phoneFadeVisible, setPhoneFadeVisible] = useState(false);
  const prevPhoneSkyRef = useRef(0);
  const phoneFadeTimersRef = useRef<number[]>([]);

  const deviceId = useMemo(() => getOrCreateDeviceId(), []);
  const roomExists = Boolean(room);

  // Subscribe to ONW Room document
  useEffect(() => {
    setRoomLoading(true);
    setRoomError(null);
    const unsubRoom = subscribeOnwRoom(
      roomId,
      (docData) => {
        setRoom(docData);
        setRoomLoading(false);
      },
      () => {
        setRoomError(
          tr(lang, {
            de: 'Verbindung zur Spielrunde fehlgeschlagen. Bitte Seite neu laden.',
            en: 'Failed to connect to the game room. Please reload the page.',
            fr: 'Échec de connexion à la partie. Veuillez recharger la page.',
            ja: 'ルームへの接続に失敗しました。ページを再読み込みしてください。',
            it: 'Connessione alla partita non riuscita. Ricarica la pagina.',
            es: 'Error al conectar con la partida. Recarga la página.',
          })
        );
        setRoomLoading(false);
      }
    );
    return () => unsubRoom();
  }, [roomId, lang]);

  // Gate subcollection subscriptions on roomExists with brief retry on transient permission error
  useEffect(() => {
    if (!roomExists) return;
    let active = true;
    let retryTimer: number | null = null;
    let unsubPlayers = () => {};
    let unsubVotes = () => {};

    const attach = () => {
      if (!active) return;
      unsubPlayers();
      unsubVotes();
      unsubPlayers = subscribeOnwPlayers(
        roomId,
        (list) => setPlayers(list),
        () => {
          if (active && retryTimer === null) {
            retryTimer = window.setTimeout(() => {
              retryTimer = null;
              attach();
            }, 900);
          }
        }
      );
      unsubVotes = subscribeOnwVotes(roomId, (list) => setVotes(list));
    };

    attach();
    return () => {
      active = false;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      unsubPlayers();
      unsubVotes();
    };
  }, [roomId, roomExists]);

  // Reset local per-round secret inspection state when roundNumber changes
  useEffect(() => {
    setSeerInspection(null);
    setHideRole(false);
  }, [room?.roundNumber]);

  const myPlayer = useMemo(
    () => players.find((p) => p.deviceId === deviceId) ?? null,
    [players, deviceId]
  );

  const myInitialRole: RoleId | null =
    myPlayer && myPlayer.initialRole !== 'NONE' ? myPlayer.initialRole : null;

  const myCurrentVote = useMemo(() => {
    if (!room || !myPlayer) return null;
    return (
      votes.find(
        (v) => v.roundNumber === room.roundNumber && v.voterSlotId === myPlayer.slotId
      ) ?? null
    );
  }, [votes, room, myPlayer]);

  const roundVotesCount = useMemo(() => {
    if (!room) return 0;
    return votes.filter((v) => v.roundNumber === room.roundNumber).length;
  }, [votes, room]);

  const otherPlayers = useMemo(
    () => (myPlayer ? players.filter((p) => p.slotId !== myPlayer.slotId) : []),
    [players, myPlayer]
  );

  const fellowWerewolves = useMemo(() => {
    if (!myPlayer || myInitialRole !== 'werewolf') return [];
    return players.filter(
      (p) => p.slotId !== myPlayer.slotId && p.initialRole === 'werewolf'
    );
  }, [players, myPlayer, myInitialRole]);

  const myThiefSwappedRole: RoleId | null = useMemo(() => {
    if (!room || !myPlayer || myInitialRole !== 'phantom_thief') return null;
    if (room.thiefActorSlotId !== myPlayer.slotId || room.thiefSwapSlotId === 0) return null;
    const target = players.find((p) => p.slotId === room.thiefSwapSlotId);
    return target && target.initialRole !== 'NONE' ? target.initialRole : null;
  }, [room, myPlayer, myInitialRole, players]);

  const evaluation = useMemo(() => {
    if (!room || room.phase !== 'SUMMARY') return null;
    return computeOnwEvaluation(room, players, votes, lang);
  }, [room, players, votes, lang]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) return;
    setJoining(true);
    setErrorMsg(null);
    try {
      await joinOnwRoom(roomId, nameInput);
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'ROOM_FULL') {
        setErrorMsg(
          tr(lang, {
            de: 'Diese Runde ist bereits voll.',
            en: 'This room is already full.',
            fr: 'Cette salle est déjà complète.',
            ja: 'このルームはすでに満員です。',
            it: 'Questa stanza è già piena.',
            es: 'Esta sala ya está llena.',
          })
        );
      } else if (code === 'ROOM_NOT_FOUND') {
        setErrorMsg(
          tr(lang, {
            de: 'Runde wurde nicht gefunden.',
            en: 'Room not found.',
            fr: 'Salle introuvable.',
            ja: 'ルームが見つかりませんでした。',
            it: 'Stanza non trovata.',
            es: 'Sala no encontrada.',
          })
        );
      } else {
        setErrorMsg(
          tr(lang, {
            de: 'Beitritt fehlgeschlagen. Bitte lade die Seite neu und versuche es erneut.',
            en: 'Failed to join. Please reload the page and try again.',
            fr: 'Impossible de rejoindre. Rechargez la page et réessayez.',
            ja: '参加に失敗しました。ページを再読み込みしてもう一度お試しください。',
            it: 'Accesso non riuscito. Ricarica la pagina e riprova.',
            es: 'No se pudo unir. Recarga la página e inténtalo de nuevo.',
          })
        );
      }
    } finally {
      setJoining(false);
    }
  };

  const handleReady = async () => {
    if (!myPlayer) return;
    setActionBusy(true);
    setErrorMsg(null);
    try {
      await markOnwPlayerReady(roomId, myPlayer.slotId, true);
    } catch {
      setErrorMsg(
        tr(lang, {
          de: 'Konnte Status nicht speichern.',
          en: 'Could not save ready status.',
          fr: 'Impossible d’enregistrer le statut.',
          ja: '準備ステータスを保存できませんでした。',
          it: 'Impossibile salvare lo stato.',
          es: 'No se pudo guardar el estado.',
        })
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleSeerInspectPlayer = async (target: OnwRoomPlayerDoc) => {
    if (seerInspection || target.initialRole === 'NONE') return;
    setActionBusy(true);
    setErrorMsg(null);
    setSeerInspection({
      kind: 'PLAYER',
      slotId: target.slotId,
      name: target.name,
      role: target.initialRole,
    });
    try {
      await submitOnwSeerDone(roomId);
    } catch {
      // Inspection is already shown locally; non-fatal if room flag update fails
    } finally {
      setActionBusy(false);
    }
  };

  const handleSeerInspectCenter = async () => {
    if (seerInspection || !room || room.centerRoles.length < 2) return;
    setActionBusy(true);
    setErrorMsg(null);
    setSeerInspection({
      kind: 'CENTER',
      roles: room.centerRoles,
    });
    try {
      await submitOnwSeerDone(roomId);
    } catch {
      // Non-fatal
    } finally {
      setActionBusy(false);
    }
  };

  const handleThiefSwap = async (targetSlotId: number) => {
    if (!room || !myPlayer || thiefActedRound === room.roundNumber) return;
    setActionBusy(true);
    setErrorMsg(null);
    try {
      await submitOnwThiefSwap(roomId, myPlayer.slotId, targetSlotId);
      setThiefActedRound(room.roundNumber);
    } catch {
      setErrorMsg(
        tr(lang, {
          de: 'Tausch konnte nicht gespeichert werden. Bitte erneut tippen.',
          en: 'Swap could not be saved. Please tap again.',
          fr: 'Impossible d’enregistrer l’échange. Appuyez à nouveau.',
          ja: '交換を保存できませんでした。もう一度タップしてください。',
          it: 'Impossibile salvare lo scambio. Tocca di nuovo.',
          es: 'No se pudo guardar el intercambio. Pulsa de nuevo.',
        })
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleCastVote = async (targetSlotId: number) => {
    if (!room || !myPlayer || myCurrentVote) return;
    setActionBusy(true);
    setErrorMsg(null);
    try {
      await castOnwVote(roomId, room.roundNumber, myPlayer.slotId, targetSlotId);
    } catch {
      setErrorMsg(
        tr(lang, {
          de: 'Stimme konnte nicht gesendet werden. Bitte Seite neu laden.',
          en: 'Vote could not be sent. Please reload the page.',
          fr: 'Impossible d’envoyer le vote. Veuillez recharger la page.',
          ja: '投票を送信できませんでした。ページを再読み込みしてください。',
          it: 'Impossibile inviare il voto. Ricarica la pagina.',
          es: 'No se pudo enviar el voto. Recarga la página.',
        })
      );
    } finally {
      setActionBusy(false);
    }
  };

  const headerBar = (
    <header className="mx-auto flex w-full max-w-md items-center justify-between gap-2 pb-4">
      <div className="min-w-0 drop-shadow-[0_2px_0_rgba(7,12,30,0.9)]">
        <p className="font-display text-lg font-bold text-[#FDE68A]">
          One Night Werewolf
        </p>
        <p className="truncate text-xs font-medium text-[#E2EEF9]">
          {myPlayer
            ? `${myPlayer.name} · #${myPlayer.slotId}`
            : tr(lang, {
                de: 'Digitalmodus · Handy',
                en: 'Digital Mode · Phone',
                fr: 'Mode numérique · Téléphone',
                ja: 'デジタルモード・スマホ',
                it: 'Modalità digitale · Telefono',
                es: 'Modo digital · Teléfono',
              })}
        </p>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="pixel-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#E2DDD2]"
          title={tr(lang, {
            de: 'Neu laden',
            en: 'Reload',
            fr: 'Recharger',
            ja: '再読み込み',
            it: 'Ricarica',
            es: 'Recargar',
          })}
        >
          <RefreshCw className="h-3.5 w-3.5 text-[#D6B26E]" aria-hidden="true" />
          <span>
            {tr(lang, {
              de: 'Neu laden',
              en: 'Reload',
              fr: 'Recharger',
              ja: '再読み込み',
              it: 'Ricarica',
              es: 'Recargar',
            })}
          </span>
        </button>

        <LanguageDropdown
          lang={lang}
          onSelectLang={onSelectLang}
          variant="compact"
          tone="onw"
        />
      </div>
    </header>
  );

  const reloadNotice = (
    <div className="mb-4 flex items-center justify-between gap-2 border border-[#D6B26E]/30 bg-[#121928] px-3.5 py-2 text-xs text-[#B6C0D2]">
      <span>
        {tr(lang, {
          de: 'Tipp: Falls sich die Ansicht nicht aktualisiert, lade die Seite kurz neu.',
          en: 'Tip: If the screen stops updating, tap Reload.',
          fr: 'Astuce : si l’écran ne se met plus à jour, appuyez sur Recharger.',
          ja: 'ヒント：画面が更新されない場合は「再読み込み」をタップしてください。',
          it: 'Suggerimento: se la schermata non si aggiorna, tocca Ricarica.',
          es: 'Consejo: si la pantalla deja de actualizarse, pulsa Recargar.',
        })}
      </span>
    </div>
  );

  const phoneSkyProgress = useMemo(() => {
    if (!room) return 0;
    if (room.phase === 'LOBBY' || room.phase === 'DEALT') return 0;
    if (room.phase === 'NIGHT') {
      switch (room.nightStep) {
        case 'NIGHT_FALL':
          return 0.08;
        case 'FORTUNE_TELLER':
          return 0.22;
        case 'WEREWOLF':
          return 0.36;
        case 'PHANTOM_THIEF':
          return 0.5;
        default:
          return 0.54;
      }
    }
    if (room.phase === 'DAWN') return 0.64;
    if (room.phase === 'DAY') return 0.8;
    // VOTING & SUMMARY -> first light / beginning of sunrise
    return 1.0;
  }, [room]);

  useEffect(() => {
    const prev = prevPhoneSkyRef.current;
    prevPhoneSkyRef.current = phoneSkyProgress;

    if (prev >= 0.45 && phoneSkyProgress === 0) {
      phoneFadeTimersRef.current.forEach((id) => window.clearTimeout(id));
      phoneFadeTimersRef.current = [];

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      if (prefersReducedMotion) {
        setPhoneSkyResetNonce((n) => n + 1);
        return;
      }

      setPhoneFadeMounted(true);
      const t1 = window.setTimeout(() => setPhoneFadeVisible(true), 16);
      const t2 = window.setTimeout(() => setPhoneSkyResetNonce((n) => n + 1), 280);
      const t3 = window.setTimeout(() => setPhoneFadeVisible(false), 380);
      const t4 = window.setTimeout(() => setPhoneFadeMounted(false), 720);
      phoneFadeTimersRef.current = [t1, t2, t3, t4];
    }
  }, [phoneSkyProgress]);

  useEffect(() => {
    return () => {
      phoneFadeTimersRef.current.forEach((id) => window.clearTimeout(id));
      phoneFadeTimersRef.current = [];
    };
  }, []);

  const phoneFadeOverlay = phoneFadeMounted ? (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-[100] bg-black transition-opacity duration-300 ease-in-out ${
        phoneFadeVisible ? 'opacity-100' : 'opacity-0'
      }`}
    />
  ) : null;

  if (roomLoading) {
    return (
      <div className="relative min-h-[100dvh] bg-[#070C1E] px-4 py-6 text-[#F3EFE6]">
        <OnwPixelSkyBackdrop skyProgress={0} />
        <div className="relative z-10">
          {headerBar}
          <div className="pixel-box pixel-box-gold mx-auto mt-10 max-w-md p-8 text-center">
            <Moon className="mx-auto h-10 w-10 animate-pulse text-[#D6B26E]" aria-hidden="true" />
            <p className="mt-4 font-display text-xl text-[#F3EFE6]">
              {tr(lang, {
                de: 'Verbinde mit Spielrunde…',
                en: 'Connecting to room…',
                fr: 'Connexion à la partie…',
                ja: 'ルームに接続中…',
                it: 'Connessione alla partita…',
                es: 'Conectando a la sala…',
              })}
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (roomError || !room) {
    return (
      <div className="relative min-h-[100dvh] bg-[#070C1E] px-4 py-6 text-[#F3EFE6]">
        <OnwPixelSkyBackdrop skyProgress={0} />
        <div className="relative z-10">
          {headerBar}
          <div className="pixel-box pixel-box-crimson mx-auto mt-8 max-w-md p-7 text-center">
            <Skull className="mx-auto h-10 w-10 text-[#C93B34]" aria-hidden="true" />
            <h1 className="mt-3 font-display text-2xl text-[#F3EFE6]">
              {tr(lang, {
                de: 'Runde nicht gefunden',
                en: 'Room Not Found',
                fr: 'Partie introuvable',
                ja: 'ルームが見つかりません',
                it: 'Partita non trovata',
                es: 'Sala no encontrada',
              })}
            </h1>
            <p className="mt-2 text-sm text-[#B6C0D2]">
              {roomError ??
                tr(lang, {
                  de: 'Bitte scanne den aktuellen QR-Code auf dem Hauptgerät erneut.',
                  en: 'Please scan the latest QR code on the main device.',
                  fr: 'Veuillez rescanner le QR code actuel sur l’appareil principal.',
                  ja: 'メイン端末に表示された最新のQRコードをもう一度スキャンしてください。',
                  it: 'Scansiona nuovamente il codice QR attuale sul dispositivo principale.',
                  es: 'Vuelve a escanear el código QR actual en el dispositivo principal.',
                })}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="pixel-btn pixel-btn-primary mt-5 inline-flex items-center gap-2 px-6 py-3 font-display text-base"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>
                {tr(lang, {
                  de: 'Seite neu laden',
                  en: 'Reload Page',
                  fr: 'Recharger la page',
                  ja: 'ページを再読み込み',
                  it: 'Ricarica pagina',
                  es: 'Recargar página',
                })}
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // STEP 1: JOIN ROOM WITH PLAYER NAME
  if (!myPlayer) {
    return (
      <div className="relative min-h-[100dvh] bg-[#070C1E] px-4 py-6 text-[#F3EFE6]">
        <OnwPixelSkyBackdrop skyProgress={phoneSkyProgress} />
        <div className="relative z-10">
          {headerBar}
          <main className="mx-auto max-w-md">
            {reloadNotice}
            <section className="pixel-box pixel-box-gold p-6">
              <h1 className="font-display text-2xl font-bold text-[#F3EFE6]">
                {tr(lang, {
                  de: 'Runde beitreten',
                  en: 'Join Round',
                  fr: 'Rejoindre la manche',
                  ja: 'ラウンドに参加',
                  it: 'Unisciti al round',
                  es: 'Unirse a la ronda',
                })}
              </h1>
              <p className="mt-2 text-sm text-[#B6C0D2]">
                {tr(lang, {
                  de: `Digitalmodus (${players.length} verbunden · max. ${room.playerCount}). Gib deinen Spielernamen ein — deine geheime Rolle wird automatisch zugelost, sobald alle bereit sind.`,
                  en: `Digital Mode (${players.length} joined · max ${room.playerCount}). Enter your name — your secret role will be dealt automatically once everyone is ready.`,
                  fr: `Mode numérique (${players.length} connectés · max ${room.playerCount}). Saisissez votre nom — votre rôle secret sera distribué automatiquement dès que tout le monde sera prêt.`,
                  ja: `デジタルモード（${players.length}人参加・最大${room.playerCount}人）。名前を入力すると、全員が揃い次第あなたの役職が自動で配られます。`,
                  it: `Modalità digitale (${players.length} connessi · max ${room.playerCount}). Inserisci il tuo nome — il tuo ruolo segreto verrà assegnato automaticamente appena tutti sono pronti.`,
                  es: `Modo digital (${players.length} unidos · máx. ${room.playerCount}). Introduce tu nombre — tu rol secreto se repartirá automáticamente cuando todos estén listos.`,
                })}
              </p>

              <form onSubmit={handleJoin} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="onw-player-name"
                    className="block text-sm font-bold text-[#D6B26E]"
                  >
                    {tr(lang, {
                      de: 'Dein Spielername',
                      en: 'Your Player Name',
                      fr: 'Votre nom de joueur',
                      ja: 'プレイヤー名',
                      it: 'Il tuo nome giocatore',
                      es: 'Tu nombre de jugador',
                    })}
                  </label>
                  <input
                    id="onw-player-name"
                    type="text"
                    maxLength={30}
                    required
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder={tr(lang, {
                      de: 'z. B. Lukas',
                      en: 'e.g. Alex',
                      fr: 'ex. Lucas',
                      ja: '例：ユウキ',
                      it: 'es. Marco',
                      es: 'ej. Sofía',
                    })}
                    className="mt-2 w-full border-2 border-[#D6B26E]/45 bg-[#0E1422] px-4 py-3 text-lg font-semibold text-[#F3EFE6] outline-none focus:border-[#D6B26E]"
                  />
                </div>

                {errorMsg && (
                  <p className="border border-[#C93B34] bg-[#C93B34]/15 px-3 py-2 text-sm font-semibold text-[#F2726B]">
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={joining || !nameInput.trim()}
                  className="pixel-btn pixel-btn-primary w-full py-3.5 font-display text-lg font-bold"
                >
                  {joining
                    ? tr(lang, {
                        de: 'Trete bei…',
                        en: 'Joining…',
                        fr: 'Connexion…',
                        ja: '参加中…',
                        it: 'Accesso…',
                        es: 'Uniéndose…',
                      })
                    : tr(lang, {
                        de: 'Jetzt beitreten',
                        en: 'Join Game',
                        fr: 'Rejoindre',
                        ja: '参加する',
                        it: 'Unisciti',
                        es: 'Unirse ahora',
                      })}
                </button>
              </form>
            </section>
          </main>
        </div>
      </div>
    );
  }

  // Night activity check
  const isMySeerTurn =
    room.phase === 'NIGHT' &&
    room.nightStep === 'FORTUNE_TELLER' &&
    myInitialRole === 'fortune_teller';

  const isMyWolfTurn =
    room.phase === 'NIGHT' &&
    room.nightStep === 'WEREWOLF' &&
    myInitialRole === 'werewolf';

  const isMyThiefTurn =
    room.phase === 'NIGHT' &&
    room.nightStep === 'PHANTOM_THIEF' &&
    myInitialRole === 'phantom_thief';

  const thiefAlreadyActed =
    room.thiefActorSlotId === myPlayer.slotId || thiefActedRound === room.roundNumber;

  return (
    <div className="relative min-h-[100dvh] bg-[#070C1E] px-4 py-6 text-[#F3EFE6]">
      <OnwPixelSkyBackdrop skyProgress={phoneSkyProgress} resetNonce={phoneSkyResetNonce} />
      {phoneFadeOverlay}
      <div className="relative z-10">
      {headerBar}

      <main className="mx-auto max-w-md space-y-4">
        {reloadNotice}

        {errorMsg && (
          <div className="pixel-box pixel-box-crimson p-4 text-sm font-semibold text-[#F2726B]">
            {errorMsg}
          </div>
        )}

        {/* PHASE: LOBBY (WAITING FOR AUTO-DEAL) */}
        {room.phase === 'LOBBY' && (
          <section className="pixel-box pixel-box-gold p-6 text-center">
            <Check className="mx-auto h-10 w-10 text-[#D6B26E]" aria-hidden="true" />
            <h1 className="mt-3 font-display text-2xl font-bold text-[#F3EFE6]">
              {lang === 'de' ? 'Du bist dabei!' : 'You Are In!'}
            </h1>
            <p className="mt-2 text-base text-[#B6C0D2]">
              {lang === 'de'
                ? `${players.length} von ${room.playerCount} Spielern verbunden. Warte, bis das Hauptgerät die Rollen auslost…`
                : `${players.length} of ${room.playerCount} players joined. Waiting for the main device to deal roles…`}
            </p>
          </section>
        )}

        {/* PHASE: DEALT (SECRET ROLE REVEAL + READY BUTTON) */}
        {room.phase === 'DEALT' && myInitialRole && (
          <section
            className={`pixel-box p-6 ${
              myInitialRole === 'werewolf' ? 'pixel-box-crimson' : 'pixel-box-gold'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-sm font-bold uppercase tracking-wider text-[#D6B26E]">
                {lang === 'de' ? 'Deine Startrolle' : 'Your Starting Role'}
              </span>
              <button
                type="button"
                onClick={() => setHideRole((prev) => !prev)}
                className="inline-flex items-center gap-1.5 border border-[#D6B26E]/45 bg-[#121928] px-3 py-1 text-xs font-bold text-[#F3EFE6]"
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
              <div className="my-6 py-6 text-center text-base font-semibold text-[#9AA6BC]">
                {lang === 'de'
                  ? 'Karte verdeckt — tippe auf „Anzeigen“.'
                  : 'Card hidden — tap “Show”.'}
              </div>
            ) : (
              <div className="mt-4 flex flex-col items-center text-center">
                <div className="w-40 overflow-hidden border-2 border-[#D6B26E]/55 bg-[#090D16] p-1">
                  <RoleCardArt roleId={myInitialRole} />
                </div>
                <h2 className="mt-4 font-display text-3xl font-bold text-[#F3EFE6]">
                  {ROLES[myInitialRole].name[lang]}
                </h2>
                <p className="mt-1 text-sm font-bold text-[#D6B26E]">
                  {ROLES[myInitialRole].team[lang]}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-[#E2DDD2]">
                  {ROLES[myInitialRole].summary[lang]}
                </p>
              </div>
            )}

            <div className="mt-6">
              {myPlayer.ready ? (
                <div className="flex items-center justify-center gap-2 border-2 border-emerald-400/50 bg-emerald-500/15 py-3 font-display text-base font-bold text-emerald-300">
                  <Check className="h-5 w-5" aria-hidden="true" />
                  <span>
                    {lang === 'de'
                      ? 'Bereit — warte auf Nachtphase'
                      : 'Ready — waiting for Night Phase'}
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={handleReady}
                  className="pixel-btn pixel-btn-primary w-full py-3.5 font-display text-lg font-bold"
                >
                  {lang === 'de' ? 'Rolle gemerkt — Bereit' : 'Role Memorized — Ready'}
                </button>
              )}
            </div>
          </section>
        )}

        {/* PHASE: NIGHT — SLEEP CURTAIN (WHEN NOT YOUR TURN) */}
        {room.phase === 'NIGHT' && !isMySeerTurn && !isMyWolfTurn && !isMyThiefTurn && (
          <section className="pixel-box p-8 text-center">
            <Moon className="mx-auto h-12 w-12 text-[#D6B26E]" aria-hidden="true" />
            <h1 className="mt-4 font-display text-3xl font-bold text-[#F3EFE6]">
              {lang === 'de' ? 'Augen schließen!' : 'Close Your Eyes!'}
            </h1>
            <p className="mt-3 text-base leading-relaxed text-[#B6C0D2]">
              {lang === 'de'
                ? 'Höre auf die Sprachansage vom Hauptgerät. Öffne die Augen erst, wenn deine Rolle aufgerufen wird.'
                : 'Listen to the voice prompt on the main device. Only open your eyes when your role is called.'}
            </p>
          </section>
        )}

        {/* PHASE: NIGHT — ZAUBERER / SORCERER ACTION */}
        {isMySeerTurn && (
          <section className="pixel-box pixel-box-gold p-6">
            <p className="font-display text-xs uppercase tracking-wider text-[#D6B26E]">
              {lang === 'de' ? 'Nachtaktion · Zauberer' : 'Night Action · Sorcerer'}
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-[#F3EFE6]">
              {lang === 'de' ? 'Wähle deinen Blick ins Verborgene' : 'Choose What to Inspect'}
            </h1>

            {seerInspection ? (
              <div className="mt-5 space-y-4">
                {seerInspection.kind === 'PLAYER' ? (
                  <div className="border-2 border-[#D6B26E]/55 bg-[#121928] p-4 text-center">
                    <p className="text-sm text-[#B6C0D2]">
                      {lang === 'de'
                        ? `Startkarte von ${seerInspection.name}:`
                        : `${seerInspection.name}’s starting card:`}
                    </p>
                    <div className="mx-auto mt-3 w-32 overflow-hidden border-2 border-[#D6B26E]/55 bg-[#090D16] p-1">
                      <RoleCardArt roleId={seerInspection.role} />
                    </div>
                    <p className="mt-3 font-display text-2xl font-bold text-[#F3EFE6]">
                      {ROLES[seerInspection.role].name[lang]}
                    </p>
                  </div>
                ) : (
                  <div className="border-2 border-[#D6B26E]/55 bg-[#121928] p-4 text-center">
                    <p className="text-sm text-[#B6C0D2]">
                      {lang === 'de'
                        ? 'Die 2 verdeckten Karten in der Mitte:'
                        : 'The 2 face-down cards in the center:'}
                    </p>
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      {seerInspection.roles.map((r, idx) => (
                        <div key={`${r}-${idx}`} className="flex flex-col items-center">
                          <div className="w-28 overflow-hidden border-2 border-[#D6B26E]/55 bg-[#090D16] p-1">
                            <RoleCardArt roleId={r} />
                          </div>
                          <span className="mt-2 font-display text-base font-bold text-[#F3EFE6]">
                            {ROLES[r].name[lang]}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <p className="text-center text-sm font-bold text-emerald-300">
                  {lang === 'de'
                    ? '✓ Gesehen! Schließe deine Augen, sobald die Zeit endet.'
                    : '✓ Inspected! Close your eyes when the timer ends.'}
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <p className="text-sm text-[#E2DDD2]">
                  {lang === 'de'
                    ? 'Schau dir entweder die Karte EINES Spielers ODER beide Karten in der Mitte an:'
                    : 'Inspect either ONE other player’s card OR both cards in the center:'}
                </p>

                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={handleSeerInspectCenter}
                  className="pixel-btn pixel-btn-gold w-full py-3.5 font-display text-base font-bold"
                >
                  {lang === 'de'
                    ? '2 Karten in der Mitte ansehen'
                    : 'Inspect 2 Center Cards'}
                </button>

                <div className="border-t border-[#E5D6B3]/15 pt-3">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#9AA6BC]">
                    {lang === 'de' ? 'Oder 1 Spieler ansehen:' : 'Or inspect 1 player:'}
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {otherPlayers.map((p) => (
                      <button
                        key={p.slotId}
                        type="button"
                        disabled={actionBusy}
                        onClick={() => handleSeerInspectPlayer(p)}
                        className="pixel-btn py-3 px-3 text-base font-bold text-[#F3EFE6]"
                      >
                        {p.name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* PHASE: NIGHT — WEREWOLF ACTION */}
        {isMyWolfTurn && (
          <section className="pixel-box pixel-box-crimson p-6 text-center">
            <p className="font-display text-xs uppercase tracking-wider text-[#F2726B]">
              {lang === 'de' ? 'Nachtaktion · Werwolf' : 'Night Action · Werewolf'}
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-[#F3EFE6]">
              {lang === 'de' ? 'Dein Rudel' : 'Your Pack'}
            </h1>

            {fellowWerewolves.length > 0 ? (
              <div className="mt-4 border-2 border-[#C93B34]/60 bg-[#C93B34]/15 p-4">
                <p className="text-sm text-[#E2DDD2]">
                  {lang === 'de'
                    ? 'Dein Werwolf-Partner am Tisch:'
                    : 'Your fellow Werewolf at the table:'}
                </p>
                <p className="mt-2 font-display text-3xl font-bold text-[#F3EFE6]">
                  {fellowWerewolves.map((w) => w.name).join(', ')}
                </p>
              </div>
            ) : (
              <div className="mt-4 border-2 border-[#C93B34]/60 bg-[#C93B34]/15 p-4">
                <p className="text-base font-bold text-[#F3EFE6]">
                  {lang === 'de'
                    ? 'Du bist der einzige Werwolf unter den Spielern!'
                    : 'You are the sole Werewolf among the players!'}
                </p>
                <p className="mt-2 text-sm text-[#E2DDD2]">
                  {lang === 'de'
                    ? 'Die zweite Werwolf-Karte liegt verdeckt in der Mitte.'
                    : 'The second Werewolf card is face-down in the center.'}
                </p>
              </div>
            )}

            <p className="mt-4 text-xs text-[#B6C0D2]">
              {lang === 'de'
                ? 'Ihr könnt kurz Blickkontakt halten und dann wieder die Augen schließen.'
                : 'Make quiet eye contact, then close your eyes again.'}
            </p>
          </section>
        )}

        {/* PHASE: NIGHT — PHANTOM THIEF ACTION */}
        {isMyThiefTurn && (
          <section className="pixel-box pixel-box-gold p-6">
            <p className="font-display text-xs uppercase tracking-wider text-[#D6B26E]">
              {lang === 'de' ? 'Nachtaktion · Phantomdieb' : 'Night Action · Phantom Thief'}
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-[#F3EFE6]">
              {lang === 'de' ? 'Heimlicher Kartentausch' : 'Secret Card Swap'}
            </h1>

            {thiefAlreadyActed ? (
              <div className="mt-5 space-y-4 text-center">
                {myThiefSwappedRole ? (
                  <div className="border-2 border-[#D6B26E]/60 bg-[#121928] p-4">
                    <p className="text-sm text-[#B6C0D2]">
                      {lang === 'de'
                        ? `Getauscht mit ${
                            players.find((p) => p.slotId === room.thiefSwapSlotId)?.name ?? ''
                          }! Deine NEUE Rolle:`
                        : `Swapped with ${
                            players.find((p) => p.slotId === room.thiefSwapSlotId)?.name ?? ''
                          }! Your NEW role:`}
                    </p>
                    <div className="mx-auto mt-3 w-32 overflow-hidden border-2 border-[#D6B26E]/60 bg-[#090D16] p-1">
                      <RoleCardArt roleId={myThiefSwappedRole} />
                    </div>
                    <p className="mt-3 font-display text-2xl font-bold text-[#F3EFE6]">
                      {ROLES[myThiefSwappedRole].name[lang]}
                    </p>
                    <p className="mt-1 text-sm font-bold text-[#D6B26E]">
                      {ROLES[myThiefSwappedRole].team[lang]}
                    </p>
                  </div>
                ) : (
                  <div className="border-2 border-[#D6B26E]/45 bg-[#121928] p-4">
                    <p className="text-base font-bold text-[#F3EFE6]">
                      {lang === 'de'
                        ? 'Du hast nicht getauscht — du bleibst Phantomdieb (Menschen-Team).'
                        : 'You did not swap — you remain Phantom Thief (Human Team).'}
                    </p>
                  </div>
                )}

                <p className="text-sm font-bold text-emerald-300">
                  {lang === 'de'
                    ? '✓ Zug gespeichert! Schließe deine Augen, sobald die Zeit endet.'
                    : '✓ Move saved! Close your eyes when the timer ends.'}
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <p className="text-sm text-[#E2DDD2]">
                  {lang === 'de'
                    ? 'Tippe auf einen Spieler, um deine Karte heimlich mit seiner zu tauschen — der andere Spieler erfährt davon nichts!'
                    : 'Tap a player to secretly swap cards with them — they will not know!'}
                </p>

                <div className="grid grid-cols-2 gap-2.5">
                  {otherPlayers.map((p) => (
                    <button
                      key={p.slotId}
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleThiefSwap(p.slotId)}
                      className="pixel-btn pixel-btn-outline-gold py-3 px-3 text-base font-bold text-[#F3EFE6]"
                    >
                      {p.name}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => handleThiefSwap(0)}
                  className="pixel-btn w-full py-2.5 text-sm font-semibold text-[#B6C0D2]"
                >
                  {lang === 'de' ? 'Nicht tauschen (überspringen)' : 'Do not swap (skip)'}
                </button>
              </div>
            )}
          </section>
        )}

        {/* PHASE: DAWN / DAY DISCUSSION */}
        {(room.phase === 'DAWN' || room.phase === 'DAY') && (
          <section className="pixel-box pixel-box-gold p-6 text-center">
            <Sun className="mx-auto h-10 w-10 text-[#D6B26E]" aria-hidden="true" />
            <h1 className="mt-3 font-display text-2xl font-bold text-[#F3EFE6]">
              {room.phase === 'DAWN'
                ? lang === 'de'
                  ? 'Der Morgen graut!'
                  : 'Dawn Breaks!'
                : lang === 'de'
                ? 'Tagphase — Diskussion'
                : 'Day Phase — Discussion'}
            </h1>
            <p className="mt-2 text-base text-[#E2DDD2]">
              {lang === 'de'
                ? 'Alle öffnen die Augen! Diskutiert, wer der Werwolf ist. Karten bleiben bis nach der Abstimmung verdeckt.'
                : 'Everyone open your eyes! Discuss who the Werewolf is. Cards stay hidden until after voting.'}
            </p>
            <p className="mt-4 text-xs text-[#9AA6BC]">
              {lang === 'de'
                ? 'Sobald auf dem Hauptgerät abgestimmt wird, erscheint hier automatisch dein Wahlzettel.'
                : 'As soon as voting starts on the main device, your ballot will appear here automatically.'}
            </p>
          </section>
        )}

        {/* PHASE: VOTING ON MOBILE DEVICE */}
        {room.phase === 'VOTING' && (
          <section className="pixel-box pixel-box-crimson p-6">
            <div className="flex items-center gap-2 text-[#D6B26E]">
              <Vote className="h-5 w-5" aria-hidden="true" />
              <span className="font-display text-sm font-bold uppercase tracking-wider">
                {lang === 'de' ? 'Geheime Abstimmung' : 'Secret Vote'}
              </span>
            </div>

            {myCurrentVote ? (
              <div className="mt-4 py-4 text-center">
                <Check className="mx-auto h-10 w-10 text-emerald-400" aria-hidden="true" />
                <h1 className="mt-3 font-display text-2xl font-bold text-[#F3EFE6]">
                  {lang === 'de' ? 'Stimme abgegeben!' : 'Vote Submitted!'}
                </h1>
                <p className="mt-2 text-base text-[#E2DDD2]">
                  {lang === 'de' ? 'Deine Wahl: ' : 'Your vote: '}
                  <strong className="text-[#D6B26E]">
                    {myCurrentVote.targetSlotId === 0
                      ? lang === 'de'
                        ? 'Friedliches Dorf (Niemand)'
                        : 'Peaceful Village (No One)'
                      : players.find((p) => p.slotId === myCurrentVote.targetSlotId)?.name ??
                        `#${myCurrentVote.targetSlotId}`}
                  </strong>
                </p>
                <p className="mt-3 font-mono text-sm text-[#9AA6BC]">
                  {roundVotesCount} / {players.length}{' '}
                  {lang === 'de' ? 'Stimmen eingegangen…' : 'votes received…'}
                </p>
              </div>
            ) : (
              <div className="mt-3 space-y-4">
                <h1 className="font-display text-2xl font-bold text-[#F3EFE6]">
                  {lang === 'de'
                    ? 'Wen willst du verbannen?'
                    : 'Who do you vote to eliminate?'}
                </h1>
                <p className="text-sm text-[#B6C0D2]">
                  {lang === 'de'
                    ? 'Wähle einen Verdächtigen — oder „Friedliches Dorf“, wenn ihr glaubt, dass beide Werwölfe in der Mitte liegen.'
                    : 'Pick a suspect — or “Peaceful Village” if you believe both Werewolves are in the center.'}
                </p>

                <div className="grid grid-cols-1 gap-2.5">
                  {otherPlayers.map((p) => (
                    <button
                      key={p.slotId}
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleCastVote(p.slotId)}
                      className="pixel-btn pixel-btn-primary py-3.5 px-4 font-display text-lg font-bold"
                    >
                      {p.name}
                    </button>
                  ))}

                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handleCastVote(0)}
                    className="pixel-btn pixel-btn-outline-gold mt-1 py-3.5 px-4 font-display text-base font-bold text-emerald-300"
                  >
                    {lang === 'de'
                      ? 'Friedliches Dorf (Niemand verbannen)'
                      : 'Peaceful Village (Eliminate No One)'}
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* PHASE: SUMMARY — FULL VOTE BREAKDOWN & REVEALED FINAL ROLES */}
        {room.phase === 'SUMMARY' && evaluation && (
          <div className="space-y-4">
            <section
              className={`pixel-box p-6 text-center ${
                evaluation.outcome === 'WEREWOLVES_WIN'
                  ? 'pixel-box-crimson'
                  : evaluation.outcome === 'PEACEFUL_VILLAGE'
                  ? 'pixel-box-emerald'
                  : 'pixel-box-gold'
              }`}
            >
              {evaluation.outcome === 'WEREWOLVES_DEFEATED' ? (
                <ShieldCheck className="mx-auto h-10 w-10 text-[#D6B26E]" aria-hidden="true" />
              ) : evaluation.outcome === 'WEREWOLVES_WIN' ? (
                <Skull className="mx-auto h-10 w-10 text-[#C93B34]" aria-hidden="true" />
              ) : (
                <Sparkles className="mx-auto h-10 w-10 text-emerald-400" aria-hidden="true" />
              )}

              <h1 className="mt-3 font-display text-2xl font-bold text-[#F3EFE6]">
                {OUTCOME_CONTENT[evaluation.outcome].summaryHeadline[lang]}
              </h1>
              <p className="mt-2 text-sm font-bold text-[#D6B26E]">
                {evaluation.outcome === 'WEREWOLVES_DEFEATED'
                  ? lang === 'de'
                    ? 'Automatische Auswertung: Mindestens ein Werwolf wurde verbannt!'
                    : 'Automatic Evaluation: At least one Werewolf was eliminated!'
                  : evaluation.outcome === 'PEACEFUL_VILLAGE'
                  ? lang === 'de'
                    ? 'Automatische Auswertung: Niemand verbannt & beide Werwölfe lagen in der Mitte!'
                    : 'Automatic Evaluation: No one eliminated & both Werewolves were in the center!'
                  : evaluation.eliminatedSlotIds.length > 0
                  ? lang === 'de'
                    ? 'Automatische Auswertung: Ein Unschuldiger wurde verbannt — Werwölfe gewinnen!'
                    : 'Automatic Evaluation: An innocent was eliminated — Werewolves win!'
                  : lang === 'de'
                  ? 'Automatische Auswertung: Niemand wurde verbannt, aber ein Werwolf war im Dorf!'
                  : 'Automatic Evaluation: No one was eliminated while a Werewolf was in the village!'}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-[#E2DDD2]">
                {OUTCOME_CONTENT[evaluation.outcome].description[lang]}
              </p>
            </section>

            {/* WHO VOTED FOR WHOM */}
            <section className="pixel-box p-5">
              <h2 className="font-display text-lg font-bold text-[#D6B26E]">
                {lang === 'de' ? 'Abstimmung — Wer wählte wen?' : 'Votes — Who Voted for Whom?'}
              </h2>
              <div className="mt-3 space-y-2">
                {evaluation.voteDetails.map((vd) => (
                  <div
                    key={vd.voterSlotId}
                    className="flex items-center justify-between gap-2 border border-[#E5D6B3]/15 bg-[#0F1524] px-3 py-2 text-sm"
                  >
                    <span className="font-bold text-[#F3EFE6]">{vd.voterName}</span>
                    <span className="text-[#9AA6BC]">→</span>
                    <span className="font-bold text-[#D6B26E]">{vd.targetName}</span>
                  </div>
                ))}
              </div>
            </section>

            {/* FINAL ROLES & CENTER CARDS */}
            <section className="pixel-box p-5">
              <h2 className="font-display text-lg font-bold text-[#D6B26E]">
                {lang === 'de' ? 'Aufgedeckte Rollen' : 'Revealed Roles'}
              </h2>
              <div className="mt-3 space-y-2">
                {players.map((p) => {
                  const initRole = evaluation.initialRoles[p.slotId];
                  const finalRole = evaluation.finalRoles[p.slotId];
                  const swapped = initRole !== finalRole;
                  const eliminated = evaluation.eliminatedSlotIds.includes(p.slotId);
                  return (
                    <div
                      key={p.slotId}
                      className={`flex items-center justify-between gap-2 border px-3 py-2 text-sm ${
                        eliminated
                          ? 'border-[#C93B34] bg-[#C93B34]/15'
                          : 'border-[#E5D6B3]/15 bg-[#0F1524]'
                      }`}
                    >
                      <span className="font-bold text-[#F3EFE6]">
                        {p.name}
                        {eliminated ? ' ☠' : ''}
                      </span>
                      <span className="text-right">
                        {swapped && (
                          <span className="mr-1.5 text-xs text-[#9AA6BC] line-through">
                            {ROLES[initRole].name[lang]}
                          </span>
                        )}
                        <strong
                          className={
                            finalRole === 'werewolf' ? 'text-[#F2726B]' : 'text-[#D6B26E]'
                          }
                        >
                          {ROLES[finalRole].name[lang]}
                        </strong>
                      </span>
                    </div>
                  );
                })}
              </div>

              {evaluation.centerRoles.length > 0 && (
                <div className="mt-4 border-t border-[#E5D6B3]/15 pt-3 text-sm text-[#B6C0D2]">
                  <span className="font-bold text-[#D6B26E]">
                    {lang === 'de' ? 'Tischmitte: ' : 'Center cards: '}
                  </span>
                  {evaluation.centerRoles.map((r) => ROLES[r].name[lang]).join(' · ')}
                </div>
              )}
            </section>
          </div>
        )}

        {/* COMPACT CONNECTED PLAYERS ROSTER */}
        <section className="pixel-box p-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#D6B26E]">
            <Users className="h-4 w-4" aria-hidden="true" />
            <span>
              {lang === 'de'
                ? `Spieler (${players.length}/${room.playerCount})`
                : `Players (${players.length}/${room.playerCount})`}
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {players.map((p) => (
              <span
                key={p.slotId}
                className={`border px-2.5 py-1 text-xs font-bold ${
                  p.slotId === myPlayer.slotId
                    ? 'border-[#D6B26E] bg-[#D6B26E]/15 text-[#F3EFE6]'
                    : 'border-[#E5D6B3]/20 bg-[#121928] text-[#B6C0D2]'
                }`}
              >
                {p.name}
                {room.phase === 'DEALT' && p.ready ? ' ✓' : ''}
              </span>
            ))}
          </div>
        </section>
      </main>
      </div>
    </div>
  );
}
