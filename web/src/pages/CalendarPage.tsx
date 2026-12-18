import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useApp, type App } from '../store';
import type { CalEvent, Task, Topic } from '../types';
import { today } from '../shared';
import { PageHeader } from '../components/PageHeader';
import { Icon } from '../components/Icon';
import { Button, IconButton } from '../components/ui';
import { openEvent, openModule } from '../dialogs';
import { cx } from '../util';

// Dates are plain 'YYYY-MM-DD' strings, like in the API.
const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = (day: string) => new Date(day + 'T12:00:00');
const add = (day: string, n: number) => { const d = parse(day); d.setDate(d.getDate() + n); return iso(d); };
const monday = (day: string) => add(day, -((parse(day).getDay() + 6) % 7));
const firstOfMonth = (day: string) => iso(new Date(parse(day).getFullYear(), parse(day).getMonth(), 1));
const fmt = (day: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('ru-RU', o).format(parse(day));
const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const HOUR = 48; // pixels per hour in the week view (24 h)
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const nowMinutes = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const EVENT_STYLE = { shared: 'border-accent bg-[#ff550026]', personal: 'border-[#a970ff] bg-[#a970ff22]', module: 'border-warn bg-[#ffc80018]' };

function allEvents(app: App): CalEvent[] {
  return [...(app.state.events || []).map(ev => ({ ...ev, kind: 'personal' as const })), ...app.shared.map(ev => ({ ...ev, kind: 'shared' as const }))];
}
// Modules with a plan date or a deadline on that day show in the all-day row.
function dayModules(app: App, day: string) {
  const topics = new Map(app.state.topics.map(t => [t.id, t]));
  return app.state.tasks.filter(t => t.status !== 'Canceled' && (t.plannedDate === day || t.dueDate === day))
    .map(t => ({ task: t, topic: topics.get(t.topicId), due: t.dueDate === day }));
}

export function CalendarPage() {
  const app = useApp();
  const [mode, setMode] = useState<'week' | 'month'>('week');
  const [date, setDate] = useState(today());
  const step = (dir: number) => setDate(mode === 'week' ? add(date, 7 * dir) : iso(new Date(parse(date).getFullYear(), parse(date).getMonth() + dir, 1)));
  const wk = monday(date);
  const period = mode === 'week' ? fmt(wk, { day: 'numeric', month: 'short' }) + ' — ' + fmt(add(wk, 6), { day: 'numeric', month: 'short', year: 'numeric' }) : fmt(date, { month: 'long', year: 'numeric' });
  return (
    <>
      <PageHeader>
        <Button variant="ghost" onClick={() => setDate(today())}>Сегодня</Button>
        <IconButton icon="chevron-left" label="Назад" onClick={() => step(-1)} />
        <IconButton icon="chevron-right" label="Вперёд" onClick={() => step(1)} />
        <h2 className="min-w-56 text-lg capitalize">{period}</h2>
        <div className="flex overflow-hidden rounded border border-line2">
          {(['week', 'month'] as const).map(v => <button key={v} type="button" aria-pressed={mode === v} onClick={() => setMode(v)}
            className={cx('px-4 py-1.5 text-sm font-semibold', mode === v ? 'bg-panel3 shadow-[inset_0_-2px_0_var(--color-accent)]' : 'text-muted')}>{v === 'week' ? 'Неделя' : 'Месяц'}</button>)}
        </div>
        <Button variant="primary" icon="plus" onClick={() => openEvent(app)}>Событие</Button>
      </PageHeader>
      <main className="grid gap-5 p-5 lg:grid-cols-[260px_1fr]">
        <aside className="flex flex-col gap-5">
          <MiniMonth date={date} setDate={setDate} />
          <Upcoming />
          <div className="flex flex-col gap-1.5 text-sm"><h4 className="text-xs uppercase tracking-widest text-dim">Обозначения</h4>
            {([['shared', 'Общее: видят оба'], ['personal', 'Личное: только ты'], ['module', 'Модуль: план или дедлайн']] as const).map(([k, l]) =>
              <div key={k} className="flex items-center gap-2"><i className={cx('h-3 w-3 border-l-2', EVENT_STYLE[k])} />{l}</div>)}
          </div>
        </aside>
        <section className="min-w-0">{mode === 'week' ? <WeekView date={date} /> : <MonthView date={date} />}</section>
      </main>
    </>
  );
}

function MiniMonth({ date, setDate }: { date: string; setDate: (d: string) => void }) {
  const app = useApp(), first = firstOfMonth(date), start = monday(first), week = monday(date), t = today();
  const busy = new Set(allEvents(app).map(ev => ev.date));
  return (
    <div className="panel !p-3">
      <div className="mb-2 flex items-center gap-1"><strong className="flex-1 capitalize">{fmt(date, { month: 'long', year: 'numeric' })}</strong>
        <IconButton icon="chevron-left" label="Прошлый месяц" onClick={() => setDate(add(first, -1))} />
        <IconButton icon="chevron-right" label="Следующий месяц" onClick={() => setDate(add(first, 32))} /></div>
      <div className="grid grid-cols-7 gap-0.5 text-center text-xs">
        {WEEKDAYS.map(w => <span key={w} className="text-dim">{w.charAt(0)}</span>)}
        {Array.from({ length: 42 }, (_, i) => add(start, i)).map(d => (
          <button key={d} type="button" onClick={() => setDate(d)} className={cx('relative rounded py-1',
            d === t ? 'bg-accent font-semibold text-black' : d >= week && d <= add(week, 6) ? 'bg-panel3' : 'hover:bg-panel2',
            parse(d).getMonth() !== parse(date).getMonth() && 'text-dim')}>
            {parse(d).getDate()}{busy.has(d) && <i className="absolute bottom-0.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-accent2" />}
          </button>))}
      </div>
    </div>
  );
}

function Upcoming() {
  const app = useApp(), t = today(), horizon = add(t, 30);
  const items = [
    ...allEvents(app).filter(ev => ev.date >= t && ev.date <= horizon).map(ev => ({ key: ev.id, date: ev.date, time: ev.start, title: ev.title, kind: ev.kind!, open: () => openEvent(app, ev) })),
    ...app.state.tasks.filter(x => x.dueDate && x.status !== 'Completed' && x.status !== 'Canceled' && x.dueDate <= horizon)
      .map(x => ({ key: x.id, date: x.dueDate, time: '', title: x.title, kind: 'module' as const, open: () => openModule(app, x) }))
  ].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, 8);
  const left = (d: string) => { const n = Math.round((+parse(d) - +parse(t)) / 864e5); return n < 0 ? 'просрочено ' + (-n) + ' дн.' : n === 0 ? 'сегодня' : n === 1 ? 'завтра' : 'через ' + n + ' дн.'; };
  return (
    <div className="flex flex-col gap-1.5"><h4 className="text-xs uppercase tracking-widest text-dim">Ближайшее</h4>
      {items.length ? items.map(it => (
        <button key={it.key} type="button" onClick={it.open} className={cx('flex flex-col border-l-2 py-1 pl-2 text-left text-sm hover:bg-panel2', EVENT_STYLE[it.kind])}>
          <span className="truncate">{it.title}</span><span className={cx('text-xs', it.date < t ? 'text-neg' : 'text-muted')}>{left(it.date) + (it.time ? ' · ' + it.time : '')}</span>
        </button>)) : <p className="text-sm text-muted">Пусто на 30 дней.</p>}
    </div>
  );
}

