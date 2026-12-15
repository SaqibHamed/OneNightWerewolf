import { useEffect, useRef } from 'react';

interface RisingParticle {
  baseX: number; // normalized 0..1
  y: number; // px from top
  startY: number; // px (bottom spawn)
  endY: number; // px (height where particle has fully faded away)
  radius: number; // CSS px
  speed: number; // CSS px per second
  maxAlpha: number;
  swayAmp: number; // CSS px
  swaySpeed: number; // rad/s
  phase: number;
  softness: number; // 0.25 (crisp orb) .. 0.72 (soft bokeh)
  tint: 'white' | 'ice' | 'teal';
}

interface ShineBeam {
  angle: number; // radians from straight down
  widthRatio: number; // horizontal beam narrowness
  lengthRatio: number; // fraction of viewport height
  baseAlpha: number;
  pulseSpeed: number;
  phase: number;
}

const SHINE_BEAMS: ShineBeam[] = [
  { angle: -0.46, widthRatio: 0.22, lengthRatio: 0.88, baseAlpha: 0.24, pulseSpeed: 0.21, phase: 0.3 },
  { angle: -0.22, widthRatio: 0.24, lengthRatio: 0.98, baseAlpha: 0.32, pulseSpeed: 0.17, phase: 1.6 },
  { angle: 0.02, widthRatio: 0.28, lengthRatio: 1.05, baseAlpha: 0.38, pulseSpeed: 0.14, phase: 2.9 },
  { angle: 0.24, widthRatio: 0.23, lengthRatio: 0.95, baseAlpha: 0.3, pulseSpeed: 0.19, phase: 4.2 },
  { angle: 0.48, widthRatio: 0.2, lengthRatio: 0.84, baseAlpha: 0.22, pulseSpeed: 0.24, phase: 5.4 },
];

function createParticle(width: number, height: number, initialSeed: boolean): RisingParticle {
  const tierRoll = Math.random();
  const isBokeh = tierRoll > 0.82;
  const isMid = !isBokeh && tierRoll > 0.36;

  const radius = isBokeh
    ? 8.5 + Math.random() * 8.5
    : isMid
    ? 3.4 + Math.random() * 3.8
    : 1.6 + Math.random() * 1.9;

  // Slow, calm upward drift (CSS px / sec)
  const speed = isBokeh
    ? 14 + Math.random() * 10
    : isMid
    ? 11 + Math.random() * 9
    : 8 + Math.random() * 7;

  const startY = height + radius + 8 + Math.random() * 28;
  // Each orb dissolves at a slightly different altitude so there is no hard cutoff line
  const endY = height * (0.14 + Math.random() * 0.48);

  const travel = Math.max(120, startY - endY);
  const y = initialSeed ? startY - Math.random() * travel : startY;

  const maxAlpha = isBokeh
    ? 0.28 + Math.random() * 0.22
    : isMid
    ? 0.48 + Math.random() * 0.32
    : 0.58 + Math.random() * 0.32;

  const tintRoll = Math.random();
  const tint: RisingParticle['tint'] =
    tintRoll > 0.42 ? 'white' : tintRoll > 0.16 ? 'ice' : 'teal';

  return {
    baseX: 0.04 + Math.random() * 0.92,
    y,
    startY,
    endY,
    radius,
    speed,
    maxAlpha,
    swayAmp: (isBokeh ? 14 : isMid ? 10 : 6) + Math.random() * 10,
    swaySpeed: 0.28 + Math.random() * 0.36,
    phase: Math.random() * Math.PI * 2,
    softness: isBokeh ? 0.68 : isMid ? 0.46 : 0.3,
    tint,
  };
}

