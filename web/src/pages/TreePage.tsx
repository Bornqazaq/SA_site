import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useApp } from '../store';
import type { State, Topic } from '../types';
import { formatMinutes, inTree, isRecommendedLocked, modulePoints, prerequisites, skillPoints, topicStatus, topicTasks, treeById } from '../shared';
import { PageHeader } from '../components/PageHeader';
import { SkillLogo } from '../components/SkillLogo';
import { Icon } from '../components/Icon';
import { Button, IconButton } from '../components/ui';
import { openBulkModules, openLink, openModule, openSkill } from '../dialogs';
import { SkillModal } from './SkillModal';
import { cx, reducedMotion, STATUS_LABELS, SUSPECT } from '../util';
import { play } from '../sound';
import { GarlandStrip, NEW_YEAR } from '../components/NewYear';
import { LavaWater } from '../components/LavaWater';

// Skill tree. First click on a skill expands its modules on the map, the second click opens the skill window.
export function TreePage() {
  const app = useApp(), { tree, me, rival } = app;
  const [expanded, setExpanded] = useState('');
  const [selected, setSelected] = useState('');
  const [detailOpen, setDetailOpen] = useState(false);
  const [editMap, setEditMap] = useState(false);
  const width = useWindowWidth();
  useEffect(() => { setExpanded(''); setDetailOpen(false); }, [tree]);
  useEffect(() => { app.setEditing(editMap); }, [editMap]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !app.dialogs.length && !detailOpen) setExpanded(''); };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, [app.dialogs.length, detailOpen]);

  const topics = app.state.topics.filter(t => inTree(t, tree)).sort((a, b) => a.order - b.order);
  const mine = me?.ratings?.[tree], theirs = rival?.ratings?.[tree];
  const selectedTopic = app.state.topics.find(t => t.id === selected);
  return (
    <>
      <PageHeader>
        <div role="group" aria-label="Древо" className="flex flex-wrap gap-1">
          {app.myTrees.map(id => (
            <button key={id} type="button" aria-pressed={tree === id} onClick={() => app.setTree(id)}
              className={cx('relative flex items-center gap-2 px-3 py-2 text-sm font-semibold uppercase tracking-wide', tree === id ? 'text-text' : 'text-muted hover:text-text')}>
              <Icon name={treeById(id).icon} size={16} />{treeById(id).name}
              {tree === id && <motion.span layoutId="tree-tab" className="absolute inset-x-0 -bottom-[13px] h-0.5 bg-accent" />}
            </button>))}
        </div>
      </PageHeader>
      <main className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-end gap-6">
          <div className="flex-1"><span className="text-xs uppercase tracking-[.2em] text-accent">Древо навыков</span><h1 className="text-3xl uppercase">{treeById(tree).name}</h1></div>
          <ScoreItem name="Ты" percent={mine?.percent} done={mine?.skillsDone} total={mine?.skillsTotal} />
          {rival?.active ? <ScoreItem name={rival.displayName} percent={theirs?.percent} done={theirs?.skillsDone} total={theirs?.skillsTotal} rival />
            : <ScoreItem name={SUSPECT} rival unknown />}
          <div className="flex gap-2">
            {width > 950 && <Button variant={editMap ? 'primary' : 'ghost'} icon={editMap ? 'check' : 'move'} onClick={() => { setEditMap(!editMap); setExpanded(''); }}>{editMap ? 'Готово' : 'Двигать'}</Button>}
            <Button variant="ghost" icon="link" className="max-md:hidden" onClick={() => openLink(app, selected)}>Связь</Button>
            <Button variant="primary" icon="plus" onClick={() => openSkill(app, null, id => { setSelected(id); setExpanded(id); })}>Навык</Button>
          </div>
        </div>
        {topics.length
          ? <SkillMap topics={topics} narrow={width <= 950} editMap={editMap} expanded={expanded} selected={selected}
              onSkill={id => { setSelected(id); if (editMap) return; if (expanded === id) setDetailOpen(true); else setExpanded(id); }}
              onOpen={() => setDetailOpen(true)} onCollapse={() => setExpanded('')} />
          : <div className="panel flex flex-col items-center gap-2 py-10 text-center"><Icon name="spark" size={28} /><h3>Пустое древо</h3><p className="text-muted">Добавь первый навык.</p>
              <Button variant="primary" icon="plus" onClick={() => openSkill(app)}>Добавить навык</Button></div>}
        <div className="flex flex-wrap items-center gap-4 text-sm text-[#bbb]">
          <Legend cls="done" label="Пройдено" /><Legend cls="progress" label="В процессе" /><Legend cls="todo" label="Доступно" />
          <Legend cls="locked" label="Сначала основы" /><Legend cls="custom" label="Личный / общий навык (без Elo)" />
          <span className="text-muted">{editMap ? 'Перетаскивай навыки, позиции сохраняются.' : 'Клик по навыку раскрывает модули. Второй клик открывает окно навыка.'}</span>
        </div>
      </main>
      <AnimatePresence>{detailOpen && selectedTopic && <SkillModal key="skill" topic={selectedTopic} close={() => setDetailOpen(false)} />}</AnimatePresence>
    </>
  );
}

