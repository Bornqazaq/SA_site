import { topicStatus } from './core.js';
import { skillPoints } from './rating.js';

// Rewards: achievements and the events the UI celebrates (skill finished, level up or down, tree closed).
// Pure functions over the state and the ratings the server returned; nothing here changes Elo.
// Achievements are derived: they are never sent to the server, so a client cannot invent points.

// Metrics an achievement can ask for.
// ratings: { [treeId]: TreeRating } of the player; rivalRatings: the same for the friend, or null.
/** @param {any} state @param {any} [ratings] @param {any} [rivalRatings] */
export function achievementMetrics(state, ratings = {}, rivalRatings = null) {
  const list = Object.values(ratings || {});
  const completedTopics = state.topics.filter(t => topicStatus(state, t.id) === 'Completed');
  const lead = rivalRatings && list.some(r => {
    const other = rivalRatings[r.treeId];
    return other && r.score > 0 && r.score > other.score;
  });
  return {
    modules: state.tasks.filter(t => t.status === 'Completed').length,
    skills: completedTopics.length,
    streak: Math.max(0, ...list.map(r => r.streak || 0)),
    busy: Math.max(0, ...list.map(r => r.todayCount || 0)),
    level: Math.max(1, ...list.map(r => r.level || 1)),
    trees: list.filter(r => r.done).length,
    lead: lead ? 1 : 0
  };
}

// tier: bronze, silver, gold. icon: name from the icon map in web/src/components/Icon.tsx.
export const ACHIEVEMENTS = Object.freeze([
  { id: 'first-module', metric: 'modules', goal: 1, tier: 'bronze', icon: 'check', title: 'Первый шаг', text: 'Закрой первый модуль.' },
  { id: 'modules-10', metric: 'modules', goal: 10, tier: 'bronze', icon: 'layers', title: 'Разгон', text: 'Закрой 10 модулей.' },
  { id: 'modules-50', metric: 'modules', goal: 50, tier: 'silver', icon: 'zap', title: 'Конвейер', text: 'Закрой 50 модулей.' },
  { id: 'modules-100', metric: 'modules', goal: 100, tier: 'gold', icon: 'rocket', title: 'Сотня', text: 'Закрой 100 модулей.' },
  { id: 'first-skill', metric: 'skills', goal: 1, tier: 'bronze', icon: 'spark', title: 'Навык освоен', text: 'Пройди первый навык целиком.' },
  { id: 'skills-5', metric: 'skills', goal: 5, tier: 'silver', icon: 'target', title: 'Набор опыта', text: 'Пройди 5 навыков.' },
  { id: 'skills-15', metric: 'skills', goal: 15, tier: 'gold', icon: 'award', title: 'Мастер навыков', text: 'Пройди 15 навыков.' },
  { id: 'streak-3', metric: 'streak', goal: 3, tier: 'bronze', icon: 'flame', title: 'Три дня подряд', text: 'Серия 3 дня без пропусков.' },
  { id: 'streak-7', metric: 'streak', goal: 7, tier: 'silver', icon: 'flame', title: 'Неделя без пропусков', text: 'Серия 7 дней.' },
  { id: 'streak-30', metric: 'streak', goal: 30, tier: 'gold', icon: 'flame', title: 'Железная воля', text: 'Серия 30 дней.' },
  { id: 'busy-3', metric: 'busy', goal: 3, tier: 'bronze', icon: 'zap', title: 'Горячий день', text: 'Закрой 3 модуля за день.' },
  { id: 'busy-5', metric: 'busy', goal: 5, tier: 'silver', icon: 'zap', title: 'Марафон', text: 'Закрой 5 модулей за день.' },
  { id: 'level-3', metric: 'level', goal: 3, tier: 'bronze', icon: 'trophy', title: 'Уровень 3', text: 'Дойди до 3 уровня в любом древе.' },
  { id: 'level-5', metric: 'level', goal: 5, tier: 'silver', icon: 'trophy', title: 'Уровень 5', text: 'Дойди до 5 уровня.' },
  { id: 'level-8', metric: 'level', goal: 8, tier: 'gold', icon: 'trophy', title: 'Уровень 8', text: 'Дойди до 8 уровня.' },
  { id: 'lead', metric: 'lead', goal: 1, tier: 'silver', icon: 'swords', title: 'Впереди друга', text: 'Обгони друга по Elo в любом древе.' },
  { id: 'tree-done', metric: 'trees', goal: 1, tier: 'gold', icon: 'crown', title: 'Древо закрыто', text: 'Пройди все базовые навыки одного древа.' }
]);

