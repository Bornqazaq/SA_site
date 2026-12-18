import { useApp } from '../store';
import type { Player } from '../types';
import { openPlayer } from '../dialogs';
import { Avatar, LevelBadge, UnknownBadge } from './Player';
import { cx, SUSPECT } from '../util';

// Compact me-vs-rival strip shown in the header of every page.
export function VsStrip() {
  const app = useApp(), { me, rival, tree } = app;
  const chip = (player: Player | undefined) => {
    if (!player?.active) return (
      <div className="flex items-center gap-2 opacity-70" title="Соперник ещё не установлен">
        <Avatar /><span className="flex flex-col text-xs leading-tight"><strong>{SUSPECT}</strong><span className="text-muted">? Elo</span></span><UnknownBadge />
      </div>);
    const r = player.ratings?.[tree];
    return (
      <button type="button" className="flex items-center gap-2 rounded px-1 hover:bg-panel2" onClick={() => openPlayer(app, player)} title={'Профиль ' + player.displayName}>
        <Avatar player={player} /><span className="flex flex-col text-left text-xs leading-tight"><strong>{player.id === app.user.id ? 'Ты' : player.displayName}</strong>
          <span className="text-muted">{r ? r.score + ' Elo' : 'нет древа'}</span></span>
        <LevelBadge level={r?.level || 1} size="sm" />
      </button>);
  };
  const a = me?.ratings?.[tree]?.score ?? 0, b = rival?.active ? rival.ratings?.[tree]?.score : null;
  const diff = b == null ? null : a - b;
  return (
    <div className="order-1 flex w-full items-center justify-between gap-1 rounded border border-line bg-bg2 px-2 py-1 md:order-none md:w-auto md:justify-start md:gap-2">
      {chip(me)}
      <span className={cx('min-w-10 text-center text-sm font-semibold', diff! > 0 ? 'text-pos' : diff! < 0 ? 'text-neg' : 'text-muted')}>
        {diff == null ? 'VS' : diff === 0 ? '=' : (diff > 0 ? '+' : '') + diff}</span>
      {chip(rival)}
    </div>
  );
}
