import { uid, today, topicTasks, topicStatus, prerequisites, isRecommendedLocked, wouldCycle, TREES, treeById, inTree } from './core.js';
import { RULES } from './rating.js';
import { e, icon, button, ibutton, field, input, select, toast, modal, confirmAction, formDialog } from './ui.js';
import { ratingPage, settingsPage, vsStrip, levelBadge, rulesDialog, ratingHeader, settingsHeader, playerColor } from './views.js';
import { treePage, syncSkillDialog, closeSkillDialog } from './tree.js';
import { calendarPage, calendarHeader } from './calendar.js';
import { logoMark, playIntro } from './logo.js';
playIntro();

let state = null, revision = 0, authenticated = false, authEnabled = true, queue = Promise.resolve(), user = null, ranking = null, shared = [];
const labels = { 'Not started':'Не начато', 'In progress':'В процессе', 'Completed':'Завершено', 'Canceled':'Отменено' };
const app = document.querySelector('#app');
let prefs = {};
try { prefs = JSON.parse(localStorage.getItem('roadmap.ui') || '{}'); } catch {}
const ui = {
  view: prefs.view && ['rating','tree','calendar','settings'].includes(prefs.view) ? prefs.view : 'rating',
  tree: prefs.tree || 'stack', selected: '', expanded: '', detailOpen: false, editMap: false,
  calMode: 'week', calDate: today(), drafts: {}, allowed: new Set(), pending: 0, saved: true, navOpen: false
};
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

async function api(route, method = 'GET', data) {
  let response;
  try {
    response = await fetch(route, { method, credentials:'same-origin',
      headers: data ? { 'Content-Type':'application/json' } : undefined, body: data ? JSON.stringify(data) : undefined });
  } catch { throw new Error('Сервер недоступен. Проверь, что локальный сервер запущен.'); }
  const body = await response.json();
  if (!response.ok) { const error = new Error(body.error || 'Не удалось выполнить запрос.'); error.status = response.status; throw error; }
  return body;
}
// Profile photo: photos only. Cropped to a centred square and resized to 256 px before upload.
const AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
function readAsDataURL(file) { return new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = () => reject(new Error('Не удалось прочитать файл.')); r.readAsDataURL(file); }); }
async function squarePhoto(file, size = 256) {
  if (!file) throw new Error('Файл не выбран.');
  if (!AVATAR_TYPES.includes(file.type)) throw new Error('Аватар может быть только фото: PNG, JPEG или WebP.');
  if (file.size > 15 * 1024 * 1024) throw new Error('Фото больше 15 МБ.');
  const img = new Image(); img.src = await readAsDataURL(file);
  try { await img.decode(); } catch { throw new Error('Не удалось открыть фото.'); }
  const side = Math.min(img.naturalWidth, img.naturalHeight), canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d'); g.imageSmoothingQuality = 'high';
  g.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
  return canvas.toDataURL('image/jpeg', 0.9);
}
async function setAvatar(file) {
  if (file) await api('/api/avatar', 'PUT', { image:await squarePhoto(file) });
  else await api('/api/avatar', 'DELETE');
  await refreshRanking(); render(); toast(file ? 'Фото обновлено.' : 'Фото убрано.');
}
async function refreshRanking() { const latest = await api('/api/ranking'), changed = JSON.stringify(latest) !== JSON.stringify(ranking); ranking = latest; return changed; }
async function refreshShared() { const latest = (await api('/api/events')).events, changed = JSON.stringify(latest) !== JSON.stringify(shared); shared = latest; return changed; }
function savePrefs() { try { localStorage.setItem('roadmap.ui', JSON.stringify({ view:ui.view, tree:ui.tree })); } catch {} }
const me = () => ranking?.players.find(p => p.id === user?.id);
const rival = () => ranking?.players.find(p => p.id !== user?.id);
const myTrees = () => state?.settings.trees || ['stack'];
function currentTree() { if (!myTrees().includes(ui.tree)) ui.tree = myTrees()[0]; return ui.tree; }

