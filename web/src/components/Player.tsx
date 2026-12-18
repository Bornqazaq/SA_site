import { motion } from 'framer-motion';
import type { Player } from '../types';
import { cx, playerColor, tierColor, SUSPECT } from '../util';
import { NEW_YEAR, SantaHat } from './NewYear';

// FACEIT-style level badge: number inside a ring of 10 segments, tier colour.
const SIZES = { sm: 34, md: 44, lg: 72, xl: 150 } as const;
export function LevelBadge({ level = 1, size = 'md', pop }: { level?: number; size?: keyof typeof SIZES; pop?: boolean }) {
  const px = SIZES[size];
  const segments = Array.from({ length: 10 }, (_, i) => {
    const a1 = (-90 + i * 36 + 3) * Math.PI / 180, a2 = (-90 + (i + 1) * 36 - 3) * Math.PI / 180, r = 19;
    const p = (a: number) => (24 + r * Math.cos(a)).toFixed(2) + ' ' + (24 + r * Math.sin(a)).toFixed(2);
    return 'M ' + p(a1) + ' A ' + r + ' ' + r + ' 0 0 1 ' + p(a2);
  });
  return (
    <svg viewBox="0 0 48 48" width={px} height={px} className="flex-none" role="img" aria-label={'Уровень ' + level} style={{ ['--tier' as string]: tierColor(level) }}>
      <circle cx="24" cy="24" r="22" className="lb-bg" />
      {segments.map((d, i) => pop
        // Level-up: the segments light up one after another.
        ? <motion.path key={i} d={d} className={cx('lb-seg', i < level && 'on')} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: .2 + i * .06, duration: .2 }} />
        : <path key={i} d={d} className={cx('lb-seg', i < level && 'on')} />)}
      <text x="24" y="25" className="lb-num" textAnchor="middle" dominantBaseline="middle">{level}</text>
    </svg>
  );
}
export function UnknownBadge({ size = 'sm' }: { size?: keyof typeof SIZES }) {
  const px = SIZES[size];
  return <span role="img" aria-label="Уровень неизвестен" className="grid flex-none place-items-center rounded-full border border-line2 bg-[#0d0d0d] font-semibold text-dim" style={{ width: px, height: px }}>?</span>;
}

// Default avatar for anyone without a photo: an incognito figure (hat and glasses). Only photos can be uploaded.
const AV = { sm: 26, md: 34, lg: 64, xl: 88 } as const;
export function Avatar({ player, size = 'md' }: { player?: Player | null; size?: keyof typeof AV }) {
  const px = AV[size];
  return (
    <span className="relative inline-flex flex-none">
      <AvatarFace player={player} px={px} />
      {NEW_YEAR && <SantaHat size={px} />}
    </span>
  );
}
function AvatarFace({ player, px }: { player?: Player | null; px: number }) {
  const style = { width: px, height: px, boxShadow: '0 0 0 2px ' + playerColor(player) };
  if (player?.active && player.avatar)
    return <span className="inline-block flex-none overflow-hidden rounded-full" style={style}><img src={'/api/avatar/' + player.id + '?v=' + player.avatar} alt="" className="h-full w-full object-cover" /></span>;
  return (
    <span className={cx('incognito grid flex-none place-items-center rounded-full bg-panel3', !player?.active && 'suspect')} style={style} title={player?.active ? player.displayName : SUSPECT}>
      <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M10.2 13.4 11.6 7.6Q12.1 5.6 14 6.2L16 6.9 18 6.2Q19.9 5.6 20.4 7.6L21.8 13.4Z" /><rect x="5.5" y="13.2" width="21" height="2.4" rx="1.2" />
        <g fill="none" strokeWidth="2"><circle cx="11.3" cy="21.2" r="3.5" /><circle cx="20.7" cy="21.2" r="3.5" /><path d="M14.8 20.9q1.2-1 2.4 0" /></g></svg>
    </span>
  );
}
