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
            <span className="font-display text-base font-bold text-[#D6B26E] sm:text-xl">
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
                {lang === 'de' ? 'Spielart wählen' : 'Select Play Mode'}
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
                    {lang === 'de' ? 'Mit Karten' : 'Physical Cards'}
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
                    {lang === 'de' ? 'Digitalmodus (QR)' : 'Digital Mode (QR)'}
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
                    {lang === 'de' ? 'inkl. +8s Geführt' : 'incl. +8s Guided'}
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
                  {lang === 'de'
                    ? 'Dynamisch für 3–7 Spieler · inkl. 2 Mittelkarten'
                    : 'Dynamic for 3–7 players · incl. 2 center cards'}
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
                      ? lang === 'de'
                        ? 'Rest'
                        : 'Rest'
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
                    {lang === 'de' ? 'Digitalmodus (QR)' : 'Digital Mode (QR)'}
                  </p>
                  <p className="mt-1.5">
                    {lang === 'de'
                      ? 'Spieler scannen im nächsten Schritt den QR-Code. Rollen werden automatisch zugelost, Zauberer & Phantomdieb handeln auf dem Handy, abgestimmt wird mobil und am Ende wird die Runde automatisch ausgewertet.'
                      : 'Players scan the QR code on the next screen. Roles are dealt automatically, Sorcerer & Phantom Thief act on their phones, voting happens on mobile, and the round is evaluated automatically.'}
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
                ? lang === 'de'
                  ? 'Weiter zum QR-Beitritt & Auslosen'
                  : 'Continue to QR Lobby & Auto-Deal'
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

          <span className="inline-flex items-center gap-2 font-display text-base font-bold text-[#D6B26E] sm:text-xl">
            <Smartphone className="h-5 w-5" aria-hidden="true" />
            <span>
              {joinedCount >= 7
                ? lang === 'de'
                  ? 'Lobby voll · 7/7 verbunden'
                  : 'Lobby Full · 7/7 joined'
                : lang === 'de'
                ? `Digitalmodus · ${joinedCount} verbunden (max. 7)`
                : `Digital Mode · ${joinedCount} joined (max 7)`}
            </span>
          </span>
        </div>

        <div className="grid items-stretch gap-8 md:grid-cols-12 lg:gap-10">
          {/* Left: QR Code & Join Link */}
          <div className="pixel-box pixel-box-blue flex flex-col items-center justify-between p-6 text-center sm:p-8 md:col-span-5">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#F3EFE6] sm:text-3xl">
                {lang === 'de' ? 'QR-Code scannen & beitreten' : 'Scan QR Code to Join'}
              </h2>
              <p className="mt-2 text-base text-[#B6C0D2]">
                {lang === 'de'
                  ? 'Jeder Spieler scannt den Code und gibt seinen Namen ein.'
                  : 'Each player scans the code and enters their name.'}
              </p>
            </div>

            <div className="my-6 flex flex-col items-center">
              {digitalQrDataUrl ? (
                <button
                  type="button"
                  onClick={() => setQrZoomOpen(true)}
                  title={lang === 'de' ? 'QR-Code vergrößern' : 'Enlarge QR code'}
                  className="group cursor-zoom-in border-4 border-[#D6B26E] bg-white p-3 transition-transform hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D6B26E]"
                >
                  <img
                    src={digitalQrDataUrl}
                    alt={lang === 'de' ? 'QR-Code zum Beitreten' : 'Join QR Code'}
                    className="h-56 w-56 sm:h-64 sm:w-64"
                  />
                  <span className="mt-2 inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[#0F2440] group-hover:underline">
                    <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{lang === 'de' ? 'Zum Vergrößern klicken' : 'Click to enlarge'}</span>
                  </span>
                </button>
              ) : (
                <div className="flex h-56 w-56 items-center justify-center border-2 border-[#D6B26E]/40 bg-[#0E1422] text-sm text-[#9AA6BC]">
                  {lang === 'de' ? 'Erstelle Raum…' : 'Creating room…'}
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
                      <span>{lang === 'de' ? 'Link kopiert!' : 'Link Copied!'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 text-[#D6B26E]" aria-hidden="true" />
                      <span>{lang === 'de' ? 'Beitritts-Link kopieren' : 'Copy Join Link'}</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <p className="flex items-center gap-2 border border-[#D6B26E]/30 bg-[#121928] px-4 py-2.5 text-xs text-[#B6C0D2]">
              <RefreshCw className="h-4 w-4 shrink-0 text-[#D6B26E]" aria-hidden="true" />
              <span>
                {lang === 'de'
                  ? 'Hinweis für Handys: Falls sich der Status nicht aktualisiert, Seite auf dem Handy kurz neu laden.'
                  : 'Phone tip: If a phone stops updating, briefly reload the page.'}
              </span>
            </p>
          </div>

          {/* Right: Connected Players + Auto-Deal + Start Night */}
          <div className="pixel-box pixel-box-gold flex flex-col justify-between p-7 sm:p-9 md:col-span-7">
            <div>
              <h1 className="font-display text-3xl font-bold text-[#F3EFE6] sm:text-4xl">
                {lang === 'de' ? 'Spieler & Auslosung' : 'Players & Auto-Deal'}
              </h1>
              <p className="mt-2 text-lg text-[#E2DDD2]">
                {digitalDealt
                  ? lang === 'de'
                    ? 'Rollen wurden automatisch zugelost! Jeder schaut geheim auf sein Handy — alle schließen gleich die Augen.'
                    : 'Roles dealt automatically! Everyone checks their phone in secret — eyes close when Night starts.'
                  : lang === 'de'
                  ? 'Warte bis alle Spieler beigetreten sind und lose dann automatisch die Rollen (inkl. 2 Mittelkarten) aus.'
                  : 'Wait for players to join, then automatically deal all roles (plus 2 center cards).'}
              </p>

              {/* Live Joined Players Grid */}
              <div className="mt-6">
                <div className="flex items-center justify-between text-sm font-bold text-[#D6B26E]">
                  <span className="inline-flex items-center gap-2">
                    <Users className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {lang === 'de'
                        ? `Verbundene Spieler (${joinedCount} · max. 7)`
                        : `Connected Players (${joinedCount} · max 7)`}
                    </span>
                  </span>
                  {digitalDealt && (
                    <span className="text-emerald-300">
                      {readyCount} / {joinedCount}{' '}
                      {lang === 'de' ? 'bereit' : 'ready'}
                    </span>
                  )}
                </div>

                {joinedCount === 0 ? (
                  <div className="mt-3 border-2 border-dashed border-[#D6B26E]/30 bg-[#0E1422] p-6 text-center text-base text-[#9AA6BC]">
                    {lang === 'de'
                      ? 'Noch keine Spieler verbunden — scannt den QR-Code links.'
                      : 'No players joined yet — scan the QR code on the left.'}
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
                      {lang === 'de'
                        ? 'Hinweis: 2 Spieler sind nur für Testzwecke gedacht. Für eine reguläre Runde werden mindestens 3 Spieler empfohlen.'
                        : 'Note: 2 players are for testing only. At least 3 players are recommended for a regular round.'}
                    </span>
                  </div>
                )}

                {joinedCount >= 2 && (
                  <div className="mt-4 border-t border-[#E5D6B3]/16 pt-3.5">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#9AA6BC]">
                      {lang === 'de'
                        ? `Kartenset für ${joinedCount} Spieler (${liveDigitalDeck.totalCards} Karten inkl. 2 Mitte)`
                        : `Deck for ${joinedCount} players (${liveDigitalDeck.totalCards} cards incl. 2 center)`}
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
                      ? lang === 'de'
                        ? 'Lose Rollen aus…'
                        : 'Dealing roles…'
                      : joinedCount < 2
                      ? lang === 'de'
                        ? 'Warte auf Spieler in der Lobby…'
                        : 'Waiting for players in lobby…'
                      : lang === 'de'
                      ? `Alle bereit — mit ${joinedCount} Spielern bestätigen & auslosen`
                      : `Everyone Ready — Confirm & Deal (${joinedCount} Players)`}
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
                      {lang === 'de' ? 'Rollen neu auslosen' : 'Re-Deal Roles'}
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
          <span className="font-display text-lg font-bold text-[#D6B26E] sm:text-xl">
            {copy.guidedStepLabel(3, 3)}
          </span>
        </div>

        <div className="pixel-box pixel-box-gold p-8 sm:p-12">
          <h1 className="font-display text-3xl font-bold text-[#F3EFE6] sm:text-5xl">
            {copy.guidedStep3Title}
          </h1>
          <p className="mt-5 text-xl leading-relaxed text-[#E2DDD2] sm:text-2xl">
            {lang === 'de'
              ? 'Legt das Gerät gut hörbar an den Tisch. Glockenschlag und Stimme führen durch alle 3 Nachtphasen.'
              : 'Place the device where everyone can hear it. Bell chimes and voice prompts will run all 3 night turns.'}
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
          <span className="font-display text-lg font-bold text-[#D6B26E] sm:text-xl">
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