function mutate(action, message) {
  ui.pending++;
  const job = queue.then(async () => {
    const tree = currentTree(), before = me()?.ratings?.[tree];
    const draft = structuredClone(state);
    await action(draft);
    const result = await api('/api/state', 'PUT', { revision, userId:user.id, state:draft });
    state = result.state; revision = result.revision; ui.saved = true;
    await refreshRanking().catch(() => {});
    const after = me()?.ratings?.[tree];
    if (before && after) {
      const gained = after.score - before.score;
      if (gained) toast((gained > 0 ? '+' : '') + gained + ' Elo · ' + treeById(tree).name);
      if (after.level > before.level) levelUp(after.level, tree);
      if (after.done && !before.done) treeDone(tree, after);
    }
    if (message) toast(message);
    return result;
  });
  queue = job.catch(async error => {
    ui.saved = false;
    try {
      if (error.status === 409) { const latest = await api('/api/state'); state = latest.state; revision = latest.revision; }
      if (error.status === 401) { authenticated = false; await init(); }
    } catch {}
  }).finally(() => { ui.pending--; if (authenticated) render(); });
  return job;
}
function switchView(view) { ui.view = view; ui.navOpen = false; ui.detailOpen = false; ui.expanded = ''; savePrefs(); render(); }
function setTree(id) { ui.tree = id; ui.expanded = ''; savePrefs(); render(); }

async function allowStart(topicId) {
  if (!isRecommendedLocked(state, topicId) || ui.allowed.has(topicId)) return true;
  const missing = prerequisites(state, topicId).filter(t => topicStatus(state, t.id) !== 'Completed').map(t => t.title);
  const allowed = await confirmAction('Перескочить основы?', 'Рекомендуемые навыки ещё не закрыты: ' + missing.join(', ') + '. Можно продолжить раньше.', 'Продолжить');
  if (allowed) ui.allowed.add(topicId);
  return allowed;
}
async function setTaskStatus(id, status) {
  const task = state.tasks.find(t => t.id === id);
  if (!task) return;
  if (status === 'Completed' && !await allowStart(task.topicId)) return;
  await mutate(draft => { const current = draft.tasks.find(t => t.id === id); current.status = status; });
}

