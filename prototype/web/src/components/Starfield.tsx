import { memo } from 'react';
import { Planet, Star } from './Illustrations';

// Background sky: twinkling dots, a few golden stars, slow drifting dust and
// two tiny planets. Pure CSS animation, no JavaScript per frame. The whole
// layer ignores the pointer and is hidden from assistive technology.
// All motion stops under prefers-reduced-motion (see styles/global.css).

function random(seed: number) {
  // Deterministic so the sky does not jump between renders.
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

const DOTS = Array.from({ length: 70 }, (_, i) => ({
  left: random(i + 1) * 100,
  top: random(i + 101) * 100,
  size: 1 + random(i + 201) * 2,
  delay: random(i + 301) * 6,
  duration: 3 + random(i + 401) * 4,
}));

const GOLDEN = [
  { left: 8, top: 14, size: 16 }, { left: 86, top: 10, size: 20 }, { left: 72, top: 34, size: 12 },
  { left: 18, top: 62, size: 14 }, { left: 92, top: 70, size: 16 }, { left: 44, top: 8, size: 10 },
];

const DUST = Array.from({ length: 10 }, (_, i) => ({
  left: random(i + 501) * 100,
  top: random(i + 601) * 100,
  delay: random(i + 701) * 20,
}));

export const Starfield = memo(function Starfield() {
  return (
    <div className="sky" aria-hidden="true">
      {DOTS.map((d, i) => (
        <span
          key={i}
          className="sky-dot"
          style={{ left: `${d.left}%`, top: `${d.top}%`, width: d.size, height: d.size, animationDelay: `${d.delay}s`, animationDuration: `${d.duration}s` }}
        />
      ))}
      {GOLDEN.map((s, i) => (
        <span key={i} className="sky-star" style={{ left: `${s.left}%`, top: `${s.top}%`, animationDelay: `${i * 0.9}s` }}>
          <Star size={s.size} />
        </span>
      ))}
      {DUST.map((d, i) => (
        <span key={i} className="sky-dust" style={{ left: `${d.left}%`, top: `${d.top}%`, animationDelay: `-${d.delay}s` }} />
      ))}
      <Planet size={46} className="sky-planet sky-planet--a" />
      <Planet size={26} className="sky-planet sky-planet--b" />
    </div>
  );
});
