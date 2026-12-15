import { ShieldCheck, Skull, Snowflake, Users, X } from 'lucide-react';
import { useEffect } from 'react';
import { GnosiaCycleLogEntry, GnosiaPlayer, Language } from '../types/game';
import { tr } from '../utils/i18n';

interface CrewStatusDrawerProps {
  open: boolean;
  lang: Language;
  players: GnosiaPlayer[];
  cycleLog: GnosiaCycleLogEntry[];
  onClose: () => void;
}

export function CrewStatusDrawer({
  open,
  lang,
  players,
  cycleLog,
  onClose,
}: CrewStatusDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const alive = players.filter((p) => p.status === 'ALIVE');
  const coldSleep = players.filter((p) => p.status === 'COLD_SLEEP');
  const eliminated = players.filter((p) => p.status === 'ELIMINATED');

  const drawerTitle = tr(lang, {
    de: 'Crewstatus',
    en: 'Crew Status',
    fr: 'Statut de l’équipage',
    ja: '乗員ステータス',
    it: 'Stato equipaggio',
    es: 'Estado de tripulación',
  });

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0B1E38]/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={drawerTitle}
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-xl flex-col border-l-2 border-[#0284C7]/45 bg-[#F4FAFF] text-[#0F2440] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b-2 border-[#0284C7]/20 px-6 py-5">
          <div className="flex items-center gap-3">
            <Users className="h-6 w-6 text-[#0284C7]" aria-hidden="true" />
            <div>
              <h2 className="font-display text-2xl font-bold text-[#0F2440]">{drawerTitle}</h2>
              <p className="text-sm font-medium text-[#47607E]">
                {tr(lang, {
                  de: `${alive.length} aktiv · ${coldSleep.length} Kälteschlaf · ${eliminated.length} getötet`,
                  en: `${alive.length} active · ${coldSleep.length} Cold Sleep · ${eliminated.length} eliminated`,
                  fr: `${alive.length} actifs · ${coldSleep.length} Sommeil Cryo · ${eliminated.length} éliminés`,
                  ja: `生存 ${alive.length} · コールドスリープ ${coldSleep.length} · 消失 ${eliminated.length}`,
                  it: `${alive.length} attivi · ${coldSleep.length} Criogenesi · ${eliminated.length} eliminati`,
                  es: `${alive.length} activos · ${coldSleep.length} Sueño Crio · ${eliminated.length} eliminados`,
                })}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={tr(lang, {
              de: 'Schließen',
              en: 'Close',
              fr: 'Fermer',
              ja: '閉じる',
              it: 'Chiudi',
              es: 'Cerrar',
            })}
            className="pixel-btn inline-flex h-11 w-11 items-center justify-center"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6">
          {/* Active Crew */}
          <section className="pixel-box pixel-box-blue p-5">
            <h3 className="flex items-center gap-2.5 font-display text-xl font-bold text-[#0284C7]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              <span>
                {tr(lang, {
                  de: `Aktiv (${alive.length})`,
                  en: `Active (${alive.length})`,
                  fr: `Actifs (${alive.length})`,
                  ja: `生存 (${alive.length})`,
                  it: `Attivi (${alive.length})`,
                  es: `Activos (${alive.length})`,
                })}
              </span>
            </h3>
            {alive.length === 0 ? (
              <p className="mt-3 text-base text-[#566C87]">
                {tr(lang, {
                  de: 'Keine aktiven Spieler.',
                  en: 'No active players.',
                  fr: 'Aucun joueur actif.',
                  ja: '生存しているプレイヤーはいません。',
                  it: 'Nessun giocatore attivo.',
                  es: 'No hay jugadores activos.',
                })}
              </p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2.5">
                {alive.map((p) => (
                  <span
                    key={p.id}
                    className="gnosia-chip-alive border-2 px-4 py-2 text-lg font-bold"
                  >
                    {p.name}
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* Cold Sleep */}
          <section className="pixel-box p-5">
            <h3 className="flex items-center gap-2.5 font-display text-xl font-bold text-[#0369A1]">
              <Snowflake className="h-5 w-5" aria-hidden="true" />
              <span>
                {tr(lang, {
                  de: `Im Kälteschlaf (${coldSleep.length})`,
                  en: `In Cold Sleep (${coldSleep.length})`,
                  fr: `En Sommeil Cryogénique (${coldSleep.length})`,
                  ja: `コールドスリープ中 (${coldSleep.length})`,
                  it: `In Criogenesi (${coldSleep.length})`,
                  es: `En Sueño Criogénico (${coldSleep.length})`,
                })}
              </span>
            </h3>
            {coldSleep.length === 0 ? (
              <p className="mt-3 text-base text-[#566C87]">
                {tr(lang, {
                  de: 'Bisher befindet sich niemand im Kälteschlaf.',
                  en: 'Nobody is in Cold Sleep yet.',
                  fr: 'Personne n’est encore en Sommeil Cryogénique.',
                  ja: 'まだ誰もコールドスリープに入っていません。',
                  it: 'Nessuno è ancora in Criogenesi.',
                  es: 'Nadie está en Sueño Criogénico todavía.',
                })}
              </p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2.5">
                {coldSleep.map((p) => (
                  <span
                    key={p.id}
                    className="gnosia-chip-cold inline-flex items-center gap-2 border-2 px-4 py-2 text-lg font-bold"
                  >
                    <Snowflake className="h-4 w-4" aria-hidden="true" />
                    <span>{p.name}</span>
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* Eliminated / Killed */}
          <section className="pixel-box pixel-box-crimson p-5">
            <h3 className="flex items-center gap-2.5 font-display text-xl font-bold text-[#C93B34]">
              <Skull className="h-5 w-5" aria-hidden="true" />
              <span>
                {tr(lang, {
                  de: `Getötet / Eliminiert (${eliminated.length})`,
                  en: `Killed / Eliminated (${eliminated.length})`,
                  fr: `Éliminés (${eliminated.length})`,
                  ja: `消失 (${eliminated.length})`,
                  it: `Eliminati (${eliminated.length})`,
                  es: `Eliminados (${eliminated.length})`,
                })}
              </span>
            </h3>
            {eliminated.length === 0 ? (
              <p className="mt-3 text-base text-[#566C87]">
                {tr(lang, {
                  de: 'Bisher wurde niemand eliminiert.',
                  en: 'Nobody has been eliminated yet.',
                  fr: 'Personne n’a encore été éliminé.',
                  ja: 'まだ誰も消失していません。',
                  it: 'Nessuno è stato ancora eliminato.',
                  es: 'Nadie ha sido eliminado todavía.',
                })}
              </p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2.5">
                {eliminated.map((p) => (
                  <span
                    key={p.id}
                    className="gnosia-chip-dead inline-flex items-center gap-2 border-2 px-4 py-2 text-lg font-bold"
                  >
                    <Skull className="h-4 w-4" aria-hidden="true" />
                    <span>{p.name}</span>
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* Chronological Event Log */}
          {cycleLog.length > 0 && (
            <section className="pixel-box p-5">
              <h3 className="font-display text-lg font-bold text-[#0F2440]">
                {tr(lang, {
                  de: 'Verlauf',
                  en: 'History',
                  fr: 'Historique',
                  ja: '履歴',
                  it: 'Cronologia',
                  es: 'Historial',
                })}
              </h3>
              <ul className="mt-3 space-y-2 text-base text-[#2D4360]">
                {cycleLog.map((entry, idx) => (
                  <li key={idx} className="border-b border-[#0284C7]/15 pb-2 last:border-b-0">
                    {entry.text}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
