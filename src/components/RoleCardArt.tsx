import { useId } from 'react';
import { RoleId } from '../types/game';

export type CardArtId = RoleId | 'unknown';

interface RoleCardArtProps {
  roleId: CardArtId;
  showFooterBar?: boolean;
  className?: string;
}

const FOOTER_LABELS: Record<CardArtId, { jp: string; caption: string; isWolf?: boolean }> = {
  fortune_teller: { jp: '占い師', caption: '狼か人間かを占えます' },
  werewolf: { jp: '人狼', caption: '村人を欺きましょう', isWolf: true },
  phantom_thief: { jp: '怪盗', caption: '人物カードを交換できます' },
  villager: { jp: '村人', caption: '狼の嘘を見破りましょう' },
  unknown: { jp: '？？', caption: '？？？？？？？？？？' },
};

/**
 * High-fidelity recreation of Akihisa Okui's original blocky pixel-art cards
 * with soft drop-shadow cutout depth, pixelated sky tiles, glossy SIDE starburst,
 * and authentic Japanese card captions.
 */
export function RoleCardArt({
  roleId,
  showFooterBar = true,
  className = '',
}: RoleCardArtProps) {
  const uid = useId().replace(/:/g, '');
  const isWolf = roleId === 'werewolf';
  const info = FOOTER_LABELS[roleId];

  const starPoints = (() => {
    const pts: string[] = [];
    const cx = 44;
    const cy = 44;
    const spikes = 18;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? 35 : 28;
      const a = (i * Math.PI) / spikes - Math.PI / 2;
      pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
    }
    return pts.join(' ');
  })();

  // Subtle pixelated sky tile pattern
  const skyTiles = [
    { x: 0, y: 0, w: 30, h: 30, o: 0.14 },
    { x: 60, y: 0, w: 30, h: 30, o: 0.1 },
    { x: 150, y: 0, w: 30, h: 30, o: 0.12 },
    { x: 30, y: 30, w: 30, h: 30, o: 0.08 },
    { x: 120, y: 30, w: 30, h: 30, o: 0.14 },
    { x: 210, y: 30, w: 30, h: 30, o: 0.11 },
    { x: 0, y: 60, w: 30, h: 30, o: 0.1 },
    { x: 90, y: 60, w: 30, h: 30, o: 0.12 },
    { x: 180, y: 60, w: 30, h: 30, o: 0.09 },
    { x: 60, y: 120, w: 30, h: 30, o: 0.08 },
    { x: 150, y: 120, w: 30, h: 30, o: 0.1 },
    { x: 30, y: 150, w: 30, h: 30, o: 0.09 },
  ];

  return (
    <div
      className={`relative overflow-hidden select-none bg-[#07080B] ${className}`}
      style={{ aspectRatio: '3 / 4' }}
    >
      <svg
        viewBox="0 0 240 320"
        className="block h-full w-full"
        role="img"
        aria-label={`${info.jp} — ${info.caption}`}
      >
        <defs>
          <filter id={`drop-${uid}`} x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="4" dy="6" stdDeviation="4" floodColor="#000000" floodOpacity="0.58" />
          </filter>
          <linearGradient id={`sky-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={isWolf ? '#0E2448' : '#217DA6'} />
            <stop offset="65%" stopColor={isWolf ? '#18406E' : '#40A9CE'} />
            <stop offset="100%" stopColor={isWolf ? '#0C1F38' : '#53BCD6'} />
          </linearGradient>
          <linearGradient id={`orb-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="50%" stopColor="#CBEFF8" />
            <stop offset="100%" stopColor="#72B9D6" />
          </linearGradient>
          <linearGradient id={`badgeGloss-${uid}`} x1="0" y1="0" x2="0.7" y2="0.8">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.45" />
            <stop offset="48%" stopColor="#FFFFFF" stopOpacity="0.08" />
            <stop offset="52%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Sky Gradient + Pixel Grid Tiles */}
        <rect x="0" y="0" width="240" height="266" fill={`url(#sky-${uid})`} />
        <g shapeRendering="crispEdges">
          {skyTiles.map((t, idx) => (
            <rect
              key={idx}
              x={t.x}
              y={t.y}
              width={t.w}
              height={t.h}
              fill={isWolf ? '#2B5B8C' : '#125372'}
              fillOpacity={t.o}
            />
          ))}
        </g>

        {isWolf ? (
          <g shapeRendering="crispEdges">
            {/* Yellow Pixel Moon top-right */}
            <rect x="166" y="0" width="74" height="58" fill="#E3EC74" />
            <rect x="156" y="8" width="10" height="42" fill="#E3EC74" />
            <rect x="174" y="58" width="66" height="10" fill="#E3EC74" />
            <rect x="198" y="18" width="42" height="8" fill="#465E70" />
            <rect x="210" y="26" width="30" height="6" fill="#2A4052" />
            {/* Dark night house silhouettes */}
            <rect x="154" y="168" width="46" height="58" fill="#13222E" />
            <rect x="164" y="158" width="26" height="10" fill="#13222E" />
            <rect x="198" y="178" width="42" height="48" fill="#192B38" />
            {/* Night horizon hills */}
            <rect x="0" y="226" width="240" height="42" fill="#070A10" />
            <ellipse cx="120" cy="264" rx="95" ry="18" fill="#8C6D32" opacity="0.6" />
          </g>
        ) : (
          <g shapeRendering="crispEdges">
            {/* Pixel clouds */}
            <rect x="0" y="76" width="84" height="10" fill="#3B5966" opacity="0.55" />
            <rect x="190" y="54" width="50" height="10" fill="#3B5966" opacity="0.5" />
            {/* Distant village house & rolling green grass */}
            <rect x="184" y="172" width="46" height="46" fill="#232A29" />
            <rect x="194" y="162" width="26" height="10" fill="#232A29" />
            <rect x="0" y="216" width="240" height="50" fill="#36943C" />
            <ellipse cx="120" cy="256" rx="135" ry="22" fill="#779540" />
          </g>
        )}

        {/* Translucent Rounded Inner Frame matching Akihisa Okui original cards */}
        <rect
          x="14"
          y="16"
          width="212"
          height="232"
          rx="12"
          fill={isWolf ? 'rgba(30, 74, 122, 0.18)' : 'rgba(170, 232, 245, 0.22)'}
          stroke={isWolf ? 'rgba(14, 30, 56, 0.65)' : 'rgba(20, 96, 128, 0.45)'}
          strokeWidth="6"
        />

        {/* Glossy Jagged Starburst SIDE Badge (Top Left) */}
        <g filter={`url(#drop-${uid})`}>
          <polygon
            points={starPoints}
            fill={isWolf ? '#DE332C' : '#F3E82F'}
            stroke={isWolf ? '#911B16' : '#B8AE15'}
            strokeWidth="1.5"
          />
          <polygon points={starPoints} fill={`url(#badgeGloss-${uid})`} />
          <text
            x="44"
            y="43"
            textAnchor="middle"
            fill="#111111"
            fontSize="18"
            fontWeight="900"
            fontFamily="DotGothic16, monospace"
          >
            {isWolf ? '狼' : '人間'}
          </text>
          <text
            x="44"
            y="59"
            textAnchor="middle"
            fill="#111111"
            fontSize="12"
            fontWeight="900"
            fontFamily="DotGothic16, monospace"
          >
            SIDE
          </text>
        </g>

        {/* CHUNKY BLOCKY CHARACTER SPRITES WITH SOFT CUTOUT DROP SHADOW */}
        <g filter={`url(#drop-${uid})`} shapeRendering="crispEdges">
          {/* 1. SORCERER / ZAUBERER (占い師) */}
          {roleId === 'fortune_teller' && (
            <g transform="translate(56, 36)">
              {/* Wizard Pointed Hood */}
              <rect x="28" y="8" width="10" height="10" fill="#120E16" />
              <rect x="38" y="0" width="54" height="14" fill="#6F318C" />
              <rect x="26" y="14" width="78" height="16" fill="#803BA1" />
              <rect x="18" y="10" width="12" height="10" fill="#F0C6E6" />
              <rect x="34" y="30" width="78" height="14" fill="#682D82" />
              {/* Checkered Pink Hood Trim */}
              <rect x="52" y="44" width="60" height="10" fill="#F4CCEA" />
              <rect x="64" y="44" width="12" height="10" fill="#7D3B9E" />
              <rect x="88" y="44" width="12" height="10" fill="#7D3B9E" />
              {/* Faceless Dark Hood Interior */}
              <rect x="54" y="54" width="52" height="28" fill="#101D1A" />
              <rect x="38" y="54" width="16" height="28" fill="#5D2676" />
              {/* Purple Cloak Torso */}
              <rect x="26" y="82" width="90" height="46" fill="#773896" />
              <rect x="18" y="104" width="104" height="32" fill="#692E87" />
              {/* Sleeves & Dark Hands */}
              <rect x="26" y="120" width="10" height="24" fill="#F4CCEA" />
              <rect x="106" y="120" width="10" height="24" fill="#F4CCEA" />
              <rect x="36" y="124" width="20" height="18" fill="#12211D" />
              <rect x="86" y="124" width="20" height="18" fill="#12211D" />
              {/* Glowing Square Crystal Orb */}
              <rect x="56" y="102" width="32" height="32" fill={`url(#orb-${uid})`} />
              <rect x="74" y="104" width="10" height="10" fill="#FFFFFF" />
              {/* Lower Checkered Robe */}
              <rect x="24" y="144" width="94" height="62" fill="#7B3B9B" />
              <rect x="34" y="156" width="14" height="14" fill="#63297F" />
              <rect x="62" y="166" width="14" height="14" fill="#63297F" />
              <rect x="88" y="152" width="14" height="14" fill="#63297F" />
              <rect x="48" y="182" width="14" height="14" fill="#63297F" />
              {/* Bottom Checkered Hem */}
              <rect x="10" y="206" width="114" height="10" fill="#F4CCEA" />
              <rect x="24" y="206" width="14" height="10" fill="#461B5C" />
              <rect x="52" y="206" width="14" height="10" fill="#461B5C" />
              <rect x="80" y="206" width="14" height="10" fill="#461B5C" />
              <rect x="106" y="206" width="12" height="10" fill="#461B5C" />
              <rect x="10" y="216" width="114" height="8" fill="#9E4C88" />
            </g>
          )}

          {/* 2. WEREWOLF / WERWOLF (人狼) */}
          {roleId === 'werewolf' && (
            <g transform="translate(34, 48)">
              {/* Curly Wolf Tail */}
              <rect x="0" y="104" width="18" height="44" fill="#4D3922" />
              <rect x="10" y="96" width="24" height="16" fill="#3B2C1A" />
              <rect x="14" y="138" width="26" height="18" fill="#6B4D2B" />
              <rect x="34" y="142" width="20" height="14" fill="#3B2C1A" />
              {/* Left Raised Arm + Claws */}
              <rect x="26" y="38" width="26" height="14" fill="#E6E4D4" />
              <rect x="26" y="52" width="26" height="36" fill="#35341B" />
              <rect x="44" y="72" width="24" height="24" fill="#282713" />
              {/* Right Raised Arm + Claws */}
              <rect x="138" y="38" width="26" height="14" fill="#E6E4D4" />
              <rect x="138" y="52" width="26" height="36" fill="#35341B" />
              <rect x="122" y="72" width="24" height="24" fill="#282713" />
              {/* Wolf Ears */}
              <rect x="64" y="0" width="16" height="24" fill="#242312" />
              <rect x="104" y="0" width="16" height="24" fill="#242312" />
              {/* Wolf Head & Snout */}
              <rect x="60" y="20" width="66" height="58" fill="#35341B" />
              <rect x="122" y="42" width="20" height="22" fill="#4B4A26" />
              <rect x="132" y="60" width="10" height="8" fill="#F4F2EA" />
              {/* Glowing Red Pixel Eyes */}
              <rect x="74" y="38" width="20" height="10" fill="#E52D27" />
              <rect x="108" y="38" width="14" height="10" fill="#E52D27" />
              {/* Blue Overalls */}
              <rect x="58" y="78" width="70" height="88" fill="#25457D" />
              <rect x="66" y="74" width="14" height="14" fill="#3159A0" />
              <rect x="106" y="74" width="14" height="14" fill="#3159A0" />
              {/* White Square Buttons */}
              <rect x="74" y="102" width="10" height="10" fill="#EFECE4" />
              <rect x="104" y="102" width="10" height="10" fill="#EFECE4" />
              {/* Legs & Paws */}
              <rect x="56" y="166" width="24" height="34" fill="#3A3C66" />
              <rect x="106" y="166" width="24" height="34" fill="#3A3C66" />
              <rect x="52" y="196" width="28" height="12" fill="#2E2D17" />
              <rect x="106" y="196" width="28" height="12" fill="#2E2D17" />
              <rect x="52" y="202" width="10" height="6" fill="#ECEADF" />
              <rect x="124" y="202" width="10" height="6" fill="#ECEADF" />
            </g>
          )}

          {/* 3. PHANTOM THIEF (怪盗) */}
          {roleId === 'phantom_thief' && (
            <g transform="translate(22, 34)">
              {/* Flowing Red-Lined Black Cape */}
              <rect x="2" y="148" width="38" height="16" fill="#151212" />
              <rect x="26" y="132" width="40" height="32" fill="#A02F2A" />
              <rect x="12" y="156" width="70" height="38" fill="#B53831" />
              <rect x="38" y="168" width="44" height="32" fill="#8C2621" />
              <rect x="40" y="114" width="44" height="24" fill="#181616" />
              <rect x="138" y="142" width="36" height="52" fill="#AA342E" />
              {/* Brown Top Hat */}
              <rect x="82" y="0" width="60" height="32" fill="#4A2B27" />
              <rect x="74" y="30" width="76" height="10" fill="#341D1A" />
              {/* Head & Black Mask Bar */}
              <rect x="86" y="40" width="54" height="44" fill="#D4CC85" />
              <rect x="86" y="40" width="16" height="44" fill="#4C3921" />
              <rect x="110" y="52" width="34" height="14" fill="#141412" />
              {/* Collar & Red Bowtie */}
              <rect x="102" y="84" width="38" height="10" fill="#E2E0D8" />
              <rect x="112" y="94" width="22" height="10" fill="#DE322B" />
              {/* Checkered Tuxedo */}
              <rect x="72" y="102" width="84" height="72" fill="#21241F" />
              <rect x="112" y="104" width="20" height="48" fill="#DFDDD5" />
              <rect x="84" y="114" width="12" height="12" fill="#353832" />
              <rect x="96" y="126" width="12" height="12" fill="#353832" />
              <rect x="84" y="138" width="12" height="12" fill="#353832" />
              {/* Hands */}
              <rect x="76" y="142" width="14" height="14" fill="#D8D088" />
              <rect x="148" y="142" width="14" height="14" fill="#D8D088" />
              {/* Trousers & Shoes */}
              <rect x="84" y="174" width="24" height="48" fill="#441E1D" />
              <rect x="118" y="174" width="24" height="48" fill="#441E1D" />
              <rect x="76" y="218" width="32" height="12" fill="#2C4138" />
              <rect x="118" y="218" width="32" height="12" fill="#2C4138" />
            </g>
          )}

          {/* 4. VILLAGER / DORFBEWOHNER (村人) */}
          {roleId === 'villager' && (
            <g transform="translate(44, 38)">
              {/* Pitchfork */}
              <rect x="128" y="18" width="10" height="206" fill="#60504E" />
              <rect x="116" y="12" width="44" height="32" fill="#4A3F3E" />
              <rect x="126" y="12" width="8" height="20" fill="#1E1A1A" />
              <rect x="142" y="12" width="8" height="20" fill="#1E1A1A" />
              {/* Green Cap */}
              <rect x="40" y="4" width="52" height="18" fill="#1F8028" />
              <rect x="34" y="16" width="64" height="10" fill="#155A1C" />
              {/* Head & Long White Pixel Beard */}
              <rect x="36" y="26" width="56" height="42" fill="#D2C788" />
              <rect x="44" y="48" width="46" height="84" fill="#EFEFEA" />
              <rect x="52" y="56" width="12" height="12" fill="#D8DAD3" />
              <rect x="68" y="72" width="12" height="12" fill="#D8DAD3" />
              <rect x="54" y="96" width="12" height="12" fill="#D8DAD3" />
              {/* Arms & Green Checkered Tunic */}
              <rect x="14" y="66" width="18" height="80" fill="#D2C788" />
              <rect x="14" y="66" width="18" height="20" fill="#ECECE6" />
              <rect x="30" y="66" width="68" height="106" fill="#207927" />
              <rect x="40" y="102" width="12" height="12" fill="#185E1D" />
              <rect x="64" y="114" width="12" height="12" fill="#185E1D" />
              <rect x="52" y="126" width="12" height="12" fill="#185E1D" />
              <rect x="76" y="138" width="12" height="12" fill="#185E1D" />
              <rect x="98" y="74" width="16" height="58" fill="#D2C788" />
              <rect x="106" y="114" width="28" height="14" fill="#D2C788" />
              {/* Legs & Boots */}
              <rect x="28" y="172" width="28" height="44" fill="#4C4625" />
              <rect x="68" y="172" width="28" height="44" fill="#4C4625" />
              <rect x="18" y="206" width="38" height="18" fill="#603526" />
              <rect x="68" y="206" width="42" height="18" fill="#603526" />
            </g>
          )}

          {/* 5. UNKNOWN / MYSTERY CARD (？？) */}
          {roleId === 'unknown' && (
            <g transform="translate(46, 40)">
              <rect x="44" y="0" width="54" height="16" fill="#06070A" />
              <rect x="36" y="16" width="70" height="44" fill="#06070A" />
              <rect x="14" y="60" width="114" height="108" fill="#06070A" />
              <rect x="124" y="116" width="14" height="22" fill="#06070A" />
              <rect x="4" y="168" width="134" height="58" fill="#06070A" />
              <rect x="58" y="76" width="34" height="10" fill="#FFFFFF" />
              <rect x="48" y="86" width="10" height="12" fill="#FFFFFF" />
              <rect x="86" y="86" width="10" height="24" fill="#FFFFFF" />
              <rect x="74" y="108" width="14" height="10" fill="#FFFFFF" />
              <rect x="64" y="118" width="12" height="16" fill="#FFFFFF" />
              <rect x="64" y="144" width="12" height="12" fill="#FFFFFF" />
            </g>
          )}
        </g>

        {/* Bottom Authentic Black Card Bar matching Akihisa Okui original cards */}
        {showFooterBar && (
          <g>
            <rect x="0" y="266" width="240" height="54" fill="#060709" />
            <text
              x="14"
              y="302"
              fill={isWolf ? '#E63229' : '#FFFFFF'}
              fontSize="24"
              fontWeight="900"
              fontFamily="sans-serif"
            >
              {info.jp}
            </text>
            <rect
              x="92"
              y="277"
              width="138"
              height="32"
              rx="14"
              fill="#14161B"
              stroke="#3B3E47"
              strokeWidth="2.5"
            />
            <text
              x="161"
              y="297"
              textAnchor="middle"
              fill="#F3EFE6"
              fontSize="10.5"
              fontWeight="700"
              fontFamily="sans-serif"
            >
              {info.caption}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
