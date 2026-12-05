import React, { useEffect, useRef } from 'react';

interface SnowOverlayProps {
  enabled: boolean;
  darkSurface?: boolean;
}

interface Flake {
  x: number;
  y: number;
  r: number;
  depth: number; // 0 = far, 1 = mid, 2 = near
  speedY: number;
  driftAmp: number;
  driftFreq: number;
  phase: number;
  opacity: number;
  crystal: boolean;
  rotation: number;
  rotSpeed: number;
}

/**
 * Classy, minimalist 60fps falling snow canvas overlay.
 * Adapts subtly to dark obsidian (Login/KDS) vs light alabaster (Floor/Manager) surfaces.
 */
export function SnowOverlay({ enabled, darkSurface = false }: SnowOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const darkRef = useRef(darkSurface);
  darkRef.current = darkSurface;

  useEffect(() => {
    if (!enabled) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    // Responsive flake density — graceful & uncluttered on both phones and wide monitors
    const count = Math.min(95, Math.max(36, Math.round((width * height) / 22000)));

    const createFlake = (randomY = false): Flake => {
      const depth = Math.random() < 0.5 ? 0 : Math.random() < 0.78 ? 1 : 2;
      const r =
        depth === 0
          ? 1.1 + Math.random() * 1.1
          : depth === 1
          ? 2.1 + Math.random() * 1.5
          : 3.4 + Math.random() * 2.2;
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -12 - Math.random() * 40,
        r,
        depth,
        speedY: (depth === 0 ? 0.35 : depth === 1 ? 0.72 : 1.15) + Math.random() * 0.42,
        driftAmp: (depth === 0 ? 0.18 : depth === 1 ? 0.42 : 0.75) + Math.random() * 0.25,
        driftFreq: 0.004 + Math.random() * 0.008,
        phase: Math.random() * Math.PI * 2,
        opacity:
          depth === 0
            ? 0.28 + Math.random() * 0.22
            : depth === 1
            ? 0.48 + Math.random() * 0.25
            : 0.68 + Math.random() * 0.24,
        crystal: depth === 2 && Math.random() < 0.45,
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.012,
      };
    };

    const flakes: Flake[] = Array.from({ length: count }, () => createFlake(true));

    const drawCrystal = (x: number, y: number, r: number, rot: number, alpha: number, isDark: boolean) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.strokeStyle = isDark
        ? `rgba(235, 244, 255, ${alpha})`
        : `rgba(116, 138, 168, ${alpha * 0.78})`;
      ctx.lineWidth = 0.9;
      ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -r * 1.35);
        ctx.stroke();
        // tiny branch ticks
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.75);
        ctx.lineTo(r * 0.3, -r * 1.02);
        ctx.moveTo(0, -r * 0.75);
        ctx.lineTo(-r * 0.3, -r * 1.02);
        ctx.stroke();
      }
      ctx.restore();
    };

    let rafId = 0;
    let tick = 0;
    let paused = document.hidden;

    const onVisChange = () => {
      paused = document.hidden;
    };
    document.addEventListener('visibilitychange', onVisChange);

    const render = () => {
      rafId = window.requestAnimationFrame(render);
      if (paused) return;

      tick += 1;
      const isDark = darkRef.current;
      ctx.clearRect(0, 0, width, height);

      // Gentle ambient breeze wave
      const globalWind = Math.sin(tick * 0.0035) * 0.22;

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.speedY;
        f.x += Math.sin(tick * f.driftFreq + f.phase) * f.driftAmp + globalWind * (f.depth * 0.4 + 0.5);
        f.rotation += f.rotSpeed;

        if (f.y > height + 14) {
          flakes[i] = createFlake(false);
          continue;
        }
        if (f.x < -16) f.x = width + 14;
        if (f.x > width + 16) f.x = -14;

        if (f.crystal) {
          drawCrystal(f.x, f.y, f.r, f.rotation, f.opacity, isDark);
        } else {
          const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
          if (isDark) {
            grad.addColorStop(0, `rgba(255, 255, 255, ${f.opacity})`);
            grad.addColorStop(0.55, `rgba(220, 236, 255, ${f.opacity * 0.65})`);
            grad.addColorStop(1, 'rgba(220, 236, 255, 0)');
          } else {
            // Subtle frosty silver-blue + white pearl core visible on warm alabaster
            grad.addColorStop(0, `rgba(255, 255, 255, ${Math.min(0.95, f.opacity + 0.15)})`);
            grad.addColorStop(0.55, `rgba(148, 169, 198, ${f.opacity * 0.52})`);
            grad.addColorStop(1, 'rgba(148, 169, 198, 0)');
          }
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, [enabled]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-[60] transition-opacity duration-700 ease-out ${
        enabled ? 'opacity-100' : 'opacity-0'
      }`}
    />
  );
}
