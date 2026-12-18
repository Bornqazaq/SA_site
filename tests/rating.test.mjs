import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeed } from '../src/seed.mjs';
import { treeRating, skillPoints, modulePoints, addDays, RULES, LEVEL_TEN, TREE_POOL, todayFeed } from '../public/rating.js';

const at = (day, hour = 12) => new Date(day + 'T' + String(hour - 5).padStart(2, '0') + ':00:00Z').toISOString(); // noon in Asia/Qyzylorda
function fresh(start) {
  const s = createSeed();
  s.tasks = [];
  for (const id of Object.keys(s.settings.treeStart)) s.settings.treeStart[id] = start;
  return s;
}
const mod = (topicId, i, extra = {}) => ({ id: topicId + '-' + i, topicId, title: topicId + ' ' + i, status: 'Not started', priority: 'normal', estimate: 60, dueDate: '', plannedDate: '', completedAt: null, order: i, ...extra });

test('tree pool is split by skill weight and equally between modules', () => {
  const s = fresh('2026-12-01');
  const skills = skillPoints(s, 'stack');
  assert.ok(Math.abs([...skills.values()].reduce((a, b) => a + b, 0) - TREE_POOL) < 1e-6);
  s.tasks.push(mod('css', 0), mod('css', 1), mod('css', 2), mod('css', 3));
  const per = modulePoints(s, 'stack');
  assert.ok(Math.abs(per.get('css-0') * 4 - skills.get('css')) < 1e-9);
  s.tasks.push(mod('css', 4));
  assert.ok(Math.abs(skillPoints(s, 'stack').get('css') - skills.get('css')) < 1e-9, 'adding modules keeps skill points');
  assert.ok(modulePoints(s, 'stack').get('css-0') < per.get('css-0'));
});
test('streak and busy-day bonuses, escalating idle penalties, floor at zero', () => {
  const s = fresh('2026-12-01');
  for (let i = 0; i < 5; i++) s.tasks.push(mod('dsa', i, { status: 'Completed', completedAt: at('2026-12-01') }));
  const day1 = treeRating(s, 'stack', { today: '2026-12-01' });
  const points = skillPoints(s, 'stack').get('dsa');
  assert.equal(day1.score, Math.round(points + RULES.streakPerDay + RULES.busy5));
  const later = treeRating(s, 'stack', { today: '2026-12-04' });
  const idle = RULES.idleBase + (RULES.idleBase + RULES.idleStep); // Dec 2 and Dec 3 are past idle days
  assert.equal(later.score, Math.round(points + RULES.streakPerDay + RULES.busy5 - idle));
  assert.equal(treeRating(s, 'stack', { today: '2027-03-01' }).score, 0, 'never below zero');
  assert.equal(later.streak, 0);
  assert.equal(later.idleDays, 3);
});
test('personal skills give no points; overdue modules cost points once', () => {
  const s = fresh('2026-12-01');
  s.topics.push({ ...s.topics.find(t => t.id === 'html'), id: 'mine', title: 'Mine', core: false, scope: 'personal', weight: 1 });
  s.tasks.push(mod('mine', 0, { status: 'Completed', completedAt: at('2026-12-01') }));
  const r = treeRating(s, 'stack', { today: '2026-12-01' });
  assert.equal(r.breakdown.modules, 0);
  assert.equal(r.score, 0, 'personal activity does not count for the visible rating');
  const o = fresh('2026-12-01');
  o.tasks.push(mod('css', 0, { dueDate: '2026-12-02' }), mod('css', 1, { status: 'Completed', completedAt: at('2026-12-01') }), mod('css', 2, { status: 'Completed', completedAt: at('2026-12-02') }), mod('css', 3, { status: 'Completed', completedAt: at('2026-12-03') }));
  const base = treeRating(o, 'stack', { today: '2026-12-03' });
  o.tasks[0].dueDate = '';
  assert.equal(treeRating(o, 'stack', { today: '2026-12-03' }).score - base.score, RULES.overdue);
});
test('finishing a tree tops up to level 10, or +150 when already there; no penalties afterwards', () => {
  // One skill early, a long idle stretch, then the rest on the last day: the top-up lands exactly on 2001.
  const s = fresh('2026-12-01');
  const core = s.topics.filter(t => t.core && t.areas.includes('mobile'));
  core[0].status = 'Completed'; core[0].completedAt = at('2026-12-01');
  for (const t of core.slice(1)) { t.status = 'Completed'; t.completedAt = at('2026-12-20'); }
  const r = treeRating(s, 'mobile', { today: '2026-12-20' });
  assert.equal(r.score, LEVEL_TEN); assert.equal(r.level, 10); assert.equal(r.done, true); assert.ok(r.breakdown.treeBonus > 0);
  assert.equal(treeRating(s, 'mobile', { today: '2027-01-30' }).score, LEVEL_TEN, 'no idle penalties after the tree is finished');
  // Level 10 already reached before the last skill: +150 on top.
  const b = fresh('2026-12-01');
  const rich = b.topics.filter(t => t.core && t.areas.includes('mobile'));
  rich.forEach(t => { t.weight = 1; });
  rich[0].weight = 1000000;
  rich.slice(0, -1).forEach(t => { t.status = 'Completed'; t.completedAt = at('2026-12-01'); });
  for (let d = 0; d < 19; d++) b.tasks.push(mod(rich[0].id, d, { status: 'Completed', completedAt: at(addDays('2026-12-01', d)) }));
  rich[0].status = 'Not started';
  const last = rich.at(-1); last.status = 'Completed'; last.completedAt = at('2026-12-20');
  const done = treeRating(b, 'mobile', { today: '2026-12-20' });
  const unfinished = treeRating({ ...b, topics: b.topics.map(t => t.id === last.id ? { ...t, status: 'Not started', completedAt: null } : t) }, 'mobile', { today: '2026-12-19' });
  assert.ok(unfinished.score >= LEVEL_TEN, 'bonuses already reached level 10');
  assert.equal(done.breakdown.treeBonus, RULES.treeDone);
});
test('week bonus when every planned module of the week is closed; feed hides personal skills', () => {
  const s = fresh('2026-11-30'); // Monday
  s.tasks.push(mod('css', 0, { plannedDate: '2026-12-02', status: 'Completed', completedAt: at('2026-12-02') }));
  const withBonus = treeRating(s, 'stack', { today: '2026-12-07' });
  s.tasks.push(mod('css', 1, { plannedDate: '2026-12-03' }));
  const without = treeRating(s, 'stack', { today: '2026-12-07' });
  assert.ok(withBonus.breakdown.bonuses - without.breakdown.bonuses === RULES.week);
  s.topics.push({ ...s.topics.find(t => t.id === 'html'), id: 'mine', title: 'Mine', core: false, scope: 'personal' });
  s.tasks.push(mod('mine', 0, { status: 'Completed', completedAt: new Date().toISOString() }), mod('css', 9, { status: 'Completed', completedAt: new Date().toISOString() }));
  const feed = todayFeed(s);
  assert.equal(feed.some(f => f.skillId === 'mine'), false);
  assert.equal(feed.some(f => f.skillId === 'css'), true);
});
