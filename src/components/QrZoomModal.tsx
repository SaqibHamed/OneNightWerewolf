import { Check, Copy, QrCode, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Language } from '../types/game';

interface QrZoomModalProps {
  open: boolean;
  qrDataUrl: string;
  joinUrl: string;
  lang: Language;
  theme?: 'gnosia' | 'onw';
  onClose: () => void;
}

export function QrZoomModal({
  open,
  qrDataUrl,
  joinUrl,
  lang,
  theme = 'gnosia',
  onClose,
}: QrZoomModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      setCopied(false);
    }
  }, [open]);

  if (!open || !qrDataUrl) return null;

  const isGnosia = theme === 'gnosia';

  const handleCopy = () => {
    if (!joinUrl || typeof navigator === 'undefined') return;
    navigator.clipboard
      ?.writeText(joinUrl)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => {});
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'de' ? 'Vergrößerter QR-Code' : 'Enlarged QR Code'}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`pixel-box relative flex w-full max-w-[540px] flex-col items-center p-6 text-center sm:p-8 ${
          isGnosia ? 'pixel-box-blue' : 'pixel-box-gold'
        }`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={lang === 'de' ? 'Schließen' : 'Close'}
          className="pixel-btn absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center p-0"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        <div
          className={`inline-flex items-center gap-2 font-display text-xl font-bold sm:text-2xl ${
            isGnosia ? 'text-[#0F2440]' : 'text-[#F3EFE6]'
          }`}
        >
          <QrCode
            className={`h-6 w-6 ${isGnosia ? 'text-[#0284C7]' : 'text-[#D6B26E]'}`}
            aria-hidden="true"
          />
          <span>{lang === 'de' ? 'Per Handy beitreten' : 'Join on Phone'}</span>
        </div>

        <div
          className={`mt-5 border-4 bg-white p-3.5 shadow-md sm:p-4 ${
            isGnosia ? 'border-[#0284C7]/60' : 'border-[#D6B26E]'
          }`}
        >
          <img
            src={qrDataUrl}
            alt={lang === 'de' ? 'Vergrößerter Beitritts-QR-Code' : 'Enlarged Join QR Code'}
            className="h-[min(72vw,380px)] w-[min(72vw,380px)] object-contain"
          />
        </div>

        {joinUrl && (
          <div className="mt-5 w-full space-y-2.5">
            <div
              className={`text-xs font-bold uppercase tracking-wider ${
                isGnosia ? 'text-[#475569]' : 'text-[#D6B26E]'
              }`}
            >
              {lang === 'de' ? 'Beitritts-URL' : 'Join URL'}
            </div>

            <div
              className={`select-all break-all border-2 px-3.5 py-2.5 font-mono text-sm font-semibold sm:text-base ${
                isGnosia
                  ? 'border-[#0284C7]/35 bg-[#F8FAFC] text-[#0F2440]'
                  : 'border-[#D6B26E]/45 bg-[#0E1422] text-[#F3EFE6]'
              }`}
            >
              {joinUrl}
            </div>

            <button
              type="button"
              onClick={handleCopy}
              className={`pixel-btn inline-flex min-h-[48px] w-full items-center justify-center gap-2 px-4 py-2 text-base font-bold ${
                isGnosia ? 'pixel-btn-cyan' : 'pixel-btn-gold'
              }`}
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>{lang === 'de' ? 'Beitritts-URL kopiert!' : 'Join URL copied!'}</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>{lang === 'de' ? 'Beitritts-URL kopieren' : 'Copy Join URL'}</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
