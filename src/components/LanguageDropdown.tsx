import { Check, ChevronDown, Globe } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Language } from '../types/game';
import { SUPPORTED_LANGUAGES, tr } from '../utils/i18n';

interface LanguageDropdownProps {
  lang: Language;
  onSelectLang: (lang: Language) => void;
  variant?: 'default' | 'compact';
  tone?: 'onw' | 'gnosia';
}

export function LanguageDropdown({
  lang,
  onSelectLang,
  variant = 'default',
  tone = 'onw',
}: LanguageDropdownProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      clearCloseTimer();
    };
  }, []);

  const handleMouseEnter = () => {
    clearCloseTimer();
    setOpen(true);
  };

  const handleMouseLeave = () => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
    }, 150);
  };

  const ariaLabel = tr(lang, {
    de: 'Sprache auswählen',
    en: 'Select language',
    fr: 'Choisir la langue',
    ja: '言語を選択',
    it: 'Seleziona la lingua',
    es: 'Seleccionar idioma',
  });

  const isCompact = variant === 'compact';
  const isGnosia = tone === 'gnosia';

  return (
    <div
      ref={containerRef}
      className="relative"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <button
        type="button"
        onClick={() => {
          clearCloseTimer();
          setOpen((prev) => !prev);
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={ariaLabel}
        title={ariaLabel}
        className={
          isCompact
            ? 'pixel-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold whitespace-nowrap'
            : 'pixel-btn inline-flex h-13 items-center justify-center gap-1.5 px-3.5 font-display text-sm font-bold whitespace-nowrap'
        }
      >
        <Globe
          className={
            isCompact
              ? `h-3.5 w-3.5 shrink-0 ${isGnosia ? 'text-[#0284C7]' : 'text-[#D6B26E]'}`
              : `h-4 w-4 shrink-0 ${isGnosia ? 'text-[#0284C7]' : 'text-[#D6B26E]'}`
          }
          aria-hidden="true"
        />
        <span>{lang.toUpperCase()}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={ariaLabel}
          className="absolute right-0 top-full z-50 pt-2"
        >
          <div
            className={`pixel-box min-w-[172px] p-1.5 shadow-xl ${
              isGnosia ? 'pixel-box-cyan' : 'pixel-box-gold'
            }`}
          >
            {SUPPORTED_LANGUAGES.map((option) => {
              const active = option.code === lang;
              return (
                <button
                  key={option.code}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  onClick={() => {
                    onSelectLang(option.code);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm font-bold transition-colors ${
                    isGnosia
                      ? active
                        ? 'bg-[#0284C7]/15 text-[#0369A1]'
                        : 'text-[#0F2440] hover:bg-[#0284C7]/10'
                      : active
                      ? 'bg-[#D6B26E]/20 text-[#FDE68A]'
                      : 'text-[#F3EFE6] hover:bg-[#1C2842]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <span
                      className={`font-display text-xs tracking-wider ${
                        isGnosia
                          ? active
                            ? 'text-[#0284C7]'
                            : 'text-[#4B6B8A]'
                          : active
                          ? 'text-[#D6B26E]'
                          : 'text-[#9AA6BC]'
                      }`}
                    >
                      {option.shortLabel}
                    </span>
                    <span>{option.nativeName}</span>
                  </span>
                  {active && (
                    <Check
                      className={`h-4 w-4 shrink-0 ${
                        isGnosia ? 'text-[#0284C7]' : 'text-[#D6B26E]'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
