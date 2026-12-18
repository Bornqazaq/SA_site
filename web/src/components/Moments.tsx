import { useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, animate, motion } from 'framer-motion';
import { useApp, type Moment, type Reward } from '../store';
import { RULES, treeById } from '../shared';
import { plural, reducedMotion, cx } from '../util';
import { play } from '../sound';
import { LevelBadge } from './Player';
import { SkillLogo } from './SkillLogo';
import { Icon } from './Icon';
import { Button } from './ui';
import type { Topic } from '../types';

const TIERS = { bronze: '#cd7f32', silver: '#c9d1dc', gold: '#ffc800' } as const;
const TIER_NAMES = { bronze: 'Бронза', silver: 'Серебро', gold: 'Золото' } as const;
// Pop-up cards (skill, achievements) leave the page usable; full-screen moments (level, tree closed, idle) block it.
const isCard = (m: Moment) => m.kind === 'skill' || m.kind === 'achievements';

// Celebrations, one after another: skill finished, achievement, level up or down, tree closed, idle days.
export function Moments() {
  const { moment, setMoment } = useApp();
  const [paused, setPaused] = useState(false); // the pointer is over a card: it stays
  const close = () => { setPaused(false); setMoment(null); };

  // Sound of the moment that is on screen now.
  useEffect(() => {
    if (!moment) return;
    switch (moment.kind) {
      case 'skill': play('skill'); if (moment.achievements.length) play('achievement', { delay: .95 }); break;
      case 'achievements': play('achievement'); break;
      case 'level': play('levelup'); break;
      case 'done': play('treeDone'); break;
      case 'leveldown': play('leveldown'); break;
      case 'idle': play('shot'); play('eloDown', { delay: .4 }); break;
    }
  }, [moment]);
  // Cards leave by themselves; the level-up screen too. The idle warning and the closed tree wait for a click.
  useEffect(() => {
    if (!moment) return;
    const ms = moment.kind === 'skill' ? (moment.achievements.length ? 11000 : 8000) : moment.kind === 'achievements' ? 8000 : moment.kind === 'level' ? 6000 : 0;
    if (!ms) return;
    if (paused) return;
    const timer = setTimeout(close, ms);
    return () => clearTimeout(timer);
  }, [moment, paused]);
  // Escape closes the moment first; it must not also close the window behind it.
  useEffect(() => {
    if (!moment) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); close(); } };
    window.addEventListener('keydown', onKey, true); return () => window.removeEventListener('keydown', onKey, true);
  }, [moment]);

  return (
    <AnimatePresence mode="wait">
      {moment && (isCard(moment)
        ? <RewardCard key={'card-' + momentKey(moment)} moment={moment} close={close} hold={setPaused} />
        : <FullScreen key={'full-' + momentKey(moment)} moment={moment} close={close} />)}
    </AnimatePresence>
  );
}
const momentKey = (m: Moment) => m.kind + ('topics' in m ? m.topics.map(t => t.id).join() : '') + ('achievements' in m ? m.achievements.map(a => a.id).join() : '') + (m.kind === 'level' || m.kind === 'done' ? m.level : '');

function useCountUp(target: number) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (reducedMotion() || !target) { setValue(target); return; }
    const controls = animate(0, target, { duration: .9, delay: .35, ease: 'easeOut', onUpdate: v => setValue(Math.round(v)) });
    return () => controls.stop();
  }, [target]);
  return value;
}

