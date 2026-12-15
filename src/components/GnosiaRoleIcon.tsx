import { useId } from 'react';
import { GnosiaCardSelection } from '../services/gnosiaRoomService';
import { Language } from '../types/game';

export type GnosiaIconRole =
  | 'crew'
  | 'gnosia'
  | 'engineer'
  | 'doctor'
  | 'guardian_angel'
  | 'guard_duty'
  | 'ac_follower'
  | 'unknown';

export function mapCardSelectionToGnosiaIcon(
  cardRole: GnosiaCardSelection | 'unknown'
): GnosiaIconRole {
  switch (cardRole) {
    case 'werewolf':
      return 'gnosia';
    case 'fortune_teller':
      return 'engineer';
    case 'doctor':
      return 'doctor';
    case 'guardian_angel':
      return 'guardian_angel';
    case 'guard_duty':
      return 'guard_duty';
    case 'ac_follower':
      return 'ac_follower';
    case 'villager':
      return 'crew';
    default:
      return 'unknown';
  }
}

interface GnosiaRoleIconMeta {
  color: string;
  glow: string;
  label: Record<Language, string>;
}

const ROLE_META: Record<GnosiaIconRole, GnosiaRoleIconMeta> = {
  crew: {
    color: '#67D83B',
    glow: 'rgba(103, 216, 59, 0.28)',
    label: {
      de: 'Crew',
      en: 'Crew Member',
      fr: 'Équipage',
      ja: '乗員',
      it: 'Equipaggio',
      es: 'Tripulante',
    },
  },
  gnosia: {
    color: '#D90E38',
    glow: 'rgba(217, 14, 56, 0.34)',
    label: {
      de: 'Gnosia',
      en: 'Gnosia',
      fr: 'Gnosia',
      ja: 'グノーシア',
      it: 'Gnosia',
      es: 'Gnosia',
    },
  },
  engineer: {
    color: '#1B98E0',
    glow: 'rgba(27, 152, 224, 0.32)',
    label: {
      de: 'Ingenieur',
      en: 'Engineer',
      fr: 'Ingénieur',
      ja: 'エンジニア',
      it: 'Ingegnere',
      es: 'Ingeniero',
    },
  },
  doctor: {
    color: '#8878C3',
    glow: 'rgba(136, 120, 195, 0.34)',
    label: {
      de: 'Doktor',
      en: 'Doctor',
      fr: 'Docteur',
      ja: 'ドクター',
      it: 'Dottore',
      es: 'Doctor',
    },
  },
  guardian_angel: {
    color: '#F6A623',
    glow: 'rgba(246, 166, 35, 0.32)',
    label: {
      de: 'Schutzengel',
      en: 'Guardian Angel',
      fr: 'Ange Gardien',
      ja: '守護天使',
      it: 'Angelo Custode',
      es: 'Ángel Guardián',
    },
  },
  guard_duty: {
    color: '#38C946',
    glow: 'rgba(56, 201, 70, 0.34)',
    label: {
      de: 'Wachdienst',
      en: 'Guard Duty',
      fr: 'Garde',
      ja: '留守番',
      it: 'Guardia',
      es: 'Guardia',
    },
  },
  ac_follower: {
    color: '#C20A7E',
    glow: 'rgba(194, 10, 126, 0.34)',
    label: {
      de: 'AC-Anhänger',
      en: 'AC Follower',
      fr: 'Adepte AC',
      ja: 'AC主義者',
      it: 'Seguace AC',
      es: 'Seguidor AC',
    },
  },
  unknown: {
    color: '#475569',
    glow: 'rgba(56, 189, 248, 0.22)',
    label: {
      de: 'Nacht',
      en: 'Night',
      fr: 'Nuit',
      ja: '夜',
      it: 'Notte',
      es: 'Noche',
    },
  },
};

interface GnosiaRoleIconProps {
  role: GnosiaIconRole;
  variant?: 'card' | 'icon';
  showLabel?: boolean;
  lang?: Language;
  className?: string;
}

/**
 * Crisp vector Gnosia role emblems styled after the classic Gnosia role icons
 * (white-outlined vibrant flat sci-fi portraits for Digital Mode).
 */