// ---------- Dialogs for skills, modules, links ----------
const ICONS = [['code','Код'],['braces','Скобки'],['palette','Палитра'],['layout','Макет'],['layers','Слои'],['database','База'],['server','Сервер'],['container','Контейнер'],['zap','Молния'],['key','Ключ'],['lock','Замок'],['shield','Щит'],['terminal','Терминал'],['globe','Сеть'],['cpu','Процессор'],['phone','Телефон'],['game','Игра'],['box','Куб'],['rocket','Ракета'],['sigma','Сигма'],['function','Функция'],['book','Книга'],['target','Цель'],['languages','Язык'],['puzzle','Пазл'],['flame','Огонь']];
function openSkill(topic = null) {
  const tree = currentTree();
  const scopeField = !topic || !topic.core ? e('div', { className:'field' }, [e('span', {}, 'Кто видит навык'), e('div', { className:'scope-choice' }, [
    e('label', { className:'scope-option' }, [input('personal', { type:'radio', name:'scope', checked:(topic?.scope || 'personal') === 'personal', disabled:!!topic }), e('strong', {}, 'Личный'), e('small', {}, 'Видишь только ты. Elo не даёт.')]),
    e('label', { className:'scope-option' }, [input('shared', { type:'radio', name:'scope', checked:topic?.scope === 'shared', disabled:!!topic }), e('strong', {}, 'Общий'), e('small', {}, 'Появится у обоих. Elo не даёт.')])
  ])]) : e('p', { className:'field-help' }, 'Базовый навык древа: его нельзя удалить, очки за него фиксированы.');
  const fields = [
    field('Название', input(topic?.title || '', { name:'title', required:true, maxLength:120, placeholder:'Например, Next.js', autofocus:true })),
    field('Описание', e('textarea', { name:'description', maxLength:3000, value:topic?.description || '', placeholder:'Что входит в навык' })),
    !topic && field('Древо', select(tree, myTrees().map(id => ({ value:id, label:treeById(id).name })), { name:'tree' })),
    field('Значок', select(topic?.icon || 'code', ICONS.map(([value, label]) => ({ value, label })), { name:'icon' })),
    scopeField
  ];
  const canDelete = topic && !topic.core && (topic.scope !== 'shared' || topic.owner === user.id);
  const extra = canDelete ? [button('Удалить', async () => {
    if (!await confirmAction('Удалить навык?', topic.title + ': модули и заметки навыка будут удалены' + (topic.scope === 'shared' ? ' у обоих.' : '.'), 'Удалить', true)) return;
    await mutate(s => {
      s.topics = s.topics.filter(t => t.id !== topic.id); s.tasks = s.tasks.filter(t => t.topicId !== topic.id);
      s.dependencies = s.dependencies.filter(d => d.from !== topic.id && d.to !== topic.id);
      s.courses.forEach(c => { c.topicIds = c.topicIds.filter(id => id !== topic.id); }); s.logs.forEach(l => { if (l.topicId === topic.id) l.topicId = ''; });
    }, 'Навык удалён');
    ui.detailOpen = false; ui.expanded = '';
    document.querySelectorAll('dialog').forEach(d => d.close());
  }, 'ghost', 'trash')] : [];
  return formDialog(topic ? 'Изменить навык' : 'Новый навык', fields, async data => {
    if (topic) {
      await mutate(s => Object.assign(s.topics.find(t => t.id === topic.id), { title:data.get('title').trim(), description:data.get('description'), icon:data.get('icon') }), 'Навык обновлён');
      return;
    }
    const id = uid(), treeId = data.get('tree'), area = treeById(treeId).areas.at(-1);
    const siblings = state.topics.filter(t => inTree(t, treeId));
    const maxY = siblings.length ? Math.max(...siblings.map(t => t.y)) : 120;
    const x = siblings.length ? Math.round(siblings.reduce((s, t) => s + t.x, 0) / siblings.length) : 260;
    await mutate(s => s.topics.push({ id, title:data.get('title').trim(), description:data.get('description'), areas:[area], icon:data.get('icon'),
      x:Math.max(60, Math.min(4000, x + 180)), y:Math.min(4000, maxY + 230), order:s.topics.length, status:'Not started', notes:'', repo:'', resources:[],
      scope:data.get('scope') === 'shared' ? 'shared' : 'personal', owner:user.id }), 'Навык добавлен');
    ui.tree = treeId; ui.selected = id; ui.expanded = id; render();
  }, { extra });
}
function openModule(task = null, topicId) {
  const topic = state.topics.find(t => t.id === (task?.topicId || topicId));
  const fields = [
    field('Модуль', input(task?.title || '', { name:'title', required:true, maxLength:300, placeholder:'Например, Section 5: Flexbox', autofocus:true })),
    e('div', { className:'field-row' }, [
      field('Оценка, минут', input(task?.estimate ?? 60, { type:'number', name:'estimate', min:0, max:20000, step:5, required:true })),
      field('Статус', select(task?.status || 'Not started', Object.keys(labels).map(value => ({ value, label:labels[value] })), { name:'status' }))
    ]),
    e('div', { className:'field-row' }, [
      field('План на день', input(task?.plannedDate || '', { type:'date', name:'plannedDate' })),
      field('Дедлайн', input(task?.dueDate || '', { type:'date', name:'dueDate' }), 'Просрочка: −' + RULES.overdue + ' Elo')
    ])
  ];
  const extra = task ? [button('Удалить', async () => {
    if (!await confirmAction('Удалить модуль?', task.title, 'Удалить', true)) return;
    await mutate(s => { s.tasks = s.tasks.filter(t => t.id !== task.id); }, 'Модуль удалён');
  }, 'ghost', 'trash')] : [];
  return formDialog(task ? 'Модуль' : 'Новый модуль · ' + topic.title, fields, async data => {
    const status = data.get('status');
    if (status === 'Completed' && !await allowStart(topic.id)) throw new Error('Действие отменено.');
    await mutate(s => {
      const values = { title:data.get('title').trim(), status, estimate:Number(data.get('estimate')), dueDate:data.get('dueDate'), plannedDate:data.get('plannedDate') };
      if (task) Object.assign(s.tasks.find(t => t.id === task.id), values);
      else s.tasks.push({ id:uid(), topicId:topic.id, priority:'normal', completedAt:null, order:topicTasks(s, topic.id).length, ...values });
    }, task ? 'Модуль сохранён' : 'Модуль добавлен');
  }, { extra });
}
function openBulkModules(topicId) {
  const topic = state.topics.find(t => t.id === topicId);
  return formDialog('Модули списком · ' + topic.title, [
    field('Каждая строка — отдельный модуль', e('textarea', { name:'lines', required:true, rows:12, maxLength:20000, placeholder:'Section 1: Welcome\nSection 2: HTML Fundamentals\nSection 3: CSS Fundamentals' })),
    field('Оценка на каждый модуль, минут', input(60, { type:'number', name:'estimate', min:0, max:20000, step:5, required:true })),
    e('p', { className:'field-help' }, 'Очки навыка не меняются: они просто делятся на большее число модулей.')
  ], async data => {
    const lines = data.get('lines').split('\n').map(l => l.trim()).filter(Boolean).slice(0, 300);
    if (!lines.length) throw new Error('Добавь хотя бы одну строку.');
    await mutate(s => {
      let order = topicTasks(s, topicId).length;
      for (const title of lines) s.tasks.push({ id:uid(), topicId, title:title.slice(0, 300), status:'Not started', priority:'normal', estimate:Number(data.get('estimate')), dueDate:'', plannedDate:'', completedAt:null, order:order++ });
    }, 'Добавлено модулей: ' + lines.length);
  }, { submit:'Добавить' });
}
function openLink(from) {
  const options = state.topics.filter(t => inTree(t, currentTree())).map(t => ({ value:t.id, label:t.title }));
  if (options.length < 2) { toast('Для связи нужны два навыка.'); return; }
  formDialog('Связать навыки', [
    field('Сначала', select(from || options[0].value, options, { name:'from' })),
    field('Потом', select(options.find(o => o.value !== from)?.value, options, { name:'to' })),
    e('p', { className:'field-help' }, 'Связь задаёт рекомендуемый порядок. Циклы не допускаются.')
  ], async data => {
    const from = data.get('from'), to = data.get('to');
    if (state.dependencies.some(d => d.from === from && d.to === to)) throw new Error('Такая связь уже есть.');
    if (wouldCycle(state.dependencies, from, to)) throw new Error('Такая связь создаёт цикл.');
    await mutate(s => s.dependencies.push({ from, to }), 'Связь добавлена');
  });
}
function openResource(topicId) {
  formDialog('Полезная ссылка', [
    field('Название', input('', { name:'title', required:true, maxLength:160, placeholder:'Документация, курс, статья' })),
    field('URL', input('', { name:'url', type:'url', required:true, maxLength:2000, placeholder:'https://…' }))
  ], async data => mutate(s => s.topics.find(t => t.id === topicId).resources.push({ title:data.get('title').trim(), url:data.get('url') }), 'Ссылка добавлена'));
}
function openProfile() {
  return formDialog('Мой профиль', [
    field('Имя', input(user.displayName, { name:'displayName', required:true, maxLength:60, autofocus:true })),
    field('Логин', input(user.username, { name:'username', required:true, minLength:3, maxLength:32, pattern:'[a-zA-Z0-9_][a-zA-Z0-9_.-]{2,31}' }))
  ], async data => { const result = await api('/api/profile', 'POST', { username:data.get('username'), displayName:data.get('displayName') }); user = result.user; await refreshRanking(); render(); toast('Профиль обновлён'); });
}
function openFriend() {
  const friend = ranking?.players.find(p => p.id === 2);
  return formDialog('Аккаунт друга', [
    field('Имя', input(friend?.active ? friend.displayName : 'Дамир', { name:'displayName', required:true, maxLength:60, autofocus:true })),
    field('Логин', input(friend?.active ? friend.username : 'damir', { name:'username', required:true, minLength:3, maxLength:32, pattern:'[a-zA-Z0-9_][a-zA-Z0-9_.-]{2,31}' })),
    field('Пароль', input('', { name:'password', type:'text', required:true, minLength:10, maxLength:256, autocomplete:'off' }), 'От 10 символов. Передай другу лично.'),
    e('p', { className:'field-help' }, 'Всего два аккаунта. Регистрации нет. Если друг уже входил, его сессии завершатся.')
  ], async data => { await api('/api/friend', 'POST', { username:data.get('username'), displayName:data.get('displayName'), password:data.get('password') }); await refreshRanking(); render(); toast('Аккаунт друга готов'); }, { submit:'Сохранить аккаунт' });
}
function changePassword() {
  formDialog('Изменить пароль', [
    field('Текущий пароль', input('', { type:'password', name:'currentPassword', required:true, autocomplete:'current-password' })),
    field('Новый пароль', input('', { type:'password', name:'password', required:true, minLength:10, maxLength:256, autocomplete:'new-password' })),
    field('Повтори новый пароль', input('', { type:'password', name:'confirm', required:true, minLength:10, autocomplete:'new-password' }))
  ], async data => {
    if (data.get('password') !== data.get('confirm')) throw new Error('Пароли не совпадают.');
    await api('/api/password', 'POST', { currentPassword:data.get('currentPassword'), password:data.get('password') });
    toast('Пароль изменён. Остальные сессии завершены.');
  });
}
async function restoreBackup(file) {
  if (!file) return;
  if (file.size > 4 * 1024 * 1024) throw new Error('Backup больше 4 МБ.');
  let backup; try { backup = JSON.parse(await file.text()); } catch { throw new Error('Не удалось прочитать JSON-файл.'); }
  if (backup.format !== 'master-roadmap' || backup.version !== 1) throw new Error('Нужен backup Last Chance версии 1.');
  if (!await confirmAction('Восстановить backup?', 'Твои навыки, модули и заметки будут заменены. Базовые навыки останутся.', 'Восстановить', true)) return;
  await queue;
  const result = await api('/api/import', 'POST', { revision, userId:user.id, backup });
  state = result.state; revision = result.revision; ui.drafts = {}; await refreshRanking(); render(); toast('Backup восстановлен');
}
async function saveTrees(trees) { await mutate(s => { for (const id of trees) if (!s.settings.trees.includes(id)) s.settings.treeStart[id] = today(); s.settings.trees = trees; }, 'Древа обновлены'); }
async function logout() {
  await queue; await api('/api/logout', 'POST', {});
  state = null; authenticated = false; user = null; ranking = null; ui.detailOpen = false; closeSkillDialog(); await init();
}