// Pop-up: skill finished (with Elo, progress to the next level and the achievements it opened) or achievements alone.
function RewardCard({ moment, close, hold }: { moment: Extract<Moment, { kind: 'skill' | 'achievements' }>; close: () => void; hold: (on: boolean) => void }) {
  const skill = moment.kind === 'skill' ? moment : null;
  // The Elo the save really brought (skill share plus the day's bonuses), or the skill share when the total is not known.
  const points = skill ? (skill.gained > 0 ? skill.gained : skill.topics.reduce((sum, t) => sum + t.points, 0)) : 0;
  const shown = useCountUp(points);
  return (
    <motion.div role="status" aria-live="polite" aria-label={skill ? 'Навык освоен' : 'Новая ачивка'}
      className="fixed inset-x-0 top-[9vh] z-[60] mx-auto w-[min(94vw,470px)]"
      initial={{ opacity: 0, y: -36, scale: .92 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -24, scale: .96 }}
      transition={{ type: 'spring', stiffness: 260, damping: 22 }} onMouseEnter={() => hold(true)} onMouseLeave={() => hold(false)}>
      <div className="relative overflow-hidden rounded-md border border-[#ff550088] bg-[#141110f5] shadow-[0_0_60px_#ff550055,0_20px_50px_#000]">
        <motion.div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-linear-to-b from-[#ff550033] to-transparent" initial={{ opacity: 0 }} animate={{ opacity: [0, 1, .6] }} transition={{ duration: 1.2 }} />
        <button type="button" onClick={close} aria-label="Закрыть награду" className="absolute right-2 top-2 z-10 rounded p-1.5 text-muted hover:bg-panel3 hover:text-text"><Icon name="x" size={16} /></button>
        <div className="relative flex flex-col items-center gap-3 px-6 pb-5 pt-6 text-center">
          <div className="text-xs font-semibold uppercase tracking-[.25em] text-accent">
            {skill ? (skill.topics.length > 1 ? 'Навыки освоены' : 'Навык освоен') : moment.achievements.length > 1 ? 'Новые ачивки' : 'Новая ачивка'}
          </div>
          {skill && skill.topics.map((t, i) => (
            <div key={t.id} className="flex flex-col items-center gap-2">
              <motion.span className="cp-diamond done !m-3 !h-16 !w-16" initial={{ scale: .3, rotate: 0 }} animate={{ scale: 1, rotate: 45 }} transition={{ type: 'spring', stiffness: 220, damping: 12, delay: .1 + i * .1 }}>
                <span className="cp-face"><SkillLogo topic={{ id: t.id, icon: t.icon } as Topic} /></span>
              </motion.span>
              <h2 className="text-2xl uppercase leading-tight">{t.title}</h2>
            </div>))}
          {skill && <Burst />}
          {skill && (points > 0
            ? <div className="flex flex-col items-center">
                <strong className="text-4xl text-pos [text-shadow:0_0_18px_#1ce40066]">+{shown} Elo</strong>
                <span className="text-sm text-muted">за {skill.topics.length > 1 ? 'навыки' : 'навык'} и бонусы дня · {treeById(skill.tree).name}</span>
              </div>
            : <p className="text-sm text-muted">Свой навык: пройден, но Elo не даёт. Elo приносят базовые навыки.</p>)}
          {skill && skill.next != null && (
            <div className="w-full">
              <div className="h-2 overflow-hidden rounded bg-panel3"><motion.div className="h-full bg-accent" initial={{ width: 0 }} animate={{ width: skill.percent + '%' }} transition={{ duration: .8, delay: .4 }} /></div>
              <div className="mt-1 flex justify-between text-xs text-muted"><span>Уровень {skill.level}</span><span>+{skill.remaining} Elo до {skill.level + 1}</span></div>
            </div>)}
          {moment.achievements.length > 0 && (
            <div className={cx('flex w-full flex-col gap-2', skill && 'border-t border-line pt-3')}>
              {moment.achievements.map((a, i) => <AchievementRow key={a.id} a={a} delay={.5 + i * .15} />)}
            </div>)}
        </div>
      </div>
    </motion.div>
  );
}

export function AchievementRow({ a, delay = 0, locked, progress }: { a: Reward; delay?: number; locked?: boolean; progress?: { value: number; goal: number } }) {
  const color = TIERS[a.tier];
  return (
    <motion.div className={cx('flex items-center gap-3 rounded border bg-bg2 p-2.5 text-left', locked ? 'border-line opacity-60' : 'border-line2')}
      initial={{ opacity: 0, x: -16 }} animate={{ opacity: locked ? .6 : 1, x: 0 }} transition={{ delay }}>
      <span className="grid h-10 w-10 flex-none place-items-center rounded-full border-2" style={{ borderColor: locked ? '#444' : color, color: locked ? '#777' : color, boxShadow: locked ? undefined : '0 0 14px ' + color + '55' }}>
        <Icon name={locked ? 'lock' : a.icon} size={18} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <strong className="text-sm">{a.title}</strong>
        <span className="text-xs text-muted">{a.text}</span>
        {progress && <span className="mt-1 flex items-center gap-2"><span className="h-1 flex-1 overflow-hidden rounded bg-panel3"><span className="block h-full" style={{ width: progress.value / progress.goal * 100 + '%', background: color }} /></span><small className="text-dim">{progress.value}/{progress.goal}</small></span>}
      </span>
      {!progress && <span className="text-[0.65rem] font-semibold uppercase tracking-wider" style={{ color }}>{TIER_NAMES[a.tier]}</span>}
    </motion.div>);
}

// A burst of sparks behind the card header.
const SPARK_COLORS = ['#ff5500', '#ffb347', '#ffd166', '#ff7f50', '#ffffff'];
function Burst() {
  if (reducedMotion()) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute left-1/2 top-[88px] h-0 w-0">
      {Array.from({ length: 22 }, (_, i) => {
        const angle = i / 22 * Math.PI * 2 + (i % 2) * .15, r = 90 + (i % 4) * 28;
        return <motion.i key={i} className="cp-spark" style={{ background: SPARK_COLORS[i % 5], color: SPARK_COLORS[i % 5] }}
          initial={{ x: 0, y: 0, opacity: 1, scale: 1.2 }} animate={{ x: Math.cos(angle) * r, y: Math.sin(angle) * r * .8, opacity: 0, scale: .2 }} transition={{ duration: .9 + (i % 3) * .15, ease: 'easeOut', delay: .15 }} />;
      })}
    </div>);
}

