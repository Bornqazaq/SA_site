import { topicTasks, topicStatus, prerequisites, isRecommendedLocked, treeById, inTree, formatMinutes, TREES } from './core.js';
import { skillPoints, modulePoints } from './rating.js';
import { LOGOS } from './logos.js';
import { e, icon, button, ibutton, field, input, toast, confirmAction, empty } from './ui.js';

const NS = 'http://www.w3.org/2000/svg';
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const luminance = hex => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };

export function skillLogo(topic) {
  const logo = LOGOS[topic.id];
  if (!logo) {
    if (topic.id.startsWith('lang-')) return e('span', { className:'logo-letters' }, topic.id.slice(5).toUpperCase());
    return icon(topic.icon, { class:'ui-icon logo-icon' });
  }
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'logo'); svg.setAttribute('aria-hidden', 'true');
  svg.style.setProperty('--brand', luminance(logo.color) > 0.22 ? logo.color : '#ffffff');
  const path = document.createElementNS(NS, 'path'); path.setAttribute('d', logo.path); svg.append(path);
  return svg;
}
function stateOf(state, topic) {
  const st = topicStatus(state, topic.id);
  if (st === 'Completed') return 'done';
  if (st === 'In progress') return 'progress';
  if (st === 'Canceled') return 'canceled';
  return isRecommendedLocked(state, topic.id) ? 'locked' : 'todo';
}
function pips(state, topic) {
  const tasks = topicTasks(state, topic.id).filter(t => t.status !== 'Canceled');
  if (!tasks.length) return e('span', { className:'cp-pips none' }, topic.status === 'Completed' ? 'пройдено' : 'нет модулей');
  const done = tasks.filter(t => t.status === 'Completed').length;
  if (tasks.length > 12) return e('span', { className:'cp-pips bar' }, [e('i', { style:{ width:Math.round(done / tasks.length * 100) + '%' } }), e('b', {}, done + '/' + tasks.length)]);
  return e('span', { className:'cp-pips' }, tasks.map(t => e('i', { className:t.status === 'Completed' ? 'on' : '' })));
}

let view = { scale:1, minX:0, minY:0 };
export function treePage(C) {
  const { state, ui } = C, tree = C.currentTree();
  const topics = state.topics.filter(t => inTree(t, tree)).sort((a, b) => a.order - b.order);
  const mine = C.me()?.ratings?.[tree], other = C.rival(), theirs = other?.ratings?.[tree];
  const head = e('div', { className:'tree-head' }, [
    e('div', { className:'tree-title' }, [e('span', { className:'kicker' }, 'Древо навыков'), e('h1', {}, treeById(tree).name)]),
    e('div', { className:'tree-score' }, [
      e('div', { className:'ts-item' }, [e('span', {}, 'Ты'), e('strong', {}, (mine?.percent ?? 0) + '%'), e('small', {}, (mine?.skillsDone ?? 0) + '/' + (mine?.skillsTotal ?? 0) + ' навыков')]),
      other?.active ? e('div', { className:'ts-item rival' }, [e('span', {}, other.displayName), e('strong', {}, theirs ? theirs.percent + '%' : '—'), e('small', {}, theirs ? theirs.skillsDone + '/' + theirs.skillsTotal + ' навыков' : 'не выбрал')])
        : e('div', { className:'ts-item rival suspect' }, [e('span', {}, 'SUSPECT'), e('strong', {}, '?%'), e('small', {}, '? навыков')])
    ]),
    e('div', { className:'tree-actions' }, [
      window.innerWidth > 950 && button(ui.editMap ? 'Готово' : 'Двигать', () => { ui.editMap = !ui.editMap; ui.expanded = ''; C.render(); }, ui.editMap ? 'primary' : 'ghost', ui.editMap ? 'check' : 'move'),
      button('Связь', () => C.openLink(ui.selected), 'ghost hide-mobile', 'link'),
      button('Навык', () => C.openSkill(), 'primary', 'plus')
    ])
  ]);
  if (!topics.length) return e('div', { className:'tree-page' }, [head, empty('Пустое древо', 'Добавь первый навык.', button('Добавить навык', () => C.openSkill(), 'primary', 'plus'))]);
  return e('div', { className:'tree-page' }, [head, buildMap(C, topics, tree),
    e('div', { className:'cp-legend' }, [
      e('span', { className:'lg done' }, [e('i'), 'Пройдено']), e('span', { className:'lg progress' }, [e('i'), 'В процессе']), e('span', { className:'lg todo' }, [e('i'), 'Доступно']),
      e('span', { className:'lg locked' }, [e('i'), 'Сначала основы']), e('span', { className:'lg personal' }, [e('i'), 'Личный / общий навык (без Elo)']),
      e('span', { className:'muted' }, ui.editMap ? 'Перетаскивай навыки, позиции сохраняются.' : 'Клик по навыку раскрывает модули. Второй клик открывает окно навыка.')
    ])]);
}