function ModuleChip({ item }: { item: { task: Task; topic?: Topic; due: boolean } }) {
  const app = useApp(), done = item.task.status === 'Completed';
  return (
    <button type="button" onClick={() => openModule(app, item.task)} title={(item.due ? 'Дедлайн: ' : 'План: ') + item.task.title + ' · ' + (item.topic?.title || '')}
      className={cx('flex w-full items-center gap-1 truncate border-l-2 px-1.5 text-left text-xs', EVENT_STYLE.module, item.due && '!border-neg', done && 'line-through opacity-60')}>
      {item.due && <Icon name="target" size={12} />}<span className="truncate">{item.task.title}</span>
    </button>);
}

function WeekView({ date }: { date: string }) {
  const app = useApp(), t = today(), days = Array.from({ length: 7 }, (_, i) => add(monday(date), i)), events = allEvents(app);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { if (scroller.current) scroller.current.scrollTop = Math.max(0, (nowMinutes() / 60 - 2) * HOUR); }, []);
  return (
    <div className="overflow-hidden rounded-md border border-line bg-panel">
      <div className="grid grid-cols-[56px_repeat(7,1fr)] border-b border-line text-center">
        <div className="self-center text-[0.65rem] text-dim">GMT+5</div>
        {days.map(d => <div key={d} className={cx('py-2', d === t && 'text-accent')}><span className="block text-xs uppercase text-dim">{WEEKDAYS[(parse(d).getDay() + 6) % 7]}</span><strong className="text-lg">{parse(d).getDate()}</strong></div>)}
      </div>
      <div className="grid grid-cols-[56px_repeat(7,1fr)] border-b border-line">
        <div className="p-1 text-[0.65rem] text-dim">весь день</div>
        {days.map(d => <div key={d} className="flex min-h-8 flex-col gap-0.5 border-l border-line p-0.5">{dayModules(app, d).slice(0, 4).map(it => <ModuleChip key={it.task.id} item={it} />)}</div>)}
      </div>
      <div ref={scroller} className="max-h-[65svh] overflow-y-auto">
        <div className="grid grid-cols-[56px_repeat(7,1fr)]">
          <div>{Array.from({ length: 24 }, (_, h) => <div key={h} className="-mt-2 pr-2 text-right text-xs text-dim" style={{ height: HOUR }}>{h ? pad(h) + ':00' : ''}</div>)}</div>
          {days.map(d => (
            <div key={d} className={cx('relative border-l border-line bg-[repeating-linear-gradient(180deg,transparent_0_47px,#2b2b2b_47px_48px)]', d === t && 'bg-[#ff55000a]')} style={{ height: 24 * HOUR }}
              onClick={e => {
                if (e.target !== e.currentTarget) return;
                const y = e.nativeEvent.offsetY, h = Math.min(23, Math.floor(y / HOUR)), m = y % HOUR >= HOUR / 2 ? 30 : 0;
                openEvent(app, null, { date: d, start: pad(h) + ':' + pad(m), end: pad(Math.min(23, h + 1)) + ':' + pad(m) });
              }}>
              {events.filter(ev => ev.date === d).map((ev, i) => (
                <motion.button key={ev.id} type="button" title={ev.title + ' · ' + ev.start + '–' + ev.end} onClick={() => openEvent(app, ev)}
                  initial={{ opacity: 0, scaleY: .6 }} animate={{ opacity: 1, scaleY: 1 }} transition={{ delay: i * .03 }}
                  className={cx('absolute inset-x-0.5 flex origin-top flex-col overflow-hidden rounded-sm border-l-2 px-1.5 py-0.5 text-left text-xs', EVENT_STYLE[ev.kind!])}
                  style={{ top: minutes(ev.start) / 60 * HOUR, height: Math.max(22, (minutes(ev.end) - minutes(ev.start)) / 60 * HOUR) }}>
                  <strong className="truncate">{ev.title}</strong><span className="text-muted">{ev.start}–{ev.end}{ev.kind === 'shared' ? ' · общее' : ''}</span>
                </motion.button>))}
              {d === t && <div className="pointer-events-none absolute inset-x-0 h-0.5 bg-accent shadow-[0_0_6px_#ff5500]" style={{ top: nowMinutes() / 60 * HOUR }} />}
            </div>))}
        </div>
      </div>
    </div>
  );
}