// ---------- Full-screen moments ----------
function overlay(className, children, duration = 0) {
  const node = e('div', { className:'moment ' + className, role:'dialog', 'aria-modal':'true' }, children);
  const close = () => { node.classList.add('out'); setTimeout(() => node.remove(), reducedMotion() ? 0 : 260); };
  node.append(button('Понял', close, 'primary moment-close'));
  node.addEventListener('click', event => { if (event.target === node) close(); });
  document.body.append(node);
  node.querySelector('.moment-close').focus();
  if (duration) setTimeout(() => node.isConnected && close(), duration);
}
function levelUp(level, tree) {
  overlay('level-up', [e('div', { className:'moment-kicker' }, treeById(tree).name + ' · новый уровень'), levelBadge(level, 'xl'), e('h2', {}, 'УРОВЕНЬ ' + level),
    e('p', {}, rival() ? rival().displayName + ' на ' + (rival().ratings?.[tree]?.level ?? '—') + ' уровне.' : '')], 6000);
}
function treeDone(tree, rating) {
  overlay('level-up', [e('div', { className:'moment-kicker' }, 'Древо закрыто'), levelBadge(rating.level, 'xl'), e('h2', {}, treeById(tree).name.toUpperCase() + ' · 10'),
    e('p', {}, 'Все базовые навыки пройдены. Штрафы за простой в этом древе больше не действуют.')]);
}
function idleCheck() {
  try { if (sessionStorage.getItem('roadmap.idle')) return; sessionStorage.setItem('roadmap.idle', '1'); } catch {}
  const mine = me(), other = rival();
  if (!mine) return;
  const worst = Object.values(mine.ratings).filter(r => !r.done && r.idleDays >= 2).sort((a, b) => b.idleDays - a.idleDays)[0];
  if (!worst) return;
  const lost = Array.from({ length:worst.idleDays - 1 }, (_, i) => RULES.idleBase + RULES.idleStep * i).reduce((a, b) => a + b, 0);
  const theirs = other?.ratings?.[worst.treeId];
  overlay('idle', [
    e('div', { className:'moment-kicker' }, treeById(worst.treeId).name),
    e('h2', {}, worst.idleDays + ' ' + plural(worst.idleDays, 'день', 'дня', 'дней') + ' без работы'),
    e('p', { className:'moment-loss' }, '−' + lost + ' Elo'),
    theirs && e('p', {}, other.displayName + ': ' + theirs.score + ' Elo, серия ' + theirs.streak + ' ' + plural(theirs.streak, 'день', 'дня', 'дней') + '.'),
    e('p', { className:'muted' }, 'Каждый следующий пустой день снимает на ' + RULES.idleStep + ' Elo больше.')
  ]);
}
export function plural(n, one, few, many) { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many; }

