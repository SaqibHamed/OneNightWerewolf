import { useEffect, useRef } from 'react';

const PIXEL_BLOCK_SIZE = 5;

// 4x4 Bayer ordered dithering matrix (normalized 0..15) for authentic pixel-art banding
const BAYER_4X4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
];

function hash2D(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function valueNoise2D(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;

  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbmCloud(x: number, y: number): number {
  let value = 0;
  let amp = 0.52;
  let freq = 1;
  for (let o = 0; o < 4; o++) {
    value += amp * valueNoise2D(x * freq, y * freq, 17 + o * 31);
    freq *= 2.08;
    amp *= 0.48;
  }
  return value;
}

type RGB = [number, number, number];

interface SkyKeyframe {
  progress: number;
  // 5 vertical sky stops at y = 0.0, 0.26, 0.54, 0.80, 1.0
  stops: [RGB, RGB, RGB, RGB, RGB];
  cloudTop: RGB;
  cloudHorizon: RGB;
}

// Continuous timeline from deep midnight (0.0) -> late night (0.38) -> twilight (0.72) -> first light / beginning of sunrise (1.0)
const SKY_KEYFRAMES: SkyKeyframe[] = [
  {
    // 0.0: Deep midnight night sky (dark indigo -> cool night blue)
    progress: 0.0,
    stops: [
      [7, 12, 30],     // #070C1E deep midnight zenith
      [12, 24, 56],    // #0C1838 dark night indigo
      [22, 48, 98],    // #163062 deep night blue
      [44, 94, 162],   // #2C5EA2 moonlit royal blue
      [102, 168, 228], // #66A8E4 cool night-horizon blue
    ],
    cloudTop: [110, 164, 226],
    cloudHorizon: [204, 232, 252],
  },
  {
    // 0.38: Late night (Werewolf / Phantom Thief)
    progress: 0.38,
    stops: [
      [9, 16, 38],     // #091026
      [17, 33, 74],    // #11214A
      [31, 63, 120],   // #1F3F78
      [62, 114, 182],  // #3E72B6
      [126, 186, 236], // #7EBAEC
    ],
    cloudTop: [128, 178, 232],
    cloudHorizon: [216, 236, 252],
  },
  {
    // 0.72: Nautical / blue-hour twilight (Dawn Confirm -> Early Discussion)
    progress: 0.72,
    stops: [
      [15, 26, 58],    // #0F1A3A deep blue-hour zenith
      [28, 49, 98],    // #1C3162 twilight sapphire
      [54, 82, 138],   // #36528A cool twilight blue
      [104, 118, 168], // #6876A8 violet-blue mist
      [184, 158, 176], // #B89EB0 soft pre-dawn rose-peach hint
    ],
    cloudTop: [148, 168, 214],
    cloudHorizon: [232, 196, 198],
  },
  {
    // 1.0: Voting / First light, beginning of sunrise (Erstes Licht / Anfang vom Sonnenaufgang)
    progress: 1.0,
    stops: [
      [20, 35, 74],    // #14234A deep twilight cobalt at top (high contrast for UI)
      [40, 66, 122],   // #28427A dawn indigo-blue
      [92, 98, 148],   // #5C6294 dawn periwinkle-lavender
      [206, 132, 116], // #CE8474 warm rose-coral first-light band
      [248, 208, 146], // #F8D092 pale golden sunrise horizon glow
    ],
    cloudTop: [176, 154, 188],
    cloudHorizon: [255, 224, 172],
  },
];

const STOP_POSITIONS = [0.0, 0.26, 0.54, 0.8, 1.0] as const;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRGB(c0: RGB, c1: RGB, t: number): RGB {
  return [lerp(c0[0], c1[0], t), lerp(c0[1], c1[1], t), lerp(c0[2], c1[2], t)];
}

function interpolateSkyPalette(progress: number): {
  stops: [RGB, RGB, RGB, RGB, RGB];
  cloudTop: RGB;
  cloudHorizon: RGB;
} {
  const p = Math.max(0, Math.min(1, progress));
  for (let i = 0; i < SKY_KEYFRAMES.length - 1; i++) {
    const k0 = SKY_KEYFRAMES[i];
    const k1 = SKY_KEYFRAMES[i + 1];
    if (p >= k0.progress && p <= k1.progress) {
      const f = (p - k0.progress) / (k1.progress - k0.progress);
      return {
        stops: [
          lerpRGB(k0.stops[0], k1.stops[0], f),
          lerpRGB(k0.stops[1], k1.stops[1], f),
          lerpRGB(k0.stops[2], k1.stops[2], f),
          lerpRGB(k0.stops[3], k1.stops[3], f),
          lerpRGB(k0.stops[4], k1.stops[4], f),
        ],
        cloudTop: lerpRGB(k0.cloudTop, k1.cloudTop, f),
        cloudHorizon: lerpRGB(k0.cloudHorizon, k1.cloudHorizon, f),
      };
    }
  }
  const last = SKY_KEYFRAMES[SKY_KEYFRAMES.length - 1];
  return {
    stops: last.stops,
    cloudTop: last.cloudTop,
    cloudHorizon: last.cloudHorizon,
  };
}

function sampleVerticalSky(stops: [RGB, RGB, RGB, RGB, RGB], ny: number): RGB {
  const clamped = Math.max(0, Math.min(1, ny));
  for (let i = 0; i < STOP_POSITIONS.length - 1; i++) {
    const t0 = STOP_POSITIONS[i];
    const t1 = STOP_POSITIONS[i + 1];
    if (clamped >= t0 && clamped <= t1) {
      const f = (clamped - t0) / (t1 - t0);
      return lerpRGB(stops[i], stops[i + 1], f);
    }
  }
  return stops[4];
}

interface CubicStar {
  gx: number;
  gy: number;
  ny: number;
  size: 1 | 2 | 3;
  kind: 'square' | 'cross';
  color: RGB;
  phase: number;
  twinkleRate: number;
  brightness: number;
}

function generateCubicStars(cols: number, rows: number): CubicStar[] {
  const stars: CubicStar[] = [];
  // Reduced, calm star density for clean pixel-art night sky
  const targetCount = Math.max(16, Math.min(38, Math.floor((cols * rows) / 1050)));
  const minDistSq = Math.max(36, Math.floor((cols * rows) / (targetCount * 3.5)));

  let attempts = 0;
  let i = 0;
  while (stars.length < targetCount && attempts < targetCount * 14) {
    attempts++;
    i++;
    const rx = hash2D(i, 11, 901);
    const ryRaw = hash2D(i, 29, 901);
    const ny = Math.pow(ryRaw, 1.35) * 0.84;
    const gx = Math.floor(rx * (cols - 4)) + 2;
    const gy = Math.floor(ny * (rows - 4)) + 2;

    // Keep stars pleasantly spaced out without clumping
    let tooClose = false;
    for (let j = 0; j < stars.length; j++) {
      const dx = stars[j].gx - gx;
      const dy = stars[j].gy - gy;
      if (dx * dx + dy * dy < minDistSq) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const sizeRoll = hash2D(i, 47, 901);
    const size: 1 | 2 | 3 = sizeRoll > 0.85 ? 3 : sizeRoll > 0.48 ? 2 : 1;
    const kind: 'square' | 'cross' = size === 3 && hash2D(i, 61, 901) > 0.4 ? 'cross' : 'square';

    const colorRoll = hash2D(i, 73, 901);
    const color: RGB =
      colorRoll > 0.68
        ? [255, 245, 168] // pale moon-yellow matching ONW crescent moon
        : colorRoll > 0.32
        ? [245, 250, 255] // crisp starlight white
        : [184, 222, 255]; // cool ice-blue starlight

    stars.push({
      gx,
      gy,
      ny,
      size,
      kind,
      color,
      phase: Math.floor(hash2D(i, 89, 901) * 8),
      twinkleRate: hash2D(i, 103, 901) > 0.5 ? 2 : 3,
      brightness: 0.72 + hash2D(i, 127, 901) * 0.28,
    });
  }

  return stars;
}

interface OnwPixelSkyBackdropProps {
  /**
   * Normalized sky progression through the game:
   * 0.0 = deep midnight (Splash / Setup / Night start)
   * 0.5 = late night (Phantom Thief)
   * 0.7 = early twilight (Dawn / Start of Discussion)
   * 1.0 = first light / beginning of sunrise (Voting / Outcome / Summary)
   */
  skyProgress?: number;
  /** Increment to snap immediately to skyProgress (used during black fadeout-in on session reset) */
  resetNonce?: number;
}

export function OnwPixelSkyBackdrop({
  skyProgress = 0,
  resetNonce = 0,
}: OnwPixelSkyBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const targetProgressRef = useRef(Math.max(0, Math.min(1, skyProgress)));
  const currentProgressRef = useRef(Math.max(0, Math.min(1, skyProgress)));
  const lastResetNonceRef = useRef(resetNonce);
  const renderNowRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const clamped = Math.max(0, Math.min(1, skyProgress));
    targetProgressRef.current = clamped;

    const forceSnap = resetNonce !== lastResetNonceRef.current;
    lastResetNonceRef.current = resetNonce;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (forceSnap || prefersReducedMotion) {
      currentProgressRef.current = clamped;
      renderNowRef.current?.();
    }
  }, [skyProgress, resetNonce]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let cols = 0;
    let rows = 0;
    let imageData: ImageData | null = null;
    let cloudRaw: Float32Array | null = null;
    let stars: CubicStar[] = [];
    let tick = 0;
    let intervalId: number | null = null;

    const setupGrid = () => {
      const vw = Math.max(320, window.innerWidth);
      const vh = Math.max(320, window.innerHeight);

      cols = Math.max(88, Math.min(340, Math.ceil(vw / PIXEL_BLOCK_SIZE)));
      rows = Math.max(64, Math.min(220, Math.ceil(vh / PIXEL_BLOCK_SIZE)));

      canvas.width = cols;
      canvas.height = rows;
      ctx.imageSmoothingEnabled = false;
      imageData = ctx.createImageData(cols, rows);
      cloudRaw = new Float32Array(cols * rows);
      stars = generateCubicStars(cols, rows);
    };

    const renderFrame = (stepTick: number) => {
      if (!imageData || !cloudRaw) return;
      const data = imageData.data;

      // Slowly ease sky progress toward target so every phase shift feels gradual & atmospheric
      const target = targetProgressRef.current;
      const current = currentProgressRef.current;
      const diff = target - current;
      if (Math.abs(diff) > 0.0004) {
        const maxStep = 0.01;
        const step = Math.sign(diff) * Math.min(Math.abs(diff), maxStep);
        currentProgressRef.current = current + step;
      } else {
        currentProgressRef.current = target;
      }

      const progress = currentProgressRef.current;
      const palette = interpolateSkyPalette(progress);

      // Subtle integer-stepped drift (preserves hard aliased pixels with zero sub-pixel blur)
      const driftX = prefersReducedMotion ? 0 : stepTick * 0.016;

      // Pass 1: Compute raw multi-octave cloud noise field
      for (let y = 0; y < rows; y++) {
        const ny = y / rows;
        const rowOffset = y * cols;
        const verticalMask = 0.72 + 0.36 * Math.sin(Math.min(1, ny * 1.15) * Math.PI);
        for (let x = 0; x < cols; x++) {
          const nx = x / cols;
          const n = fbmCloud(nx * 4.4 + driftX, ny * 3.1 + 1.3);
          const nDetail = valueNoise2D(nx * 14.5 + driftX * 1.6, ny * 11.0, 131);
          cloudRaw[rowOffset + x] = (n * 0.82 + nDetail * 0.18) * verticalMask;
        }
      }

      // Pass 2: Render evolving sky gradient blended with NEGATIVE-ANTIALIASED pixel cloud noise
      const cloudTierMap = new Uint8Array(cols * rows);

      for (let y = 0; y < rows; y++) {
        const ny = y / Math.max(1, rows - 1);
        const rowOffset = y * cols;
        const cloudColorRow = lerpRGB(palette.cloudTop, palette.cloudHorizon, Math.pow(ny, 1.15));

        for (let x = 0; x < cols; x++) {
          const idx = rowOffset + x;
          const bayer = BAYER_4X4[((y & 3) << 2) | (x & 3)] / 16 - 0.5;

          // Quantized pixel-art sky gradient
          const quantizedT = Math.max(
            0,
            Math.min(1, Math.round((ny + bayer * 0.045) * 24) / 24)
          );
          let [r, g, b] = sampleVerticalSky(palette.stops, quantizedT);

          // Negative antialiasing: unsharp high-pass boost against 4-neighbors
          // accentuates jagged stair-step pixel silhouettes instead of smoothing edges
          const c = cloudRaw[idx];
          const cLeft = cloudRaw[rowOffset + (x > 0 ? x - 1 : x)];
          const cRight = cloudRaw[rowOffset + (x < cols - 1 ? x + 1 : x)];
          const cUp = cloudRaw[(y > 0 ? y - 1 : y) * cols + x];
          const cDown = cloudRaw[(y < rows - 1 ? y + 1 : y) * cols + x];
          const neighborAvg = (cLeft + cRight + cUp + cDown) * 0.25;
          const antiSmoothed = c + (c - neighborAvg) * 2.35;

          // Hard discrete pixel-art cloud tiers (zero smooth alpha feathering)
          let cloudTier = 0;
          if (antiSmoothed > 0.675) {
            cloudTier = 3;
          } else if (antiSmoothed > 0.595) {
            cloudTier = 2;
          } else if (antiSmoothed > 0.525 + bayer * 0.025) {
            cloudTier = 1;
          }

          cloudTierMap[idx] = cloudTier;

          if (cloudTier > 0) {
            // Near sunrise, low horizon clouds catch slightly warmer glowing rims
            const horizonBoost = progress > 0.65 && ny > 0.55 ? (progress - 0.65) * 0.28 : 0;
            const blendStrength =
              (cloudTier === 3 ? 0.5 : cloudTier === 2 ? 0.33 : 0.18) + horizonBoost;

            r = Math.round((r + (cloudColorRow[0] - r) * blendStrength) / 4) * 4;
            g = Math.round((g + (cloudColorRow[1] - g) * blendStrength) / 4) * 4;
            b = Math.round((b + (cloudColorRow[2] - b) * blendStrength) / 4) * 4;
          }

          const p = idx * 4;
          data[p] = Math.min(255, Math.max(0, r));
          data[p + 1] = Math.min(255, Math.max(0, g));
          data[p + 2] = Math.min(255, Math.max(0, b));
          data[p + 3] = 255;
        }
      }

      // Pass 3: Stamp reduced CUBIC pixel stars blended with cloud noise & fading gently at first light
      const plotPixel = (
        px: number,
        py: number,
        sr: number,
        sg: number,
        sb: number,
        intensity: number
      ) => {
        if (px < 0 || px >= cols || py < 0 || py >= rows) return;
        const idx = py * cols + px;
        const tier = cloudTierMap[idx];
        if (tier >= 3) return;
        const cloudAttenuation = tier === 2 ? 0.32 : tier === 1 ? 0.64 : 1.0;
        const alpha = intensity * cloudAttenuation;
        if (alpha <= 0.12) return;

        const p = idx * 4;
        data[p] = Math.min(255, Math.round(data[p] + (sr - data[p]) * alpha));
        data[p + 1] = Math.min(255, Math.round(data[p + 1] + (sg - data[p + 1]) * alpha));
        data[p + 2] = Math.min(255, Math.round(data[p + 2] + (sb - data[p + 2]) * alpha));
      };

      for (let i = 0; i < stars.length; i++) {
        const star = stars[i];

        // As dawn approaches (progress -> 1.0), stars dissolve from the brighter horizon upward,
        // leaving only the brightest few stars faintly gleaming high in the pre-dawn zenith
        const dawnVisibility = Math.max(
          0,
          1 - progress * (0.48 + star.ny * 1.15)
        );
        if (dawnVisibility <= 0.14) continue;

        const twinkleFrame = prefersReducedMotion
          ? 0
          : Math.floor((stepTick + star.phase * 3) / (star.twinkleRate * 2)) % 4;

        const heightFactor = 1 - star.ny * 0.38;
        const twinkleBoost = twinkleFrame === 0 ? 1.0 : twinkleFrame === 2 ? 0.62 : 0.85;
        const baseAlpha = Math.max(
          0,
          Math.min(1, star.brightness * heightFactor * twinkleBoost * dawnVisibility)
        );
        if (baseAlpha <= 0.14) continue;

        const [sr, sg, sb] = star.color;

        if (star.size === 1) {
          plotPixel(star.gx, star.gy, sr, sg, sb, baseAlpha);
        } else if (star.size === 2) {
          const shrink = twinkleFrame === 2 || dawnVisibility < 0.45;
          if (shrink) {
            plotPixel(star.gx, star.gy, sr, sg, sb, baseAlpha);
          } else {
            plotPixel(star.gx, star.gy, sr, sg, sb, baseAlpha);
            plotPixel(star.gx + 1, star.gy, sr, sg, sb, baseAlpha * 0.92);
            plotPixel(star.gx, star.gy + 1, sr, sg, sb, baseAlpha * 0.92);
            plotPixel(star.gx + 1, star.gy + 1, sr, sg, sb, baseAlpha * 0.85);
          }
        } else if (star.kind === 'cross') {
          plotPixel(star.gx, star.gy, 255, 255, 255, baseAlpha);
          const armAlpha = twinkleFrame === 2 ? baseAlpha * 0.42 : baseAlpha * 0.8;
          plotPixel(star.gx - 1, star.gy, sr, sg, sb, armAlpha);
          plotPixel(star.gx + 1, star.gy, sr, sg, sb, armAlpha);
          plotPixel(star.gx, star.gy - 1, sr, sg, sb, armAlpha);
          plotPixel(star.gx, star.gy + 1, sr, sg, sb, armAlpha);
        } else {
          plotPixel(star.gx, star.gy, 255, 255, 255, baseAlpha);
          plotPixel(star.gx + 1, star.gy, sr, sg, sb, baseAlpha);
          plotPixel(star.gx, star.gy + 1, sr, sg, sb, baseAlpha);
          plotPixel(star.gx + 1, star.gy + 1, sr, sg, sb, baseAlpha * 0.9);
        }
      }

      ctx.putImageData(imageData, 0, 0);
    };

    renderNowRef.current = () => renderFrame(tick);

    const handleResize = () => {
      setupGrid();
      renderFrame(tick);
    };

    setupGrid();
    renderFrame(0);

    window.addEventListener('resize', handleResize);

    if (!prefersReducedMotion) {
      intervalId = window.setInterval(() => {
        tick += 1;
        renderFrame(tick);
      }, 360);
    }

    return () => {
      renderNowRef.current = null;
      window.removeEventListener('resize', handleResize);
      if (intervalId !== null) {
        window.clearInterval(intervalId);
      }
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-gradient-to-b from-[#070C1E] via-[#163062] to-[#66A8E4]"
    >
      <canvas
        ref={canvasRef}
        className="h-full w-full [image-rendering:pixelated]"
      />
    </div>
  );
}
