import { X } from 'lucide-react';
import { useEffect } from 'react';
import { getDeckComposition, ROLE_ORDER, ROLES, UI_COPY } from '../data/gameData';
import { Language } from '../types/game';
import { CardLayoutDiagram } from './CardLayoutDiagram';

interface LayoutModalProps {
  open: boolean;
  playerCount: number;
  lang: Language;
  onClose: () => void;
}

export function LayoutModal({ open, playerCount, lang, onClose }: LayoutModalProps) {
  const copy = UI_COPY[lang];
  const deck = getDeckComposition(playerCount);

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#05080F]/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="layout-modal-title"
      onClick={onClose}
    >
      <div
        className="pixel-box pixel-box-gold w-full max-w-2xl p-7 shadow-2xl sm:p-9"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b-2 border-[#E5D6B3]/16 pb-5">
          <div>
            <p className="font-mono text-sm tabular-nums text-[#D6B26E] sm:text-base">
              {deck.playerCount} {copy.playersUnit} · {deck.totalCards} {copy.cardsTotalLabel}
            </p>
            <h2
              id="layout-modal-title"
              className="mt-1 font-display text-2xl text-[#F3EFE6] sm:text-3xl"
            >
              {copy.layoutHeading}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.close}
            className="pixel-btn flex h-12 w-12 items-center justify-center text-[#F3EFE6]"
          >
            <X className="h-6 w-6 text-[#D6B26E]" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-6">
          <CardLayoutDiagram playerCount={playerCount} lang={lang} />
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t-2 border-[#E5D6B3]/16 pt-5 text-base text-[#E2DDD2] sm:text-lg">
          {ROLE_ORDER.map((roleId) => (
            <span key={roleId}>
              <strong className="font-mono tabular-nums text-[#D6B26E]">
                {deck.counts[roleId]}×
              </strong>{' '}
              {ROLES[roleId].name[lang]}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