function FullScreen({ moment, close }: { moment: Exclude<Moment, { kind: 'skill' | 'achievements' }>; close: () => void }) {
  const { rival } = useApp();
  let body: ReactNode = null;
  if (moment.kind === 'level' || moment.kind === 'done') {
    const name = treeById(moment.tree).name;
    body = <>
      <div className="text-sm uppercase tracking-[.2em] text-accent">{moment.kind === 'done' ? 'Древо закрыто' : name + ' · новый уровень'}</div>
      <motion.div initial={{ scale: .2, rotate: -40, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 180, damping: 12 }}
        className="drop-shadow-[0_0_30px_#ff550099]"><LevelBadge level={moment.level} size="xl" pop /></motion.div>
      <motion.h2 initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: .5 }} className="text-[clamp(2rem,6vw,4rem)] uppercase italic tracking-wider">
        {moment.kind === 'done' ? name + ' · 10' : 'Уровень ' + moment.level}</motion.h2>
      <p className="max-w-lg text-[#d4d4d4]">{moment.kind === 'done' ? 'Все базовые навыки пройдены. Штрафы за простой в этом древе больше не действуют.'
        : rival?.active ? rival.displayName + ' на ' + (rival.ratings?.[moment.tree]?.level ?? '—') + ' уровне.' : ''}</p>
      {moment.kind === 'done' && <Burst />}
    </>;
  } else if (moment.kind === 'leveldown') {
    body = <>
      <div className="text-sm uppercase tracking-[.2em] text-neg">{treeById(moment.tree).name} · уровень понижен</div>
      <div className="flex items-center gap-4 opacity-90">
        <LevelBadge level={moment.from} size="lg" /><Icon name="chevron-right" size={36} className="text-neg" />
        <motion.div initial={{ scale: 1.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: .25 }}><LevelBadge level={moment.level} size="xl" /></motion.div>
      </div>
      <h2 className="text-[clamp(2rem,6vw,3.4rem)] uppercase italic text-neg">Упал до {moment.level} уровня</h2>
      <p className="max-w-lg text-[#d4d4d4]">Elo опустилось ниже границы уровня. Закрой модуль сегодня, чтобы вернуть его.</p>
    </>;
  } else if (moment.kind === 'idle') {
    const lost = Array.from({ length: moment.days - 1 }, (_, i) => RULES.idleBase + RULES.idleStep * i).reduce((a, b) => a + b, 0);
    const theirs = rival?.active ? rival.ratings?.[moment.tree] : null;
    body = <>
      <div className="text-sm uppercase tracking-[.2em] text-accent">{treeById(moment.tree).name}</div>
      <h2 className="text-[clamp(2rem,6vw,4rem)] uppercase italic">{moment.days + ' ' + plural(moment.days, 'день', 'дня', 'дней')} без работы</h2>
      <motion.p initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-5xl font-semibold text-neg">−{lost} Elo</motion.p>
      {theirs && <p>{rival!.displayName}: {theirs.score} Elo, серия {theirs.streak} {plural(theirs.streak, 'день', 'дня', 'дней')}.</p>}
      <p className="text-muted">Каждый следующий пустой день снимает на {RULES.idleStep} Elo больше.</p>
    </>;
  }
  const danger = moment.kind === 'idle' || moment.kind === 'leveldown';
  return (
    <motion.div role="dialog" aria-modal="true" aria-label="Событие" onClick={e => { if (e.target === e.currentTarget) close(); }}
      className={'fixed inset-0 z-[60] flex flex-col items-center justify-center gap-4 overflow-auto p-6 text-center ' +
        (danger ? 'bg-[radial-gradient(circle_at_50%_45%,#2a0505f2,#050505f8_60%)]' : 'bg-[radial-gradient(circle_at_50%_45%,#2a1205f2,#050505f7_60%)]')}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      {body}
      <Button variant="primary" className="mt-4 min-w-40" autoFocus onClick={close}>Понял</Button>
    </motion.div>
  );
}

export function Toasts() {
  const { toasts } = useApp();
  const TONES = {
    info: 'border-line2 bg-panel2', pos: 'border-[#1c7a12] bg-[#0f2a0c] text-[#b6ffae]',
    neg: 'border-[#7a2a2a] bg-[#2d1212] text-[#ffb3b3]', err: 'border-[#6b2222] bg-[#3a1515] text-[#ffb3b3]'
  } as const;
  return (
    <div aria-live="polite" className="pointer-events-none fixed bottom-20 right-3 z-[70] md:bottom-4 md:right-4 flex max-w-[calc(100vw-2rem)] flex-col gap-2">
      <AnimatePresence>
        {toasts.map(t => (
          <motion.div key={t.id} role={t.tone === 'err' ? 'alert' : 'status'} layout initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ opacity: 0 }}
            className={'rounded border px-4 py-2 text-sm shadow-xl ' + TONES[t.tone]}>{t.text}</motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
