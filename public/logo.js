// Last Chance logo: a revolver cylinder seen from the front, one cartridge loaded.
// The cylinder never spins: the shot is planned, not random.

const ACCENT = '#FF5500';
const DARK = '#111111';
const BRASS = '#D9A441';

function cylinderShapes() {
  const c = 32, chambers = [], flutes = [];
  for (let k = 0; k < 6; k++) {
    const a = (-90 + 60 * k) * Math.PI / 180, f = (-60 + 60 * k) * Math.PI / 180;
    const x = (c + 16 * Math.cos(a)).toFixed(2), y = (c + 16 * Math.sin(a)).toFixed(2);
    chambers.push(k === 0
      ? `<circle cx="${x}" cy="${y}" r="6.6" fill="${DARK}"/><circle cx="${x}" cy="${y}" r="5.4" fill="${BRASS}"/><circle cx="${x}" cy="${y}" r="3.6" fill="#B5822A"/><circle cx="${x}" cy="${y}" r="1.7" fill="#F2D08A"/>`
      : `<circle cx="${x}" cy="${y}" r="6.6" fill="${DARK}"/>`);
    flutes.push(`<circle cx="${(c + 30.5 * Math.cos(f)).toFixed(2)}" cy="${(c + 30.5 * Math.sin(f)).toFixed(2)}" r="4.8" fill="${DARK}"/>`);
  }
  return `<circle cx="32" cy="32" r="28" fill="${ACCENT}"/>${flutes.join('')}${chambers.join('')}<circle cx="32" cy="32" r="3.6" fill="${DARK}"/><circle cx="32" cy="32" r="1.4" fill="${ACCENT}"/>`;
}

export function logoMark(className = 'rail-logo') {
  const wrap = document.createElement('div');
  wrap.className = className;
  wrap.title = 'Last Chance';
  wrap.setAttribute('role', 'img');
  wrap.setAttribute('aria-label', 'Last Chance');
  wrap.innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">${cylinderShapes()}</svg>`;
  return wrap;
}

// Side view, drawn back to front with opaque fills so no outline shows through another part.
const GUN = `
<g class="lc-gun"><g class="lc-recoil">
  <path class="lc-line lc-guard" d="M94 82 Q97 98 114 94 Q120 92 118 72"/>
  <path d="M104 74 Q99 82 104 89 L107 88 Q104 81 109 74 Z"/>
  <g class="lc-hammer"><path d="M62 52 L60 40 L52 28 Q50 25 53 24 L56 23 Q58 23 60 26 L68 36 L70 50 Z"/>
    <path class="lc-line lc-fine" d="M53.5 27 L56.5 25.5 M55 29.5 L58 28"/></g>
  <path d="M66 66 L96 71 L88 118 Q86 126 78 126 L58 124 Q50 122 52 114 Z"/>
  <path class="lc-panel" d="M70 76 L90 80 L84 113 Q83 118 79 118 L64 116 Q60 115 61 111 Z"/>
  <path class="lc-line lc-fine" d="M68 84 L86 102 M66 92 L84 110 M65 100 L78 113 M72 80 L88 96 M80 81 L89 90 M86 82 L88 84 M66 106 L82 88 M64 114 L86 90 M70 116 L84 101 M68 98 L84 82 M67 90 L76 81"/>
  <circle class="lc-screw" cx="75" cy="98" r="2.2"/>
  <path d="M64 34 H112 V72 H105 Q100 72 98 76 L94 84 H71 L64 70 Z"/>
  <path class="lc-line lc-fine" d="M64 38 H70"/>
  <circle class="lc-screw" cx="69" cy="48" r="1.6"/><circle class="lc-screw" cx="84" cy="78" r="1.6"/>
  <rect x="76" y="38" width="34" height="32" rx="5"/>
  <rect class="lc-flute" x="81" y="43" width="24" height="5" rx="2.5"/>
  <rect class="lc-flute" x="81" y="60" width="24" height="5" rx="2.5"/>
  <path d="M112 56 H196 Q199 56 199 59 V64 Q199 67 196 67 H112 Z"/>
  <circle class="lc-screw" cx="192" cy="61.5" r="1.8"/>
  <path d="M112 40 H213 Q216 40 216 43 V53 Q216 56 213 56 H112 Z"/>
  <rect x="112" y="36" width="100" height="4"/>
  <path d="M203 36 L205 30 H210 L211 36 Z"/>
  <path class="lc-line lc-fine" d="M120 48 H206"/>
<g class="lc-flash" style="stroke:none">
  <path d="M216 48 L229 40 L226 46 L243 41 L231 48 L243 55 L226 50 L229 56 Z" fill="${ACCENT}"/>
  <circle cx="219.5" cy="48" r="3.4" fill="#FFD2B0"/>
</g>
</g></g>
<g class="lc-smoke"><circle cx="220" cy="46" r="4"/><circle cx="224" cy="44" r="3"/><circle cx="218" cy="42" r="3.4"/></g>`;

// Skippable by click, Space, Enter or Escape. Plays once per page load: the cylinder shows and locks away, the revolver
// appears, the hammer cocks, one shot, the name appears. The revolver stays.
// onCue(name) is called at the moments the sound should play: spin, lock, cock, clack, shot, title (times follow the CSS animation).
export function playIntro({ onCue } = {}) {
  if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const overlay = document.createElement('div');
  overlay.className = 'lc-intro';
  overlay.setAttribute('aria-hidden', 'true');
  const letters = [...'LAST CHANCE'].map((ch, i) => `<span style="--i:${i}">${ch === ' ' ? '&nbsp;' : ch}</span>`).join('');
  overlay.innerHTML = `<svg viewBox="0 0 250 140">${GUN}<g class="lc-cyl"><svg x="72" y="22" width="96" height="96" viewBox="0 0 64 64">${cylinderShapes()}</svg></g></svg>
    <div class="lc-title">${letters}</div><div class="lc-bar"></div>`;
  let done = false;
  const cues = onCue ? [[150, 'spin'], [1060, 'lock'], [1740, 'cock'], [1990, 'clack'], [2220, 'shot'], [2450, 'title']].map(([ms, name]) => setTimeout(() => onCue(name), ms)) : [];
  const onKey = event => {
    if (event.code !== 'Space' && event.key !== ' ' && event.key !== 'Enter' && event.key !== 'Escape') return;
    event.preventDefault(); event.stopPropagation(); finish();
  };
  const finish = () => { if (done) return; done = true; cues.forEach(clearTimeout); overlay.remove(); window.removeEventListener('keydown', onKey, true); };
  overlay.addEventListener('click', finish);
  window.addEventListener('keydown', onKey, true);
  overlay.addEventListener('animationend', event => { if (event.target === overlay) finish(); });
  setTimeout(finish, 5000);
  document.body.append(overlay);
}
