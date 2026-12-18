import type { Player } from './types';

// Player colours follow the account slot, the same for both viewers: owner purple, friend orange, third yellow.
const PLAYER_COLORS: Record<number, string> = { 1: '#a970ff', 2: '#ff5500', 3: '#ffd23f' };
export const playerColor = (player?: Player | null) => player?.active ? (PLAYER_COLORS[player.id] || PLAYER_COLORS[3]) : '#6b6b6b';
// FACEIT level tier colours.
export const tierColor = (level: number) => level >= 10 ? '#FE1F00' : level >= 8 ? '#FF6309' : level >= 4 ? '#FFC800' : level >= 2 ? '#1CE400' : '#EEEEEE';
export const SUSPECT = 'SUSPECT';
export const STATUS_LABELS = { 'Not started': 'Не начато', 'In progress': 'В процессе', 'Completed': 'Завершено', 'Canceled': 'Отменено' } as const;

export function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10, m100 = n % 100;
  return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many;
}
export const signed = (n: number) => (n > 0 ? '+' : '') + n;
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ');

// Start screen setting, kept in the browser. On by default.
export const introEnabled = () => { try { return localStorage.getItem('roadmap.intro') !== 'off'; } catch { return true; } };
export const setIntroEnabled = (on: boolean) => { try { localStorage.setItem('roadmap.intro', on ? 'on' : 'off'); } catch { /* ignore */ } };
