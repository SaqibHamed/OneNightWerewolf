import { X } from 'lucide-react';
import { useEffect } from 'react';
import { GNOSIA_ROLE_GUIDE } from '../data/gnosiaData';
import { ROLE_ORDER, ROLES, UI_COPY } from '../data/gameData';
import { GameMode, Language, PlayMode, RoleId } from '../types/game';
import { tr } from '../utils/i18n';
import { GnosiaRoleIcon } from './GnosiaRoleIcon';
import { RoleCardArt } from './RoleCardArt';

interface RoleGuideDrawerProps {
  open: boolean;
  gameMode: GameMode;
  gnosiaPlayMode?: PlayMode;
  highlightedRole: RoleId | null;
  lang: Language;
  onClose: () => void;
}

export function RoleGuideDrawer({
  open,
  gameMode,
  gnosiaPlayMode = 'PHYSICAL',
  highlightedRole,
  lang,
  onClose,
}: RoleGuideDrawerProps) {
  const copy = UI_COPY[lang];

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex justify-end backdrop-blur-sm ${
        gameMode === 'GNOSIA' ? 'bg-[#0F2440]/40' : 'bg-[#05080F]/80'
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="role-drawer-title"
      onClick={onClose}
    >
      <aside
        className={`flex h-full w-full max-w-3xl flex-col shadow-2xl ${
          gameMode === 'GNOSIA'
            ? 'border-l-2 border-[#0284C7]/55 bg-gradient-to-b from-[#F4FAFF] to-[#DDF0FF]'
            : 'border-l-2 border-[#D6B26E]/50 bg-[#0E1422]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b-2 border-[#E5D6B3]/16 px-6 py-5 sm:px-8">
          <h2
            id="role-drawer-title"
            className="font-display text-2xl text-[#F3EFE6] sm:text-3xl"
          >
            {gameMode === 'GNOSIA'
              ? tr(lang, {
                  de: 'Gnosia-Rollen & Regeln',
                  en: 'Gnosia Roles & Rules',
                  fr: 'Rôles & règles Gnosia',
                  ja: 'グノーシア 役職とルール',
                  it: 'Ruoli e regole Gnosia',
                  es: 'Roles y reglas de Gnosia',
                })
              : copy.rolesDrawerTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.close}
            className="pixel-btn flex h-12 w-12 items-center justify-center text-[#F3EFE6]"
          >
            <X className="h-6 w-6 text-[#D6B26E]" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Roles Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6 sm:px-8">
          {gameMode === 'GNOSIA' ? (
            <>
              {GNOSIA_ROLE_GUIDE.map((entry) => {
                const isDigital = gnosiaPlayMode === 'DIGITAL';
                const isHighlighted = highlightedRole === entry.cardId && !entry.digitalOnly;
                const boxStyle = isHighlighted
                  ? 'pixel-box pixel-box-gold'
                  : entry.teamAccent === 'crimson'
                  ? 'pixel-box pixel-box-crimson'
                  : entry.teamAccent === 'cyan'
                  ? 'pixel-box pixel-box-blue'
                  : 'pixel-box';

                const showGnosiaIcon = isDigital || Boolean(entry.digitalOnly);
                const canLie = entry.id === 'gnosia' || entry.id === 'phantom_ac_follower';

                return (
                  <article
                    key={entry.id}
                    className={`${boxStyle} grid items-center gap-6 p-6 sm:grid-cols-12`}
                  >
                    <div className="mx-auto w-32 shrink-0 sm:col-span-4 sm:w-full">
                      {showGnosiaIcon ? (
                        <GnosiaRoleIcon role={entry.gnosiaIcon} variant="card" showLabel lang={lang} />
                      ) : (
                        <RoleCardArt roleId={entry.cardId} />
                      )}
                    </div>

                    <div className="flex flex-col justify-center sm:col-span-8">
                      <p className="text-sm font-medium text-[#9AA6BC]">
                        {isDigital ? entry.digitalTag[lang] : entry.physicalCardName[lang]}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2.5">
                        <h3 className="font-display text-2xl text-[#F3EFE6] sm:text-3xl">
                          {isDigital ? entry.digitalRoleName[lang] : entry.gnosiaRoleName[lang]}
                        </h3>
                        {canLie && (
                          <span className="border-2 border-[#C93B34] bg-[#FEE2E2] px-2 py-0.5 font-display text-xs font-bold uppercase tracking-wide text-[#B91C1C]">
                            {tr(lang, {
                              de: 'Darf lügen',
                              en: 'Can tell lies',
                              fr: 'Peut mentir',
                              ja: '嘘をつける',
                              it: 'Può mentire',
                              es: 'Puede mentir',
                            })}
                          </span>
                        )}
                      </div>
                      <p
                        className={`mt-1 text-base font-semibold ${
                          entry.teamAccent === 'crimson'
                            ? 'text-[#F2726B]'
                            : entry.teamAccent === 'cyan'
                            ? 'text-[#38BDF8]'
                            : 'text-[#D6B26E]'
                        }`}
                      >
                        {entry.team[lang]}
                      </p>

                      <p className="mt-3 text-lg leading-relaxed text-[#E2DDD2] sm:text-xl">
                        {(isDigital && entry.digitalDescription
                          ? entry.digitalDescription[lang]
                          : entry.description[lang])}
                      </p>
                    </div>
                  </article>
                );
              })}

              <section className="pixel-box pixel-box-blue p-6 sm:p-7">
                <h3 className="font-display text-xl text-[#38BDF8] sm:text-2xl">
                  {tr(lang, {
                    de: 'Regeln & Siegbedingungen (Gnosia)',
                    en: 'Rules & Victory Conditions (Gnosia)',
                    fr: 'Règles & conditions de victoire (Gnosia)',
                    ja: 'ルールと勝利条件（グノーシア）',
                    it: 'Regole e condizioni di vittoria (Gnosia)',
                    es: 'Reglas y condiciones de victoria (Gnosia)',
                  })}
                </h3>
                <ul className="mt-4 space-y-3 text-lg leading-relaxed text-[#E2DDD2] sm:text-xl">
                  <li>
                    {tr(lang, {
                      de: 'Lügen-Regel: Nur Gnosia und der AC-Anhänger dürfen in der Diskussion lügen (z. B. falsche Rollen oder Prüfergebnisse behaupten). Alle Crew-Rollen sagen die Wahrheit.',
                      en: 'Lying Rule: Only Gnosia and the AC Follower can tell lies during discussion (e.g. faking role claims or reports). All Crew roles tell the truth.',
                      fr: 'Règle du mensonge : seuls les Gnosia et l’Adepte AC peuvent mentir en débat. Tous les rôles d’équipage disent la vérité.',
                      ja: '嘘のルール：議論中に嘘をつけるのはグノーシアとAC主義者のみです。乗員陣営は真実を話します。',
                      it: 'Regola delle bugie: solo i Gnosia e il Seguace AC possono mentire durante il dibattito. L’Equipaggio dice la verità.',
                      es: 'Regla de mentiras: solo los Gnosia y el Seguidor AC pueden mentir en el debate. La Tripulación dice la verdad.',
                    })}
                  </li>
                  <li>
                    {tr(lang, {
                      de: 'Wachdienst (Guard Duty): Beide Wachdienst-Spieler müssen sich in der ersten Nacht bzw. zu Spielbeginn als Wachdienst melden und bestätigen sich gegenseitig als garantierte Menschen.',
                      en: 'Guard Duty: Both Guard Duty players must declare themselves on the first night / start and vouch for each other as guaranteed Humans.',
                      fr: 'Garde (Guard Duty) : les deux Gardes doivent se déclarer dès le début pour se confirmer mutuellement comme Humains sûrs.',
                      ja: '留守番：2人の留守番はゲーム開始時に名乗り出て、お互いに確実な人間であることを証明し合います。',
                      it: 'Guardia (Guard Duty): entrambe le Guardie devono dichiararsi all’inizio per confermarsi a vicenda come Umani sicuri.',
                      es: 'Guardia (Guard Duty): ambos Guardias deben declararse al inicio para confirmarse mutuamente como Humanos seguros.',
                    })}
                  </li>
                  <li>
                    {tr(lang, {
                      de: 'Crew gewinnt: Alle Gnosia wurden per Abstimmung in den Kälteschlaf geschickt.',
                      en: 'Crew wins: All Gnosia have been voted into Cold Sleep.',
                      fr: 'L’Équipage gagne : tous les Gnosia ont été mis en Sommeil Cryogénique.',
                      ja: '乗員の勝利：すべてのグノーシアをコールドスリープさせました。',
                      it: 'Vince l’Equipaggio: tutti i Gnosia sono stati mandati in Criogenesi.',
                      es: 'Gana la Tripulación: todos los Gnosia han sido enviados a Sueño Criogénico.',
                    })}
                  </li>
                  <li>
                    {tr(lang, {
                      de: 'Gnosia gewinnen: Die Anzahl der lebenden Gnosia ist mindestens so groß wie die der lebenden Menschen.',
                      en: 'Gnosia win: Surviving Gnosia equal or outnumber the surviving humans.',
                      fr: 'Les Gnosia gagnent : les Gnosia actifs égalent ou dépassent les Humains restants.',
                      ja: 'グノーシアの勝利：生存するグノーシアの数が人間の数以上になる。',
                      it: 'Vincono i Gnosia: i Gnosia attivi eguagliano o superano gli Umani rimasti.',
                      es: 'Ganan los Gnosia: los Gnosia activos igualan o superan a los Humanos restantes.',
                    })}
                  </li>
                  {gnosiaPlayMode !== 'DIGITAL' && (
                    <li>
                      {tr(lang, {
                        de: 'Geheimrolle Phantomdieb: Zählt als Schutzengel zur Crew — als AC-Anhänger gewinnt er zusammen mit den Gnosia.',
                        en: 'Secret Phantom Thief: Wins with Crew as Guardian Angel, or wins alongside Gnosia as AC Follower.',
                        fr: 'Voleur Fantôme secret : gagne avec l’Équipage en Ange Gardien, ou avec les Gnosia en Adepte AC.',
                        ja: '秘密の怪盗：守護天使なら乗員陣営、AC主義者ならグノーシア陣営として勝利します。',
                        it: 'Ladro Fantasma segreto: vince con l’Equipaggio come Angelo Custode, o con i Gnosia come Seguace AC.',
                        es: 'Ladrón Fantasma secreto: gana con la Tripulación como Ángel Guardián, o con los Gnosia como Seguidor AC.',
                      })}
                    </li>
                  )}
                </ul>
              </section>
            </>
          ) : (
            <>
              {ROLE_ORDER.map((roleId) => {
                const role = ROLES[roleId];
                const isHighlighted = highlightedRole === roleId;
                const boxStyle = isHighlighted
                  ? 'pixel-box pixel-box-gold'
                  : role.teamKey === 'werewolf'
                  ? 'pixel-box pixel-box-crimson'
                  : 'pixel-box';

                return (
                  <article
                    key={roleId}
                    className={`${boxStyle} grid items-center gap-6 p-6 sm:grid-cols-12`}
                  >
                    <div className="mx-auto w-36 shrink-0 sm:col-span-4 sm:w-full">
                      <RoleCardArt roleId={roleId} />
                    </div>

                    <div className="flex flex-col justify-center sm:col-span-8">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="font-display text-2xl text-[#F3EFE6] sm:text-3xl">
                          {role.name[lang]}
                        </h3>
                        <span
                          className={`font-display text-sm sm:text-base ${
                            role.teamKey === 'werewolf' ? 'text-[#C93B34]' : 'text-[#D6B26E]'
                          }`}
                        >
                          {role.team[lang]}
                        </span>
                      </div>

                      <p className="mt-3 text-lg leading-relaxed text-[#E2DDD2] sm:text-xl">
                        {role.nightAction[lang]}
                      </p>
                    </div>
                  </article>
                );
              })}

              {/* Victory Conditions Reference */}
              <section className="pixel-box pixel-box-gold p-6 sm:p-7">
                <h3 className="font-display text-xl text-[#D6B26E] sm:text-2xl">
                  {copy.rolesWinConditions}
                </h3>
                <ul className="mt-4 space-y-3 text-lg leading-relaxed text-[#E2DDD2] sm:text-xl">
                  <li>{copy.winVillage}</li>
                  <li>{copy.winWerewolf}</li>
                  <li>{copy.winNoWolfFail}</li>
                  <li>{copy.winPeaceful}</li>
                </ul>
              </section>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
