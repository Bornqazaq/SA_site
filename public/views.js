import { TREES, SHARED_TREES, treeById, inTree } from './core.js';
import { RULES, LEVEL_TEN, TREE_POOL, addDays, weekStart } from './rating.js';
import { e, icon, button, modal, pageHeader } from './ui.js';
import { skillLogo } from './tree.js';

// Player colours by account slot (like player colours in CS): owner purple, friend orange, third yellow.
const PLAYER_COLORS = { 1:'#a970ff', 2:'#ff5500', 3:'#ffd23f' };
export const playerColor = player => player?.active ? (PLAYER_COLORS[player.id] || PLAYER_COLORS[3]) : '#6b6b6b';
export const tierColor = level => level >= 10 ? '#FE1F00' : level >= 8 ? '#FF6309' : level >= 4 ? '#FFC800' : level >= 2 ? '#1CE400' : '#EEEEEE';
const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };

// FACEIT-style level badge: number inside a ring of 10 segments, tier color.
export function levelBadge(level = 1, size = 'md', percent = 100) {
  const svg = svgEl('svg', { viewBox:'0 0 48 48', class:'level-badge ' + size, role:'img', 'aria-label':'Уровень ' + level });
  svg.style.setProperty('--tier', tierColor(level));
  svg.append(svgEl('circle', { cx:24, cy:24, r:22, class:'lb-bg' }));
  for (let i = 0; i < 10; i++) {
    const a1 = (-90 + i * 36 + 3) * Math.PI / 180, a2 = (-90 + (i + 1) * 36 - 3) * Math.PI / 180, r = 19;
    const d = 'M ' + (24 + r * Math.cos(a1)).toFixed(2) + ' ' + (24 + r * Math.sin(a1)).toFixed(2) + ' A ' + r + ' ' + r + ' 0 0 1 ' + (24 + r * Math.cos(a2)).toFixed(2) + ' ' + (24 + r * Math.sin(a2)).toFixed(2);
    svg.append(svgEl('path', { d, class:'lb-seg' + (i < level ? ' on' : '') }));
  }
  const text = svgEl('text', { x:24, y:25, class:'lb-num', 'text-anchor':'middle', 'dominant-baseline':'middle' }); text.textContent = String(level);
  svg.append(text);
  return svg;
}
// Default avatar for anyone without a photo: an incognito figure (hat and glasses).
const INCOGNITO = '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d="M10.2 13.4 11.6 7.6Q12.1 5.6 14 6.2L16 6.9 18 6.2Q19.9 5.6 20.4 7.6L21.8 13.4Z"/><rect x="5.5" y="13.2" width="21" height="2.4" rx="1.2"/><g fill="none" stroke-width="2"><circle cx="11.3" cy="21.2" r="3.5"/><circle cx="20.7" cy="21.2" r="3.5"/><path d="M14.8 20.9q1.2-1 2.4 0"/></g></svg>';
function avatar(player, size = '') {
  const side = '', ring = { '--av-ring':playerColor(player) };
  if (player?.active && player.avatar) return e('span', { className:'avatar photo ' + size + side, style:ring },
    e('img', { src:'/api/avatar/' + player.id + '?v=' + player.avatar, alt:'', loading:'lazy', decoding:'async' }));
  const node = e('span', { className:'avatar incognito ' + size + side + (player?.active ? '' : ' suspect'), style:ring, title:player?.active ? player.displayName : SUSPECT });
  node.innerHTML = INCOGNITO;
  return node;
}
// Photo controls for the current user: upload a photo or remove it.
function avatarControls(C, after) {
  const mine = C.me(), file = e('input', { type:'file', accept:'image/png,image/jpeg,image/webp', className:'visually-hidden',
    onChange:async event => { const picked = event.target.files[0]; event.target.value = ''; if (picked) { await C.setAvatar(picked); after?.(); } } });
  return e('div', { className:'row wrap avatar-actions' }, [file,
    button(mine?.avatar ? 'Сменить фото' : 'Загрузить фото', () => file.click(), 'ghost', 'upload'),
    mine?.avatar ? button('Убрать фото', async () => { await C.setAvatar(null); after?.(); }, 'ghost', 'trash') : null]);
}
// The friend's account does not exist yet: show an anonymous suspect everywhere.
export const SUSPECT = 'SUSPECT';
const unknownBadge = size => e('span', { className:'level-badge unknown ' + size, role:'img', 'aria-label':'Уровень неизвестен' }, '?');
function treeTags(C, player, limit = 2) {
  if (!player) return null;
  const trees = player.trees || [];
  const tag = id => e('span', { className:'tree-tag', style:{ '--tier':tierColor(player.ratings?.[id]?.level || 1) } }, [treeById(id).name, e('b', {}, String(player.ratings?.[id]?.level ?? 1))]);
  return e('div', { className:'tree-tags' }, [...trees.slice(0, limit).map(tag), trees.length > limit && e('button', { type:'button', className:'tree-tag more', title:'Все древа', onClick:event => { event.stopPropagation(); profileDialog(C, player); } }, '…')]);
}
export function profileDialog(C, player) {
  modal(player.displayName, dialog => {
    dialog.append(e('div', { className:'profile-head' }, [avatar(player, 'lg'), e('div', {}, [e('strong', {}, player.displayName), e('div', { className:'muted small' }, '@' + player.username)])]),
      player.id === C.user.id ? avatarControls(C, () => dialog.close?.()) : null,
      e('div', { className:'profile-trees' }, (player.trees || []).map(id => {
        const r = player.ratings?.[id];
        return e('div', { className:'profile-tree' }, [levelBadge(r?.level || 1, 'sm', r?.percent), e('div', {}, [e('strong', {}, treeById(id).name), e('div', { className:'muted small' }, (r?.score ?? 0) + ' Elo · пройдено ' + (r?.percent ?? 0) + '%' + (r?.done ? ' · закрыто' : ''))])]);
      })));
  });
}
// Compact me-vs-rival strip shown on every page.
export function vsStrip(C) {
  const tree = C.currentTree(), mine = C.me(), other = C.rival();
  const chip = (player, side) => {
    if (!player || !player.active) return e('div', { className:'vs-chip suspect ' + side, title:'Соперник ещё не установлен' }, [
      avatar(null), e('span', { className:'vs-meta' }, [e('strong', {}, SUSPECT), e('span', {}, '? Elo')]), unknownBadge('sm')]);
    const r = player.ratings?.[tree];
    return e('button', { type:'button', className:'vs-chip ' + side, onClick:() => profileDialog(C, player), title:'Профиль ' + player.displayName }, [
      avatar(player), e('span', { className:'vs-meta' }, [e('strong', {}, player.id === C.user.id ? 'Ты' : player.displayName), e('span', {}, r ? r.score + ' Elo' : 'нет древа')]),
      levelBadge(r?.level || 1, 'sm', r?.percent)
    ]);
  };
  const a = mine?.ratings?.[tree]?.score ?? 0, b = other?.active ? other?.ratings?.[tree]?.score : null;
  const diff = b == null ? null : a - b;
  return e('div', { className:'vs-strip' }, [chip(mine, 'left'), e('span', { className:'vs-gap' + (diff > 0 ? ' up' : diff < 0 ? ' down' : '') }, diff == null ? 'VS' : diff === 0 ? '=' : (diff > 0 ? '+' : '') + diff), chip(other, 'right')]);
}