const LEGEND_STYLE: Record<string, string> = {
  done: 'border-accent bg-[#ff5500aa] shadow-[0_0_6px_#ff5500]', progress: 'border-accent', todo: 'border-[#6b6b6b]',
  locked: 'border-dashed border-[#6b6b6b] opacity-60', custom: 'border-dashed border-[#888]'
};
const Legend = ({ cls, label }: { cls: string; label: string }) => (
  <span className="flex items-center gap-2"><i className={cx('h-[11px] w-[11px] rotate-45 border-[1.5px] bg-[#141414]', LEGEND_STYLE[cls])} />{label}</span>);

function ScoreItem({ name, percent, done, total, rival, unknown }: { name: string; percent?: number; done?: number; total?: number; rival?: boolean; unknown?: boolean }) {
  return (
    <div className={cx('flex flex-col border-l-2 pl-3', rival ? 'border-[var(--color-rival)]' : 'border-[var(--color-me)]')}>
      <span className="text-xs uppercase text-dim">{name}</span>
      <strong className="text-2xl">{unknown ? '?%' : percent == null ? '—' : percent + '%'}</strong>
      <small className="text-muted">{unknown ? '? навыков' : percent == null ? 'не выбрал' : (done ?? 0) + '/' + (total ?? 0) + ' навыков'}</small>
    </div>);
}

function useWindowWidth() {
  const [width, setWidth] = useState(window.innerWidth);
  useEffect(() => { const on = () => setWidth(window.innerWidth); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on); }, []);
  return width;
}

export function nodeState(state: State, topic: Topic) {
  const st = topicStatus(state, topic.id);
  if (st === 'Completed') return 'done';
  if (st === 'In progress') return 'progress';
  if (st === 'Canceled') return 'canceled';
  return isRecommendedLocked(state, topic.id) ? 'locked' : 'todo';
}

function Pips({ state, topic }: { state: State; topic: Topic }) {
  const tasks = topicTasks(state, topic.id).filter((t: any) => t.status !== 'Canceled');
  if (!tasks.length) return <span className="text-xs uppercase tracking-widest text-dim">{topic.status === 'Completed' ? 'пройдено' : 'нет модулей'}</span>;
  const done = tasks.filter((t: any) => t.status === 'Completed').length;
  if (tasks.length > 12) return (
    <span className="flex items-center gap-2"><span className="block h-[5px] w-[84px] bg-[#333]"><span className="block h-full bg-accent" style={{ width: Math.round(done / tasks.length * 100) + '%' }} /></span>
      <b className="text-xs text-muted">{done}/{tasks.length}</b></span>);
  return <span className="flex gap-[3px]">{tasks.map((t: any) => <i key={t.id} className={cx('h-1 w-2 -skew-x-[20deg]', t.status === 'Completed' ? 'bg-accent shadow-[0_0_4px_#ff5500]' : 'bg-[#333]')} />)}</span>;
}

type MapProps = { topics: Topic[]; narrow: boolean; editMap: boolean; expanded: string; selected: string; onSkill: (id: string) => void; onOpen: () => void; onCollapse: () => void };
type Drag = { id: string; x: number; y: number; tilt: number; landing?: boolean; snap?: { x: number; y: number }; guideX?: number; guideY?: number };

