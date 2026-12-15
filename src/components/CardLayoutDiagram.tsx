import { UI_COPY } from '../data/gameData';
import { Language } from '../types/game';
import { tr } from '../utils/i18n';

interface CardLayoutDiagramProps {
  playerCount: number;
  lang: Language;
  compact?: boolean;
}

export function CardLayoutDiagram({ playerCount, lang, compact = false }: CardLayoutDiagramProps) {
  const copy = UI_COPY[lang];
  const radius = 116;
  const cx = 180;
  const cy = 158;

  const seats = Array.from({ length: playerCount }, (_, index) => {
    const angle = (-Math.PI / 2) + (index * 2 * Math.PI) / playerCount;
    const x = cx + radius * Math.cos(angle);
    const y = cy + radius * Math.sin(angle);
    const deg = (angle * 180) / Math.PI + 90;
    return { index: index + 1, x, y, deg };
  });

  return (
    <div className="flex flex-col items-center">
      <div className={`w-full ${compact ? 'max-w-[380px]' : 'max-w-[500px]'}`}>
        <svg
          viewBox="0 0 360 316"
          className="h-auto w-full"
          role="img"
          aria-label={tr(lang, {
            de: `Kartenlayout für ${playerCount} Spieler und 2 Karten in der Mitte`,
            en: `Card layout for ${playerCount} players and 2 center cards`,
            fr: `Disposition des cartes pour ${playerCount} joueurs et 2 cartes au centre`,
            ja: `${playerCount}人＋中央カード2枚の配置図`,
            it: `Disposizione delle carte per ${playerCount} giocatori e 2 carte al centro`,
            es: `Disposición de cartas para ${playerCount} jugadores y 2 cartas en el centro`,
          })}
        >
          {/* Stepped-corner inner table surface */}
          <polygon
            points="36,12 324,12 324,36 348,36 348,280 324,280 324,304 36,304 36,280 12,280 12,36 36,36"
            fill="#0A0F1B"
            stroke="#38BDF8"
            strokeOpacity="0.45"
            strokeWidth="2"
          />

          {/* Center zone */}
          <rect
            x={cx - 56}
            y={cy - 44}
            width="112"
            height="96"
            fill="rgba(214, 178, 110, 0.06)"
            stroke="rgba(214, 178, 110, 0.35)"
            strokeDasharray="6 4"
            strokeWidth="1.5"
          />

          {/* Center 2 leftover face-down cards */}
          <g transform={`translate(${cx - 36}, ${cy - 30})`}>
            <rect
              x="0"
              y="0"
              width="32"
              height="46"
              fill="#1E2B44"
              stroke="#D6B26E"
              strokeWidth="2"
            />
            <rect x="11" y="18" width="10" height="10" fill="none" stroke="#D6B26E" strokeWidth="1.5" />
          </g>

          <g transform={`translate(${cx + 4}, ${cy - 30})`}>
            <rect
              x="0"
              y="0"
              width="32"
              height="46"
              fill="#1E2B44"
              stroke="#D6B26E"
              strokeWidth="2"
            />
            <rect x="11" y="18" width="10" height="10" fill="none" stroke="#D6B26E" strokeWidth="1.5" />
          </g>

          <text
            x={cx}
            y={cy + 36}
            textAnchor="middle"
            fill="#D6B26E"
            fontSize="13"
            fontWeight="700"
            fontFamily="DotGothic16, monospace"
          >
            {tr(lang, {
              de: '2 MITTE',
              en: '2 CENTER',
              fr: '2 CENTRE',
              ja: '中央2枚',
              it: '2 CENTRO',
              es: '2 CENTRO',
            })}
          </text>

          {/* Player cards around the table */}
          {seats.map((seat) => (
            <g key={seat.index} transform={`translate(${seat.x}, ${seat.y})`}>
              <g transform={`rotate(${seat.deg})`}>
                <rect
                  x="-17"
                  y="-24"
                  width="34"
                  height="48"
                  fill="#172033"
                  stroke="#38BDF8"
                  strokeWidth="2"
                />
              </g>
              <rect x="-12" y="-12" width="24" height="24" fill="#090D16" stroke="#F3EFE6" strokeWidth="1.5" />
              <text
                x="0"
                y="5"
                textAnchor="middle"
                fill="#F3EFE6"
                fontSize="14"
                fontWeight="700"
                fontFamily="DotGothic16, monospace"
              >
                {seat.index}
              </text>
            </g>
          ))}
        </svg>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-x-8 gap-y-2 text-base font-bold text-[#E2DDD2] sm:text-lg">
        <div className="flex items-center gap-2.5">
          <span className="inline-block h-4 w-3 border-2 border-[#38BDF8] bg-[#172033]" aria-hidden="true" />
          <span>{playerCount}× {copy.cardsPlayersLabel}</span>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="inline-block h-4 w-3 border-2 border-[#D6B26E] bg-[#1E2B44]" aria-hidden="true" />
          <span>
            2×{' '}
            {tr(lang, {
              de: 'Mitte',
              en: 'Center',
              fr: 'Centre',
              ja: '中央',
              it: 'Centro',
              es: 'Centro',
            })}
          </span>
        </div>
      </div>
    </div>
  );
}