function heatmap(player, tree, today) {
  if (!player) return e('div', { className:'heat-row suspect' }, [
    e('div', { className:'heat-who' }, [avatar(null), e('div', {}, [e('strong', {}, SUSPECT), e('span', { className:'muted small' }, '? за полгода · серия ?')])]),
    e('div', { className:'heat-empty muted' }, 'Активность скрыта: ???')]);
  const r = player?.ratings?.[tree];
  const end = addDays(weekStart(today), 6), start = addDays(weekStart(today), -25 * 7);
  const grid = e('div', { className:'heat-grid' });
  for (let day = start; day <= end; day = addDays(day, 1)) {
    const n = r?.heatmap?.[day] || 0, lvl = n === 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : n <= 5 ? 3 : 4;
    grid.append(e('span', { className:'heat-cell l' + lvl + (day > today ? ' future' : '') + (day === today ? ' today' : ''), title:day + ': ' + n + ' закрыто' }));
  }
  const total = Object.values(r?.heatmap || {}).reduce((s, v) => s + v, 0);
  return e('div', { className:'heat-row', style:{ '--hc':playerColor(player) } }, [
    e('div', { className:'heat-who' }, [avatar(player), e('div', {}, [e('strong', { className:'pname' }, player?.displayName || '—'), e('span', { className:'muted small' }, r ? total + ' за полгода · серия ' + r.streak : 'не выбрал древо')])]),
    r ? grid : e('div', { className:'heat-empty muted' }, 'Это древо не выбрано')
  ]);
}
function taunt(C, tree) {
  const mine = C.me()?.ratings?.[tree], other = C.rival(), theirs = other?.ratings?.[tree];
  if (!other?.active) return ['Соперник: ' + SUSPECT + '. Личность не установлена.', 'Он где-то рядом и уже идёт по древу. Не сбавляй темп.'];
  if (!theirs) return [other.displayName + ' не выбрал древо ' + treeById(tree).name + '.', ''];
  const gap = mine.score - theirs.score, name = other.displayName;
  const first = gap < 0 ? name + ' впереди на ' + (-gap) + ' Elo. Догоняй.' : gap > 0 ? 'Ты впереди на ' + gap + ' Elo. Не расслабляйся.' : 'Ничья. Кто первый сорвётся?';
  const a = mine.todayCount, b = theirs.todayCount;
  const second = b > 0 && a === 0 ? name + ' сегодня уже закрыл ' + b + ' ' + C.plural(b, 'модуль', 'модуля', 'модулей') + '. У тебя ноль.'
    : a > 0 && b === 0 ? name + ' сегодня ещё ничего не сделал.'
    : a > 0 ? 'Сегодня: ты ' + a + ', ' + name + ' ' + b + '.'
    : 'Сегодня никто ничего не закрыл. Пустой день стоит −' + RULES.idleBase + ' Elo.';
  return [first, second];
}
function playerCard(C, player, tree) {
  if (!player?.active) return e('section', { className:'player-card suspect' }, [
    e('div', { className:'pc-head' }, [avatar(null, 'xl'), e('div', { className:'pc-id' }, [e('div', { className:'pc-label' }, 'Соперник'), e('h2', {}, SUSPECT),
      e('div', { className:'tree-tags' }, [e('span', { className:'tree-tag' }, ['???', e('b', {}, '?')])])]), unknownBadge('lg')]),
    e('div', { className:'pc-elo' }, [e('span', { className:'pc-elo-num' }, '?'), e('span', { className:'pc-elo-unit' }, 'ELO')]),
    e('div', { className:'pc-progress' }, [e('div', { className:'pc-bar' }), e('div', { className:'pc-bar-label' }, [e('span', {}, 'Уровень ?'), e('span', {}, 'Личность не установлена')])]),
    e('div', { className:'pc-stats' }, ['Сегодня', 'Неделя', 'Серия', 'Модули', 'Древо'].map(label => stat('?', label))),
    C.user.id === 1 ? button('Создать аккаунт друга', () => C.openFriend(), 'ghost', 'key') : null
  ]);
  const r = player.ratings?.[tree];
  const isMe = player.id === C.user.id;
  if (!r) return e('section', { className:'player-card' }, [e('div', { className:'pc-head' }, [avatar(player, 'xl'), e('div', {}, [e('h2', {}, player.displayName), treeTags(C, player)])]), e('p', { className:'muted' }, 'Древо не выбрано.')]);
  return e('section', { className:'player-card' + (isMe ? ' me' : ''), style:{ '--pc':playerColor(player) } }, [
    e('div', { className:'pc-head' }, [avatar(player, 'xl'), e('div', { className:'pc-id' }, [e('div', { className:'pc-label' }, isMe ? 'Ты' : 'Соперник'), e('h2', {}, player.displayName), treeTags(C, player)]), levelBadge(r.level, 'lg', r.percent)]),
    e('div', { className:'pc-elo' }, [e('span', { className:'pc-elo-num' }, String(r.score)), e('span', { className:'pc-elo-unit' }, 'ELO')]),
    e('div', { className:'pc-progress' }, [
      e('div', { className:'pc-bar' }, e('span', { style:{ width:r.percent + '%', background:tierColor(r.level) } })),
      e('div', { className:'pc-bar-label' }, r.next ? [e('span', {}, 'Уровень ' + r.level), e('span', {}, '+' + r.remaining + ' до ' + (r.level + 1))] : [e('span', {}, 'Уровень 10'), e('span', {}, r.done ? 'Древо закрыто' : 'Максимум')])
    ]),
    e('div', { className:'pc-stats' }, [
      stat(signed(r.todayPoints), 'Сегодня', r.todayPoints < 0 ? 'neg' : r.todayPoints > 0 ? 'pos' : ''),
      stat(signed(r.weekPoints), 'Неделя', r.weekPoints < 0 ? 'neg' : r.weekPoints > 0 ? 'pos' : ''),
      stat(r.streak + ' дн', 'Серия', r.streak >= 3 ? 'pos' : ''),
      stat(r.modulesDone + '/' + r.modulesTotal, 'Модули'),
      stat(r.percent + '%', 'Древо')
    ]),
    r.idleDays >= 1 && !r.done ? e('div', { className:'pc-warning' }, [icon('flame'), r.idleDays === 1 ? 'Вчера без активности' : r.idleDays + ' ' + C.plural(r.idleDays, 'день', 'дня', 'дней') + ' без активности']) : null
  ]);
}
const signed = n => (n > 0 ? '+' : '') + n;
const stat = (value, label, mood = '') => e('div', { className:'stat ' + mood }, [e('strong', {}, value), e('span', {}, label)]);

