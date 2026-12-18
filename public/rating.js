import { TREES, inTree, topicTasks } from './core.js';

// Elo per tree. Rules (docs/COMPETITION.md):
// - every tree is worth TREE_POOL points; each core skill gets a share by its weight,
//   and that share is split equally between the skill's active modules (tasks);
// - own extra skills (personal or shared custom) give no points but count as activity;
// - daily bonuses for streaks and busy days, weekly bonus for a fully closed plan;
// - idle days and overdue modules cost points until the tree is finished;
// - finishing the whole tree tops the score up to level 10 (2001) or gives +150.
export const TREE_POOL = 2000;
export const LEVEL_TEN = 2001;
export const RULES = Object.freeze({
  // Calibrated to the pool: 2000 points over a 6-12 month tree is roughly 8-10 points per active day.
  streakPerDay: 1, streakCap: 5, busy3: 3, busy5: 6, week: 10,
  idleBase: 4, idleStep: 2, overdue: 3, treeDone: 150
});
export const LEVEL_STARTS = Object.freeze([0, 501, 751, 901, 1051, 1201, 1351, 1531, 1751, 2001]);
export function levelFor(score) {
  const level = LEVEL_STARTS.reduce((current, start, index) => score >= start ? index + 1 : current, 1);
  const floor = LEVEL_STARTS[level - 1], next = LEVEL_STARTS[level] ?? null;
  return { level, floor, next, remaining: next === null ? 0 : Math.max(0, next - score),
    percent: next === null ? 100 : Math.max(0, Math.min(100, Math.round((score - floor) / (next - floor) * 100))) };
}
export function competitionDay(value = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Qyzylorda', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value));
}
export function addDays(day, n) {
  const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
}
export function weekStart(day = competitionDay()) {
  const d = new Date(day + 'T12:00:00Z'); return addDays(day, -((d.getUTCDay() + 6) % 7));
}
const isSunday = day => new Date(day + 'T12:00:00Z').getUTCDay() === 0;
const activeTasks = (state, topicId) => topicTasks(state, topicId).filter(t => t.status !== 'Canceled');

// Points of every core skill in the tree.
export function skillPoints(state, treeId) {
  const core = state.topics.filter(t => t.core && inTree(t, treeId));
  const total = core.reduce((sum, t) => sum + (t.weight || 0), 0);
  const map = new Map();
  for (const t of core) map.set(t.id, total ? TREE_POOL * (t.weight || 0) / total : TREE_POOL / core.length);
  return map;
}
// Points of every module (task) of core skills in the tree.
export function modulePoints(state, treeId) {
  const map = new Map();
  for (const [topicId, points] of skillPoints(state, treeId)) {
    const tasks = activeTasks(state, topicId);
    for (const t of tasks) map.set(t.id, points / tasks.length);
  }
  return map;
}
// Day on which a skill became complete, or null.
export function skillDoneDay(state, topic, fallback) {
  const tasks = activeTasks(state, topic.id);
  if (tasks.length) {
    if (!tasks.every(t => t.status === 'Completed')) return null;
    return tasks.map(t => t.completedAt ? competitionDay(t.completedAt) : fallback).sort().at(-1);
  }
  if (topic.status !== 'Completed') return null;
  return topic.completedAt ? competitionDay(topic.completedAt) : fallback;
}
function skillPercent(state, topic) {
  const tasks = activeTasks(state, topic.id);
  if (!tasks.length) return topic.status === 'Completed' ? 100 : 0;
  return Math.round(tasks.filter(t => t.status === 'Completed').length / tasks.length * 100);
}