const C = {
  get state() { return state; }, get user() { return user; }, get ranking() { return ranking; }, get shared() { return shared; }, get authEnabled() { return authEnabled; },
  ui, labels, api, mutate, render, switchView, setTree, currentTree, myTrees, me, rival, setTaskStatus, allowStart,
  openSkill, setAvatar, openModule, openBulkModules, openLink, openResource, openProfile, openFriend, changePassword, restoreBackup, saveTrees, logout,
  refreshShared, rulesDialog: () => rulesDialog(C), plural
};

const lastShown = { view:'', tree:'' };
function render() {
  if (!state || !authenticated) return;
  currentTree();
  const nav = [['rating','trophy','Рейтинг'], ['tree','tree','Древо'], ['calendar','calendar','Календарь'], ['settings','settings','Настройки']];
  const rail = e('aside', { className:'rail', 'aria-label':'Главное меню' }, [
    e('button', { type:'button', className:'rail-home', title:'На главную: Рейтинг', 'aria-label':'Last Chance, на главную', onClick:() => switchView('rating') }, logoMark()),
    e('nav', { className:'rail-nav' }, nav.map(([id, ico, name]) => e('button', { type:'button', className:'rail-item' + (ui.view === id ? ' active' : ''), 'aria-current':ui.view === id ? 'page' : undefined, onClick:() => switchView(id) }, [icon(ico), e('span', {}, name)])))
  ]);
  // Player colours follow the account slot, the same for both viewers: owner purple, friend orange.
  const root = document.documentElement.style, other = rival();
  root.setProperty('--me', playerColor(me())); root.setProperty('--rival', playerColor(other));
  const menu = ibutton('menu', 'Меню', () => { ui.navOpen = !ui.navOpen; render(); }, 'mobile-only');
  const sync = ui.pending ? e('span', { className:'sync' }, 'Сохраняю…') : !ui.saved ? e('span', { className:'sync failed' }, 'Не сохранено') : null;
  // The tree page keeps the tab bar; rating, calendar and settings have their own headers.
  const top = ui.view === 'tree' ? e('header', { className:'topbar' }, [
    menu,
    e('div', { className:'tree-tabs', role:'group', 'aria-label':'Древо' },
      myTrees().map(id => e('button', { type:'button', className:'tree-tab' + (ui.tree === id ? ' active' : ''), 'aria-pressed':ui.tree === id, onClick:() => setTree(id) }, [icon(treeById(id).icon), treeById(id).name]))),
    e('span', { className:'spacer' }), vsStrip(C), sync
  ]) : ({ rating:ratingHeader, calendar:calendarHeader, settings:settingsHeader })[ui.view](C, { menu, sync, vs:vsStrip(C) });
  const pages = { rating:() => ratingPage(C), tree:() => treePage(C), calendar:() => calendarPage(C), settings:() => settingsPage(C) };
  // Transitions: a new page slides in by menu order, a new tree slides in by tree order. Reduced motion turns them off in CSS.
  const order = ['rating', 'tree', 'calendar', 'settings'], trees = myTrees();
  let enter = '';
  if (lastShown.view && lastShown.view !== ui.view) enter = ' enter-page ' + (order.indexOf(ui.view) > order.indexOf(lastShown.view) ? 'from-below' : 'from-above');
  else if (lastShown.tree && lastShown.tree !== ui.tree && ui.view !== 'settings') enter = ' enter-tree ' + (trees.indexOf(ui.tree) > trees.indexOf(lastShown.tree) ? 'from-right' : 'from-left');
  lastShown.view = ui.view; lastShown.tree = ui.tree;
  const main = e('main', { id:'main', className:'main view-' + ui.view + enter }, pages[ui.view]());
  app.replaceChildren(e('div', { className:'shell' + (ui.navOpen ? ' nav-open' : '') }, [rail, e('div', { className:'content' }, [top, main])]));
  syncSkillDialog(C);
}

