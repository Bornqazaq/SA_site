// New Year decorations: a Santa hat over avatars and thin garlands of lights.
// To switch the theme off, set NEW_YEAR to false. By default it is on from 1 December to 14 January.
const now = new Date();
export const NEW_YEAR = now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 14);

// Santa hat that sits on the top-left of a round avatar of `size` pixels.
export function SantaHat({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 40 32" width={size * 0.9} height={size * 0.72} aria-hidden="true" className="santa-hat"
      style={{ left: -size * 0.24, top: -size * 0.44 }}>
      <path d="M5 25C8 13 15 5 26 4.5c6-.3 9.5 4 9 10.5-2-3-4.5-4-6.5-2.5 1.5 3.5 2.5 8 3 12.5Z" fill="#d6282b" />
      <path d="M26 4.5c6-.3 9.5 4 9 10.5-2-3-4.5-4-6.5-2.5C27 9 24 7 21 6.6 22.5 5.2 24.2 4.6 26 4.5Z" fill="#a91c20" />
      <rect x="2" y="22" width="33" height="7.5" rx="3.75" fill="#f3f3f3" />
      <circle cx="35" cy="16" r="4.2" fill="#fff" />
    </svg>
  );
}

// Thin garland across the full width of its parent: a sagging wire with small twinkling bulbs.
// The pattern repeats every 64 px, so it works at any width.
export function GarlandStrip({ className = '' }: { className?: string }) {
  if (!NEW_YEAR) return null;
  return (
    <svg className={'garland-strip ' + className} height="16" width="100%" aria-hidden="true">
      <defs>
        <pattern id="garland-pattern" width="64" height="16" patternUnits="userSpaceOnUse">
          <path d="M0 3Q16 11 32 3T64 3" className="garland-wire" />
          <circle cx="11" cy="8.2" r="2.4" className="bulb b0" />
          <circle cx="32" cy="3.4" r="2.4" className="bulb b1" />
          <circle cx="53" cy="8.2" r="2.4" className="bulb b2" />
        </pattern>
      </defs>
      <rect width="100%" height="16" fill="url(#garland-pattern)" />
    </svg>
  );
}