export function ratingHeader(C, { menu, sync, vs }) {
  const tree = C.currentTree(), mine = C.me(), other = C.rival();
  const lvl = (player, id) => player?.active ? player.ratings?.[id] : null;
  const pills = C.myTrees().map(id => {
    const a = lvl(mine, id), b = lvl(other, id);
    return e('button', { type:'button', className:'tree-pill' + (tree === id ? ' active' : ''), 'aria-pressed':tree === id, onClick:() => C.setTree(id) }, [
      icon(treeById(id).icon), e('span', { className:'tp-name' }, treeById(id).name),
      e('span', { className:'tp-levels' }, [
        e('b', { className:'tp-lvl', style:{ '--tier':tierColor(a?.level || 1), '--pc':playerColor(mine) }, title:'Ты: уровень ' + (a?.level || 1) }, String(a?.level || 1)),
        e('b', { className:'tp-lvl' + (b ? '' : ' unknown'), style:{ '--tier':b ? tierColor(b.level) : '#3a3a3a', '--pc':playerColor(other) }, title:b ? other.displayName + ': уровень ' + b.level : SUSPECT }, b ? String(b.level) : '?')
      ])
    ]);
  });
  return pageHeader({ view:'rating',
    tools:[e('span', { className:'ph-label' }, 'Древо'), e('div', { className:'tree-pills', role:'group', 'aria-label':'Древо для рейтинга' }, pills)], menu, sync, vs });
}
export function settingsHeader(C, { menu, sync, vs }) {
  const go = id => document.getElementById(id)?.scrollIntoView({ behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block:'start' });
  const links = [['set-profile', 'user', 'Профиль'], ['set-trees', 'tree', 'Мои древа'], C.user.id === 1 && ['set-friend', 'key', 'Аккаунт друга'], ['set-data', 'database', 'Данные'], ['set-rules', 'book', 'Правила Elo']].filter(Boolean);
  return pageHeader({ view:'settings',
    tools:links.map(([id, ico, label]) => button(label, () => go(id), 'ph-link', ico)), menu, sync, vs });
}

