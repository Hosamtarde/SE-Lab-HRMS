// The BestHR name drawn as hand-made line art on the landing hero.
// Every letter sits in a 110 x 150 box between the top (T) and bottom (B) lines.
const T = 121;
const M = 196;
const B = 271;
const W = 110;
const step = 150;
const start = 170;

type Point = [number, number];
interface Letter {
  char: string;
  d: string;
  tone: 'dark' | 'light';
  accent?: Point;
}

const letters: Letter[] = [
  { char: 'B', d: `M0 ${B}V${T}H58A37.5 37.5 0 0 1 58 ${M}H0M58 ${M}H68A37.5 37.5 0 0 1 68 ${B}H0`, tone: 'dark' },
  { char: 'E', d: `M${W} ${T}H0V${B}H${W}M0 ${M}H85`, tone: 'dark' },
  { char: 'S', d: `M${W - 6} ${T + 26}C${W - 14} ${T - 8} 10 ${T - 8} 6 ${T + 40}C2 ${M - 4} ${W - 2} ${M + 4} ${W - 6} ${B - 40}C${W - 10} ${B + 8} 14 ${B + 8} 4 ${B - 26}`, tone: 'dark' },
  { char: 'T', d: `M0 ${T}H${W}M${W / 2} ${T}V${B}`, tone: 'dark', accent: [W / 2, T] },
  { char: 'H', d: `M0 ${T}V${B}M0 ${M}H${W}M${W} ${T}V${B}`, tone: 'light' },
  { char: 'R', d: `M0 ${B}V${T}H65A37.5 37.5 0 0 1 65 ${M}H0M55 ${M}L${W} ${B}`, tone: 'light' },
];

const tones = { dark: 'stroke-brand-700', light: 'stroke-brand-400' };

export function NameArt() {
  return (
    <div className="relative w-full max-w-[760px] px-4 sm:px-0">
      <div className="absolute bottom-[3.9%] left-1/2 h-0.5 w-screen -translate-x-1/2 bg-brand-700" aria-hidden="true" />
      <svg viewBox="0 0 1200 282" role="img" aria-label="BestHR" className="relative block h-auto w-full">
        <title>The BestHR name drawn by hand</title>
        <defs>
          <filter id="hand" x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence type="fractalNoise" baseFrequency="0.018 0.026" numOctaves="2" seed="7" result="noise" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="7" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
        <g filter="url(#hand)">
          {letters.map((letter, index) => (
            <g key={letter.char} transform={`translate(${start + index * step} 0)`}>
              <path
                d={letter.d}
                pathLength={1}
                fill="none"
                strokeWidth={index % 2 === 0 ? 11 : 13}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="1"
                className={`${tones[letter.tone]} motion-safe:animate-[name-draw_1300ms_ease-out_both]`}
                style={{ animationDelay: `${index * 150}ms` }}
              />
              {letter.accent && <circle cx={letter.accent[0]} cy={letter.accent[1]} r="11" className="fill-accent" />}
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}