export function GnosiaRoleIcon({
  role,
  variant = 'card',
  showLabel = false,
  lang = 'de',
  className = '',
}: GnosiaRoleIconProps) {
  const uid = useId().replace(/:/g, '');
  const meta = ROLE_META[role];

  const svgContent = (
    <svg
      viewBox="0 0 120 120"
      className={variant === 'icon' ? `block h-full w-full ${className}` : 'block h-full w-full'}
      role="img"
      aria-label={meta.label[lang]}
    >
      {/* 1. CREW MEMBER — Lime Green smiling silhouette */}
      {role === 'crew' && (
        <g stroke="#FFFFFF" strokeWidth="4.2" strokeLinejoin="round" strokeLinecap="round">
          {/* Neck + Head + Small Ears */}
          <path
            d="M46 95 L46 108 L74 108 L74 95 C85 90 92 78 93 66 C99 66 101 55 95 52 C95 27 81 12 60 12 C39 12 25 27 25 52 C19 55 21 66 27 66 C28 78 35 90 46 95 Z"
            fill="#67D83B"
          />
          {/* Eyes */}
          <rect x="42" y="54" width="6.5" height="10" rx="3.2" fill="#FFFFFF" stroke="none" />
          <rect x="71.5" y="54" width="6.5" height="10" rx="3.2" fill="#FFFFFF" stroke="none" />
          {/* Friendly Smile */}
          <path d="M47 77 Q60 88 73 77" fill="none" stroke="#FFFFFF" strokeWidth="4.5" />
        </g>
      )}

      {/* 2. GNOSIA — Crimson Red skull silhouette with Gnosia forehead emblem */}
      {role === 'gnosia' && (
        <g stroke="#FFFFFF" strokeWidth="4.2" strokeLinejoin="round" strokeLinecap="round">
          {/* Skull Silhouette with jaw teeth notches */}
          <path
            d="M27 56 C24 27 38 11 60 11 C82 11 96 27 93 56 C100 60 98 73 90 77 C86 84 82 88 79 92 L79 107 L69 107 L69 98 L63 98 L63 107 L57 107 L57 98 L51 98 L51 107 L41 107 L41 92 C38 88 34 84 30 77 C22 73 20 60 27 56 Z"
            fill="#D90E38"
          />
          {/* Forehead Gnosia Cross-in-Circle Emblem */}
          <circle cx="60" cy="34" r="14" fill="none" stroke="#FFFFFF" strokeWidth="3.8" />
          <line x1="60" y1="20" x2="60" y2="48" stroke="#FFFFFF" strokeWidth="3.6" />
          <line x1="46" y1="34" x2="74" y2="34" stroke="#FFFFFF" strokeWidth="3.6" />
          {/* Narrowed Angry Eyes */}
          <path d="M36 62 L51 67 L40 73 Z" fill="#FFFFFF" stroke="none" />
          <path d="M84 62 L69 67 L80 73 Z" fill="#FFFFFF" stroke="none" />
          {/* Small Skull Nose */}
          <path d="M60 73 L56.5 81 L63.5 81 Z" fill="#FFFFFF" stroke="none" />
        </g>
      )}

      {/* 3. ENGINEER — Cyan Blue head with sci-fi eye scanner visor & antenna */}
      {role === 'engineer' && (
        <g stroke="#FFFFFF" strokeWidth="4.2" strokeLinejoin="round" strokeLinecap="round">
          {/* Antenna on right side */}
          <path d="M95 54 L95 22" fill="none" stroke="#FFFFFF" strokeWidth="6.5" />
          <path d="M95 54 L95 23" fill="none" stroke="#1B98E0" strokeWidth="3.2" />
          <circle cx="95" cy="19" r="4.5" fill="#1B98E0" stroke="#FFFFFF" strokeWidth="3" />
          {/* Head & Neck */}
          <path
            d="M46 95 L46 108 L74 108 L74 95 C85 90 92 78 93 66 L93 52 C93 27 79 13 58 13 C37 13 24 27 24 52 C18 55 20 66 26 66 C27 78 35 90 46 95 Z"
            fill="#1B98E0"
          />
          {/* Left Eye */}
          <rect x="40" y="54" width="6.5" height="9.5" rx="3.2" fill="#FFFFFF" stroke="none" />
          {/* Right Sci-Fi Scanner Visor */}
          <rect x="58" y="47" width="38" height="23" rx="4" fill="#1B98E0" stroke="#FFFFFF" strokeWidth="4" />
          <rect x="65" y="53" width="16" height="11" rx="2" fill="#0B3B60" stroke="#FFFFFF" strokeWidth="2.8" />
          <circle cx="88" cy="58.5" r="2.8" fill="#FFFFFF" stroke="none" />
          {/* Smile */}
          <path d="M46 78 Q58 88 71 78" fill="none" stroke="#FFFFFF" strokeWidth="4.2" />
        </g>
      )}

      {/* 4. DOCTOR — Lavender Purple head with medical cap & white cross */}
      {role === 'doctor' && (
        <g stroke="#FFFFFF" strokeWidth="4.2" strokeLinejoin="round" strokeLinecap="round">
          {/* Head & Neck */}
          <path
            d="M46 95 L46 108 L74 108 L74 95 C85 90 92 78 93 66 C99 66 101 55 95 52 C95 27 81 13 60 13 C39 13 25 27 25 52 C19 55 21 66 27 66 C28 78 35 90 46 95 Z"
            fill="#8878C3"
          />
          {/* Headband Line */}
          <path d="M26 42 Q60 36 94 42" fill="none" stroke="#FFFFFF" strokeWidth="3.8" />
          {/* Medical Cross Circle Badge on Forehead */}
          <circle cx="60" cy="30" r="15" fill="#8878C3" stroke="#FFFFFF" strokeWidth="4" />
          <path d="M60 21 V39 M51 30 H69" stroke="#FFFFFF" strokeWidth="5.2" strokeLinecap="butt" />
          {/* Eyes */}
          <rect x="42" y="56" width="6.5" height="9.5" rx="3.2" fill="#FFFFFF" stroke="none" />
          <rect x="71.5" y="56" width="6.5" height="9.5" rx="3.2" fill="#FFFFFF" stroke="none" />
          {/* Calm Smile */}
          <path d="M48 78 Q60 88 72 78" fill="none" stroke="#FFFFFF" strokeWidth="4.2" />
        </g>
      )}

      {/* 5. GUARDIAN ANGEL — Golden Amber halo-hat, curved visor & mini angel wings */}
      {role === 'guardian_angel' && (
        <g stroke="#FFFFFF" strokeWidth="4.2" strokeLinejoin="round" strokeLinecap="round">
          {/* Cute Little Angel Wing Tips flanking the chin/neck */}
          <path
            d="M43 85 L22 79 C17 85 21 95 29 97 L46 97 Z"
            fill="#F6A623"
          />
          <path
            d="M77 85 L98 79 C103 85 99 95 91 97 L74 97 Z"
            fill="#F6A623"
          />
          {/* Head & Chin */}
          <path
            d="M46 92 L46 105 L74 105 L74 92 C85 87 91 74 92 58 L28 58 C29 74 35 87 46 92 Z"
            fill="#F6A623"
          />
          {/* Dome Hat / Halo Crown + Wide Brim */}
          <path
            d="M32 41 C34 21 45 14 60 14 C75 14 86 21 88 41 Z"
            fill="#F6A623"
          />
          <path
            d="M17 48 C17 39 36 35 60 35 C84 35 103 39 103 48 C103 55 84 60 60 60 C36 60 17 55 17 48 Z"
            fill="#F6A623"
          />
          {/* Horizontal Visor Band */}
          <path d="M31 59 Q60 65 89 59" fill="none" stroke="#FFFFFF" strokeWidth="3.6" />
          {/* Warm Smile */}
          <path d="M47 73 Q60 84 73 73" fill="none" stroke="#FFFFFF" strokeWidth="4.4" />
        </g>
      )}

      {/* 5b. GUARD DUTY — Vibrant Green crew head with signature double hair tuft */}
      {role === 'guard_duty' && (
        <g stroke="#FFFFFF" strokeWidth="4.2" strokeLinejoin="round" strokeLinecap="round">
          {/* Neck + Head + Small Ears + Twin Spiky Hair Tufts */}
          <path
            d="M46 95 L46 108 L74 108 L74 95 C85 90 92 78 93 66 C99 66 101 55 95 52 C95 36 88 23 77 18 C75 11 69 9 63 15 C56 8 46 10 44 20 C33 25 25 37 25 52 C19 55 21 66 27 66 C28 78 35 90 46 95 Z"
            fill="#38C946"
          />
          {/* Forehead Hair Bang Curve */}
          <path d="M43 22 C49 34 62 35 67 23" fill="none" stroke="#FFFFFF" strokeWidth="3.8" />
          {/* Eyes */}
          <rect x="42" y="55" width="6.5" height="10" rx="3.2" fill="#FFFFFF" stroke="none" />
          <rect x="71.5" y="55" width="6.5" height="10" rx="3.2" fill="#FFFFFF" stroke="none" />
          {/* Confident Smile */}
          <path d="M47 77 Q60 88 73 77" fill="none" stroke="#FFFFFF" strokeWidth="4.5" />
        </g>
      )}

      {/* 6. AC FOLLOWER — Vivid Magenta head with Gnosia forehead mark & mischievous grin */}
      {role === 'ac_follower' && (
        <g stroke="#FFFFFF" strokeWidth="4.2" strokeLinejoin="round" strokeLinecap="round">
          {/* Head & Neck */}
          <path
            d="M46 95 L46 108 L74 108 L74 95 C85 90 92 78 93 66 C99 66 101 55 95 52 C95 27 81 12 60 12 C39 12 25 27 25 52 C19 55 21 66 27 66 C28 78 35 90 46 95 Z"
            fill="#C20A7E"
          />
          {/* Forehead Gnosia Cross-in-Circle Emblem */}
          <circle cx="60" cy="34" r="13.5" fill="none" stroke="#FFFFFF" strokeWidth="3.6" />
          <line x1="60" y1="20.5" x2="60" y2="47.5" stroke="#FFFFFF" strokeWidth="3.4" />
          <line x1="46.5" y1="34" x2="73.5" y2="34" stroke="#FFFFFF" strokeWidth="3.4" />
          {/* Mischievous Eyes */}
          <circle cx="44" cy="58" r="4.2" fill="#FFFFFF" stroke="none" />
          <circle cx="76" cy="58" r="4.2" fill="#FFFFFF" stroke="none" />
          {/* Wide Devilish Grin */}
          <path
            d="M42 73 Q60 77 78 73 Q72 88 60 88 Q48 88 42 73 Z"
            fill="#690644"
            stroke="#FFFFFF"
            strokeWidth="3.5"
          />
        </g>
      )}

      {/* 7. UNKNOWN / NIGHTFALL */}
      {role === 'unknown' && (
        <g stroke="#FFFFFF" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
          <circle cx="60" cy="60" r="44" fill="#1E3A5F" />
          <path
            d="M48 47 C48 39 53 34 61 34 C69 34 74 39 74 46 C74 52 70 55 64 58 C61 60 60 62 60 67"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="6.5"
          />
          <circle cx="60" cy="80" r="4.5" fill="#FFFFFF" stroke="none" />
        </g>
      )}
    </svg>
  );

  if (variant === 'icon') {
    return svgContent;
  }

  return (
    <div
      className={`relative flex aspect-square flex-col items-center justify-center overflow-hidden select-none bg-[#0D1B30] p-2.5 ${className}`}
      style={{
        boxShadow: `inset 0 0 28px ${meta.glow}`,
        border: `2px solid ${meta.color}`,
      }}
    >
      {/* Subtle Gnosia sci-fi horizontal scanline overlay */}
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'repeating-linear-gradient(0deg, rgba(255,255,255,0.22) 0px, rgba(255,255,255,0.22) 1px, transparent 1px, transparent 5px)',
        }}
        aria-hidden="true"
      />
      {/* Corner accent glow */}
      <div
        className="pointer-events-none absolute -top-6 -right-6 h-16 w-16 rounded-full blur-xl"
        style={{ backgroundColor: meta.color, opacity: 0.35 }}
        aria-hidden="true"
      />
      <div className={`relative z-10 w-full ${showLabel ? 'max-w-[78%]' : 'max-w-[88%]'}`} data-icon-uid={uid}>
        {svgContent}
      </div>
      {showLabel && (
        <span
          className="relative z-10 mt-1.5 truncate px-2 py-0.5 font-display text-xs font-bold tracking-wide text-white"
          style={{ backgroundColor: meta.color }}
        >
          {meta.label[lang]}
        </span>
      )}
    </div>
  );
}