// Every achievement with the current value, goal and whether it is unlocked.
export function achievementProgress(metrics) {
  return ACHIEVEMENTS.map(a => {
    const value = Math.min(metrics[a.metric] || 0, a.goal);
    return { ...a, value, unlocked: value >= a.goal };
  });
}
export const unlockedIds = metrics => new Set(achievementProgress(metrics).filter(a => a.unlocked).map(a => a.id));

// Achievements unlocked by a change: in `after` but not in `before` (and not already shown earlier: `known`).
/** @param {any} before @param {any} after @param {string[]} [known] */
export function newAchievements(before, after, known = []) {
  const had = unlockedIds(before), skip = new Set(known);
  return achievementProgress(after).filter(a => a.unlocked && !had.has(a.id) && !skip.has(a.id));
}

// Skills that changed completion between two states: { done: [topic], reopened: [topic] }.
export function skillChanges(before, after) {
  const was = new Map(before.topics.map(t => [t.id, topicStatus(before, t.id) === 'Completed']));
  const done = [], reopened = [];
  for (const topic of after.topics) {
    if (!was.has(topic.id)) continue;
    const now = topicStatus(after, topic.id) === 'Completed';
    if (now && !was.get(topic.id)) done.push(topic);
    else if (!now && was.get(topic.id)) reopened.push(topic);
  }
  return { done, reopened };
}

// What one change did to the tree rating: the Elo difference and the level / closing events.
export function ratingChange(before, after) {
  if (!before || !after) return null;
  return {
    gained: after.score - before.score,
    levelUp: after.level > before.level ? after.level : 0,
    levelDown: after.level < before.level ? after.level : 0,
    treeDone: !!after.done && !before.done,
    treeReopened: !after.done && !!before.done
  };
}

// Elo a finished core skill is worth in a tree (its share of the pool). Custom skills give none.
export function skillReward(state, treeId, topic) {
  return topic.core ? Math.round(skillPoints(state, treeId).get(topic.id) || 0) : 0;
}

// The whole reward of one saved change, in the order it should be celebrated.
// Returns a list of events: { kind: 'skill' | 'achievements' | 'level' | 'done' | 'leveldown' | 'penalty', ... }.
/** @param {any} args */
export function rewardEvents({ stateBefore, stateAfter, ratingBefore, ratingAfter, treeId, mineBefore, mineAfter, rival, known = [] }) {
  const events = [];
  const rating = ratingChange(ratingBefore, ratingAfter);
  const metricsBefore = achievementMetrics(stateBefore, mineBefore, rival);
  const metricsAfter = achievementMetrics(stateAfter, mineAfter, rival);
  const unlocked = newAchievements(metricsBefore, metricsAfter, known);
  const { done } = skillChanges(stateBefore, stateAfter);
  if (done.length) {
    events.push({
      kind: 'skill', tree: treeId, topics: done.map(t => ({ id: t.id, title: t.title, icon: t.icon, points: skillReward(stateAfter, treeId, t) })),
      gained: rating?.gained || 0, level: ratingAfter?.level || 1, percent: ratingAfter?.percent || 0, remaining: ratingAfter?.remaining || 0,
      next: ratingAfter?.next ?? null, achievements: unlocked
    });
  } else if (unlocked.length) events.push({ kind: 'achievements', tree: treeId, achievements: unlocked });
  if (rating?.treeDone) events.push({ kind: 'done', tree: treeId, level: ratingAfter.level });
  else if (rating?.levelUp) events.push({ kind: 'level', tree: treeId, level: rating.levelUp });
  if (rating?.levelDown) events.push({ kind: 'leveldown', tree: treeId, level: rating.levelDown, from: ratingBefore.level });
  return events;
}
