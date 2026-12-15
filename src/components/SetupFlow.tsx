import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Layers,
  Maximize2,
  Moon,
  QrCode,
  RefreshCw,
  Shuffle,
  Smartphone,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import {
  getDeckComposition,
  GUIDED_EXTRA_SECONDS,
  ROLE_ORDER,
  ROLES,
  UI_COPY,
} from '../data/gameData';
import { OnwRoomPlayerDoc } from '../services/onwRoomService';
import { Language, PlayMode, RoleId } from '../types/game';
import { audioEngine } from '../utils/audioEngine';
import { tr } from '../utils/i18n';
import { CardLayoutDiagram } from './CardLayoutDiagram';
import { QrZoomModal } from './QrZoomModal';
import { RoleCardArt } from './RoleCardArt';

interface SetupFlowProps {
  mode: 'SETUP' | 'DEAL_AND_LAYOUT';
  guided: boolean;
  lang: Language;
  soundEnabled: boolean;
  playMode: PlayMode;
  playerCount: number;
  nightPhaseSeconds: number;
  digitalQrDataUrl?: string;
  digitalJoinUrl?: string;
  digitalPlayers?: OnwRoomPlayerDoc[];
  digitalDealt?: boolean;
  digitalBusy?: boolean;
  digitalError?: string | null;
  onChangePlayMode: (mode: PlayMode) => void;
  onSelectPlayers: (count: number) => void;
  onChangeNightSeconds: (sec: number) => void;
  onContinueToDeal: () => void;
  onBackToSetup: () => void;
  onBackToSplash: () => void;
  onDealDigitalRoles?: () => void;
  onStartNight: () => void;
  onInspectRole: (roleId: RoleId) => void;
}

const PHYSICAL_PLAYER_OPTIONS = [3, 4, 5, 6, 7];
const DIGITAL_PLAYER_OPTIONS = [2, 3, 4, 5, 6, 7];
const NIGHT_DURATION_OPTIONS = [10, 15, 20];