const panelHead = (iconName, title, extra) => e('div', { className:'panel-head' }, [e('h3', {}, [e('span', { className:'ph3-icon' }, icon(iconName)), title]), extra]);
const delta = (v, kind = '') => {
  if (v == null) return e('span', { className:'delta none' }, '—');
  if (kind === 'penalties') return e('span', { className:'delta ' + (v ? 'neg' : 'zero') }, v ? '−' + v : '0');
  return e('span', { className:'delta ' + (v > 0 ? 'pos' : 'zero') }, (v > 0 ? '+' : '') + v);
};
export function ratingPage(C) {
  const tree = C.currentTree(), mine = C.me(), other = C.rival(), day = C.ranking.day, rivalOn = !!other?.active;
  const [first, second] = taunt(C, tree);
  const feed = [mine, other].filter(p => p?.active).flatMap(p => (p.feed || []).filter(f => f.trees.includes(tree)).map(f => ({ ...f, player:p })))
    .sort((a, b) => b.at.localeCompare(a.at));
  const breakdownRows = [['modules', 'Модули', 'layers'], ['bonuses', 'Бонусы', 'zap'], ['penalties', 'Штрафы', 'flame'], ['treeBonus', 'Бонус за древо', 'award']];
  const value = (p, k) => p?.ratings?.[tree]?.breakdown?.[k];
  const skills = C.state.topics.filter(t => t.core && inTree(t, tree)).sort((a, b) => a.order - b.order);
  const who = player => e('span', { className:'who', style:{ '--pc':playerColor(player) } }, [avatar(player, 'sm'), e('span', {}, player?.active ? (player.id === C.user.id ? 'Ты' : player.displayName) : SUSPECT)]);
  const totalMine = mine?.ratings?.[tree]?.score, totalRival = rivalOn ? other?.ratings?.[tree]?.score : null;
  return e('div', { className:'rating' }, [
    e('div', { className:'duel' }, [playerCard(C, mine, tree), e('div', { className:'duel-vs' }, [e('span', {}, 'VS')]), playerCard(C, other, tree)]),
    e('div', { className:'taunt' }, [icon('swords'), e('div', {}, [e('strong', {}, first), second && e('span', {}, second)])]),
    e('section', { className:'panel' }, [
      panelHead('activity', 'Активность · ' + treeById(tree).name, e('div', { className:'heat-legend' }, ['Меньше', ...[0, 1, 2, 3, 4].map(l => e('span', { className:'heat-cell l' + l })), 'Больше'])),
      heatmap(mine, tree, day), heatmap(rivalOn ? other : null, tree, day)
    ]),
    e('div', { className:'grid-2' }, [
      e('section', { className:'panel' }, [
        panelHead('clock', 'Сегодня', e('span', { className:'panel-meta' }, day)),
        feed.length ? e('div', { className:'feed' }, feed.map(f => e('div', { className:'feed-row', style:{ '--pc':playerColor(f.player) } }, [
          avatar(f.player), e('div', { className:'feed-body' }, [e('strong', {}, f.title), e('span', { className:'feed-meta' }, [e('b', {}, f.player.displayName), ' · ' + f.skill + ' · ' + new Date(f.at).toLocaleTimeString('ru-RU', { hour:'2-digit', minute:'2-digit', hour12:false })])]),
          e('span', { className:'delta pos big' }, '+' + (f.points[tree] || 0))
        ]))) : e('div', { className:'empty-state' }, [icon('target'), e('strong', {}, 'Сегодня пока пусто'), e('span', {}, 'Закрой первый модуль и забери очки раньше соперника.')])
      ]),
      e('section', { className:'panel' }, [
        panelHead('chart', 'Разбор Elo', button('Правила', () => C.rulesDialog(), 'ghost small', 'book')),
        e('table', { className:'score-table' }, [
          e('thead', {}, e('tr', {}, [e('th', { scope:'col' }, 'Источник'), e('th', { scope:'col' }, who(mine)), e('th', { scope:'col' }, who(rivalOn ? other : null))])),
          e('tbody', {}, [...breakdownRows.map(([k, label, ico]) => e('tr', {}, [
            e('th', { scope:'row' }, [e('span', { className:'st-icon' }, icon(ico)), label]),
            e('td', {}, delta(value(mine, k), k)), e('td', {}, rivalOn ? delta(value(other, k), k) : e('span', { className:'delta none' }, '?'))])),
            e('tr', { className:'total' }, [e('th', { scope:'row' }, 'Итого Elo'),
              e('td', { style:{ '--pc':playerColor(mine) } }, String(totalMine ?? '—')), e('td', { style:{ '--pc':playerColor(rivalOn ? other : null) } }, rivalOn ? String(totalRival ?? '—') : '?')])])
        ])
      ])
    ]),
    e('section', { className:'panel' }, [
      panelHead('route', 'Навыки: кто дальше', e('span', { className:'race-key' }, [who(mine), who(rivalOn ? other : null)])),
      e('div', { className:'skill-race', style:{ '--me-c':playerColor(mine), '--rv-c':playerColor(rivalOn ? other : null) } }, skills.map(t => {
        const a = mine?.ratings?.[tree]?.skills?.[t.id] ?? 0, b = rivalOn ? other?.ratings?.[tree]?.skills?.[t.id] ?? 0 : null;
        const lead = b == null || a === b ? '' : a > b ? ' lead-me' : ' lead-rv';
        return e('div', { className:'race-row' + lead }, [
          e('span', { className:'race-logo' }, skillLogo(t)), e('span', { className:'race-name', title:t.title }, t.title),
          e('div', { className:'race-bars' }, [e('div', { className:'race-bar me' }, e('span', { style:{ width:a + '%' } })), e('div', { className:'race-bar them' + (b == null ? ' suspect' : '') }, b == null ? null : e('span', { style:{ width:b + '%' } }))]),
          e('span', { className:'race-num' }, [e('b', { className:'me' }, a + '%'), e('b', { className:'them' }, b == null ? '?' : b + '%')])]);
      }))
    ])
  ]);
}
const fmt = (v, k) => v == null ? '—' : k === 'penalties' ? (v ? '−' + v : '0') : '+' + v;