const SPRING = { type: 'spring', stiffness: 420, damping: 28 } as const;
const clampPos = (v: number) => Math.round(Math.max(60, Math.min(4000, v)));

function SkillMap({ topics, narrow, editMap, expanded: expandedId, selected, onSkill, onOpen, onCollapse }: MapProps) {
  const app = useApp(), { state, tree } = app;
  const canvas = useRef<HTMLDivElement>(null);
  const [canvasWidth, setCanvasWidth] = useState(0);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [settling, setSettling] = useState('');
  const [revealed, setRevealed] = useState<string[]>([]);
  const [waves, setWaves] = useState<{ id: number; x: number; y: number }[]>([]);
  const stage = useRef<HTMLDivElement>(null);
  const ignoreClick = useRef(0);

  // Click on empty background: collapse the modules and send a wave from the click point.
  const clickBackground = (e: React.MouseEvent) => {
    onCollapse();
    if (reducedMotion()) return;
    const box = stage.current!.getBoundingClientRect();
    const drop = { id: performance.now(), x: e.clientX - box.left, y: e.clientY - box.top };
    setWaves(w => [...w, drop]);
    setTimeout(() => setWaves(w => w.filter(d => d !== drop)), 3300); // the shader lets a wave fade out in about 3 s
  };
  useLayoutEffect(() => {
    const el = canvas.current!, ro = new ResizeObserver(() => setCanvasWidth(el.clientWidth));
    ro.observe(el); return () => ro.disconnect();
  }, []);

  // Layout: on narrow screens skills stack in one column; otherwise they keep their saved x/y.
  // `base` ignores the drag, so the map does not shift or rescale while a skill is being moved.
  const base = topics.map((t, i) => narrow ? { ...t, x: 200, y: 140 + i * 210 } : t);
  const placed = base.map(t => drag?.id === t.id ? { ...t, x: drag.x, y: drag.y } : t);
  const points = skillPoints(state, tree), perModule = modulePoints(state, tree);
  const rivalSkills = app.rival?.ratings?.[tree]?.skills;
  const expanded = placed.find(t => t.id === expandedId);
  const modules = expanded ? topicTasks(state, expanded.id).filter((t: any) => t.status !== 'Canceled') : [];
  const perRow = narrow ? 3 : 6, gapX = narrow ? 112 : 124, gapY = 128;
  const modulePos = (i: number, count: number) => {
    const total = count + 1, row = Math.floor(i / perRow), inRow = Math.min(perRow, total - row * perRow), col = i % perRow;
    return { x: expanded!.x + (col - (inRow - 1) / 2) * gapX, y: expanded!.y + 150 + row * gapY };
  };
  const slots = expanded ? Array.from({ length: modules.length + 1 }, (_, i) => modulePos(i, modules.length)) : [];
  const xs = [...base.map(t => t.x), ...slots.map(p => p.x)], ys = [...base.map(t => t.y), ...slots.map(p => p.y)];
  const minX = Math.min(...xs) - 120, minY = Math.min(...ys) - 90, width = Math.max(...xs) - minX + 120, height = Math.max(...ys) - minY + 120;
  const scale = canvasWidth ? Math.min(narrow ? 1 : 1.15, canvasWidth / width) : 1;
  const ids = new Set(placed.map(t => t.id));
  const byId = new Map(placed.map(t => [t.id, t]));

  // Pop / drop effects: played when a skill or a module changes between done and not done.
  const skillPulses = useStatusPulses(topics.map(t => ({ id: t.id, done: topicStatus(state, t.id) === 'Completed' })));
  const modulePulses = useStatusPulses(modules.map((t: any) => ({ id: t.id, done: t.status === 'Completed' })));

  // A locked skill (prerequisites not finished) shows its modules blurred, like a spoiler, until revealed.
  const expandedLocked = !!expanded && nodeState(state, expanded) === 'locked';
  const spoiler = expandedLocked && !revealed.includes(expanded!.id);
  const missing = expanded ? prerequisites(state, expanded.id).filter((t: Topic) => topicStatus(state, t.id) !== 'Completed').map((t: Topic) => t.title) : [];

  // Path from the expanded skill (or the module above) down to module slot i.
  const moduleLine = (i: number) => {
    const p = slots[i], mx = p.x - minX, my = p.y - minY, ex = expanded!.x - minX, ey = expanded!.y - minY;
    return i >= perRow ? 'M' + mx + ' ' + (my - gapY + 52) + ' V' + (my - 24) : 'M' + ex + ' ' + (ey + 92) + ' V' + (ey + 108) + ' H' + mx + ' V' + (my - 24);
  };

  // Snap while dragging: line up with another skill when close to it, otherwise use a 20 px step.
  const snap = (id: string, x: number, y: number) => {
    let sx = Math.round(x / 20) * 20, sy = Math.round(y / 20) * 20, guideX: number | undefined, guideY: number | undefined;
    for (const t of topics) {
      if (t.id === id) continue;
      if (Math.abs(t.x - x) < 14) { sx = t.x; guideX = t.x; }
      if (Math.abs(t.y - y) < 14) { sy = t.y; guideY = t.y; }
    }
    return { snap: { x: clampPos(sx), y: clampPos(sy) }, guideX, guideY };
  };

  const startDrag = (event: React.PointerEvent, topic: Topic) => {
    if (!editMap || narrow || event.button !== 0) return;
    event.preventDefault();
    const el = event.currentTarget as HTMLElement, sx = event.clientX, sy = event.clientY;
    let moved = false, lastX = sx, tilt = 0, target = { x: topic.x, y: topic.y }, calm = 0;
    el.setPointerCapture(event.pointerId);
    const move = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
      moved = true;
      const x = clampPos(topic.x + (ev.clientX - sx) / scale), y = clampPos(topic.y + (ev.clientY - sy) / scale);
      // The node leans in the direction it is moved and straightens up when the pointer stops.
      tilt = Math.max(-14, Math.min(14, tilt * .6 + (ev.clientX - lastX) * .8)); lastX = ev.clientX;
      const s = snap(topic.id, x, y); target = s.snap;
      setDrag({ id: topic.id, x, y, tilt, ...s });
      clearTimeout(calm);
      calm = window.setTimeout(() => { tilt = 0; setDrag(d => d && !d.landing ? { ...d, tilt: 0 } : d); }, 90);
    };
    const finish = async () => {
      el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', finish); el.removeEventListener('pointercancel', finish);
      clearTimeout(calm);
      if (!moved) { setDrag(null); return; }
      ignoreClick.current = performance.now() + 250;
      // Landing: the node springs from the pointer into the snapped spot, then the position is saved.
      setSettling(topic.id);
      setDrag({ id: topic.id, x: target.x, y: target.y, tilt: 0, landing: true });
      await app.mutate(s => { const t = s.topics.find(t => t.id === topic.id)!; t.x = target.x; t.y = target.y; }).catch(() => {});
      setDrag(null);
      setTimeout(() => setSettling(''), 400);
    };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', finish); el.addEventListener('pointercancel', finish);
  };

  // Arrow keys move the focus to the nearest skill in that direction.
  const arrowFocus = (e: React.KeyboardEvent, from: Topic) => {
    const dir = ({ ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] } as Record<string, number[]>)[e.key];
    if (!dir || editMap) return;
    let best: Topic | null = null, bestScore = Infinity;
    for (const t of placed) {
      if (t.id === from.id) continue;
      const dx = t.x - from.x, dy = t.y - from.y, along = dx * dir[0] + dy * dir[1];
      if (along <= 10) continue;
      const score = along + Math.abs(dx * dir[1] - dy * dir[0]) * 2;
      if (score < bestScore) { best = t; bestScore = score; }
    }
    if (best) { e.preventDefault(); document.getElementById('skill-' + best.id)?.focus(); }
  };

  // A skill without modules is finished as a whole (the skill window has the same button).
  const toggleWhole = async () => {
    const next = expanded!.status === 'Completed' ? 'Not started' : 'Completed';
    if (next === 'Completed' && !await app.allowStart(expanded!.id)) return;
    play(next === 'Completed' ? 'check' : 'uncheck');
    const id = expanded!.id;
    await app.mutate(d => { d.topics.find(t => t.id === id)!.status = next; }, undefined, true).catch(() => {});
  };

  const toggleModule = (task: any) => {
    if (spoiler) { setRevealed(r => [...r, expanded!.id]); return; }
    app.setTaskStatus(task.id, task.status === 'Completed' ? 'Not started' : 'Completed');
  };

  // Toolbar of the expanded skill: lock hint, spoiler switch, open the window, bulk add, collapse.
  // On a wide map it sits next to the skill (on the other side near the right edge); on a phone it is a bar above the menu.
  const flipBar = !!expanded && expanded.x - minX + 84 + (expandedLocked ? 520 : 300) > width;
  const toolbar = expanded && <>
    {expandedLocked && <span className="chip max-w-[220px] truncate !normal-case" title={'Сначала: ' + missing.join(', ')}><Icon name="lock" size={12} />Сначала: {missing.join(', ')}</span>}
    {expandedLocked && <Button variant="ghost" small icon={spoiler ? 'eye' : 'eye-off'}
      onClick={() => setRevealed(r => spoiler ? [...r, expanded.id] : r.filter(id => id !== expanded.id))}>{spoiler ? 'Спойлер' : 'Скрыть'}</Button>}
    <Button variant="primary" small icon="notes" onClick={onOpen}>Открыть</Button>
    {!modules.length && <Button variant="ghost" small icon="check" onClick={toggleWhole}>{expanded.status === 'Completed' ? 'Снять' : 'Пройден'}</Button>}
    <Button variant="ghost" small icon="list" onClick={() => openBulkModules(app, expanded.id)}>Списком</Button>
    <IconButton icon="x" label="Свернуть модули" onClick={onCollapse} className="!min-h-8 !w-8 !min-w-8" />
  </>;

  return (
    <div ref={stage} className="cp-stage">
      <LavaWater drops={waves} />
      {waves.map(w => <Splash key={w.id} x={w.x} y={w.y} />)}
      <GarlandStrip className="absolute inset-x-0 top-0 z-[2] opacity-80" />
      <div ref={canvas} className={cx('cp-canvas', editMap && 'editing')} aria-label="Древо навыков" onClick={e => { if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.bg) clickBackground(e); }}>
        <div data-bg="1" className="relative mx-auto" style={{ width: Math.ceil(width * scale), height: Math.ceil(height * scale) }}>
          <div data-bg="1" className={cx('cp-world absolute left-0 top-0 origin-top-left', expanded && 'focus')} style={{ width, height, transform: 'scale(' + scale + ')' }}>
            <svg className="pointer-events-none absolute inset-0 overflow-visible" width={width} height={height}>
              {state.dependencies.filter(d => ids.has(d.from) && ids.has(d.to)).map(d => {
                const a = byId.get(d.from)!, b = byId.get(d.to)!;
                const x1 = a.x - minX, y1 = a.y - minY + 92, x2 = b.x - minX, y2 = b.y - minY - 50, mid = Math.round((y1 + y2) / 2);
                const hot = !!expanded && (a.id === expanded.id || b.id === expanded.id);
                return <GarlandLink key={d.from + d.to} id={'gl-' + d.from + '-' + d.to} points={[[x1, y1], [x1, mid], [x2, mid], [x2, y2]]}
                  lit={topicStatus(state, a.id) === 'Completed'} hot={hot} />;
              })}
              {/* Drag helpers: alignment guides through the skill it snaps to. */}
              {drag && !drag.landing && drag.guideX != null && <line className="cp-guide" x1={drag.guideX - minX} x2={drag.guideX - minX} y1={0} y2={height} />}
              {drag && !drag.landing && drag.guideY != null && <line className="cp-guide" y1={drag.guideY - minY} y2={drag.guideY - minY} x1={0} x2={width} />}
            </svg>
            {/* Where the dragged skill will land. */}
            {drag?.snap && !drag.landing && <span className="cp-ghost" style={{ left: drag.snap.x - minX, top: drag.snap.y - minY }} />}
            {placed.map(topic => {
              const st = nodeState(state, topic), friendPct = rivalSkills?.[topic.id];
              const dragging = drag?.id === topic.id;
              return (
                <motion.button key={topic.id} id={'skill-' + topic.id} type="button" initial={false} animate={{ left: topic.x - minX, top: topic.y - minY }}
                  transition={settling === topic.id ? SPRING : { duration: 0 }}
                  style={{ ['--tilt' as string]: (dragging ? drag!.tilt : 0) + 'deg' }}
                  className={cx('cp-node', st, topic.scope !== 'core' && 'custom ' + topic.scope, topic.id === expandedId && 'expanded', topic.id === selected && 'selected', dragging && !drag!.landing && 'dragging')}
                  aria-label={topic.title + ', ' + STATUS_LABELS[topicStatus(state, topic.id) as keyof typeof STATUS_LABELS] + (st === 'locked' ? ', закрыт' : '') + (topic.id === expandedId ? ', модули раскрыты' : '')}
                  aria-expanded={topic.id === expandedId}
                  onClick={() => { if (performance.now() >= ignoreClick.current) onSkill(topic.id); }}
                  onDoubleClick={() => { if (!editMap) { onSkill(topic.id); onOpen(); } }}
                  onPointerDown={e => startDrag(e, topic)} onKeyDown={e => arrowFocus(e, topic)}>
                  <Pop pulse={skillPulses[topic.id]} big>
                    {/* Ripple when the skill opens its modules. */}
                    {topic.id === expandedId && <motion.span key={'ripple-' + expandedId} className="cp-ripple" style={{ rotate: 45 }}
                      initial={{ scale: .8, opacity: .9 }} animate={{ scale: 1.9, opacity: 0 }} transition={{ duration: .7, ease: 'easeOut' }} />}
                    <span className="cp-diamond">
                      <span className="cp-face"><SkillLogo topic={topic} /></span>
                      {st === 'done' && <span className="cp-badge"><Icon name="check" size={13} /></span>}
                      {st === 'locked' && <span className="cp-badge lock"><Icon name="lock" size={13} /></span>}
                    </span>
                  </Pop>
                  <span className="max-w-[150px] text-center text-[0.8rem] font-semibold uppercase leading-tight tracking-wider text-[#e9e9e9] [text-shadow:0_1px_2px_#000]">{topic.title}</span>
                  <Pips state={state} topic={topic} />
                  <span className="text-[0.8rem] tracking-wider text-accent2">{topic.core ? Math.round(points.get(topic.id) || 0) + ' ELO' : topic.scope === 'shared' ? 'ОБЩИЙ' : 'ЛИЧНЫЙ'}</span>
                  {(friendPct ?? 0) > 0 && <span className="absolute -top-3.5 left-[calc(50%+30px)] flex items-center gap-1 text-[0.8rem] text-[#8db8ff]" title={app.rival!.displayName + ': ' + friendPct + '%'}>
                    <b className="grid h-[15px] w-[15px] place-items-center rounded-sm bg-[var(--color-rival)] text-white">{app.rival!.displayName.charAt(0)}</b>{friendPct}%</span>}
                </motion.button>);
            })}
            {/* Modules of the expanded skill: they fly out of the skill one after another and fly back in on collapse. */}
            <AnimatePresence>
              {expanded && (
                <motion.div key={expanded.id} className="absolute inset-0 z-[3]" style={{ pointerEvents: 'none' }} initial={{ opacity: 1 }}
                  exit={{ opacity: 0, transition: { delay: .2, duration: .12 } }}>
                  <motion.div className="absolute rounded-md border border-[#ff550033] bg-[#0b0b0bf0] shadow-[0_0_40px_#000]"
                    initial={{ opacity: 0, scaleY: .6 }} animate={{ opacity: 1, scaleY: 1 }} exit={{ opacity: 0, scaleY: .6, transition: { duration: .2 } }}
                    style={{ originY: 0, left: Math.min(...slots.map(p => p.x - minX), expanded.x - minX) - 80, top: expanded.y - minY + 100,
                      width: Math.max(...slots.map(p => p.x - minX), expanded.x - minX) - Math.min(...slots.map(p => p.x - minX), expanded.x - minX) + 160,
                      height: Math.max(...slots.map(p => p.y - minY)) - (expanded.y - minY) - 8 }} />
                  <svg className="absolute inset-0 overflow-visible" width={width} height={height}>
                    {slots.map((_, i) => <motion.path key={i} d={moduleLine(i)} className={cx('cp-mlink', modules[i]?.status === 'Completed' && 'done')}
                      initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} exit={{ pathLength: 0, transition: { duration: .15 } }} transition={{ delay: i * .03, duration: .3 }} />)}
                  </svg>
                  {[...modules, null].map((task: any, i) => {
                    const p = slots[i], done = task?.status === 'Completed';
                    const home = { opacity: 0, scale: .3, x: (expanded.x - p.x) * .6, y: -110 };
                    return (
                      <div key={task?.id || 'add'} className="absolute w-[118px] -translate-x-1/2 -translate-y-[18px]" style={{ left: p.x - minX, top: p.y - minY, pointerEvents: 'auto' }}>
                        <motion.button type="button" className={cx('cp-module flex w-full flex-col items-center gap-1.5', !task ? 'add' : done ? 'done' : task.status === 'In progress' && 'progress')}
                          initial={home} animate={{ opacity: 1, scale: 1, x: 0, y: 0 }} exit={{ ...home, transition: { duration: .2, delay: (modules.length - i) * .015 } }}
                          transition={{ type: 'spring', stiffness: 320, damping: 22, delay: i * .03 }}
                          title={task && !spoiler ? task.title + (task.estimate ? ' · ' + formatMinutes(task.estimate) : '') + (done ? ' · пройден' : '') : undefined}
                          aria-label={!task ? 'Добавить модуль' : spoiler ? 'Показать модули закрытого навыка' : (done ? 'Снять отметку: ' : 'Отметить пройденным: ') + task.title}
                          onClick={() => task ? toggleModule(task) : openModule(app, null, expanded.id)}>
                          <Pop pulse={task && modulePulses[task.id]}>
                            <span className="cpm-diamond"><span>{!task ? <Icon name="plus" size={14} /> : done ? <Icon name="check" size={14} /> : String(i + 1).padStart(2, '0')}</span></span>
                          </Pop>
                          <span className={cx('line-clamp-2 text-center text-[0.75rem] leading-tight', done ? 'text-white' : 'text-[#bbb]', task && spoiler && 'cp-spoiler')}>{task ? task.title : 'Модуль'}</span>
                          {task && expanded.core && <span className="text-[0.8rem] text-accent2">+{Math.round((perModule.get(task.id) || 0) * 10) / 10}</span>}
                        </motion.button>
                      </div>);
                  })}
                  {!narrow && <div className="absolute z-[5]" style={{ left: expanded.x - minX + (flipBar ? -84 : 84), top: expanded.y - minY - 20, pointerEvents: 'auto' }}>
                    <div className={flipBar ? '-translate-x-full' : undefined}>
                      <motion.div className="flex items-center gap-1.5 rounded border border-line2 bg-[#0f0f0fdd] p-1.5" role="toolbar" aria-label={'Навык: ' + expanded.title}
                        initial={{ opacity: 0, x: flipBar ? 8 : -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: flipBar ? 8 : -8 }}>{toolbar}</motion.div>
                    </div></div>}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
      {narrow && expanded && (
        <div className="fixed inset-x-3 bottom-[72px] z-30 flex flex-wrap items-center gap-1.5 rounded border border-line2 bg-[#0f0f0ff2] p-2 shadow-2xl backdrop-blur" role="toolbar" aria-label={'Навык: ' + expanded.title}>
          <strong className="min-w-0 flex-1 basis-full truncate text-sm uppercase">{expanded.title}</strong>{toolbar}
        </div>)}
    </div>
  );
}