export function SetupFlow({
  mode,
  guided,
  lang,
  playMode,
  playerCount,
  nightPhaseSeconds,
  digitalQrDataUrl = '',
  digitalJoinUrl = '',
  digitalPlayers = [],
  digitalDealt = false,
  digitalBusy = false,
  digitalError = null,
  onChangePlayMode,
  onSelectPlayers,
  onChangeNightSeconds,
  onContinueToDeal,
  onBackToSetup,
  onBackToSplash,
  onDealDigitalRoles,
  onStartNight,
  onInspectRole,
}: SetupFlowProps) {
  const copy = UI_COPY[lang];
  const deck = getDeckComposition(playerCount);
  const [guidedReadyStep, setGuidedReadyStep] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [qrZoomOpen, setQrZoomOpen] = useState(false);

  const playerOptions =
    playMode === 'DIGITAL' ? DIGITAL_PLAYER_OPTIONS : PHYSICAL_PLAYER_OPTIONS;

  const handleCopyJoinLink = () => {
    if (!digitalJoinUrl || typeof navigator === 'undefined') return;
    navigator.clipboard
      ?.writeText(digitalJoinUrl)
      .then(() => {
        setLinkCopied(true);
        window.setTimeout(() => setLinkCopied(false), 1800);
      })
      .catch(() => {});
  };

  if (mode === 'SETUP') {
    return (
      <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1440px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
        <div className="mb-5 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackToSplash}
            className="pixel-btn inline-flex items-center gap-2.5 px-5 py-2.5 text-lg font-semibold text-[#F3EFE6]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            <span>{copy.back}</span>
          </button>

          {guided && (
            <span className="font-display text-base font-bold text-[#FDE68A] drop-shadow-[0_2px_0_rgba(7,12,30,0.92)] sm:text-xl">
              {copy.guidedStepLabel(1, 3)}
            </span>
          )}
        </div>

        <div className="grid items-stretch gap-6 md:grid-cols-12 lg:gap-8">
          {/* Left: Session Settings (Play Mode + Player Count + Night Turn Duration) */}
          <div className="pixel-box pixel-box-gold flex flex-col justify-between gap-7 p-7 sm:p-9 md:col-span-7">
            {/* 0. Play Mode Toggle: Physical Cards vs Digital Mode (QR) */}
            <div>
              <h2 className="font-display text-xl font-bold text-[#F3EFE6] sm:text-2xl">
                {tr(lang, {
                  de: 'Spielart wählen',
                  en: 'Select Play Mode',
                  fr: 'Choisir le mode de jeu',
                  ja: 'プレイモードを選択',
                  it: 'Scegli modalità di gioco',
                  es: 'Elegir modo de juego',
                })}
              </h2>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4">
                <button
                  type="button"
                  aria-pressed={playMode === 'PHYSICAL'}
                  onClick={() => {
                    onChangePlayMode('PHYSICAL');
                    if (playerCount < 3) onSelectPlayers(3);
                  }}
                  className={`pixel-btn flex min-h-[64px] items-center justify-center gap-3 px-4 py-3 ${
                    playMode === 'PHYSICAL' ? 'pixel-btn-gold' : 'text-[#B6C0D2]'
                  }`}
                >
                  <Layers className="h-6 w-6 shrink-0" aria-hidden="true" />
                  <span className="font-display text-lg font-bold leading-tight sm:text-xl">
                    {tr(lang, {
                      de: 'Mit Karten',
                      en: 'Physical Cards',
                      fr: 'Cartes physiques',
                      ja: 'カードで遊ぶ',
                      it: 'Carte fisiche',
                      es: 'Cartas físicas',
                    })}
                  </span>
                </button>

                <button
                  type="button"
                  aria-pressed={playMode === 'DIGITAL'}
                  onClick={() => onChangePlayMode('DIGITAL')}
                  className={`pixel-btn flex min-h-[64px] items-center justify-center gap-3 px-4 py-3 ${
                    playMode === 'DIGITAL' ? 'pixel-btn-gold' : 'text-[#B6C0D2]'
                  }`}
                >
                  <QrCode className="h-6 w-6 shrink-0" aria-hidden="true" />
                  <span className="font-display text-lg font-bold leading-tight sm:text-xl">
                    {tr(lang, {
                      de: 'Digitalmodus (QR)',
                      en: 'Digital Mode (QR)',
                      fr: 'Mode numérique (QR)',
                      ja: 'デジタルモード (QR)',
                      it: 'Modalità digitale (QR)',
                      es: 'Modo digital (QR)',
                    })}
                  </span>
                </button>
              </div>
            </div>

            {/* 1. Player Count Selection (Physical Mode only — Digital Mode uses flexible QR lobby) */}
            {playMode === 'PHYSICAL' && (
              <div className="border-t-2 border-[#E5D6B3]/16 pt-6">
                <h1 className="font-display text-2xl font-bold text-[#F3EFE6] sm:text-3xl lg:text-4xl">
                  {copy.setupTitle}
                </h1>

                <div className="mt-4 grid grid-cols-5 gap-3 sm:gap-4">
                  {playerOptions.map((count) => {
                    const active = count === playerCount;
                    return (
                      <button
                        key={count}
                        type="button"
                        onClick={() => onSelectPlayers(count)}
                        aria-pressed={active}
                        className={`pixel-btn flex min-h-[80px] flex-col items-center justify-center sm:min-h-[96px] ${
                          active ? 'pixel-btn-gold' : 'text-[#B6C0D2]'
                        }`}
                      >
                        <span className="font-display text-3xl font-bold tabular-nums sm:text-4xl">
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 2. Night Turn Duration Selection */}
            <div className="border-t-2 border-[#E5D6B3]/16 pt-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-2xl font-bold text-[#F3EFE6] sm:text-3xl">
                  {copy.phaseDurationSetting}
                </h2>
                {guided && (
                  <span className="text-base font-medium text-[#D6B26E] sm:text-lg">
                    {tr(lang, {
                      de: 'inkl. +8s Geführt',
                      en: 'incl. +8s Guided',
                      fr: 'incl. +8 s guidé',
                      ja: 'ガイド付き +8秒込み',
                      it: 'incl. +8s guidato',
                      es: 'incl. +8s guiado',
                    })}
                  </span>
                )}
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3 sm:gap-4">
                {NIGHT_DURATION_OPTIONS.map((sec) => {
                  const active = nightPhaseSeconds === sec;
                  const effectiveSec = guided ? sec + GUIDED_EXTRA_SECONDS : sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => onChangeNightSeconds(sec)}
                      aria-pressed={active}
                      className={`pixel-btn flex min-h-[76px] flex-col items-center justify-center sm:min-h-[92px] ${
                        active ? 'pixel-btn-gold' : 'text-[#B6C0D2]'
                      }`}
                    >
                      <span className="font-display text-3xl font-bold tabular-nums sm:text-4xl">
                        {effectiveSec}s
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right: Cardset Overview for This Round */}
          <div className="pixel-box flex flex-col justify-between p-7 sm:p-9 md:col-span-5">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#F3EFE6] sm:text-3xl">
                {copy.deckCompositionTitle}
              </h2>

              {playMode === 'DIGITAL' ? (
                <p className="mt-3 text-base font-medium text-[#B6C0D2] sm:text-lg">
                  {tr(lang, {
                    de: 'Dynamisch für 3–7 Spieler · inkl. 2 Mittelkarten',
                    en: 'Dynamic for 3–7 players · incl. 2 center cards',
                    fr: 'Dynamique pour 3–7 joueurs · incl. 2 cartes centrales',
                    ja: '3〜7人に対応・中央カード2枚込み',
                    it: 'Dinamico per 3–7 giocatori · incl. 2 carte centrali',
                    es: 'Dinámico para 3–7 jugadores · incl. 2 cartas centrales',
                  })}
                </p>
              ) : (
                <p className="mt-3 text-base font-medium tabular-nums text-[#B6C0D2] sm:text-lg">
                  <strong className="font-display text-[#D6B26E]">{deck.totalCards}</strong>{' '}
                  {copy.cardsTotalLabel}
                  <span className="mx-2 text-[#9AA6BC]/40" aria-hidden="true">·</span>
                  <strong className="font-display text-[#F3EFE6]">{deck.playerCount}</strong>{' '}
                  {copy.cardsPlayersLabel}
                  <span className="mx-2 text-[#9AA6BC]/40" aria-hidden="true">·</span>
                  <strong className="font-display text-[#F3EFE6]">{deck.centerCards}</strong>{' '}
                  {copy.cardsCenterLabel}
                </p>
              )}

              <div className="mt-6 divide-y divide-[#E5D6B3]/14">
                {ROLE_ORDER.map((roleId) => {
                  const role = ROLES[roleId];
                  const count = deck.counts[roleId];
                  const displayCount =
                    playMode === 'DIGITAL' && roleId === 'villager'
                      ? tr(lang, {
                          de: 'Rest',
                          en: 'Rest',
                          fr: 'Reste',
                          ja: '残り',
                          it: 'Resto',
                          es: 'Resto',
                        })
                      : `${count}×`;
                  return (
                    <button
                      key={roleId}
                      type="button"
                      onClick={() => onInspectRole(roleId)}
                      className="flex w-full items-center gap-4 px-2 py-3.5 -mx-2 text-left transition-colors hover:bg-[#182234]/70"
                    >
                      <div className="w-14 shrink-0 overflow-hidden border-2 border-[#E5D6B3]/35 bg-[#090D16] sm:w-16">
                        <RoleCardArt roleId={roleId} showFooterBar={false} />
                      </div>
                      <span className="flex-1 truncate text-xl font-semibold text-[#F3EFE6] sm:text-2xl">
                        {role.name[lang]}
                      </span>
                      <span className="font-display text-3xl font-bold tabular-nums text-[#D6B26E]">
                        {displayCount}
                      </span>
                    </button>
                  );
                })}
              </div>

              {playMode === 'DIGITAL' && (
                <div className="mt-6 border-2 border-[#D6B26E]/35 bg-[#121928] p-4 text-sm leading-relaxed text-[#E2DDD2]">
                  <p className="font-display text-base font-bold text-[#D6B26E]">
                    {tr(lang, {
                      de: 'Digitalmodus (QR)',
                      en: 'Digital Mode (QR)',
                      fr: 'Mode numérique (QR)',
                      ja: 'デジタルモード (QR)',
                      it: 'Modalità digitale (QR)',
                      es: 'Modo digital (QR)',
                    })}
                  </p>
                  <p className="mt-1.5">
                    {tr(lang, {
                      de: 'Spieler scannen im nächsten Schritt den QR-Code. Rollen werden automatisch zugelost, Zauberer & Phantomdieb handeln auf dem Handy, abgestimmt wird mobil und am Ende wird die Runde automatisch ausgewertet.',
                      en: 'Players scan the QR code on the next screen. Roles are dealt automatically, Sorcerer & Phantom Thief act on their phones, voting happens on mobile, and the round is evaluated automatically.',
                      fr: 'Les joueurs scannent le QR code à l’étape suivante. Les rôles sont distribués automatiquement, le Voyant et le Voleur Fantôme agissent sur téléphone, le vote se fait sur mobile et le résultat est calculé automatiquement.',
                      ja: '次の画面でQRコードをスキャンして参加します。役職は自動配布され、占い師と怪盗はスマホで行動、投票と勝敗判定も自動で行われます。',
                      it: 'I giocatori scansionano il codice QR nella schermata successiva. I ruoli vengono assegnati automaticamente, Veggente e Ladro Fantasma agiscono da telefono, il voto è mobile e il risultato è automatico.',
                      es: 'Los jugadores escanean el código QR en el siguiente paso. Los roles se reparten automáticamente, Vidente y Ladrón Fantasma actúan en su teléfono, se vota en móvil y la ronda se evalúa automáticamente.',
                    })}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bottom: Full-Width Continue CTA */}
        <div className="mt-6 lg:mt-8">
          <button
            type="button"
            onClick={() => {
              setGuidedReadyStep(false);
              onContinueToDeal();
            }}
            className="pixel-btn pixel-btn-primary inline-flex min-h-[72px] w-full items-center justify-center gap-3.5 px-8 py-4 font-display text-xl font-bold whitespace-nowrap sm:text-2xl"
          >
            <span>
              {playMode === 'DIGITAL'
                ? tr(lang, {
                    de: 'Weiter zum QR-Beitritt & Auslosen',
                    en: 'Continue to QR Lobby & Auto-Deal',
                    fr: 'Continuer vers le salon QR et la distribution',
                    ja: 'QRロビー・役職配布へ進む',
                    it: 'Vai alla lobby QR e distribuzione',
                    es: 'Continuar al lobby QR y reparto',
                  })
                : copy.continueToDeal}
            </span>
            <ArrowRight className="h-7 w-7" aria-hidden="true" />
          </button>
        </div>
      </main>
    );
  }

  // DIGITAL MODE DEAL_AND_LAYOUT SCREEN (QR Code Join + Automatic Role Dealing)
  if (playMode === 'DIGITAL') {
    const joinedCount = digitalPlayers.length;
    const readyCount = digitalPlayers.filter((p) => p.ready).length;
    const canDeal = joinedCount >= 2 && !digitalBusy;
    const liveDigitalDeck = getDeckComposition(Math.min(7, Math.max(2, joinedCount)));

    return (
      <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1440px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
        <div className="mb-6 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackToSetup}
            className="pixel-btn inline-flex items-center gap-2.5 px-5 py-2.5 text-lg font-bold text-[#F3EFE6]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            <span>{copy.back}</span>
          </button>

          <span className="inline-flex items-center gap-2 font-display text-base font-bold text-[#FDE68A] drop-shadow-[0_2px_0_rgba(7,12,30,0.92)] sm:text-xl">
            <Smartphone className="h-5 w-5" aria-hidden="true" />
            <span>
              {joinedCount >= 7
                ? tr(lang, {
                    de: 'Lobby voll · 7/7 verbunden',
                    en: 'Lobby Full · 7/7 joined',
                    fr: 'Salon complet · 7/7 connectés',
                    ja: 'ロビー満員・7/7 参加済み',
                    it: 'Lobby piena · 7/7 connessi',
                    es: 'Sala llena · 7/7 unidos',
                  })
                : tr(lang, {
                    de: `Digitalmodus · ${joinedCount} verbunden (max. 7)`,
                    en: `Digital Mode · ${joinedCount} joined (max 7)`,
                    fr: `Mode numérique · ${joinedCount} connectés (max 7)`,
                    ja: `デジタルモード・${joinedCount}人参加（最大7人）`,
                    it: `Modalità digitale · ${joinedCount} connessi (max 7)`,
                    es: `Modo digital · ${joinedCount} unidos (máx. 7)`,
                  })}
            </span>
          </span>
        </div>

        <div className="grid items-stretch gap-8 md:grid-cols-12 lg:gap-10">
          {/* Left: QR Code & Join Link */}
          <div className="pixel-box pixel-box-blue flex flex-col items-center justify-between p-6 text-center sm:p-8 md:col-span-5">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#F3EFE6] sm:text-3xl">
                {tr(lang, {
                  de: 'QR-Code scannen & beitreten',
                  en: 'Scan QR Code to Join',
                  fr: 'Scanner le QR code pour rejoindre',
                  ja: 'QRコードをスキャンして参加',
                  it: 'Scansiona il codice QR per unirti',
                  es: 'Escanea el código QR para unirte',
                })}
              </h2>
              <p className="mt-2 text-base text-[#B6C0D2]">
                {tr(lang, {
                  de: 'Jeder Spieler scannt den Code und gibt seinen Namen ein.',
                  en: 'Each player scans the code and enters their name.',
                  fr: 'Chaque joueur scanne le code et saisit son nom.',
                  ja: '各プレイヤーがコードを読み取り、名前を入力します。',
                  it: 'Ogni giocatore scansiona il codice e inserisce il proprio nome.',
                  es: 'Cada jugador escanea el código e introduce su nombre.',
                })}
              </p>
            </div>

            <div className="my-6 flex flex-col items-center">
              {digitalQrDataUrl ? (
                <button
                  type="button"
                  onClick={() => setQrZoomOpen(true)}
                  title={tr(lang, {
                    de: 'QR-Code vergrößern',
                    en: 'Enlarge QR code',
                    fr: 'Agrandir le QR code',
                    ja: 'QRコードを拡大',
                    it: 'Ingrandisci il codice QR',
                    es: 'Ampliar el código QR',
                  })}
                  className="group cursor-zoom-in border-4 border-[#D6B26E] bg-white p-3 transition-transform hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D6B26E]"
                >
                  <img
                    src={digitalQrDataUrl}
                    alt={tr(lang, {
                      de: 'QR-Code zum Beitreten',
                      en: 'Join QR Code',
                      fr: 'QR code de participation',
                      ja: '参加用QRコード',
                      it: 'Codice QR per unirsi',
                      es: 'Código QR para unirse',
                    })}
                    className="h-56 w-56 sm:h-64 sm:w-64"
                  />
                  <span className="mt-2 inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[#0F2440] group-hover:underline">
                    <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {tr(lang, {
                        de: 'Zum Vergrößern klicken',
                        en: 'Click to enlarge',
                        fr: 'Cliquer pour agrandir',
                        ja: 'クリックして拡大',
                        it: 'Clicca per ingrandire',
                        es: 'Haz clic para ampliar',
                      })}
                    </span>
                  </span>
                </button>
              ) : (
                <div className="flex h-56 w-56 items-center justify-center border-2 border-[#D6B26E]/40 bg-[#0E1422] text-sm text-[#9AA6BC]">
                  {tr(lang, {
                    de: 'Erstelle Raum…',
                    en: 'Creating room…',
                    fr: 'Création de la salle…',
                    ja: 'ルーム作成中…',
                    it: 'Creazione stanza…',
                    es: 'Creando sala…',
                  })}
                </div>
              )}

              {digitalJoinUrl && (
                <button
                  type="button"
                  onClick={handleCopyJoinLink}
                  className="pixel-btn mt-4 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-[#F3EFE6]"
                >
                  {linkCopied ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                      <span>
                        {tr(lang, {
                          de: 'Link kopiert!',
                          en: 'Link Copied!',
                          fr: 'Lien copié !',
                          ja: 'リンクをコピーしました！',
                          it: 'Link copiato!',
                          es: '¡Enlace copiado!',
                        })}
                      </span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 text-[#D6B26E]" aria-hidden="true" />
                      <span>
                        {tr(lang, {
                          de: 'Beitritts-Link kopieren',
                          en: 'Copy Join Link',
                          fr: 'Copier le lien d’invitation',
                          ja: '参加リンクをコピー',
                          it: 'Copia link di accesso',
                          es: 'Copiar enlace de acceso',
                        })}
                      </span>
                    </>
                  )}
                </button>
              )}
            </div>

            <p className="flex items-center gap-2 border border-[#D6B26E]/30 bg-[#121928] px-4 py-2.5 text-xs text-[#B6C0D2]">
              <RefreshCw className="h-4 w-4 shrink-0 text-[#D6B26E]" aria-hidden="true" />
              <span>
                {tr(lang, {
                  de: 'Hinweis für Handys: Falls sich der Status nicht aktualisiert, Seite auf dem Handy kurz neu laden.',
                  en: 'Phone tip: If a phone stops updating, briefly reload the page.',
                  fr: 'Astuce mobile : si un téléphone ne se met plus à jour, rechargez brièvement la page.',
                  ja: 'スマホのヒント：画面が更新されない場合は、ページを再読み込みしてください。',
                  it: 'Suggerimento: se un telefono non si aggiorna, ricarica brevemente la pagina.',
                  es: 'Consejo móvil: si un teléfono deja de actualizarse, recarga brevemente la página.',
                })}
              </span>
            </p>
          </div>

          {/* Right: Connected Players + Auto-Deal + Start Night */}
          <div className="pixel-box pixel-box-gold flex flex-col justify-between p-7 sm:p-9 md:col-span-7">
            <div>
              <h1 className="font-display text-3xl font-bold text-[#F3EFE6] sm:text-4xl">
                {tr(lang, {
                  de: 'Spieler & Auslosung',
                  en: 'Players & Auto-Deal',
                  fr: 'Joueurs & Distribution',
                  ja: 'プレイヤーと役職配布',
                  it: 'Giocatori e distribuzione',
                  es: 'Jugadores y reparto',
                })}
              </h1>
              <p className="mt-2 text-lg text-[#E2DDD2]">
                {digitalDealt
                  ? tr(lang, {
                      de: 'Rollen wurden automatisch zugelost! Jeder schaut geheim auf sein Handy — alle schließen gleich die Augen.',
                      en: 'Roles dealt automatically! Everyone checks their phone in secret — eyes close when Night starts.',
                      fr: 'Les rôles ont été distribués ! Chacun consulte son téléphone en secret avant la nuit.',
                      ja: '役職が自動配布されました！各自スマホで秘密裏に確認し、夜の開始に備えてください。',
                      it: 'Ruoli distribuiti automaticamente! Ognuno controlla il proprio telefono in segreto prima della Notte.',
                      es: '¡Roles repartidos automáticamente! Cada uno mira su teléfono en secreto antes de empezar la Noche.',
                    })
                  : tr(lang, {
                      de: 'Warte bis alle Spieler beigetreten sind und lose dann automatisch die Rollen (inkl. 2 Mittelkarten) aus.',
                      en: 'Wait for players to join, then automatically deal all roles (plus 2 center cards).',
                      fr: 'Attendez que tous les joueurs rejoignent, puis distribuez automatiquement les rôles (plus 2 cartes centrales).',
                      ja: '全員の参加を待ってから、役職（中央カード2枚を含む）を自動配布します。',
                      it: 'Attendi che tutti si uniscano, poi distribuisci automaticamente i ruoli (più 2 carte centrali).',
                      es: 'Espera a que todos se unan y reparte automáticamente los roles (más 2 cartas centrales).',
                    })}
              </p>

              {/* Live Joined Players Grid */}
              <div className="mt-6">
                <div className="flex items-center justify-between text-sm font-bold text-[#D6B26E]">
                  <span className="inline-flex items-center gap-2">
                    <Users className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {tr(lang, {
                        de: `Verbundene Spieler (${joinedCount} · max. 7)`,
                        en: `Connected Players (${joinedCount} · max 7)`,
                        fr: `Joueurs connectés (${joinedCount} · max 7)`,
                        ja: `参加中のプレイヤー（${joinedCount}人・最大7人）`,
                        it: `Giocatori connessi (${joinedCount} · max 7)`,
                        es: `Jugadores conectados (${joinedCount} · máx. 7)`,
                      })}
                    </span>
                  </span>
                  {digitalDealt && (
                    <span className="text-emerald-300">
                      {readyCount} / {joinedCount}{' '}
                      {tr(lang, {
                        de: 'bereit',
                        en: 'ready',
                        fr: 'prêts',
                        ja: '準備完了',
                        it: 'pronti',
                        es: 'listos',
                      })}
                    </span>
                  )}
                </div>

                {joinedCount === 0 ? (
                  <div className="mt-3 border-2 border-dashed border-[#D6B26E]/30 bg-[#0E1422] p-6 text-center text-base text-[#9AA6BC]">
                    {tr(lang, {
                      de: 'Noch keine Spieler verbunden — scannt den QR-Code links.',
                      en: 'No players joined yet — scan the QR code on the left.',
                      fr: 'Aucun joueur connecté — scannez le QR code à gauche.',
                      ja: 'まだ参加者がいません。左のQRコードをスキャンしてください。',
                      it: 'Nessun giocatore connesso — scansiona il codice QR a sinistra.',
                      es: 'Aún no hay jugadores conectados — escanea el código QR de la izquierda.',
                    })}
                  </div>
                ) : (
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {digitalPlayers.map((p) => (
                      <div
                        key={p.slotId}
                        className={`flex items-center justify-between gap-2 border-2 px-4 py-3 ${
                          digitalDealt && p.ready
                            ? 'border-emerald-400/60 bg-emerald-500/15'
                            : 'border-[#D6B26E]/40 bg-[#121928]'
                        }`}
                      >
                        <span className="truncate font-display text-lg font-bold text-[#F3EFE6]">
                          {p.name}
                        </span>
                        {digitalDealt && p.ready && (
                          <Check
                            className="h-5 w-5 shrink-0 text-emerald-400"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {joinedCount === 2 && (
                  <div
                    role="alert"
                    className="mt-4 flex items-start gap-2.5 border-2 border-[#D97706] bg-[#D97706]/15 px-4 py-2.5 text-sm font-semibold text-[#FCD34D]"
                  >
                    <AlertTriangle
                      className="mt-0.5 h-5 w-5 shrink-0 text-[#F59E0B]"
                      aria-hidden="true"
                    />
                    <span>
                      {tr(lang, {
                        de: 'Hinweis: 2 Spieler sind nur für Testzwecke gedacht. Für eine reguläre Runde werden mindestens 3 Spieler empfohlen.',
                        en: 'Note: 2 players are for testing only. At least 3 players are recommended for a regular round.',
                        fr: 'Remarque : le mode 2 joueurs est réservé aux tests. Au moins 3 joueurs sont recommandés pour une vraie partie.',
                        ja: '注：2人プレイはテスト用です。通常のプレイには3人以上を推奨します。',
                        it: 'Nota: 2 giocatori sono solo per test. Si consigliano almeno 3 giocatori per una partita normale.',
                        es: 'Nota: 2 jugadores es solo para pruebas. Se recomiendan al menos 3 jugadores para una partida normal.',
                      })}
                    </span>
                  </div>
                )}

                {joinedCount >= 2 && (
                  <div className="mt-4 border-t border-[#E5D6B3]/16 pt-3.5">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#9AA6BC]">
                      {tr(lang, {
                        de: `Kartenset für ${joinedCount} Spieler (${liveDigitalDeck.totalCards} Karten inkl. 2 Mitte)`,
                        en: `Deck for ${joinedCount} players (${liveDigitalDeck.totalCards} cards incl. 2 center)`,
                        fr: `Paquet pour ${joinedCount} joueurs (${liveDigitalDeck.totalCards} cartes incl. 2 centre)`,
                        ja: `${joinedCount}人用デッキ（全${liveDigitalDeck.totalCards}枚・中央2枚込み）`,
                        it: `Mazzo per ${joinedCount} giocatori (${liveDigitalDeck.totalCards} carte incl. 2 centro)`,
                        es: `Mazo para ${joinedCount} jugadores (${liveDigitalDeck.totalCards} cartas incl. 2 centro)`,
                      })}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {ROLE_ORDER.map((roleId) => (
                        <span
                          key={roleId}
                          className="inline-flex items-center gap-1.5 border border-[#D6B26E]/35 bg-[#121928] px-2.5 py-1 text-xs font-bold text-[#F3EFE6]"
                        >
                          <span>{ROLES[roleId].name[lang]}</span>
                          <span className="font-display tabular-nums text-[#D6B26E]">
                            {liveDigitalDeck.counts[roleId]}×
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {digitalError && (
                <p className="mt-4 border border-[#C93B34] bg-[#C93B34]/15 px-4 py-2.5 text-sm font-semibold text-[#F2726B]">
                  {digitalError}
                </p>
              )}
            </div>

            <div className="mt-8 space-y-3">
              {!digitalDealt ? (
                <button
                  type="button"
                  disabled={!canDeal}
                  onClick={() => {
                    audioEngine.unlock();
                    onDealDigitalRoles?.();
                  }}
                  className="pixel-btn pixel-btn-primary inline-flex min-h-[72px] w-full items-center justify-center gap-3 px-8 py-4 font-display text-xl font-bold whitespace-nowrap disabled:opacity-50 sm:text-2xl"
                >
                  <Shuffle className="h-7 w-7 shrink-0" aria-hidden="true" />
                  <span>
                    {digitalBusy
                      ? tr(lang, {
                          de: 'Lose Rollen aus…',
                          en: 'Dealing roles…',
                          fr: 'Distribution des rôles…',
                          ja: '役職を配布中…',
                          it: 'Distribuzione ruoli…',
                          es: 'Repartiendo roles…',
                        })
                      : joinedCount < 2
                      ? tr(lang, {
                          de: 'Warte auf Spieler in der Lobby…',
                          en: 'Waiting for players in lobby…',
                          fr: 'En attente de joueurs…',
                          ja: 'ロビーでプレイヤーを待機中…',
                          it: 'In attesa dei giocatori…',
                          es: 'Esperando jugadores en la sala…',
                        })
                      : tr(lang, {
                          de: `Alle bereit — mit ${joinedCount} Spielern bestätigen & auslosen`,
                          en: `Everyone Ready — Confirm & Deal (${joinedCount} Players)`,
                          fr: `Tout le monde prêt — Distribuer (${joinedCount} joueurs)`,
                          ja: `全員準備完了 — ${joinedCount}人で役職を配布`,
                          it: `Tutti pronti — Conferma e distribuisci (${joinedCount} giocatori)`,
                          es: `Todos listos — Confirmar y repartir (${joinedCount} jugadores)`,
                        })}
                  </span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.unlock();
                      onStartNight();
                    }}
                    className="pixel-btn pixel-btn-primary inline-flex min-h-[74px] w-full items-center justify-center gap-3 px-9 py-5 font-display text-2xl font-bold whitespace-nowrap sm:text-3xl"
                  >
                    <Moon className="h-7 w-7" aria-hidden="true" />
                    <span>{copy.btnStartNight}</span>
                  </button>

                  <button
                    type="button"
                    disabled={digitalBusy}
                    onClick={() => onDealDigitalRoles?.()}
                    className="pixel-btn inline-flex w-full items-center justify-center gap-2 py-3 text-base font-bold text-[#B6C0D2] hover:text-[#F3EFE6]"
                  >
                    <Shuffle className="h-4 w-4 text-[#D6B26E]" aria-hidden="true" />
                    <span>
                      {tr(lang, {
                        de: 'Rollen neu auslosen',
                        en: 'Re-Deal Roles',
                        fr: 'Redistribuer les rôles',
                        ja: '役職を再配布する',
                        it: 'Ridistribuisci i ruoli',
                        es: 'Volver a repartir roles',
                      })}
                    </span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        <QrZoomModal
          open={qrZoomOpen}
          qrDataUrl={digitalQrDataUrl}
          joinUrl={digitalJoinUrl}
          lang={lang}
          theme="onw"
          onClose={() => setQrZoomOpen(false)}
        />
      </main>
    );
  }

  // GUIDED STEP 3: Night readiness (Physical Mode)
  if (guided && guidedReadyStep) {
    return (
      <main className="mx-auto flex min-h-[100dvh] w-full max-w-5xl flex-col justify-center px-5 pt-20 pb-8 sm:px-8">
        <div className="mb-6 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setGuidedReadyStep(false)}
            className="pixel-btn inline-flex items-center gap-2.5 px-5 py-2.5 text-lg font-bold text-[#F3EFE6]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            <span>{copy.back}</span>
          </button>
          <span className="font-display text-lg font-bold text-[#FDE68A] drop-shadow-[0_2px_0_rgba(7,12,30,0.92)] sm:text-xl">
            {copy.guidedStepLabel(3, 3)}
          </span>
        </div>

        <div className="pixel-box pixel-box-gold p-8 sm:p-12">
          <h1 className="font-display text-3xl font-bold text-[#F3EFE6] sm:text-5xl">
            {copy.guidedStep3Title}
          </h1>
          <p className="mt-5 text-xl leading-relaxed text-[#E2DDD2] sm:text-2xl">
            {tr(lang, {
              de: 'Legt das Gerät gut hörbar an den Tisch. Glockenschlag und Stimme führen durch alle 3 Nachtphasen.',
              en: 'Place the device where everyone can hear it. Bell chimes and voice prompts will run all 3 night turns.',
              fr: 'Posez l’appareil de façon à ce que tout le monde l’entende. La cloche et la voix guideront les 3 tours de nuit.',
              ja: '全員に聞こえる場所に端末を置いてください。鐘の音と音声が3つの夜のフェーズを進行します。',
              it: 'Posiziona il dispositivo dove tutti possano sentirlo. Campana e voce guideranno tutti e 3 i turni della notte.',
              es: 'Colocad el dispositivo donde todos puedan oírlo. La campana y la voz guiarán los 3 turnos nocturnos.',
            })}
          </p>

          <p className="mt-7 border-y border-[#E5D6B3]/16 py-5 font-display text-lg font-bold text-[#F3EFE6] sm:text-2xl">
            {ROLES.fortune_teller.name[lang]} → {ROLES.werewolf.name[lang]} →{' '}
            {ROLES.phantom_thief.name[lang]}
            <span className="ml-3 text-[#D6B26E]">
              ({nightPhaseSeconds + GUIDED_EXTRA_SECONDS}s)
            </span>
          </p>

          <div className="mt-9">
            <button
              type="button"
              onClick={() => {
                audioEngine.unlock();
                audioEngine.stopSpeech();
                onStartNight();
              }}
              className="pixel-btn pixel-btn-primary inline-flex min-h-[74px] w-full items-center justify-center gap-3 px-9 py-5 font-display text-2xl font-bold whitespace-nowrap sm:text-3xl"
            >
              <Moon className="h-7 w-7" aria-hidden="true" />
              <span>{copy.btnStartNight}</span>
            </button>
          </div>
        </div>
      </main>
    );
  }

  // DEAL_AND_LAYOUT Screen (Physical Mode)
  return (
    <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1440px] flex-col justify-center px-5 pt-20 pb-8 sm:px-8 lg:px-12">
      <div className="mb-6 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBackToSetup}
          className="pixel-btn inline-flex items-center gap-2.5 px-5 py-2.5 text-lg font-bold text-[#F3EFE6]"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <span>{copy.back}</span>
        </button>

        {guided && (
          <span className="font-display text-lg font-bold text-[#FDE68A] drop-shadow-[0_2px_0_rgba(7,12,30,0.92)] sm:text-xl">
            {copy.guidedStepLabel(2, 3)}
          </span>
        )}
      </div>

      <div className="grid items-stretch gap-8 md:grid-cols-12 lg:gap-10">
        {/* Left: Giant Tabletop Layout Diagram inside Stepped-Corner Frame */}
        <div className="pixel-box pixel-box-blue flex flex-col items-center justify-center p-6 sm:p-8 md:col-span-6">
          <h2 className="text-center font-display text-2xl font-bold text-[#F3EFE6] sm:text-3xl">
            {copy.layoutHeading}
          </h2>
          <div className="mt-4 w-full">
            <CardLayoutDiagram playerCount={playerCount} lang={lang} />
          </div>
        </div>

        {/* Right: Big Crisp Instructions & Direct Start Night Button */}
        <div className="pixel-box pixel-box-gold flex flex-col justify-between p-7 sm:p-10 md:col-span-6">
          <div>
            <h1 className="font-display text-3xl font-bold text-[#F3EFE6] sm:text-4xl lg:text-5xl">
              {copy.dealTitle}
            </h1>

            <ol className="mt-7 space-y-5 text-xl leading-relaxed text-[#E2DDD2] sm:text-2xl">
              <li>{copy.layoutRule1}</li>
              <li>{copy.layoutRule2}</li>
              <li>{copy.layoutRule3}</li>
            </ol>
          </div>

          <div className="mt-9">
            <button
              type="button"
              onClick={() => {
                audioEngine.unlock();
                if (guided) {
                  setGuidedReadyStep(true);
                } else {
                  onStartNight();
                }
              }}
              className="pixel-btn pixel-btn-primary inline-flex min-h-[74px] w-full items-center justify-center gap-3 px-9 py-5 font-display text-2xl font-bold whitespace-nowrap sm:text-3xl"
            >
              {guided ? (
                <>
                  <span>{copy.btnReadyCheck}</span>
                  <ArrowRight className="h-7 w-7" aria-hidden="true" />
                </>
              ) : (
                <>
                  <Moon className="h-7 w-7" aria-hidden="true" />
                  <span>{copy.btnStartNight}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