// ---------- Auth ----------
function authPage(setup) {
  const error = e('div', { className:'form-error', role:'alert' });
  let lastLogin = 'nurbek'; try { lastLogin = localStorage.getItem('roadmap.login') || lastLogin; } catch {}
  const login = input(lastLogin, { type:'text', name:'username', required:true, minLength:3, maxLength:32, autocomplete:'username', pattern:'[a-zA-Z0-9_][a-zA-Z0-9_.-]{2,31}' });
  const password = input('', { type:'password', name:'password', required:true, minLength:setup ? 10 : 1, maxLength:256, autocomplete:setup ? 'new-password' : 'current-password', autofocus:true });
  const submit = button(setup ? 'Создать аккаунт' : 'Войти', null, 'primary wide', undefined, { type:'submit' });
  const form = e('form', { onSubmit:async event => {
    event.preventDefault(); error.textContent = ''; submit.disabled = true;
    try {
      await api(setup ? '/api/setup' : '/api/login', 'POST', { username:login.value.trim(), password:password.value, displayName:'Нурбек' });
      try { localStorage.setItem('roadmap.login', login.value.trim()); } catch {}
      password.value = ''; await init();
    } catch (err) { error.textContent = err.message; submit.disabled = false; }
  } }, [field('Логин', login), field('Пароль', password), error, submit]);
  app.replaceChildren(e('main', { id:'main', className:'auth' }, e('section', { className:'auth-card' }, [
    logoMark('rail-logo big'), e('h1', {}, setup ? 'Аккаунт владельца' : 'Вход'),
    e('p', { className:'muted' }, 'Два закрытых аккаунта. Регистрации нет.'), form
  ])));
}
async function activationPage(token) {
  try {
    const invitation = await api('/api/invite/inspect', 'POST', { token });
    const password = input('', { type:'password', required:true, minLength:10, maxLength:256, autocomplete:'new-password', autofocus:true });
    const error = e('p', { className:'form-error', role:'alert' }), submit = button('Активировать', null, 'primary wide', undefined, { type:'submit' });
    const form = e('form', { onSubmit:async event => {
      event.preventDefault(); submit.disabled = true;
      try { await api('/api/activate', 'POST', { token, password:password.value }); history.replaceState(null, '', location.pathname); await init(); }
      catch (err) { error.textContent = err.message; submit.disabled = false; }
    } }, [field('Пароль', password, 'От 10 символов'), error, submit]);
    app.replaceChildren(e('main', { className:'auth', id:'main' }, e('section', { className:'auth-card' }, [e('h1', {}, invitation.user.displayName), e('p', { className:'muted' }, 'Логин: ' + invitation.user.username), form])));
  } catch (error) {
    app.replaceChildren(e('main', { className:'auth', id:'main' }, e('section', { className:'auth-card' }, [e('h1', {}, 'Ссылка недоступна'), e('p', {}, error.message), button('Ко входу', () => { history.replaceState(null, '', location.pathname); init(); }, 'primary')])));
  }
}
async function init() {
  try {
    const invite = new URLSearchParams(location.hash.slice(1)).get('invite'); if (invite) { await activationPage(invite); return; }
    const auth = await api('/api/auth');
    if (!auth.authenticated) { authenticated = false; user = null; authPage(!auth.configured); return; }
    user = auth.user; authEnabled = auth.authEnabled !== false;
    const [result, leaders, events] = await Promise.all([api('/api/state'), api('/api/ranking'), api('/api/events')]);
    state = result.state; revision = result.revision; ranking = leaders; shared = events.events; authenticated = true; ui.saved = true;
    render(); idleCheck();
  } catch (error) {
    app.replaceChildren(e('main', { id:'main', className:'auth' }, e('section', { className:'auth-card' }, [e('h1', {}, 'Не удалось открыть сайт'), e('p', { className:'muted' }, error.message), button('Повторить', init, 'primary')])));
  }
}
window.addEventListener('beforeunload', event => { if (ui.pending || Object.values(ui.drafts).some(d => d.dirty)) { event.preventDefault(); event.returnValue = ''; } });
let resizeTimer;
window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (authenticated && !document.querySelector('dialog')) render(); }, 150); });
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !document.querySelector('dialog')) {
    const moment = document.querySelector('.moment'); if (moment) { moment.querySelector('.moment-close')?.click(); return; }
    if (ui.expanded || ui.navOpen) { ui.expanded = ''; ui.navOpen = false; render(); }
  }
});
setInterval(async () => {
  if (!authenticated || ui.pending || document.hidden || document.querySelector('dialog') || ui.editMap || ['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName) || Object.values(ui.drafts).some(d => d.dirty)) return;
  try {
    const result = await api('/api/state');
    if (result.userId !== user.id) { await init(); return; }
    const a = await refreshRanking(), b = await refreshShared();
    if (result.revision !== revision) { state = result.state; revision = result.revision; render(); }
    else if (a || b) render();
  } catch (error) { if (error.status === 401) { authenticated = false; await init(); } }
}, 5000);
await init();