export function rulesDialog(C) {
  modal('Как считается Elo', dialog => dialog.append(e('div', { className:'rules' }, [
    e('p', {}, 'У каждого древа свой Elo, свой уровень и своя активность. Древа не влияют друг на друга.'),
    e('h4', {}, 'Очки'),
    e('ul', {}, [
      e('li', {}, 'Всё древо стоит ' + TREE_POOL + ' очков. Каждый базовый навык получает долю по объёму, доля делится поровну между его модулями.'),
      e('li', {}, 'Добавление или удаление модулей очков не даёт и не отнимает, доли просто пересчитываются.'),
      e('li', {}, 'Свои личные и общие навыки очков не дают, но считаются активностью (личные видишь только ты).')
    ]),
    e('h4', {}, 'Бонусы'),
    e('ul', {}, [
      e('li', {}, 'Серия дней подряд: +' + RULES.streakPerDay + ' за каждый день серии, до +' + RULES.streakCap + ' в день.'),
      e('li', {}, '3 и больше модулей за день: +' + RULES.busy3 + '. 5 и больше: +' + RULES.busy5 + '.'),
      e('li', {}, 'Все модули, запланированные на неделю, закрыты: +' + RULES.week + '.')
    ]),
    e('h4', {}, 'Штрафы'),
    e('ul', {}, [
      e('li', {}, 'День без активности: −' + RULES.idleBase + ', каждый следующий пустой день подряд на ' + RULES.idleStep + ' больше. Потолка нет.'),
      e('li', {}, 'Просроченный модуль: −' + RULES.overdue + ' один раз.'),
      e('li', {}, 'Ниже нуля Elo не опускается.')
    ]),
    e('h4', {}, 'Конец древа'),
    e('ul', {}, [
      e('li', {}, 'Закрыл последний навык и у тебя меньше ' + LEVEL_TEN + ': получаешь ровно столько, сколько не хватает до 10 уровня.'),
      e('li', {}, 'Если 10 уровень уже набран бонусами: +' + RULES.treeDone + '.'),
      e('li', {}, 'После этого штрафы в этом древе не действуют, Elo продолжает расти.')
    ]),
    e('p', { className:'muted small' }, 'Уровни как на FACEIT: 1 до 500, 2 от 501, 3 от 751, 4 от 901, 5 от 1051, 6 от 1201, 7 от 1351, 8 от 1531, 9 от 1751, 10 от 2001. Сутки по Asia/Qyzylorda.')
  ])));
}