function buildMap(C, topics, tree) {
  const { state, ui } = C;
  const narrow = window.innerWidth <= 950;
  const placed = narrow ? topics.map((t, i) => ({ ...t, x:200, y:140 + i * 210 })) : topics;
  const points = skillPoints(state, tree), perModule = modulePoints(state, tree);
  const rival = C.rival()?.ratings?.[tree];
  const expanded = placed.find(t => t.id === ui.expanded);
  const modules = expanded ? topicTasks(state, expanded.id).filter(t => t.status !== 'Canceled') : [];
  const perRow = narrow ? 3 : 6, gapX = narrow ? 112 : 124, gapY = 128;
  const modulePos = (i, count) => {
    const total = count + 1, row = Math.floor(i / perRow), inRow = Math.min(perRow, total - row * perRow), col = i % perRow;
    return { x:expanded.x + (col - (inRow - 1) / 2) * gapX, y:expanded.y + 150 + row * gapY };
  };
  const extra = expanded ? Array.from({ length:modules.length + 1 }, (_, i) => modulePos(i, modules.length)) : [];
  const xs = [...placed.map(t => t.x), ...extra.map(p => p.x)], ys = [...placed.map(t => t.y), ...extra.map(p => p.y)];
  const minX = Math.min(...xs) - 120, minY = Math.min(...ys) - 90, width = Math.max(...xs) - minX + 120, height = Math.max(...ys) - minY + 120;
  view = { ...view, minX, minY };
  const world = e('div', { className:'cp-world' + (expanded ? ' focus' : ''), style:{ width:width + 'px', height:height + 'px' } });
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'cp-lines'); svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height); svg.setAttribute('width', width); svg.setAttribute('height', height);
  const svg2 = svg.cloneNode(false); svg2.setAttribute('class', 'cp-lines modules');
  const line = (d, cls, target = svg) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('class', cls); target.append(p); };
  const ids = new Set(placed.map(t => t.id));
  for (const d of state.dependencies.filter(d => ids.has(d.from) && ids.has(d.to))) {
    const a = placed.find(t => t.id === d.from), b = placed.find(t => t.id === d.to);
    const x1 = a.x - minX, y1 = a.y - minY + 92, x2 = b.x - minX, y2 = b.y - minY - 50, mid = Math.round((y1 + y2) / 2);
    const done = topicStatus(state, a.id) === 'Completed';
    line('M' + x1 + ' ' + y1 + ' V' + mid + ' H' + x2 + ' V' + y2, 'cp-link' + (done ? ' done' : '') + (expanded && (a.id === expanded.id || b.id === expanded.id) ? ' hot' : ''));
  }
  world.append(svg);
  for (const topic of placed) {
    const st = stateOf(state, topic), pts = points.get(topic.id);
    const friendPct = rival?.skills?.[topic.id];
    const node = e('button', {
      type:'button', className:'cp-node ' + st + (topic.scope !== 'core' ? ' custom ' + topic.scope : '') + (topic.id === ui.expanded ? ' expanded' : '') + (topic.id === ui.selected ? ' selected' : ''),
      style:{ left:(topic.x - minX) + 'px', top:(topic.y - minY) + 'px' }, dataset:{ topic:topic.id },
      'aria-label':topic.title + ', ' + C.labels[topicStatus(state, topic.id)] + (topic.id === ui.expanded ? ', модули раскрыты' : ''), 'aria-expanded':topic.id === ui.expanded,
      onClick:() => {
        if (performance.now() < (ui.ignoreClickUntil || 0)) return;
        ui.selected = topic.id;
        if (ui.editMap) return;
        if (ui.expanded === topic.id) ui.detailOpen = true; else ui.expanded = topic.id;
        C.render();
      },
      onDblclick:() => { if (ui.editMap) return; ui.selected = topic.id; ui.detailOpen = true; C.render(); },
      onPointerdown:event => startDrag(C, event, topic)
    }, [
      e('span', { className:'cp-diamond' }, [e('span', { className:'cp-face' }, skillLogo(topic)), st === 'done' && e('span', { className:'cp-check' }, icon('check')), st === 'locked' && e('span', { className:'cp-lock' }, icon('lock'))]),
      e('span', { className:'cp-label' }, topic.title),
      pips(state, topic),
      e('span', { className:'cp-pts' }, topic.core ? Math.round(pts || 0) + ' ELO' : topic.scope === 'shared' ? 'ОБЩИЙ' : 'ЛИЧНЫЙ'),
      friendPct > 0 && e('span', { className:'cp-rival', title:C.rival().displayName + ': ' + friendPct + '%' }, [e('b', {}, (C.rival().displayName || '?').charAt(0)), friendPct + '%'])
    ]);
    world.append(node);
  }
  if (expanded) {
    const ex = expanded.x - minX, ey = expanded.y - minY;
    const bx = extra.map(p => p.x - minX), by = extra.map(p => p.y - minY);
    world.append(e('div', { className:'cp-backdrop', style:{ left:(Math.min(...bx, ex) - 80) + 'px', top:(ey + 100) + 'px', width:(Math.max(...bx, ex) - Math.min(...bx, ex) + 160) + 'px', height:(Math.max(...by) - ey - 8) + 'px' } }), svg2);
    modules.forEach((task, i) => {
      const p = modulePos(i, modules.length), mx = p.x - minX, my = p.y - minY, done = task.status === 'Completed';
      line(i >= perRow ? 'M' + mx + ' ' + (my - gapY + 52) + ' V' + (my - 24) : 'M' + ex + ' ' + (ey + 92) + ' V' + (ey + 108) + ' H' + mx + ' V' + (my - 24), 'cp-mlink' + (done ? ' done' : ''), svg2);
      world.append(e('button', {
        type:'button', className:'cp-module' + (done ? ' done' : task.status === 'In progress' ? ' progress' : ''), style:{ left:mx + 'px', top:my + 'px', animationDelay:(reducedMotion() ? 0 : i * 28) + 'ms' },
        title:task.title + (task.estimate ? ' · ' + formatMinutes(task.estimate) : '') + (done ? ' · пройден' : ''), 'aria-label':(done ? 'Снять отметку: ' : 'Отметить пройденным: ') + task.title,
        onClick:() => C.setTaskStatus(task.id, done ? 'Not started' : 'Completed')
      }, [e('span', { className:'cpm-diamond' }, e('span', {}, done ? icon('check') : String(i + 1).padStart(2, '0'))),
        e('span', { className:'cpm-label' }, task.title), e('span', { className:'cpm-pts' }, expanded.core ? '+' + (Math.round((perModule.get(task.id) || 0) * 10) / 10) : '')]));
    });
    const p = modulePos(modules.length, modules.length), mx = p.x - minX, my = p.y - minY;
    line(modules.length >= perRow ? 'M' + mx + ' ' + (my - gapY + 52) + ' V' + (my - 24) : 'M' + ex + ' ' + (ey + 92) + ' V' + (ey + 108) + ' H' + mx + ' V' + (my - 24), 'cp-mlink add', svg2);
    world.append(e('button', { type:'button', className:'cp-module add', style:{ left:mx + 'px', top:my + 'px', animationDelay:(reducedMotion() ? 0 : modules.length * 28) + 'ms' }, 'aria-label':'Добавить модуль', onClick:() => C.openModule(null, expanded.id) },
      [e('span', { className:'cpm-diamond' }, e('span', {}, icon('plus'))), e('span', { className:'cpm-label' }, 'Модуль')]));
    world.append(e('div', { className:'cp-toolbar', style:{ left:(ex + 84) + 'px', top:(ey - 20) + 'px' } }, [
      button('Открыть', () => { ui.detailOpen = true; C.render(); }, 'primary small', 'notes'),
      button('Списком', () => C.openBulkModules(expanded.id), 'ghost small', 'list'),
      ibutton('x', 'Свернуть модули', () => { ui.expanded = ''; C.render(); }, 'small')
    ]));
  }
  const stage = e('div', { className:'cp-stage', style:{ height:height + 'px' } }, world);
  const canvas = e('div', { className:'cp-canvas' + (ui.editMap ? ' editing' : ''), 'aria-label':'Древо навыков', onClick:event => {
    if (event.target === canvas || event.target === stage || event.target === world || event.target === svg) { if (ui.expanded) { ui.expanded = ''; C.render(); } }
  } }, stage);
  requestAnimationFrame(() => {
    if (!canvas.isConnected) return;
    const scale = Math.min(narrow ? 1 : 1.15, canvas.clientWidth / width);
    view.scale = scale;
    world.style.transform = 'scale(' + scale + ')';
    stage.style.height = Math.ceil(height * scale) + 'px'; stage.style.width = Math.ceil(width * scale) + 'px';
    world.classList.add('ready');
    if (expanded && !canvas.dataset.scrolled) {
      const target = world.querySelector('.cp-node.expanded');
      target?.scrollIntoView({ block:'nearest', behavior:reducedMotion() ? 'auto' : 'smooth' });
    }
  });
  return canvas;
}
function startDrag(C, event, topic) {
  const { ui } = C;
  if (!ui.editMap || event.button !== 0) return;
  event.preventDefault();
  const node = event.currentTarget, sx = event.clientX, sy = event.clientY, x0 = topic.x, y0 = topic.y;
  let nx = x0, ny = y0, moved = false;
  node.setPointerCapture(event.pointerId);
  const move = ev => {
    if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 4) moved = true;
    nx = Math.round(Math.max(60, Math.min(4000, x0 + (ev.clientX - sx) / view.scale)));
    ny = Math.round(Math.max(60, Math.min(4000, y0 + (ev.clientY - sy) / view.scale)));
    node.style.left = (nx - view.minX) + 'px'; node.style.top = (ny - view.minY) + 'px';
  };
  const finish = async () => {
    node.removeEventListener('pointermove', move); node.removeEventListener('pointerup', finish);
    if (moved) { ui.ignoreClickUntil = performance.now() + 250; await C.mutate(s => { const t = s.topics.find(t => t.id === topic.id); t.x = nx; t.y = ny; }); }
  };
  node.addEventListener('pointermove', move); node.addEventListener('pointerup', finish);
}

