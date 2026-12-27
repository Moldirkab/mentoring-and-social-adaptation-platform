// Hand-drawn SVG illustrations in the spirit of the reference images:
// a lavender planet, a small prince with a golden scarf, a rose under a glass
// dome and a fox. All are decorative (aria-hidden) and scale with CSS.

export function Planet({ size = 120, className = '' }: { size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 120 120" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="planet-shade" cx="38%" cy="32%" r="75%">
          <stop offset="0%" stopColor="#d6d3f0" />
          <stop offset="60%" stopColor="#a9a6d6" />
          <stop offset="100%" stopColor="#6f6ca8" />
        </radialGradient>
      </defs>
      <circle cx="60" cy="60" r="52" fill="url(#planet-shade)" />
      <circle cx="42" cy="48" r="7" fill="#8f8cc4" opacity=".7" />
      <circle cx="74" cy="78" r="10" fill="#8f8cc4" opacity=".6" />
      <circle cx="80" cy="40" r="4" fill="#8f8cc4" opacity=".7" />
      <path d="M30 88c6 2 10-2 14 1" stroke="#6f6ca8" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function Star({ size = 18, className = '' }: { size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 2l2.6 6.5 6.9.5-5.3 4.5 1.7 6.8L12 16.6 6.1 20.3l1.7-6.8L2.5 9l6.9-.5z" fill="currentColor" />
    </svg>
  );
}

/** Small prince standing on a planet, scarf in the wind. Used on the sign-in page. */
export function PrinceOnPlanet({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 240 240" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="pp-planet" cx="40%" cy="30%" r="80%">
          <stop offset="0%" stopColor="#dcd9f3" />
          <stop offset="55%" stopColor="#a9a6d6" />
          <stop offset="100%" stopColor="#5f5c98" />
        </radialGradient>
      </defs>
      <circle cx="120" cy="170" r="70" fill="url(#pp-planet)" />
      <circle cx="96" cy="190" r="9" fill="#8f8cc4" opacity=".7" />
      <circle cx="150" cy="205" r="12" fill="#8f8cc4" opacity=".55" />
      {/* baobab sprout and volcano */}
      <path d="M70 120c-4-10 2-18 0-26m0 10c-6-4-10-4-14-8m14 14c6-5 10-6 14-10" stroke="#3e4a7a" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <path d="M160 116l8-12 8 12z" fill="#7b78b4" />
      {/* prince */}
      <g transform="translate(112 52)">
        <path d="M6 70l-2 26h7l2-18 2 18h7l-2-26z" fill="#2f6b4f" />
        <rect x="2" y="28" width="22" height="44" rx="6" fill="#4f9a6f" />
        <path d="M14 34c18-6 34-2 54-14-14 14-30 22-50 24z" fill="#f2c94c" className="scarf" />
        <circle cx="13" cy="18" r="11" fill="#f6dcc0" />
        <path d="M2 14l3-10 4 6 3-9 4 8 4-7 2 9 5-4-2 10z" fill="#f2c94c" />
        <circle cx="10" cy="19" r="1.3" fill="#1c2140" />
        <circle cx="17" cy="19" r="1.3" fill="#1c2140" />
      </g>
    </svg>
  );
}

/** Fox sitting under the stars, used on the onboarding / application page. */
export function Fox({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 140 140" aria-hidden="true" focusable="false">
      <path d="M40 128c-4-30 6-56 30-62 24 6 34 32 30 62z" fill="#d9823b" />
      <path d="M54 128c0-20 6-36 16-40 10 4 16 20 16 40z" fill="#f4dcb8" />
      <path d="M96 124c22 2 34-10 34-24-10 12-20 14-32 12z" fill="#d9823b" />
      <path d="M124 104c4-2 6-4 6-6-2 4-6 6-10 6z" fill="#fbf5e6" />
      <circle cx="70" cy="56" r="20" fill="#d9823b" />
      <path d="M52 48l-4-30 18 20zM88 48l4-30-18 20z" fill="#d9823b" />
      <path d="M54 44l-3-18 10 12zM86 44l3-18-10 12z" fill="#7a3f1d" />
      <path d="M58 62c4 8 20 8 24 0-4 10-20 10-24 0z" fill="#f4dcb8" />
      <circle cx="63" cy="55" r="2" fill="#1c2140" />
      <circle cx="77" cy="55" r="2" fill="#1c2140" />
      <circle cx="70" cy="64" r="2.4" fill="#1c2140" />
    </svg>
  );
}

/** Document icon: a tick for an uploaded file, an arrow for a missing one. */
export function FileIcon({ done }: { done: boolean }) {
  return (
    <svg className={`file-icon${done ? ' file-icon--done' : ''}`} width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6" />
      <path d={done ? 'M9 15l2 2 4-4' : 'M12 18v-6M9.5 14.5L12 12l2.5 2.5'} />
    </svg>
  );
}

export function CloudIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M4.4 15.3A6 6 0 0110 6a7 7 0 016.7 5H18a4 4 0 012 7.5M12 20v-8M8.8 15.2L12 12l3.2 3.2" />
    </svg>
  );
}