// Link between two skills. Lit (the first skill is done): a glowing orange-to-coral gradient.
// In the New Year theme the link is also a garland: small bulbs along the wire, twinkling when lit.
function GarlandLink({ id, points, lit, hot }: { id: string; points: [number, number][]; lit: boolean; hot: boolean }) {
  const d = 'M' + points.map(p => p.join(' ')).join(' L');
  const [a, b] = [points[0], points[points.length - 1]];
  return (
    <g className={cx('cp-garland', lit && 'lit', hot && 'hot')}>
      {lit && <defs><linearGradient id={id} gradientUnits="userSpaceOnUse" x1={a[0]} y1={a[1]} x2={b[0] + .01} y2={b[1]}>
        <stop offset="0" stopColor="#ff5500" /><stop offset=".5" stopColor="#ff2d1a" /><stop offset="1" stopColor="#ff7f61" /></linearGradient></defs>}
      <path d={d} className="cp-wire" stroke={lit ? 'url(#' + id + ')' : undefined} />
      {NEW_YEAR && bulbsAlong(points, 26).map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={2.6} className={'bulb b' + (i % 4)} style={{ animationDelay: (i * .37) % 2.6 + 's' }} />))}
    </g>
  );
}

// Points every `step` px along a polyline: where the garland bulbs hang.
function bulbsAlong(points: [number, number][], step: number) {
  const out: [number, number][] = [];
  let offset = step / 2;
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1], [bx, by] = points[i], len = Math.hypot(bx - ax, by - ay);
    let d = offset;
    for (; d < len; d += step) out.push([ax + (bx - ax) * d / len, ay + (by - ay) * d / len]);
    offset = d - len;
  }
  return out;
}

