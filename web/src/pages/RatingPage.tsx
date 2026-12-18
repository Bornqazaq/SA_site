import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import { useApp, type App, type Reward } from '../store';
import type { Player } from '../types';
import { RULES, achievementMetrics, achievementProgress, addDays, inTree, treeById, weekStart } from '../shared';
import { PageHeader } from '../components/PageHeader';
import { Avatar, LevelBadge, UnknownBadge } from '../components/Player';
import { SkillLogo } from '../components/SkillLogo';
import { Icon } from '../components/Icon';
import { Button } from '../components/ui';
import { openFriend, openPlayer, openRules } from '../dialogs';
import { cx, playerColor, plural, signed, SUSPECT, tierColor } from '../util';
import { AchievementRow } from '../components/Moments';

// Start page: the two players side by side for the chosen tree.
export function RatingPage() {
  const app = useApp(), { tree, me, rival, ranking } = app;
  const rivalOn = !!rival?.active, day = ranking.day;
  const [first, second] = taunt(app);
  const feed = [me, rival].filter(p => p?.active).flatMap(p => (p!.feed || []).filter(f => f.trees.includes(tree)).map(f => ({ ...f, player: p! })))
    .sort((a, b) => b.at.localeCompare(a.at));
  const skills = app.state.topics.filter(t => t.core && inTree(t, tree)).sort((a, b) => a.order - b.order);
  return (
    <>
      <PageHeader>
        <span className="text-xs uppercase tracking-widest text-dim">Древо</span>
        {app.myTrees.map(id => {
          const a = me?.ratings?.[id], b = rivalOn ? rival!.ratings?.[id] : null;
          return (
            <button key={id} type="button" aria-pressed={tree === id} onClick={() => app.setTree(id)}
              className={cx('flex items-center gap-2 rounded border px-3 py-1.5 text-sm font-semibold', tree === id ? 'border-accent bg-panel2' : 'border-line2 text-muted hover:text-text')}>
              <Icon name={treeById(id).icon} size={16} />{treeById(id).name}
              <b className="rounded-sm px-1.5 text-xs" style={{ color: tierColor(a?.level || 1), boxShadow: 'inset 0 -2px 0 ' + playerColor(me) }} title={'Ты: уровень ' + (a?.level || 1)}>{a?.level || 1}</b>
              <b className="rounded-sm px-1.5 text-xs" style={{ color: b ? tierColor(b.level) : '#3a3a3a', boxShadow: 'inset 0 -2px 0 ' + playerColor(rival) }}>{b ? b.level : '?'}</b>
            </button>);
        })}
      </PageHeader>
      <main className="mx-auto flex max-w-6xl flex-col gap-5 p-5">
        <div className="grid items-stretch gap-4 lg:grid-cols-[1fr_auto_1fr]">
          <PlayerCard player={me} />
          <div className="grid place-items-center text-3xl font-semibold italic text-dim">VS</div>
          <PlayerCard player={rival} />
        </div>
        <div className="flex items-center gap-3 rounded border-l-2 border-accent bg-panel px-4 py-3">
          <Icon name="swords" className="text-accent" /><div className="flex flex-col"><strong>{first}</strong>{second && <span className="text-muted">{second}</span>}</div>
        </div>
        <section className="panel">
          <PanelHead icon="activity" title={'Активность · ' + treeById(tree).name}>
            <div className="flex items-center gap-1 text-xs text-muted">Меньше{[0, 1, 2, 3, 4].map(l => <span key={l} className={'heat-cell l' + l} style={{ ['--hc' as string]: playerColor(me) }} />)}Больше</div>
          </PanelHead>
          <Heatmap player={me} day={day} />
          <Heatmap player={rivalOn ? rival : null} day={day} />
        </section>
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="panel">
            <PanelHead icon="clock" title="Сегодня"><span className="text-sm text-muted">{day}</span></PanelHead>
            {feed.length ? <div className="flex flex-col gap-2">{feed.map(f => (
              <div key={f.at + f.title} className="flex items-center gap-3 border-l-2 pl-3" style={{ borderColor: playerColor(f.player) }}>
                <Avatar player={f.player} /><div className="flex min-w-0 flex-1 flex-col"><strong className="truncate">{f.title}</strong>
                  <span className="text-sm text-muted"><b>{f.player.displayName}</b> · {f.skill} · {new Date(f.at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', hour12: false })}</span></div>
                <span className="font-semibold text-pos">+{f.points[tree] || 0}</span>
              </div>))}</div>
              : <div className="flex flex-col items-center gap-1 py-6 text-center text-muted"><Icon name="target" size={28} /><strong className="text-text">Сегодня пока пусто</strong><span>Закрой первый модуль и забери очки раньше соперника.</span></div>}
          </section>
          <section className="panel">
            <PanelHead icon="chart" title="Разбор Elo"><Button variant="ghost" small icon="book" onClick={() => openRules(app)}>Правила</Button></PanelHead>
            <Breakdown />
          </section>
        </div>
        <Achievements />
        <section className="panel">
          <PanelHead icon="route" title="Навыки: кто дальше" />
          <div className="flex flex-col gap-2">{skills.map(t => {
            const a = me?.ratings?.[tree]?.skills?.[t.id] ?? 0, b = rivalOn ? rival!.ratings?.[tree]?.skills?.[t.id] ?? 0 : null;
            return (
              <div key={t.id} className="grid grid-cols-[28px_minmax(0,180px)_1fr_90px] items-center gap-3 text-sm">
                <span className="cp-face !transform-none [&_.logo]:!h-5 [&_.logo]:!w-5"><SkillLogo topic={t} /></span>
                <span className="truncate" title={t.title}>{t.title}</span>
                <div className="flex flex-col gap-1">
                  <Bar percent={a} color={playerColor(me)} />
                  {b == null ? <div className="h-1.5 rounded bg-panel3 opacity-40" /> : <Bar percent={b} color={playerColor(rival)} />}
                </div>
                <span className="text-right"><b style={{ color: playerColor(me) }}>{a}%</b> <b style={{ color: playerColor(rival) }}>{b == null ? '?' : b + '%'}</b></span>
              </div>);
          })}</div>
        </section>
      </main>
    </>
  );
}

const Bar = ({ percent, color }: { percent: number; color: string }) => (
  <div className="h-1.5 overflow-hidden rounded bg-panel3">
    <motion.div className="h-full" style={{ background: color }} initial={{ width: 0 }} animate={{ width: percent + '%' }} transition={{ duration: .6, ease: 'easeOut' }} />
  </div>);

const PanelHead = ({ icon, title, children }: { icon: string; title: string; children?: ReactNode }) => (
  <div className="mb-4 flex items-center gap-3"><h3 className="flex flex-1 items-center gap-2 uppercase"><Icon name={icon} className="text-accent" />{title}</h3>{children}</div>);

function taunt(app: App): [string, string] {
  const { tree, me, rival } = app, mine = me?.ratings?.[tree], theirs = rival?.ratings?.[tree];
  if (!rival?.active) return ['Соперник: ' + SUSPECT + '. Личность не установлена.', 'Он где-то рядом и уже идёт по древу. Не сбавляй темп.'];
  if (!theirs || !mine) return [rival.displayName + ' не выбрал древо ' + treeById(tree).name + '.', ''];
  const gap = mine.score - theirs.score, name = rival.displayName;
  const first = gap < 0 ? name + ' впереди на ' + (-gap) + ' Elo. Догоняй.' : gap > 0 ? 'Ты впереди на ' + gap + ' Elo. Не расслабляйся.' : 'Ничья. Кто первый сорвётся?';
  const a = mine.todayCount, b = theirs.todayCount;
  const second = b > 0 && a === 0 ? name + ' сегодня уже закрыл ' + b + ' ' + plural(b, 'модуль', 'модуля', 'модулей') + '. У тебя ноль.'
    : a > 0 && b === 0 ? name + ' сегодня ещё ничего не сделал.'
    : a > 0 ? 'Сегодня: ты ' + a + ', ' + name + ' ' + b + '.'
    : 'Сегодня никто ничего не закрыл. Пустой день стоит −' + RULES.idleBase + ' Elo.';
  return [first, second];
}

const Stat = ({ value, label, mood }: { value: string; label: string; mood?: 'pos' | 'neg' | '' }) => (
  <div className="flex flex-col items-center rounded bg-bg2 px-2 py-2"><strong className={mood === 'pos' ? 'text-pos' : mood === 'neg' ? 'text-neg' : ''}>{value}</strong><span className="text-xs uppercase text-dim">{label}</span></div>);

function PlayerCard({ player }: { player?: Player }) {
  const app = useApp(), { tree } = app;
  if (!player?.active) return (
    <section className="panel flex flex-col gap-4 opacity-80">
      <div className="flex items-center gap-4"><Avatar size="xl" /><div className="flex-1"><div className="text-xs uppercase text-dim">Соперник</div><h2 className="text-2xl">{SUSPECT}</h2></div><UnknownBadge size="lg" /></div>
      <div className="text-5xl font-semibold">? <span className="text-base text-dim">ELO</span></div>
      <div className="grid grid-cols-5 gap-2">{['Сегодня', 'Неделя', 'Серия', 'Модули', 'Древо'].map(l => <Stat key={l} value="?" label={l} />)}</div>
      {app.user.id === 1 && <Button variant="ghost" icon="key" onClick={() => openFriend(app)}>Создать аккаунт друга</Button>}
    </section>);
  const r = player.ratings?.[tree], isMe = player.id === app.user.id, color = playerColor(player);
  if (!r) return <section className="panel flex items-center gap-4"><Avatar player={player} size="xl" /><div><h2 className="text-2xl">{player.displayName}</h2><p className="text-muted">Древо не выбрано.</p></div></section>;
  return (
    <section className="panel flex flex-col gap-4" style={{ borderTop: '2px solid ' + color }}>
      <button type="button" className="flex items-center gap-4 text-left" onClick={() => openPlayer(app, player)}>
        <Avatar player={player} size="xl" />
        <div className="flex-1"><div className="text-xs uppercase text-dim">{isMe ? 'Ты' : 'Соперник'}</div><h2 className="text-2xl">{player.displayName}</h2></div>
        <LevelBadge level={r.level} size="lg" />
      </button>
      <div className="text-5xl font-semibold">{r.score} <span className="text-base text-dim">ELO</span></div>
      <div>
        <div className="h-2 overflow-hidden rounded bg-panel3"><motion.div className="h-full" style={{ background: tierColor(r.level) }} initial={{ width: 0 }} animate={{ width: r.percent + '%' }} transition={{ duration: .7 }} /></div>
        <div className="mt-1 flex justify-between text-sm text-muted">{r.next ? <><span>Уровень {r.level}</span><span>+{r.remaining} до {r.level + 1}</span></> : <><span>Уровень 10</span><span>{r.done ? 'Древо закрыто' : 'Максимум'}</span></>}</div>
      </div>
      <div className="grid grid-cols-5 gap-2">
        <Stat value={signed(r.todayPoints)} label="Сегодня" mood={r.todayPoints < 0 ? 'neg' : r.todayPoints > 0 ? 'pos' : ''} />
        <Stat value={signed(r.weekPoints)} label="Неделя" mood={r.weekPoints < 0 ? 'neg' : r.weekPoints > 0 ? 'pos' : ''} />
        <Stat value={r.streak + ' дн'} label="Серия" mood={r.streak >= 3 ? 'pos' : ''} />
        <Stat value={r.modulesDone + '/' + r.modulesTotal} label="Модули" />
        <Stat value={r.percent + '%'} label="Древо" />
      </div>
      {(r.idleDays ?? 0) >= 1 && !r.done && <div className="flex items-center gap-2 text-sm text-warn"><Icon name="flame" />
        {r.idleDays === 1 ? 'Вчера без активности' : r.idleDays + ' ' + plural(r.idleDays!, 'день', 'дня', 'дней') + ' без активности'}</div>}
    </section>);
}

// Half a year of activity, one cell per day. Cells appear column by column (one column = one week).
function Heatmap({ player, day }: { player?: Player | null; day: string }) {
  const { tree } = useApp();
  if (!player) return (
    <div className="flex items-center gap-4 border-t border-line py-3 opacity-70"><Avatar /><div className="w-40"><strong>{SUSPECT}</strong><div className="text-sm text-muted">? за полгода · серия ?</div></div>
      <span className="text-muted">Активность скрыта: ???</span></div>);
  const r = player.ratings?.[tree], end = addDays(weekStart(day), 6), start = addDays(weekStart(day), -25 * 7);
  const days: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) days.push(d);
  const total = Object.values(r?.heatmap || {}).reduce((s, v) => s + v, 0);
  return (
    <div className="flex flex-wrap items-center gap-4 border-t border-line py-3" style={{ ['--hc' as string]: playerColor(player) }}>
      <div className="flex w-52 items-center gap-3"><Avatar player={player} /><div><strong>{player.displayName}</strong>
        <div className="text-sm text-muted">{r ? total + ' за полгода · серия ' + r.streak : 'не выбрал древо'}</div></div></div>
      {r ? (
        <div className="grid grid-flow-col grid-rows-7 gap-[3px] overflow-x-auto">
          {days.map((d, i) => {
            const n = r.heatmap?.[d] || 0, lvl = n === 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : n <= 5 ? 3 : 4;
            return <motion.span key={d} title={d + ': ' + n + ' закрыто'} className={cx('heat-cell', 'l' + lvl, d > day && 'future', d === day && 'today')}
              initial={{ opacity: 0, scale: .3 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: Math.floor(i / 7) * .02, duration: .2 }} />;
          })}
        </div>) : <span className="text-muted">Это древо не выбрано</span>}
    </div>);
}

function Breakdown() {
  const { tree, me, rival, user } = useApp(), rivalOn = !!rival?.active;
  const rows: [keyof NonNullable<Player['ratings'][string]>['breakdown'], string, string][] = [['modules', 'Модули', 'layers'], ['bonuses', 'Бонусы', 'zap'], ['penalties', 'Штрафы', 'flame'], ['treeBonus', 'Бонус за древо', 'award']];
  const cell = (p: Player | undefined, k: typeof rows[number][0]) => {
    const v = p?.ratings?.[tree]?.breakdown?.[k];
    if (v == null) return <span className="text-dim">—</span>;
    if (k === 'penalties') return <span className={v ? 'text-neg' : 'text-dim'}>{v ? '−' + v : '0'}</span>;
    return <span className={v > 0 ? 'text-pos' : 'text-dim'}>{(v > 0 ? '+' : '') + v}</span>;
  };
  const who = (p?: Player | null) => <span className="inline-flex items-center gap-2" style={{ color: playerColor(p) }}><Avatar player={p} size="sm" />{p?.active ? (p.id === user.id ? 'Ты' : p.displayName) : SUSPECT}</span>;
  return (
    <table className="w-full text-sm [&_td]:py-2 [&_td]:text-right [&_th]:py-2 [&_th]:text-left">
      <thead><tr className="text-muted"><th scope="col">Источник</th><th scope="col" className="!text-right">{who(me)}</th><th scope="col" className="!text-right">{who(rivalOn ? rival : null)}</th></tr></thead>
      <tbody>
        {rows.map(([k, label, icon]) => <tr key={k} className="border-t border-line"><th scope="row" className="flex items-center gap-2 font-normal"><Icon name={icon} size={16} className="text-dim" />{label}</th>
          <td>{cell(me, k)}</td><td>{rivalOn ? cell(rival, k) : <span className="text-dim">?</span>}</td></tr>)}
        <tr className="border-t border-line2 text-base font-semibold"><th scope="row">Итого Elo</th>
          <td style={{ color: playerColor(me) }}>{me?.ratings?.[tree]?.score ?? '—'}</td><td style={{ color: playerColor(rivalOn ? rival : null) }}>{rivalOn ? rival!.ratings?.[tree]?.score ?? '—' : '?'}</td></tr>
      </tbody>
    </table>);
}

// Achievements are derived from the progress (nothing is stored on the server). Once earned on this device they stay earned.
function Achievements() {
  const app = useApp(), { me, rival, state, known } = app;
  const list = achievementProgress(achievementMetrics(state, me?.ratings, rival?.active ? rival.ratings : null))
    .map(a => ({ ...a, unlocked: a.unlocked || known.includes(a.id) }));
  const got = list.filter(a => a.unlocked).length;
  const sorted = [...list].sort((a, b) => Number(b.unlocked) - Number(a.unlocked) || b.value / b.goal - a.value / a.goal);
  return (
    <section className="panel">
      <PanelHead icon="award" title="Ачивки"><span className="text-sm text-muted">{got} из {list.length}</span></PanelHead>
      <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
        {sorted.map(a => <AchievementRow key={a.id} a={a as Reward} locked={!a.unlocked} progress={a.unlocked ? undefined : { value: a.value, goal: a.goal }} />)}
      </div>
    </section>);
}
