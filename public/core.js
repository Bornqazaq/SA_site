import { legacyCourses } from './courses.js';
export const STATUSES = ['Not started', 'In progress', 'Completed', 'Canceled'];
export const PRACTICE_TYPES = ['independent', 'assisted', 'theory'];
export const uid = () => crypto.randomUUID();
// Trees: each has its own Elo, level and activity. A topic belongs to every tree that shares one of its areas.
export const TREES = Object.freeze([
  { id:'stack', name:'Full Stack', areas:['foundation','web','backend'], icon:'code' },
  { id:'mobile', name:'Mobile', areas:['mobile'], icon:'phone' },
  { id:'game', name:'Game Dev', areas:['game'], icon:'game' },
  { id:'security', name:'Security', areas:['security'], icon:'shield' },
  { id:'math', name:'Математика', areas:['math'], icon:'sigma' },
  { id:'languages', name:'Языки', areas:['languages'], icon:'languages' }
]);
export const SHARED_TREES = Object.freeze(['stack','mobile']);
export const treeById = id => TREES.find(t => t.id === id);
export function inTree(topic, treeId) { const tree = treeById(treeId); return !!tree && topic.areas.some(a => tree.areas.includes(a)); }
export function treeTopics(state, treeId) { return state.topics.filter(t => inTree(t, treeId)).sort((a, b) => a.order - b.order); }
export function treeOfTopic(topic) { return TREES.find(t => inTree(topic, t.id))?.id || 'stack'; }
export const today = () => {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
};
export function topicTasks(state, id) {
  return state.tasks.filter(t => t.topicId === id).sort((a, b) => a.order - b.order);
}
export function progress(tasks) {
  const active = tasks.filter(t => t.status !== 'Canceled');
  const completed = active.filter(t => t.status === 'Completed').length;
  return { completed, total: active.length, percent: active.length ? Math.round(completed / active.length * 100) : 0 };
}
export function topicStatus(state, id) {
  const topic = state.topics.find(t => t.id === id);
  const tasks = topicTasks(state, id);
  if (!tasks.length) return topic?.status || 'Not started';
  const active = tasks.filter(t => t.status !== 'Canceled');
  if (!active.length) return 'Canceled';
  if (active.every(t => t.status === 'Completed')) return 'Completed';
  if (active.some(t => ['Completed', 'In progress'].includes(t.status))) return 'In progress';
  return 'Not started';
}
export function areaProgress(state, areaId) {
  const ids = new Set(state.topics.filter(t => t.areas.includes(areaId)).map(t => t.id));
  return progress(state.tasks.filter(t => ids.has(t.topicId)));
}
export function prerequisites(state, id) {
  return state.dependencies.filter(d => d.to === id).map(d => state.topics.find(t => t.id === d.from)).filter(Boolean);
}
export function isRecommendedLocked(state, id) {
  return prerequisites(state, id).some(t => topicStatus(state, t.id) !== 'Completed');
}
export function wouldCycle(dependencies, from, to) {
  if (from === to) return true;
  const seen = new Set();
  const visit = id => {
    if (id === from) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return dependencies.filter(d => d.from === id).some(d => visit(d.to));
  };
  return visit(to);
}
export function achievements(state) {
  const done = state.tasks.filter(t => t.status === 'Completed').length;
  const completed = state.topics.filter(t => topicStatus(state, t.id) === 'Completed');
  const independent = state.logs.filter(l => l.type === 'independent');
  const days = new Set(state.logs.map(l => l.date)).size;
  const languageIds = new Set(state.topics.filter(t => t.areas.includes('languages')).map(t => t.id));
  const practicedLanguages = new Set(state.logs.filter(l => languageIds.has(l.topicId)).map(l => l.topicId));
  return [
    { id: 'first', title: 'Первый шаг', description: 'Заверши первую задачу.', unlocked: done >= 1, value: Math.min(done, 1), max: 1, icon: 'flame' },
    { id: 'own', title: 'Сам справился', description: 'Запиши самостоятельную практику.', unlocked: independent.length >= 1, value: Math.min(independent.length, 1), max: 1, icon: 'target' },
    { id: 'builder', title: 'Строитель', description: 'Заверши 10 учебных задач.', unlocked: done >= 10, value: Math.min(done, 10), max: 10, icon: 'box' },
    { id: 'rhythm', title: 'Свой ритм', description: 'Практикуйся в 3 разных дня. Подряд не обязательно.', unlocked: days >= 3, value: Math.min(days, 3), max: 3, icon: 'calendar-check' },
    { id: 'stack', title: 'Full Stack', description: 'Заверши React, FastAPI и SQL / PostgreSQL.', unlocked: ['react', 'fastapi', 'sql'].every(id => completed.some(t => t.id === id)), value: ['react', 'fastapi', 'sql'].filter(id => completed.some(t => t.id === id)).length, max: 3, icon: 'layers' },
    { id: 'polyglot', title: 'Четыре голоса', description: 'Запиши практику каждого из четырёх языков.', unlocked: practicedLanguages.size >= 4, value: Math.min(practicedLanguages.size, 4), max: 4, icon: 'languages' },
    ...(state.courses || []).map(course=>({id:'course:'+course.id,title:course.title,description:'Пройти курс · '+course.instructor,unlocked:course.progress===100,value:course.progress,max:100,icon:'trophy',unit:'%'}))
  ];
}
// Consecutive days, ending today or yesterday, with practice or a completed task.
export function streak(state, day = today()) {
  const days = new Set([...state.logs.map(l => l.date), ...state.tasks.filter(t => t.status === 'Completed' && t.completedAt).map(t => localDay(t.completedAt))]);
  const shift = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return localDay(x.toISOString()); };
  let cursor = days.has(day) ? day : shift(day, -1), count = 0;
  while (days.has(cursor)) { count++; cursor = shift(cursor, -1); }
  return count;
}
function localDay(iso) { const d = new Date(iso); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
export function remainingMinutes(tasks) {
  return tasks.filter(t => !['Completed', 'Canceled'].includes(t.status)).reduce((sum, t) => sum + t.estimate, 0);
}
export function formatMinutes(m) {
  if (!m) return '0 мин';
  if (m < 120) return m + ' мин';
  const h = Math.round(m / 6) / 10;
  return (Number.isInteger(h) ? h : h.toFixed(1)) + ' ч';
}
export function courseSummary(courses = []) {
  return {total:courses.length,completed:courses.filter(c=>c.progress===100).length,percent:courses.length?Math.round(courses.reduce((sum,c)=>sum+c.progress,0)/courses.length):0};
}
export function validateState(input) {
  const bad = message => { throw new Error(message); };
  if (!input || input.schemaVersion !== 1) bad('Неподдерживаемая версия данных.');
  const text = (v, max, label, required = false) => {
    if (typeof v !== 'string' || v.length > max || (required && !v.trim())) bad('Некорректное поле: ' + label);
    return v;
  };
  const arr = (v, max, label) => {
    if (!Array.isArray(v) || v.length > max) bad('Некорректный список: ' + label);
    return v;
  };
  const num = (v, min, max, label) => {
    if (!Number.isFinite(v) || v < min || v > max) bad('Некорректное число: ' + label);
    return v;
  };
  const id = v => text(v, 100, 'id', true);
  const date = (v, required = false) => {
    if (v === '' && !required) return '';
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) bad('Некорректная дата.');
    const parsed = new Date(v + 'T12:00:00Z');
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== v) bad('Некорректная дата.');
    return v;
  };
  const status = v => STATUSES.includes(v) ? v : bad('Неизвестный статус.');
  const url = v => {
    text(v, 2000, 'URL');
    if (v && !['https:', 'http:'].includes(new URL(v).protocol)) bad('Ссылка должна начинаться с https:// или http://');
    return v;
  };
  const unique = (items, label) => {
    if (new Set(items.map(x => x.id)).size !== items.length) bad('Повторяющиеся id: ' + label);
  };
  const areas = arr(input.areas, 30, 'areas').map(a => ({
    id: id(a.id), name: text(a.name, 80, 'название области', true), icon: text(a.icon || 'tree', 24, 'icon')
  }));
  if (!areas.length) bad('Нужна хотя бы одна область.');
  unique(areas, 'areas');
  const areaIds = new Set(areas.map(a => a.id));
  const topics = arr(input.topics, 300, 'topics').map(t => {
    const topicAreas = [...new Set(arr(t.areas, 30, 'области темы').map(id))];
    if (!topicAreas.length || topicAreas.some(a => !areaIds.has(a))) bad('Неизвестная область темы.');
    return {
      id: id(t.id), title: text(t.title, 120, 'название темы', true),
      description: text(t.description || '', 3000, 'описание'), areas: topicAreas,
      icon: text(t.icon || 'code', 24, 'icon'), x: num(t.x, 60, 4000, 'x'), y: num(t.y, 60, 4000, 'y'),
      order: num(t.order, 0, 100000, 'порядок'), status: status(t.status || 'Not started'),
      notes: text(t.notes || '', 20000, 'заметки'), repo: url(t.repo || ''),
      core: t.core === true, scope: t.core === true ? 'core' : t.scope === 'shared' ? 'shared' : 'personal',
      owner: Number.isInteger(t.owner) && t.owner >= 0 && t.owner <= 2 ? t.owner : 0,
      weight: num(t.weight ?? 1, 0, 100000, 'вес навыка'),
      completedAt: (t.status === 'Completed' && typeof t.completedAt === 'string' && t.completedAt.length <= 40 && Number.isFinite(Date.parse(t.completedAt))) ? t.completedAt : null,
      resources: arr(t.resources || [], 30, 'ресурсы').map(r => ({ title: text(r.title, 160, 'название ресурса', true), url: url(r.url) }))
    };
  });
  unique(topics, 'topics');
  const orientLegacy=input.settings?.treeDirection!=='down';
  if(orientLegacy){
    const learning=topics.filter(t=>!t.areas.includes('languages'));
    if(learning.length){const axis=Math.min(...learning.map(t=>t.y))+Math.max(...learning.map(t=>t.y));for(const topic of learning)topic.y=axis-topic.y;}
  }
  const topicIds = new Set(topics.map(t => t.id));
  const courses = arr(input.courses === undefined ? legacyCourses({topics}) : input.courses, 1000, 'курсы').map(c => {
    const topicIdsForCourse=[...new Set(arr(c.topicIds,300,'темы курса').map(id))];
    if(topicIdsForCourse.some(id=>!topicIds.has(id)))bad('Курс ссылается на неизвестную тему.');
    const percent=num(c.progress,0,100,'прогресс курса');
    if(!Number.isInteger(percent))bad('Прогресс курса должен быть целым процентом.');
    return {id:id(c.id),title:text(c.title,300,'название курса',true),instructor:text(c.instructor,120,'автор курса',true),platform:text(c.platform,60,'платформа',true),url:url(c.url),progress:percent,topicIds:topicIdsForCourse};
  });
  unique(courses,'курсы');
  const tasks = arr(input.tasks, 10000, 'tasks').map(t => {
    if (!topicIds.has(t.topicId)) bad('Задача ссылается на неизвестную тему.');
    const st = status(t.status);
    const completedAt = t.completedAt == null ? null : text(t.completedAt, 40, 'время завершения');
    if (completedAt && !Number.isFinite(Date.parse(completedAt))) bad('Некорректное время завершения.');
    return {
      id: id(t.id), topicId: id(t.topicId), title: text(t.title, 300, 'название задачи', true), status: st,
      priority: ['low', 'normal', 'high'].includes(t.priority) ? t.priority : bad('Неизвестный приоритет.'),
      estimate: num(t.estimate, 0, 20000, 'минуты'), dueDate: date(t.dueDate || ''), plannedDate: date(t.plannedDate || ''),
      completedAt: st === 'Completed' ? completedAt : null, order: num(t.order, 0, 100000, 'порядок')
    };
  });
  unique(tasks, 'tasks');
  const dependencies = [];
  const edgeIds = new Set();
  for (const d of arr(input.dependencies, 2000, 'dependencies')) {
    if (!topicIds.has(d.from) || !topicIds.has(d.to)) bad('Связь ссылается на неизвестную тему.');
    const edge = d.from + '|' + d.to;
    if (edgeIds.has(edge)) bad('Повторяющаяся связь.');
    if (wouldCycle(dependencies, d.from, d.to)) bad('Эта связь создаёт цикл зависимостей.');
    dependencies.push({ from: d.from, to: d.to }); edgeIds.add(edge);
  }
  if(orientLegacy){
    for(let pass=0;pass<topics.length;pass++){
      let moved=false;
      for(const edge of dependencies){const from=topics.find(t=>t.id===edge.from),to=topics.find(t=>t.id===edge.to);if(!from.areas.includes('languages')&&!to.areas.includes('languages')&&to.y<from.y+140){to.y=Math.min(4000,from.y+180);moved=true;}}
      if(!moved)break;
    }
  }
  const logs = arr(input.logs, 10000, 'logs').map(l => {
    if (l.topicId && !topicIds.has(l.topicId)) bad('Практика ссылается на неизвестную тему.');
    return { id: id(l.id), topicId: l.topicId || '', date: date(l.date, true), minutes: num(l.minutes, 1, 1440, 'длительность'),
      type: PRACTICE_TYPES.includes(l.type) ? l.type : bad('Неизвестный тип практики.'), note: text(l.note || '', 4000, 'запись практики') };
  });
  unique(logs, 'logs');
  const time = v => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)) ? v : bad('Некорректное время.');
  const events = arr(input.events || [], 3000, 'events').map(ev => {
    const start = time(ev.start), end = time(ev.end);
    if (end < start) bad('Событие заканчивается раньше, чем начинается.');
    return { id: id(ev.id), title: text(ev.title, 200, 'название события', true), date: date(ev.date, true), start, end, note: text(ev.note || '', 2000, 'заметка события') };
  });
  unique(events, 'events');
  const settings = input.settings || {};
  const trees = Array.isArray(settings.trees) ? [...new Set(settings.trees.filter(id => TREES.some(t => t.id === id)))] : TREES.map(t => t.id);
  for (const id of SHARED_TREES) if (!trees.includes(id)) trees.unshift(id);
  const treeStart = {};
  for (const tree of TREES) { const v = settings.treeStart?.[tree.id]; if (typeof v === 'string' && v) treeStart[tree.id] = date(v); }
  return { schemaVersion: 1, areas, topics, courses, tasks, dependencies, logs, events,
    settings: {
      treeDirection:'down',
      capacityMode: settings.capacityMode === 'vacation' ? 'vacation' : 'normal',
      normalMinutes: num(settings.normalMinutes ?? 150, 15, 180, 'нагрузка в учебный день'),
      vacationMinutes: num(settings.vacationMinutes ?? 480, 15, 600, 'нагрузка в отпуске'),
      intro: settings.intro !== false,
      roadmap: typeof settings.roadmap === 'string' ? settings.roadmap.slice(0, 40) : '',
      version: Number.isInteger(settings.version) ? settings.version : 1,
      trees: TREES.map(t => t.id).filter(id => trees.includes(id)), treeStart
    } };
}