type Pulse = { kind: 'done' | 'undo'; at: number };

// Remembers whether each item was done and returns a pulse for the ones that just changed.
function useStatusPulses(items: { id: string; done: boolean }[]) {
  const seen = useRef(new Map<string, boolean>());
  const [pulses, setPulses] = useState<Record<string, Pulse>>({});
  const signature = items.map(i => i.id + (i.done ? '+' : '-')).join();
  useEffect(() => {
    const changed: Record<string, Pulse> = {};
    for (const item of items) {
      const was = seen.current.get(item.id);
      if (was !== undefined && was !== item.done) changed[item.id] = { kind: item.done ? 'done' : 'undo', at: Date.now() };
      seen.current.set(item.id, item.done);
    }
    if (Object.keys(changed).length) setPulses(p => ({ ...p, ...changed }));
  }, [signature]);
  return pulses;
}

const POP = { scale: [1, 1.35, .9, 1] };
const DROP = { y: [0, 12, -3, 0], rotate: [0, -14, 7, 0], scale: [1, .8, 1.04, 1], opacity: [1, .45, 1, 1] };
const SPARKS = ['#ff5500', '#ffb347', '#ff7f50', '#ffd166'];

// Wraps a diamond. Done: it pops and throws sparks. Taken back: it falls in, shakes and comes back.
function Pop({ pulse, big, children }: { pulse?: Pulse | null; big?: boolean; children: React.ReactNode }) {
  const fresh = pulse && Date.now() - pulse.at < 900 ? pulse : null;
  const quiet = reducedMotion();
  return (
    <motion.span key={fresh ? fresh.at : 'still'} className="relative grid place-items-center" whileTap={{ scale: .92 }}
      animate={fresh && !quiet ? (fresh.kind === 'done' ? POP : DROP) : undefined} transition={{ duration: .55, ease: 'easeOut' }}>
      {children}
      {fresh && !quiet && (fresh.kind === 'done' ? <>
        <motion.span className="cp-ring" initial={{ scale: .5, opacity: .9 }} animate={{ scale: 2.2, opacity: 0 }} transition={{ duration: .6 }} />
        {SPARKS.concat(SPARKS, SPARKS).map((color, i, all) => {
          const angle = i / all.length * Math.PI * 2, r = big ? 74 : 44;
          return <motion.i key={i} className="cp-spark" style={{ background: color, color }} initial={{ x: 0, y: 0, opacity: 1 }}
            animate={{ x: Math.cos(angle) * r, y: Math.sin(angle) * r, opacity: 0, scale: .3 }} transition={{ duration: .7, ease: 'easeOut' }} />;
        })}
      </> : <motion.span className="cp-ring undo" initial={{ scale: 1.9, opacity: 0 }} animate={{ scale: .3, opacity: [0, .8, 0] }} transition={{ duration: .5 }} />)}
    </motion.span>
  );
}

// Splash of a drop: a few tiny droplets jump up from the click point and fall back.
const DROPLETS = [-34, -20, -8, 6, 18, 32];
function Splash({ x, y }: { x: number; y: number }) {
  return (
    <span className="cp-drop" style={{ left: x, top: y }}>
      {DROPLETS.map((dx, i) => {
        const up = 26 + (i % 3) * 12;
        return <motion.i key={i} className="cp-droplet" initial={{ x: 0, y: 0, opacity: 0, scale: .6 }}
          animate={{ x: [0, dx * .6, dx], y: [0, -up, 8], opacity: [0, 1, 0], scale: [.6, 1, .5] }}
          transition={{ duration: .75, times: [0, .45, 1], ease: 'easeOut' }} />;
      })}
    </span>
  );
}