export function treeRating(state, treeId, { today = competitionDay(), heatmapDays = 182 } = {}) {
  const start = state.settings?.treeStart?.[treeId] || today;
  const topics = state.topics.filter(t => inTree(t, treeId));
  const visible = topics.filter(t => t.scope !== 'personal');
  const visibleIds = new Set(visible.map(t => t.id));
  const core = topics.filter(t => t.core);
  const skills = skillPoints(state, treeId), modules = modulePoints(state, treeId);
  const clampDay = d => (d && d > start ? d : start);

  // What happened on each day.
  const gain = new Map(), activity = new Map(), activityTitles = new Map();
  const add = (map, day, value) => map.set(day, (map.get(day) || 0) + value);
  for (const task of state.tasks) {
    if (task.status !== 'Completed' || !visibleIds.has(task.topicId)) continue;
    const raw = task.completedAt ? competitionDay(task.completedAt) : start;
    add(activity, raw, 1);
    if (modules.has(task.id)) add(gain, clampDay(raw), modules.get(task.id));
  }
  for (const topic of visible) {
    if (activeTasks(state, topic.id).length || topic.status !== 'Completed') continue;
    const raw = topic.completedAt ? competitionDay(topic.completedAt) : start;
    add(activity, raw, 1);
    if (skills.has(topic.id)) add(gain, clampDay(raw), skills.get(topic.id));
  }
  // Overdue modules: one penalty on the day after the due date.
  const overdue = new Map();
  for (const task of state.tasks) {
    if (!visibleIds.has(task.topicId) || task.status === 'Canceled' || !task.dueDate) continue;
    const doneDay = task.status === 'Completed' && task.completedAt ? competitionDay(task.completedAt) : null;
    if (doneDay && doneDay <= task.dueDate) continue;
    add(overdue, addDays(task.dueDate, 1), 1);
  }
  const doneDays = core.map(t => skillDoneDay(state, t, start));
  const doneDay = core.length && doneDays.every(Boolean) ? clampDay(doneDays.sort().at(-1)) : null;

  let score = 0, streak = 0, idleRun = 0;
  const breakdown = { modules: 0, bonuses: 0, penalties: 0, treeBonus: 0 };
  const daily = new Map();
  for (let day = start; day <= today; day = addDays(day, 1)) {
    const finished = doneDay && day > doneDay;
    const count = day === start ? [...activity].filter(([d]) => d <= start).reduce((s, [, n]) => s + n, 0) : (activity.get(day) || 0);
    const todayCount = activity.get(day) || 0;
    let delta = gain.get(day) || 0, bonus = 0, penalty = 0;
    breakdown.modules += delta;
    if (count > 0) {
      streak++; idleRun = 0;
      bonus += Math.min(RULES.streakCap, RULES.streakPerDay * streak);
      if (todayCount >= 5) bonus += RULES.busy5; else if (todayCount >= 3) bonus += RULES.busy3;
    } else if (day < today) {
      streak = 0; idleRun++;
      if (!finished) penalty += RULES.idleBase + RULES.idleStep * (idleRun - 1);
    }
    if (!finished && day > start) penalty += (overdue.get(day) || 0) * RULES.overdue;
    if (isSunday(day) && day < today) {
      const monday = addDays(day, -6);
      const planned = state.tasks.filter(t => visibleIds.has(t.topicId) && t.status !== 'Canceled' && t.plannedDate >= monday && t.plannedDate <= day);
      if (planned.length && planned.every(t => t.status === 'Completed' && (!t.completedAt || competitionDay(t.completedAt) <= day))) bonus += RULES.week;
    }
    const before = score;
    score = Math.max(0, score + delta + bonus - penalty);
    breakdown.bonuses += bonus; breakdown.penalties += Math.min(penalty, before + delta + bonus);
    if (doneDay === day) {
      // Already level 10 before the last skill: +150. Otherwise the last skill tops the score up to exactly 2001.
      const top = before >= LEVEL_TEN ? RULES.treeDone : Math.max(0, LEVEL_TEN - score);
      score += top; breakdown.treeBonus += top;
    }
    daily.set(day, score - before);
  }
  // Streak shown to the user: still alive today if yesterday was active.
  let shownStreak = 0;
  for (let day = (activity.get(today) ? today : addDays(today, -1)); activity.get(day); day = addDays(day, -1)) shownStreak++;
  let lastActive = null;
  for (const d of activity.keys()) if (!lastActive || d > lastActive) lastActive = d;
  const sumFrom = from => [...daily].filter(([d]) => d >= from).reduce((s, [, v]) => s + v, 0);
  const heatmap = {};
  for (let i = heatmapDays - 1; i >= 0; i--) { const d = addDays(today, -i); if (activity.get(d)) heatmap[d] = activity.get(d); }
  const allModules = core.flatMap(t => activeTasks(state, t.id));
  const earned = breakdown.modules;
  const rounded = Math.round(score);
  return {
    treeId, start, score: rounded, ...levelFor(rounded), done: !!doneDay, doneDay,
    todayPoints: Math.round(daily.get(today) || 0), weekPoints: Math.round(sumFrom(weekStart(today))),
    streak: shownStreak, lastActive, idleDays: lastActive ? Math.max(0, Math.round((Date.parse(today) - Date.parse(lastActive)) / 864e5)) : null,
    percent: Math.min(100, Math.round(earned / TREE_POOL * 100)),
    modulesDone: allModules.filter(t => t.status === 'Completed').length, modulesTotal: allModules.length,
    skillsDone: doneDays.filter(Boolean).length, skillsTotal: core.length,
    breakdown: Object.fromEntries(Object.entries(breakdown).map(([k, v]) => [k, Math.round(v)])),
    heatmap, todayCount: activity.get(today) || 0,
    skills: Object.fromEntries(visible.map(t => [t.id, skillPercent(state, t)]))
  };
}
export function allTreeRatings(state, options) {
  return Object.fromEntries((state.settings?.trees || TREES.map(t => t.id)).map(id => [id, treeRating(state, id, options)]));
}
// Completed today, visible to both players (no personal skills).
export function todayFeed(state, today = competitionDay()) {
  const visible = new Map(state.topics.filter(t => t.scope !== 'personal').map(t => [t.id, t]));
  const items = [];
  for (const task of state.tasks) {
    if (task.status !== 'Completed' || !task.completedAt || competitionDay(task.completedAt) !== today || !visible.has(task.topicId)) continue;
    const topic = visible.get(task.topicId);
    const trees = TREES.filter(tr => inTree(topic, tr.id) && (state.settings?.trees || []).includes(tr.id)).map(tr => tr.id);
    const points = Object.fromEntries(trees.map(id => [id, Math.round(modulePoints(state, id).get(task.id) || 0)]));
    items.push({ at: task.completedAt, title: task.title, skill: topic.title, skillId: topic.id, trees, points });
  }
  return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30);
}
