import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useApp } from '../store';
import type { Task, Topic } from '../types';
import { TREES, competitionDay, formatMinutes, inTree, isRecommendedLocked, modulePoints, prerequisites, skillPoints, topicStatus, topicTasks } from '../shared';
import { SkillLogo } from '../components/SkillLogo';
import { Button, Field, IconButton } from '../components/ui';
import { openBulkModules, openModule, openResource, openSkill } from '../dialogs';
import { nodeState } from './TreePage';
import { cx, SUSPECT } from '../util';
import { Icon } from '../components/Icon';
import { useDialogFocus } from '../dialog';
import { play } from '../sound';

// Centered skill window: modules, notes with GitHub link, useful links.
export function SkillModal({ topic, close: closeNow }: { topic: Topic; close: () => void }) {
  const app = useApp(), { state, tree, rival } = app;
  const box = useRef<HTMLDivElement>(null);
  useDialogFocus(box);
  useEffect(() => { play('open'); return () => play('close'); }, []);
  const tasks: Task[] = topicTasks(state, topic.id), active = tasks.filter(t => t.status !== 'Canceled');
  const done = active.filter(t => t.status === 'Completed').length;
  const pct = active.length ? Math.round(done / active.length * 100) : topic.status === 'Completed' ? 100 : 0;
  const pts = skillPoints(state, tree).get(topic.id) || 0, per = modulePoints(state, tree);
  const rivalPct = rival?.active ? rival.ratings?.[tree]?.skills?.[topic.id] : undefined;
  const parents = prerequisites(state, topic.id);
  // A locked skill (prerequisites not finished) hides its description, modules and links like a spoiler.
  const locked = isRecommendedLocked(state, topic.id);
  const [reveal, setReveal] = useState(false), hidden = locked && !reveal;
  const trees = TREES.filter(t => inTree(topic, t.id)).map(t => t.name);

  // Notes draft: kept while typing, polling pauses while it differs from the saved text.
  const [notes, setNotes] = useState(topic.notes), [repo, setRepo] = useState(topic.repo), [notice, setNotice] = useState('');
  const dirty = notes !== topic.notes || repo !== topic.repo;
  useEffect(() => { app.setEditing(dirty); return () => app.setEditing(false); }, [dirty]);
  // Closing with unsaved notes asks first, so a stray click outside the window does not lose the text.
  const closing = useRef(false);
  const close = async () => {
    if (closing.current) return;
    if (dirty) {
      closing.current = true;
      const ok = await app.confirm('Закрыть без сохранения?', 'Правки заметки пропадут. Сначала нажми «Сохранить», если они нужны.', 'Закрыть', true);
      closing.current = false;
      if (!ok) return;
    }
    closeNow();
  };
  const closeRef = useRef(close); closeRef.current = close;
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !app.dialogs.length) { e.preventDefault(); closeRef.current(); } };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [app.dialogs.length]);

  const saveNotes = async (form: HTMLFormElement) => {
    if (!form.reportValidity()) return;
    await app.mutate(s => { Object.assign(s.topics.find(t => t.id === topic.id)!, { notes, repo }); }, 'Заметка сохранена').catch(() => {});
    setNotice('Сохранено');
  };
  const toggleWhole = async () => {
    const next = topic.status === 'Completed' ? 'Not started' : 'Completed';
    if (next === 'Completed' && !await app.allowStart(topic.id)) return;
    await app.mutate(s => { s.topics.find(t => t.id === topic.id)!.status = next; }).catch(() => {});
  };
  const removeLink = async (i: number, title: string) => {
    if (await app.confirm('Удалить ссылку?', title, 'Удалить', true)) await app.mutate(s => { s.topics.find(t => t.id === topic.id)!.resources.splice(i, 1); }).catch(() => {});
  };
  const today = competitionDay();

  return (
    <motion.div className="fixed inset-0 z-40 grid place-items-center bg-black/70 p-4" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={'Навык: ' + topic.title} className="flex max-h-[90svh] w-full max-w-3xl flex-col gap-5 overflow-auto rounded-md border border-line2 bg-panel p-4 outline-none sm:p-6"
        initial={{ scale: .94, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: .96, opacity: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 26 }}>
        <header className="flex items-start gap-4">
          <span className={cx('cp-diamond m-1.5 !h-[52px] !w-[52px]', nodeState(state, topic))}><span className="cp-face"><SkillLogo topic={topic} /></span></span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap gap-1">{trees.map(n => <span key={n} className="chip">{n}</span>)}<span className="chip">{topic.core ? 'Базовый' : topic.scope === 'shared' ? 'Общий' : 'Личный'}</span></div>
            <h2 className="mt-1.5 text-2xl uppercase">{topic.title}</h2>
          </div>
          <IconButton icon="edit" label="Изменить навык" onClick={() => openSkill(app, topic)} />
          <IconButton icon="x" label="Закрыть окно навыка" onClick={close} />
        </header>
        {hidden && (
          <div className="flex flex-wrap items-center gap-3 rounded border border-line2 bg-bg2 p-3">
            <Icon name="lock" size={18} className="text-dim" />
            <p className="flex-1 text-sm text-muted">Навык ещё закрыт. Сначала: {parents.filter((t: Topic) => topicStatus(state, t.id) !== 'Completed').map((t: Topic) => t.title).join(', ')}. Детали спрятаны, как спойлер.</p>
            <Button variant="ghost" small icon="eye" onClick={() => setReveal(true)}>Показать спойлер</Button>
          </div>)}
        {topic.description && <p className={cx('text-[#d4d4d4]', hidden && 'cp-spoiler')}>{topic.description}</p>}
        <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4 [&>div]:rounded [&>div]:bg-bg2 [&>div]:p-2 [&_span]:block [&_span]:text-xs [&_span]:uppercase [&_span]:text-dim">
          <div><strong>{topic.core ? Math.round(pts) + ' Elo' : '0 Elo'}</strong><span>за навык</span></div>
          <div><strong>{topic.core && active.length ? '+' + Math.round(pts / active.length * 10) / 10 : '—'}</strong><span>за модуль</span></div>
          <div><strong>{done}/{active.length}</strong><span>модулей</span></div>
          <div><strong style={{ color: 'var(--color-rival)' }}>{rival?.active ? (rivalPct == null ? '—' : rivalPct + '%') : '?%'}</strong><span>{rival?.active ? rival.displayName : SUSPECT}</span></div>
        </div>
        <div className="relative h-2 rounded bg-panel3">
          <motion.span className="absolute inset-y-0 left-0 rounded bg-accent" initial={{ width: 0 }} animate={{ width: pct + '%' }} />
          {rivalPct != null && <span className="absolute -top-1 h-4 w-0.5 bg-[var(--color-rival)]" style={{ left: rivalPct + '%' }} title={rival!.displayName + ': ' + rivalPct + '%'} />}
        </div>
        {parents.length > 0 && <p className="text-sm text-muted">{isRecommendedLocked(state, topic.id) ? 'Сначала: ' : 'Основы пройдены: '}{parents.map((t: Topic) => t.title).join(', ')}</p>}

        <section className={cx('flex flex-col gap-2', hidden && 'cp-spoiler pointer-events-none')} aria-hidden={hidden || undefined}>
          <div className="flex items-center gap-2"><h3 className="flex-1 uppercase">Модули</h3>
            <Button variant="ghost" small icon="plus" onClick={() => openModule(app, null, topic.id)}>Модуль</Button>
            <Button variant="ghost" small icon="list" onClick={() => openBulkModules(app, topic.id)}>Списком</Button></div>
          {active.length ? <div className="flex flex-col">{tasks.map((task, i) => {
            const isDone = task.status === 'Completed', overdue = task.dueDate && task.dueDate < today && !isDone;
            return (
              <div key={task.id} className={cx('flex items-center gap-3 border-t border-line py-2', isDone && 'opacity-60')}>
                <input type="checkbox" className="h-4 w-4 accent-accent" checked={isDone} aria-label={'Пройден: ' + task.title} onChange={e => app.setTaskStatus(task.id, e.target.checked ? 'Completed' : 'Not started')} />
                <span className="text-sm text-dim">{String(i + 1).padStart(2, '0')}</span>
                <button type="button" className={cx('flex-1 text-left hover:text-accent2', isDone && 'line-through')} onClick={() => openModule(app, task)}>{task.title}</button>
                <span className="flex items-center gap-2 text-sm text-muted">
                  {task.status === 'In progress' && <span className="chip !text-warn">в процессе</span>}
                  {task.dueDate && <span className={cx('chip', overdue && '!text-neg')}>{(overdue ? 'просрочен ' : 'до ') + task.dueDate.slice(5).split('-').reverse().join('.')}</span>}
                  {task.estimate ? <span>{formatMinutes(task.estimate)}</span> : null}
                  {topic.core && task.status !== 'Canceled' && <span className="text-accent2">+{Math.round((per.get(task.id) || 0) * 10) / 10}</span>}
                </span>
              </div>);
          })}</div> : (
            <div className="flex flex-col items-start gap-2">
              <p className="text-muted">Модулей пока нет. Добавь модули своего курса, и очки навыка поделятся между ними. Или отметь навык целиком.</p>
              <Button variant={topic.status === 'Completed' ? 'ghost' : 'primary'} small icon="check" onClick={toggleWhole}>{topic.status === 'Completed' ? 'Снять отметку' : 'Навык пройден целиком'}</Button>
            </div>)}
        </section>

        <form className="flex flex-col gap-2" onSubmit={e => { e.preventDefault(); saveNotes(e.currentTarget); }}>
          <div className="flex items-center gap-2"><h3 className="flex-1 uppercase">Заметки</h3><span role="status" className="text-sm text-muted">{dirty ? 'Есть несохранённые правки' : notice}</span></div>
          <textarea className="input min-h-40" value={notes} maxLength={20000} rows={8} aria-label="Заметки к навыку" onChange={e => { setNotes(e.target.value); setNotice(''); }}
            placeholder={'Важное по навыку: конспект, ошибки, что повторить, вопросы…\n\n- [ ] можно писать чек-лист прямо здесь'} />
          <Field label="GitHub"><input className="input" type="url" maxLength={2000} placeholder="https://github.com/…" value={repo} onChange={e => { setRepo(e.target.value); setNotice(''); }} /></Field>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" small disabled={!dirty} onClick={() => { setNotes(topic.notes); setRepo(topic.repo); setNotice('Правки отменены'); }}>Отменить</Button>
            <Button variant="primary" small icon="check" type="submit" disabled={!dirty}>Сохранить</Button>
          </div>
        </form>

        <section className={cx('flex flex-col gap-2', hidden && 'cp-spoiler pointer-events-none')} aria-hidden={hidden || undefined}>
          <div className="flex items-center gap-2"><h3 className="flex-1 uppercase">Ссылки</h3><Button variant="ghost" small icon="plus" onClick={() => openResource(app, topic.id)}>Ссылка</Button></div>
          {topic.resources.length ? topic.resources.map((r, i) => (
            <div key={i} className="flex items-center gap-2 border-t border-line py-1">
              <a href={r.url} target="_blank" rel="noopener noreferrer" className="flex-1 text-accent2 hover:underline">{r.title}</a>
              <IconButton icon="x" label={'Удалить ссылку ' + r.title} onClick={() => removeLink(i, r.title)} />
            </div>)) : <p className="text-sm text-muted">Курсы, документация, статьи.</p>}
        </section>
      </motion.div>
    </motion.div>
  );
}