// ---------- Skill window ----------
let dialog = null;
export function closeSkillDialog(ui) {
  if (!dialog) return;
  const d = dialog; if (ui) ui.detailOpen = false;
  d.classList.add('closing');
  setTimeout(() => { if (d.isConnected) d.close(); }, reducedMotion() ? 0 : 150);
}
export function syncSkillDialog(C) {
  const { ui, state } = C, topic = state?.topics.find(t => t.id === ui.selected);
  if (!ui.detailOpen || ui.view !== 'tree' || !topic) { if (dialog?.isConnected) dialog.close(); return; }
  if (dialog?.isConnected) {
    const scroll = dialog.scrollTop, focusLabel = dialog.contains(document.activeElement) ? document.activeElement.getAttribute('aria-label') : null;
    dialog.replaceChildren(buildDetail(C, topic)); dialog.scrollTop = scroll;
    if (focusLabel) [...dialog.querySelectorAll('[aria-label]')].find(el => el.getAttribute('aria-label') === focusLabel)?.focus({ preventScroll:true });
    return;
  }
  const d = e('dialog', { className:'dialog skill-dialog', 'aria-label':'Навык: ' + topic.title });
  dialog = d; d.append(buildDetail(C, topic));
  d.addEventListener('cancel', event => { event.preventDefault(); closeSkillDialog(ui); });
  d.addEventListener('click', event => { const r = d.getBoundingClientRect(); if (event.target === d && (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom)) closeSkillDialog(ui); });
  d.addEventListener('close', () => { if (dialog === d) { dialog = null; ui.detailOpen = false; } d.remove(); });
  document.body.append(d); d.showModal();
  d.querySelector('.detail-close')?.focus({ preventScroll:true });
}
function buildDetail(C, topic) {
  const { state, ui } = C, tree = C.currentTree();
  const tasks = topicTasks(state, topic.id), active = tasks.filter(t => t.status !== 'Canceled');
  const done = active.filter(t => t.status === 'Completed').length, pct = active.length ? Math.round(done / active.length * 100) : topic.status === 'Completed' ? 100 : 0;
  const pts = skillPoints(state, tree).get(topic.id), per = modulePoints(state, tree);
  const rivalPct = C.rival()?.ratings?.[tree]?.skills?.[topic.id];
  if (!ui.drafts[topic.id]) ui.drafts[topic.id] = { notes:topic.notes, repo:topic.repo, dirty:false };
  const draft = ui.drafts[topic.id];
  if (!draft.dirty) { draft.notes = topic.notes; draft.repo = topic.repo; }
  const status = e('span', { className:'note-status', role:'status' });
  const saveBtn = button('Сохранить', null, 'primary small', 'check'), cancelBtn = button('Отменить', null, 'ghost small');
  const refresh = () => { draft.dirty = draft.notes !== topic.notes || draft.repo !== topic.repo; saveBtn.disabled = !draft.dirty; cancelBtn.disabled = !draft.dirty; status.textContent = draft.dirty ? 'Есть несохранённые правки' : draft.notice || ''; };
  const notes = e('textarea', { className:'notes-area', value:draft.notes, maxLength:20000, rows:8, 'aria-label':'Заметки к навыку', placeholder:'Важное по навыку: конспект, ошибки, что повторить, вопросы…\n\n- [ ] можно писать чек-лист прямо здесь',
    onInput:ev => { draft.notes = ev.target.value; draft.notice = ''; refresh(); } });
  const repo = input(draft.repo, { type:'url', maxLength:2000, placeholder:'https://github.com/…', 'aria-label':'GitHub репозиторий', onInput:ev => { draft.repo = ev.target.value; draft.notice = ''; refresh(); } });
  saveBtn.addEventListener('click', async () => {
    if (!repo.reportValidity()) return;
    const values = { notes:draft.notes, repo:draft.repo };
    await C.mutate(s => Object.assign(s.topics.find(t => t.id === topic.id), values), 'Заметка сохранена');
    draft.dirty = false; draft.notice = 'Сохранено'; C.render();
  });
  cancelBtn.addEventListener('click', () => { ui.drafts[topic.id] = { notes:topic.notes, repo:topic.repo, dirty:false, notice:'Правки отменены' }; C.render(); });
  refresh();
  const parents = prerequisites(state, topic.id);
  const trees = TREES.filter(t => inTree(topic, t.id)).map(t => t.name);
  const moduleRow = (task, i) => {
    const isDone = task.status === 'Completed', overdue = task.dueDate && task.dueDate < new Date().toISOString().slice(0, 10) && !isDone;
    return e('div', { className:'module-row' + (isDone ? ' done' : '') }, [
      e('input', { type:'checkbox', className:'module-check', checked:isDone, 'aria-label':'Пройден: ' + task.title, onChange:ev => C.setTaskStatus(task.id, ev.target.checked ? 'Completed' : 'Not started') }),
      e('span', { className:'module-num' }, String(i + 1).padStart(2, '0')),
      e('button', { type:'button', className:'module-title', onClick:() => C.openModule(task) }, task.title),
      e('span', { className:'module-meta' }, [
        task.status === 'In progress' && e('span', { className:'chip warn' }, 'в процессе'),
        task.dueDate && e('span', { className:'chip' + (overdue ? ' danger' : '') }, (overdue ? 'просрочен ' : 'до ') + task.dueDate.slice(5).split('-').reverse().join('.')),
        task.estimate ? e('span', {}, formatMinutes(task.estimate)) : null,
        topic.core && task.status !== 'Canceled' && e('span', { className:'module-pts' }, '+' + Math.round((per.get(task.id) || 0) * 10) / 10)
      ])
    ]);
  };
  return e('div', { className:'skill' }, [
    e('header', { className:'skill-head' }, [
      e('span', { className:'cp-diamond static ' + stateOf(state, topic) }, e('span', { className:'cp-face' }, skillLogo(topic))),
      e('div', { className:'skill-id' }, [
        e('div', { className:'skill-tags' }, [...trees.map(n => e('span', { className:'chip' }, n)), e('span', { className:'chip ' + topic.scope }, topic.core ? 'Базовый' : topic.scope === 'shared' ? 'Общий' : 'Личный')]),
        e('h2', {}, topic.title)
      ]),
      ibutton('edit', 'Изменить навык', () => C.openSkill(topic)),
      ibutton('x', 'Закрыть окно навыка', () => closeSkillDialog(ui), 'detail-close')
    ]),
    topic.description && e('p', { className:'skill-desc' }, topic.description),
    e('div', { className:'skill-stats' }, [
      e('div', {}, [e('strong', {}, topic.core ? Math.round(pts || 0) + ' Elo' : '0 Elo'), e('span', {}, 'за навык')]),
      e('div', {}, [e('strong', {}, topic.core && active.length ? '+' + Math.round((pts || 0) / active.length * 10) / 10 : '—'), e('span', {}, 'за модуль')]),
      e('div', {}, [e('strong', {}, done + '/' + active.length), e('span', {}, 'модулей')]),
      C.rival()?.active ? e('div', { className:'rival' }, [e('strong', {}, rivalPct == null ? '—' : rivalPct + '%'), e('span', {}, C.rival().displayName)])
        : e('div', { className:'rival' }, [e('strong', {}, '?%'), e('span', {}, 'SUSPECT')])
    ]),
    e('div', { className:'skill-progress' }, [e('span', { className:'me', style:{ width:pct + '%' } }), rivalPct != null && e('span', { className:'them', style:{ left:rivalPct + '%' }, title:C.rival().displayName + ': ' + rivalPct + '%' })]),
    parents.length > 0 && e('p', { className:'skill-prereq' }, [isRecommendedLocked(state, topic.id) ? 'Сначала: ' : 'Основы пройдены: ', parents.map(t => t.title).join(', ')]),
    e('section', { className:'skill-section' }, [
      e('div', { className:'section-head' }, [e('h3', {}, 'Модули'), e('div', { className:'row' }, [button('Модуль', () => C.openModule(null, topic.id), 'ghost small', 'plus'), button('Списком', () => C.openBulkModules(topic.id), 'ghost small', 'list')])]),
      active.length ? e('div', { className:'modules' }, tasks.map(moduleRow)) : e('div', { className:'no-modules' }, [
        e('p', { className:'muted' }, 'Модулей пока нет. Добавь модули своего курса, и очки навыка поделятся между ними. Или отметь навык целиком.'),
        button(topic.status === 'Completed' ? 'Снять отметку' : 'Навык пройден целиком', async () => {
          const next = topic.status === 'Completed' ? 'Not started' : 'Completed';
          if (next === 'Completed' && !await C.allowStart(topic.id)) return;
          await C.mutate(s => { s.topics.find(t => t.id === topic.id).status = next; });
        }, topic.status === 'Completed' ? 'ghost small' : 'primary small', 'check')
      ])
    ]),
    e('section', { className:'skill-section' }, [
      e('div', { className:'section-head' }, [e('h3', {}, 'Заметки'), status]), notes,
      field('GitHub', repo), e('div', { className:'row end' }, [cancelBtn, saveBtn])
    ]),
    e('section', { className:'skill-section' }, [
      e('div', { className:'section-head' }, [e('h3', {}, 'Ссылки'), button('Ссылка', () => C.openResource(topic.id), 'ghost small', 'plus')]),
      topic.resources.length ? e('div', { className:'resources' }, topic.resources.map((r, i) => e('div', { className:'resource' }, [
        e('a', { href:r.url, target:'_blank', rel:'noopener noreferrer' }, [icon('link'), r.title]),
        ibutton('x', 'Удалить ссылку ' + r.title, async () => { if (await confirmAction('Удалить ссылку?', r.title, 'Удалить', true)) await C.mutate(s => { s.topics.find(t => t.id === topic.id).resources.splice(i, 1); }); })
      ]))) : e('p', { className:'muted small' }, 'Курсы, документация, статьи.')
    ])
  ]);
}
