import { LOGOS } from '../shared';
import type { Topic } from '../types';
import { Icon } from './Icon';

const luminance = (hex: string) => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };

// Technology logo (Simple Icons, CC0) or a fallback icon. Dark brand colours turn white on the dark background.
export function SkillLogo({ topic }: { topic: Topic }) {
  const logo = (LOGOS as Record<string, { path: string; color: string }>)[topic.id];
  if (!logo) {
    if (topic.id.startsWith('lang-')) return <span className="text-sm font-semibold">{topic.id.slice(5).toUpperCase()}</span>;
    return <Icon name={topic.icon} size={26} />;
  }
  return (
    <svg viewBox="0 0 24 24" className="logo" aria-hidden="true" style={{ ['--brand' as string]: luminance(logo.color) > 0.22 ? logo.color : '#ffffff' }}>
      <path d={logo.path} />
    </svg>
  );
}
