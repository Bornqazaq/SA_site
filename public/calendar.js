import { today, uid, formatMinutes, treeById, inTree } from './core.js';
import { e, icon, button, ibutton, field, input, toast, confirmAction, formDialog, pageHeader } from './ui.js';

const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = day => new Date(day + 'T12:00:00');
const add = (day, n) => { const d = parse(day); d.setDate(d.getDate() + n); return iso(d); };
const monday = day => add(day, -((parse(day).getDay() + 6) % 7));
const fmt = (day, o) => new Intl.DateTimeFormat('ru-RU', o).format(parse(day));
const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const HOUR = 48;
const minutes = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const nowTime = () => { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };

function allEvents(C) {
  const mine = (C.state.events || []).map(ev => ({ ...ev, kind:'personal' }));
  const shared = (C.shared || []).map(ev => ({ ...ev, kind:'shared' }));
  return [...mine, ...shared];
}
// Modules with a plan date or deadline show in the all-day row.
function dayModules(C, day) {
  const topics = new Map(C.state.topics.map(t => [t.id, t]));
  return C.state.tasks.filter(t => t.status !== 'Canceled' && (t.plannedDate === day || t.dueDate === day)).map(t => ({ task:t, topic:topics.get(t.topicId), due:t.dueDate === day }));
}
export function openEvent(C, ev = null, preset = {}) {
  const shared = ev ? ev.kind === 'shared' : preset.kind === 'shared';
  const fields = [
    field('Событие', input(ev?.title || '', { name:'title', required:true, maxLength:200, placeholder:'Дедлайн, созвон, экзамен…', autofocus:true })),
    field('Дата', input(ev?.date || preset.date || today(), { type:'date', name:'date', required:true })),
    e('div', { className:'field-row' }, [
      field('Начало', input(ev?.start || preset.start || '10:00', { type:'time', name:'start', required:true, step:300, lang:'ru-RU' })),
      field('Конец', input(ev?.end || preset.end || '11:00', { type:'time', name:'end', required:true, step:300, lang:'ru-RU' }))
    ]),
    field('Заметка', e('textarea', { name:'note', maxLength:2000, rows:3, value:ev?.note || '' })),
    !ev && e('div', { className:'field' }, [e('span', {}, 'Кто видит'), e('div', { className:'scope-choice' }, [
      e('label', { className:'scope-option' }, [input('personal', { type:'radio', name:'kind', checked:!shared }), e('strong', {}, 'Личное'), e('small', {}, 'Только ты')]),
      e('label', { className:'scope-option' }, [input('shared', { type:'radio', name:'kind', checked:shared }), e('strong', {}, 'Общее'), e('small', {}, 'Видят оба')])
    ])])
  ];
  const extra = ev ? [button('Удалить', async () => {
    if (!await confirmAction('Удалить событие?', ev.title + (ev.kind === 'shared' ? ' исчезнет у обоих.' : ''), 'Удалить', true)) return;
    if (ev.kind === 'shared') { await C.api('/api/events?id=' + encodeURIComponent(ev.id), 'DELETE'); await C.refreshShared(); C.render(); toast('Событие удалено'); }
    else await C.mutate(s => { s.events = s.events.filter(x => x.id !== ev.id); }, 'Событие удалено');
    document.querySelectorAll('dialog').forEach(d => d.close());
  }, 'ghost', 'trash')] : [];
  return formDialog(ev ? (ev.kind === 'shared' ? 'Общее событие' : 'Личное событие') : 'Новое событие', fields, async data => {
    const values = { title:data.get('title').trim(), date:data.get('date'), start:data.get('start').slice(0, 5), end:data.get('end').slice(0, 5), note:data.get('note') || '' };
    if (values.end < values.start) throw new Error('Конец раньше начала.');
    const kind = ev ? ev.kind : data.get('kind');
    if (kind === 'shared') { await C.api('/api/events', 'POST', { ...values, id:ev?.id }); await C.refreshShared(); C.render(); toast(ev ? 'Событие сохранено' : 'Общее событие добавлено'); }
    else await C.mutate(s => { if (ev) Object.assign(s.events.find(x => x.id === ev.id), values); else s.events.push({ id:uid(), ...values }); }, ev ? 'Событие сохранено' : 'Событие добавлено');
  }, { extra });
}
function miniMonth(C) {
  const ref = C.ui.calDate, first = iso(new Date(parse(ref).getFullYear(), parse(ref).getMonth(), 1)), start = monday(first), week = monday(ref);
  const busy = new Set(allEvents(C).map(ev => ev.date));
  return e('div', { className:'mini' }, [
    e('div', { className:'mini-head' }, [e('strong', {}, fmt(ref, { month:'long', year:'numeric' })), e('span', { className:'spacer' }),
      ibutton('chevron-left', 'Прошлый месяц', () => { C.ui.calDate = add(first, -1); C.render(); }, 'small'), ibutton('chevron-right', 'Следующий месяц', () => { C.ui.calDate = add(first, 32); C.render(); }, 'small')]),
    e('div', { className:'mini-grid' }, [...WEEKDAYS.map(w => e('span', { className:'mini-dow' }, w.charAt(0))),
      ...Array.from({ length:42 }, (_, i) => add(start, i)).map(d => e('button', { type:'button',
        className:'mini-day' + (d === today() ? ' today' : '') + (d >= week && d <= add(week, 6) ? ' inweek' : '') + (parse(d).getMonth() !== parse(ref).getMonth() ? ' other' : '') + (busy.has(d) ? ' busy' : ''),
        onClick:() => { C.ui.calDate = d; C.render(); } }, String(parse(d).getDate())))])
  ]);
}
function upcoming(C) {
  const t = today(), horizon = add(t, 30);
  const items = [
    ...allEvents(C).filter(ev => ev.date >= t && ev.date <= horizon).map(ev => ({ date:ev.date, time:ev.start, title:ev.title, kind:ev.kind, open:() => openEvent(C, ev) })),
    ...C.state.tasks.filter(x => x.dueDate && x.status !== 'Completed' && x.status !== 'Canceled' && x.dueDate <= horizon).map(x => ({ date:x.dueDate, time:'', title:x.title, kind:'module', open:() => C.openModule(x) }))
  ].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, 8);
  const left = d => { const n = Math.round((parse(d) - parse(t)) / 864e5); return n < 0 ? 'просрочено ' + (-n) + ' дн.' : n === 0 ? 'сегодня' : n === 1 ? 'завтра' : 'через ' + n + ' дн.'; };
  return e('div', { className:'side-block' }, [e('h4', {}, 'Ближайшее'),
    items.length ? items.map(it => e('button', { type:'button', className:'upcoming ' + it.kind + (it.date < t ? ' overdue' : ''), onClick:it.open }, [
      e('i'), e('span', { className:'up-title' }, it.title), e('span', { className:'up-when' }, left(it.date) + (it.time ? ' · ' + it.time : ''))
    ])) : e('p', { className:'muted small' }, 'Пусто на 30 дней.')]);
}
function eventBlock(C, ev) {
  const top = minutes(ev.start) / 60 * HOUR, h = Math.max(22, (minutes(ev.end) - minutes(ev.start)) / 60 * HOUR);
  return e('button', { type:'button', className:'ev ' + ev.kind, style:{ top:top + 'px', height:h + 'px' }, title:ev.title + ' · ' + ev.start + '–' + ev.end, onClick:event => { event.stopPropagation(); openEvent(C, ev); } },
    [e('strong', {}, ev.title), e('span', {}, ev.start + '–' + ev.end + (ev.kind === 'shared' ? ' · общее' : ''))]);
}
function moduleChip(C, item) {
  const done = item.task.status === 'Completed';
  return e('button', { type:'button', className:'allday-chip' + (item.due ? ' due' : '') + (done ? ' done' : ''), title:(item.due ? 'Дедлайн: ' : 'План: ') + item.task.title + ' · ' + (item.topic?.title || ''), onClick:() => C.openModule(item.task) },
    [item.due ? icon('target') : null, e('span', {}, item.task.title)]);
}
function weekView(C) {
  const days = Array.from({ length:7 }, (_, i) => add(monday(C.ui.calDate), i)), events = allEvents(C);
  const head = e('div', { className:'wk-head' }, [e('div', { className:'wk-gutter' }, 'GMT+5'), ...days.map(d => e('div', { className:'wk-day-head' + (d === today() ? ' today' : '') }, [e('span', {}, WEEKDAYS[(parse(d).getDay() + 6) % 7]), e('strong', {}, String(parse(d).getDate()))]))]);
  const allday = e('div', { className:'wk-allday' }, [e('div', { className:'wk-gutter' }, 'весь день'), ...days.map(d => e('div', { className:'wk-allday-cell' }, dayModules(C, d).slice(0, 4).map(it => moduleChip(C, it))))]);
  const hours = e('div', { className:'wk-hours' }, Array.from({ length:24 }, (_, h) => e('div', { className:'wk-hour', style:{ height:HOUR + 'px' } }, h ? pad(h) + ':00' : '')));
  const cols = days.map(d => {
    const col = e('div', { className:'wk-col' + (d === today() ? ' today' : ''), style:{ height:24 * HOUR + 'px' }, onClick:event => {
      if (event.target !== col) return;
      const y = event.offsetY, h = Math.min(23, Math.floor(y / HOUR)), m = y % HOUR >= HOUR / 2 ? 30 : 0;
      openEvent(C, null, { date:d, start:pad(h) + ':' + pad(m), end:pad(Math.min(23, h + 1)) + ':' + pad(m) });
    } }, events.filter(ev => ev.date === d).map(ev => eventBlock(C, ev)));
    if (d === today()) col.append(e('div', { className:'now-line', style:{ top:minutes(nowTime()) / 60 * HOUR + 'px' } }));
    return col;
  });
  const body = e('div', { className:'wk-body' }, [hours, ...cols]);
  const scroller = e('div', { className:'wk-scroll' }, body);
  requestAnimationFrame(() => { if (scroller.isConnected && !scroller.dataset.done) { scroller.scrollTop = Math.max(0, (minutes(nowTime()) / 60 - 2) * HOUR); scroller.dataset.done = '1'; } });
  return e('div', { className:'week' }, [head, allday, scroller]);
}
function monthView(C) {
  const ref = C.ui.calDate, first = iso(new Date(parse(ref).getFullYear(), parse(ref).getMonth(), 1)), start = monday(first), events = allEvents(C);
  return e('div', { className:'month' }, [...WEEKDAYS.map(w => e('div', { className:'mo-dow' }, w)),
    ...Array.from({ length:42 }, (_, i) => add(start, i)).map(d => {
      const evs = events.filter(ev => ev.date === d).sort((a, b) => a.start.localeCompare(b.start)), mods = dayModules(C, d);
      return e('div', { className:'mo-cell' + (d === today() ? ' today' : '') + (parse(d).getMonth() !== parse(ref).getMonth() ? ' other' : ''), onClick:event => { if (event.target.classList.contains('mo-cell')) openEvent(C, null, { date:d }); } }, [
        e('span', { className:'mo-num' }, String(parse(d).getDate())),
        ...evs.slice(0, 3).map(ev => e('button', { type:'button', className:'mo-ev ' + ev.kind, onClick:() => openEvent(C, ev) }, ev.start + ' ' + ev.title)),
        ...mods.slice(0, Math.max(0, 3 - evs.length)).map(it => moduleChip(C, it)),
        evs.length + mods.length > 3 ? e('span', { className:'mo-more' }, '+' + (evs.length + mods.length - 3)) : null
      ]);
    })]);
}
// Calendar header: period, today / previous / next, week or month, new event.
export function calendarHeader(C, { menu, sync, vs }) {
  const ui = C.ui, mode = ui.calMode;
  const step = dir => { ui.calDate = mode === 'week' ? add(ui.calDate, 7 * dir) : iso(new Date(parse(ui.calDate).getFullYear(), parse(ui.calDate).getMonth() + dir, 1)); C.render(); };
  const wk = monday(ui.calDate);
  const period = mode === 'week' ? fmt(wk, { day:'numeric', month:'short' }) + ' — ' + fmt(add(wk, 6), { day:'numeric', month:'short', year:'numeric' }) : fmt(ui.calDate, { month:'long', year:'numeric' });
  return pageHeader({ view:'calendar', menu, sync, vs, tools:[
    button('Сегодня', () => { ui.calDate = today(); C.render(); }, 'ghost'),
    ibutton('chevron-left', 'Назад', () => step(-1)), ibutton('chevron-right', 'Вперёд', () => step(1)),
    e('h2', { className:'ph-period' }, period), e('span', { className:'ph-gap' }),
    e('div', { className:'segmented' }, [['week', 'Неделя'], ['month', 'Месяц']].map(([v, l]) => button(l, () => { ui.calMode = v; C.render(); }, mode === v ? 'selected' : '', undefined, { 'aria-pressed':mode === v }))),
    button('Событие', () => openEvent(C), 'primary', 'plus')
  ] });
}
export function calendarPage(C) {
  const mode = C.ui.calMode;
  return e('div', { className:'calendar' }, [
    e('aside', { className:'cal-side' }, [
      miniMonth(C), upcoming(C),
      e('div', { className:'side-block' }, [e('h4', {}, 'Обозначения'),
        e('div', { className:'legend-row shared' }, [e('i'), 'Общее: видят оба']), e('div', { className:'legend-row personal' }, [e('i'), 'Личное: только ты']), e('div', { className:'legend-row module' }, [e('i'), 'Модуль: план или дедлайн'])])
    ]),
    e('section', { className:'cal-main' }, [
      mode === 'week' ? weekView(C) : monthView(C)
    ])
  ]);
}
