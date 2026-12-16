import React, { useEffect, useState } from 'react';

interface Particle {
  id: string;
  dx: number;
  dy: number;
  rot: number;
  size: number;
  symbol: string;
  color: string;
  delay: number;
}

interface TapBurst {
  id: number;
  x: number;
  y: number;
  accent: string;
  particles: Particle[];
}

const SYMBOLS = ['✦', '♡', '✿', '⋆', '✧', '●'];
const COLORS = ['#FF6B93', '#FF9BB3', '#F9B95F', '#A78BFA', '#FF7E97', '#38D399'];

interface ClickEffectsLayerProps {
  enabled: boolean;
}

export const ClickEffectsLayer: React.FC<ClickEffectsLayerProps> = ({ enabled }) => {
  const [bursts, setBursts] = useState<TapBurst[]>([]);

  useEffect(() => {
    if (!enabled) {
      setBursts([]);
      return;
    }

    let seq = 0;

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const x = e.clientX;
      const y = e.clientY;
      const id = ++seq;
      const accent = COLORS[id % COLORS.length];
      const count = 6;
      const baseAngle = Math.random() * Math.PI * 2;

      const particles: Particle[] = Array.from({ length: count }, (_, idx) => {
        const angle = baseAngle + (idx * Math.PI * 2) / count + (Math.random() - 0.5) * 0.4;
        const dist = 24 + Math.random() * 24;
        return {
          id: `${id}-${idx}`,
          dx: Math.round(Math.cos(angle) * dist),
          dy: Math.round(Math.sin(angle) * dist - 8),
          rot: Math.round((Math.random() - 0.5) * 140),
          size: idx % 2 === 0 ? 11 : 8,
          symbol: SYMBOLS[(id + idx) % SYMBOLS.length],
          color: COLORS[(id + idx) % COLORS.length],
          delay: idx * 14,
        };
      });

      const burst: TapBurst = { id, x, y, accent, particles };
      setBursts((prev) => [...prev.slice(-10), burst]);

      window.setTimeout(() => {
        setBursts((prev) => prev.filter((b) => b.id !== id));
      }, 720);
    };

    window.addEventListener('pointerdown', handlePointerDown, { passive: true, capture: true });
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, { capture: true });
    };
  }, [enabled]);

  if (!enabled || bursts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-[9999] overflow-hidden" aria-hidden="true">
      {bursts.map((b) => (
        <div
          key={b.id}
          className="fixed left-0 top-0"
          style={{ transform: `translate3d(${b.x}px, ${b.y}px, 0)` }}
        >
          {/* Soft expanding glow ripple */}
          <span
            className="tap-ripple-ring"
            style={{ borderColor: b.accent, boxShadow: `0 0 12px ${b.accent}55` }}
          />
          <span
            className="tap-ripple-core"
            style={{ background: `radial-gradient(circle, ${b.accent}66 0%, transparent 72%)` }}
          />
          {/* Floating micro-sparkles */}
          {b.particles.map((p) => (
            <span
              key={p.id}
              className="tap-particle"
              style={
                {
                  '--dx': `${p.dx}px`,
                  '--dy': `${p.dy}px`,
                  '--rot': `${p.rot}deg`,
                  fontSize: `${p.size}px`,
                  color: p.color,
                  animationDelay: `${p.delay}ms`,
                } as React.CSSProperties
              }
            >
              {p.symbol}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
};
