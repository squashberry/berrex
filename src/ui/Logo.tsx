import { useId } from 'react';

/** Animated BerreX mark: three candles that breathe in sequence, a trend line that redraws, and a glass sheen that loops. */
export function LogoMark({ size = 72, flat = false }: { size?: number; flat?: boolean }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg className={flat ? 'logo-mark flat' : 'logo-mark'} width={size} height={size} viewBox="0 0 120 120" role="img" aria-label="BerreX">
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFEA70" />
          <stop offset=".55" stopColor="#FFDD2A" />
          <stop offset="1" stopColor="#FFC700" />
        </linearGradient>
        <linearGradient id={`s${id}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset=".5" stopColor="#fff" stopOpacity=".75" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={`h${id}`} cx=".3" cy=".1" r=".8">
          <stop offset="0" stopColor="#fff" stopOpacity=".7" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`c${id}`}><rect x="6" y="6" width="108" height="108" rx="32" /></clipPath>
      </defs>
      <rect x="6" y="6" width="108" height="108" rx="32" fill={`url(#g${id})`} />
      <g clipPath={`url(#c${id})`}>
        <ellipse cx="38" cy="14" rx="70" ry="44" fill={`url(#h${id})`} />
        <g className="logo-candles">
          <g className="lc lc1"><path d="M34 52v38" stroke="#111" strokeWidth="5" strokeLinecap="round" /><rect x="26" y="60" width="16" height="20" rx="5" fill="#111" /></g>
          <g className="lc lc2"><path d="M60 30v62" stroke="#111" strokeWidth="5" strokeLinecap="round" /><rect x="52" y="44" width="16" height="30" rx="5" fill="#111" /></g>
          <g className="lc lc3"><path d="M86 22v48" stroke="#111" strokeWidth="5" strokeLinecap="round" /><rect x="78" y="30" width="16" height="26" rx="5" fill="#fff" stroke="#111" strokeWidth="4" /></g>
        </g>
        <path className="logo-trend" d="M20 92 42 76 62 84 100 44" fill="none" stroke="#18B04A" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
        <circle className="logo-dot" cx="100" cy="44" r="6" fill="#fff" stroke="#18B04A" strokeWidth="4" />
        <rect className="logo-sheen" x="-60" y="-10" width="46" height="150" fill={`url(#s${id})`} transform="skewX(-20)" />
      </g>
      <rect x="6.5" y="6.5" width="107" height="107" rx="31.5" fill="none" stroke="#fff" strokeOpacity=".55" />
    </svg>
  );
}

export function Wordmark({ size = 22, light = false }: { size?: number; light?: boolean }) {
  return (
    <span className={light ? 'wordmark light' : 'wordmark'} style={{ fontSize: size }}>
      Berre<b>X</b>
    </span>
  );
}

export function LogoLockup({ size = 34, wordSize = 22 }: { size?: number; wordSize?: number }) {
  return (
    <span className="logo-lockup">
      <LogoMark size={size} />
      <Wordmark size={wordSize} />
    </span>
  );
}