export function settingsPage(C) {
  const owner = C.user.id === 1, friend = C.ranking.players.find(p => p.id === 2);
  const chosen = new Set(C.myTrees());
  const treeBoxes = TREES.map(t => e('label', { className:'tree-option' + (SHARED_TREES.includes(t.id) ? ' locked' : '') }, [
    e('input', { type:'checkbox', name:'trees', value:t.id, checked:chosen.has(t.id), disabled:SHARED_TREES.includes(t.id) }), icon(t.icon),
    e('span', {}, [e('strong', {}, t.name), e('small', {}, SHARED_TREES.includes(t.id) ? 'Общее древо, обязательно для обоих' : 'Необязательное древо')])
  ]));
  const file = e('input', { type:'file', accept:'application/json', className:'visually-hidden', onChange:event => C.restoreBackup(event.target.files[0]).finally(() => { event.target.value = ''; }) });
  return e('div', { className:'settings' }, [
    e('section', { className:'panel', id:'set-profile' }, [
      e('h3', {}, 'Профиль'),
      e('div', { className:'profile-head' }, [avatar(C.me(), 'lg'), e('div', {}, [e('strong', {}, C.user.displayName), e('div', { className:'muted small' }, '@' + C.user.username)])]),
      avatarControls(C), e('p', { className:'muted small' }, 'Только фото: PNG, JPEG или WebP. Обрежется до квадрата. Без фото стоит инкогнито.'),
      e('div', { className:'row wrap' }, [button('Имя и логин', () => C.openProfile(), 'ghost', 'edit'), button('Пароль', () => C.changePassword(), 'ghost', 'lock'),
        (C.authEnabled || C.user.id !== 1) && button('Выйти', () => C.logout(), 'ghost', 'logout')])
    ]),
    e('section', { className:'panel', id:'set-trees' }, [
      e('h3', {}, 'Мои древа'),
      e('p', { className:'muted small' }, 'У каждого древа свой Elo. Новое древо начинает счёт с сегодняшнего дня.'),
      e('form', { className:'tree-options', onSubmit:async event => { event.preventDefault(); await C.saveTrees([...SHARED_TREES, ...new FormData(event.target).getAll('trees').filter(id => !SHARED_TREES.includes(id))]); } },
        [...treeBoxes, button('Сохранить древа', null, 'primary', 'check', { type:'submit' })])
    ]),
    owner && e('section', { className:'panel', id:'set-friend' }, [
      e('h3', {}, 'Аккаунт друга'),
      e('p', { className:'muted small' }, friend?.active ? friend.displayName + ' · @' + friend.username + ' · аккаунт активен.' : 'Второй аккаунт ещё не создан. Регистрации нет: логин и пароль задаёшь ты.'),
      button(friend?.active ? 'Сменить логин или пароль друга' : 'Создать аккаунт друга', () => C.openFriend(), friend?.active ? 'ghost' : 'primary', 'key')
    ]),
    e('section', { className:'panel', id:'set-data' }, [
      e('h3', {}, 'Данные'),
      e('p', { className:'muted small' }, 'Экспорт содержит только твои навыки, модули, заметки и события. Пароли не входят.'),
      e('div', { className:'row wrap' }, [e('a', { className:'button ghost', href:'/api/export', download:'master-roadmap-backup.json' }, [icon('download'), e('span', {}, 'Экспорт JSON')]),
        button('Восстановить', () => file.click(), 'ghost', 'upload'), file])
    ]),
    e('section', { className:'panel', id:'set-rules' }, [e('h3', {}, 'Правила Elo'), button('Открыть правила', () => C.rulesDialog(), 'ghost', 'book')])
  ]);
}