function MonthView({ date }: { date: string }) {
  const app = useApp(), t = today(), start = monday(firstOfMonth(date)), events = allEvents(app);
  return (
    <div className="grid grid-cols-7 overflow-hidden rounded-md border border-line bg-panel">
      {WEEKDAYS.map(w => <div key={w} className="border-b border-line py-1 text-center text-xs uppercase text-dim">{w}</div>)}
      {Array.from({ length: 42 }, (_, i) => add(start, i)).map(d => {
        const evs = events.filter(ev => ev.date === d).sort((a, b) => a.start.localeCompare(b.start)), mods = dayModules(app, d);
        return (
          <div key={d} onClick={e => { if (e.target === e.currentTarget) openEvent(app, null, { date: d }); }}
            className={cx('flex min-h-24 flex-col gap-0.5 border-b border-l border-line p-1', parse(d).getMonth() !== parse(date).getMonth() && 'opacity-40', d === t && 'bg-[#ff55000f]')}>
            <span className={cx('pointer-events-none text-xs', d === t && 'font-semibold text-accent')}>{parse(d).getDate()}</span>
            {evs.slice(0, 3).map(ev => <button key={ev.id} type="button" onClick={() => openEvent(app, ev)} className={cx('truncate border-l-2 px-1 text-left text-xs', EVENT_STYLE[ev.kind!])}>{ev.start} {ev.title}</button>)}
            {mods.slice(0, Math.max(0, 3 - evs.length)).map(it => <ModuleChip key={it.task.id} item={it} />)}
            {evs.length + mods.length > 3 && <span className="text-xs text-dim">+{evs.length + mods.length - 3}</span>}
          </div>);
      })}
    </div>
  );
}