export function GnosiaTitleBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let particles: RisingParticle[] = [];
    let rafId: number | null = null;
    let lastTime = performance.now();
    let elapsed = 0;

    const resize = () => {
      width = Math.max(320, window.innerWidth);
      height = Math.max(320, window.innerHeight);
      dpr = Math.min(2, window.devicePixelRatio || 1);

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targetCount = Math.max(32, Math.min(72, Math.round((width * height) / 22000)));
      particles = Array.from({ length: targetCount }, () =>
        createParticle(width, height, true)
      );
    };

    const drawFrame = (dt: number) => {
      elapsed += dt;
      ctx.clearRect(0, 0, width, height);

      // 1. Base vertical gradient: soft luminous pearl-white -> muted grey-turquoise
      const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
      bgGrad.addColorStop(0.0, '#EEF5F5');
      bgGrad.addColorStop(0.24, '#DCEAEA');
      bgGrad.addColorStop(0.52, '#B6CFD1');
      bgGrad.addColorStop(0.78, '#87A9AE');
      bgGrad.addColorStop(1.0, '#5F848B');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // 2. Luminous overhead shine pouring down from above ("shine von oben")
      ctx.save();

      // Broad pure-white radiance anchored at top-center
      const primaryGlowRadius = Math.max(width * 0.72, height * 0.68);
      const topGlow = ctx.createRadialGradient(
        width * 0.5,
        -height * 0.1,
        0,
        width * 0.5,
        -height * 0.04,
        primaryGlowRadius
      );
      topGlow.addColorStop(0.0, 'rgba(255, 255, 255, 1)');
      topGlow.addColorStop(0.28, 'rgba(255, 255, 255, 0.92)');
      topGlow.addColorStop(0.56, 'rgba(250, 254, 254, 0.48)');
      topGlow.addColorStop(0.82, 'rgba(240, 250, 250, 0.12)');
      topGlow.addColorStop(1.0, 'rgba(240, 250, 250, 0)');
      ctx.fillStyle = topGlow;
      ctx.fillRect(0, 0, width, height);

      // Smoothly feathered volumetric light shafts radiating down from above
      const originX = width * 0.5;
      const originY = -height * 0.08;
      for (let i = 0; i < SHINE_BEAMS.length; i++) {
        const beam = SHINE_BEAMS[i];
        const pulse = prefersReducedMotion
          ? 1
          : 0.82 + 0.18 * Math.sin(elapsed * beam.pulseSpeed + beam.phase);
        const alpha = beam.baseAlpha * pulse;
        const beamLen = Math.max(height, width * 0.65) * beam.lengthRatio;

        ctx.save();
        ctx.translate(originX, originY);
        ctx.rotate(beam.angle);
        ctx.scale(beam.widthRatio, 1);

        const shaftGrad = ctx.createRadialGradient(
          0,
          beamLen * 0.42,
          0,
          0,
          beamLen * 0.42,
          beamLen * 0.58
        );
        shaftGrad.addColorStop(0.0, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);
        shaftGrad.addColorStop(0.45, `rgba(255, 255, 255, ${(alpha * 0.52).toFixed(3)})`);
        shaftGrad.addColorStop(0.8, `rgba(244, 252, 252, ${(alpha * 0.14).toFixed(3)})`);
        shaftGrad.addColorStop(1.0, 'rgba(244, 252, 252, 0)');

        ctx.fillStyle = shaftGrad;
        ctx.beginPath();
        ctx.arc(0, beamLen * 0.42, beamLen * 0.58, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Soft upper rim bloom directly along the top edge
      const topRim = ctx.createLinearGradient(0, 0, 0, height * 0.28);
      topRim.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
      topRim.addColorStop(0.5, 'rgba(255, 255, 255, 0.36)');
      topRim.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = topRim;
      ctx.fillRect(0, 0, width, height * 0.28);
      ctx.restore();

      // 3. Round particles drifting slowly upward from the bottom & fading away
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        if (!prefersReducedMotion) {
          p.y -= p.speed * dt;
          if (p.y <= p.endY) {
            particles[i] = createParticle(width, height, false);
            continue;
          }
        }

        const totalTravel = Math.max(1, p.startY - p.endY);
        const progress = Math.max(0, Math.min(1, (p.startY - p.y) / totalTravel));

        // Smooth fade-in as the orb enters from the bottom, then long gentle fade-out as it rises
        const fadeIn = Math.min(1, progress / 0.12);
        const fadeOut = Math.pow(1 - progress, 1.55);
        const shimmer = prefersReducedMotion
          ? 1
          : 0.86 + 0.14 * Math.sin(elapsed * 0.9 + p.phase);
        const alpha = p.maxAlpha * fadeIn * fadeOut * shimmer;

        if (alpha <= 0.008) continue;

        const x =
          p.baseX * width +
          Math.sin(elapsed * p.swaySpeed + p.phase) * p.swayAmp;

        // Slightly soften & expand/shrink gently as it fades
        const drawRadius = p.radius * (0.9 + 0.18 * (1 - progress));

        const orbGrad = ctx.createRadialGradient(x, p.y, 0, x, p.y, drawRadius);
        const coreStop = Math.max(0.15, 1 - p.softness);

        if (p.tint === 'white') {
          orbGrad.addColorStop(0, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);
          orbGrad.addColorStop(coreStop, `rgba(252, 255, 255, ${(alpha * 0.72).toFixed(3)})`);
          orbGrad.addColorStop(1, 'rgba(240, 252, 252, 0)');
        } else if (p.tint === 'ice') {
          orbGrad.addColorStop(0, `rgba(255, 255, 255, ${(alpha * 0.96).toFixed(3)})`);
          orbGrad.addColorStop(coreStop, `rgba(226, 247, 248, ${(alpha * 0.68).toFixed(3)})`);
          orbGrad.addColorStop(1, 'rgba(205, 238, 240, 0)');
        } else {
          orbGrad.addColorStop(0, `rgba(246, 255, 255, ${(alpha * 0.92).toFixed(3)})`);
          orbGrad.addColorStop(coreStop, `rgba(196, 231, 233, ${(alpha * 0.62).toFixed(3)})`);
          orbGrad.addColorStop(1, 'rgba(165, 212, 216, 0)');
        }

        ctx.fillStyle = orbGrad;
        ctx.beginPath();
        ctx.arc(x, p.y, drawRadius, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    resize();
    drawFrame(0);

    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      drawFrame(dt);
      rafId = window.requestAnimationFrame(loop);
    };

    window.addEventListener('resize', resize);
    if (!prefersReducedMotion) {
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(loop);
    }

    return () => {
      window.removeEventListener('resize', resize);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-gradient-to-b from-[#FFFFFF] via-[#D5E4E5] to-[#6B8E94]"
    >
      <canvas ref={canvasRef} className="h-full w-full" />
    </div>
  );
}
