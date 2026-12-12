import { ShieldCheck, Skull, Snowflake, Users, X } from 'lucide-react';
import { useEffect } from 'react';
import { GnosiaCycleLogEntry, GnosiaPlayer, Language } from '../types/game';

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

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0B1E38]/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'de' ? 'Crewstatus' : 'Crew Status'}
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
              <h2 className="font-display text-2xl font-bold text-[#0F2440]">
                {lang === 'de' ? 'Crewstatus' : 'Crew Status'}
              </h2>
              <p className="text-sm font-medium text-[#47607E]">
                {lang === 'de'
                  ? `${alive.length} aktiv · ${coldSleep.length} Kälteschlaf · ${eliminated.length} getötet`
                  : `${alive.length} active · ${coldSleep.length} Cold Sleep · ${eliminated.length} eliminated`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'de' ? 'Schließen' : 'Close'}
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
                {lang === 'de' ? `Aktiv (${alive.length})` : `Active (${alive.length})`}
              </span>
            </h3>
            {alive.length === 0 ? (
              <p className="mt-3 text-base text-[#566C87]">
                {lang === 'de' ? 'Keine aktiven Spieler.' : 'No active players.'}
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
                {lang === 'de'
                  ? `Im Kälteschlaf (${coldSleep.length})`
                  : `In Cold Sleep (${coldSleep.length})`}
              </span>
            </h3>
            {coldSleep.length === 0 ? (
              <p className="mt-3 text-base text-[#566C87]">
                {lang === 'de'
                  ? 'Bisher befindet sich niemand im Kälteschlaf.'
                  : 'Nobody is in Cold Sleep yet.'}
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
                {lang === 'de'
                  ? `Getötet / Eliminiert (${eliminated.length})`
                  : `Killed / Eliminated (${eliminated.length})`}
              </span>
            </h3>
            {eliminated.length === 0 ? (
              <p className="mt-3 text-base text-[#566C87]">
                {lang === 'de'
                  ? 'Bisher wurde niemand eliminiert.'
                  : 'Nobody has been eliminated yet.'}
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
                {lang === 'de' ? 'Verlauf' : 'History'}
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
