/** The brand mark: a "play" triangle built from coloured pixels. */
const PIXELS: [number, number, string][] = [
  [0, 0, "#7c5cff"],
  [0, 1, "#a78bfa"], [1, 1, "#ff5ca8"],
  [0, 2, "#3ecfcf"], [1, 2, "#ffc940"], [2, 2, "#3ecf8e"],
  [0, 3, "#ff8a5c"], [1, 3, "#7c5cff"],
  [0, 4, "#ff5ca8"],
];

export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="logo-mark">
      <rect width="32" height="32" rx="7" fill="#1d1830" />
      <rect x="0.5" y="0.5" width="31" height="31" rx="6.5" fill="none" stroke="#3a2f66" />
      {PIXELS.map(([cx, cy, c]) => (
        <rect key={`${cx}-${cy}`} x={9 + cx * 5} y={4 + cy * 5} width="4.4" height="4.4" rx="0.8" fill={c} />
      ))}
    </svg>
  );
}

export default function Logo() {
  return (
    <span className="logo-full">
      <LogoMark />
      <span className="logo-word">
        Pixel<span className="logo-accent">Game</span>Wall
      </span>
    </span>
  );
}
