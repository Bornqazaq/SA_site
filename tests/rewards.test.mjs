import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeed } from '../src/seed.mjs';
import { allTreeRatings } from '../public/rating.js';
import { ACHIEVEMENTS, achievementMetrics, achievementProgress, newAchievements, skillChanges, ratingChange, rewardEvents, skillReward } from '../public/rewards.js';
import { topicTasks } from '../public/core.js';

const DAY = '2026-12-10';
const at = (hour = 12) => new Date(DAY + 'T' + String(hour - 5).padStart(2, '0') + ':00:00Z').toISOString();
function fresh() {
  const s = createSeed();
  for (const id of Object.keys(s.settings.treeStart)) s.settings.treeStart[id] = DAY;
  return s;
}
const complete = (state, topicId, count = Infinity) => {
  topicTasks(state, topicId).filter(t => t.status !== 'Canceled').slice(0, count).forEach(t => { t.status = 'Completed'; t.completedAt = at(); });
};
const ratings = state => allTreeRatings(state, { today: DAY });
const clone = s => structuredClone(s);

test('achievement ids are unique and every metric is known', () => {
  assert.equal(new Set(ACHIEVEMENTS.map(a => a.id)).size, ACHIEVEMENTS.length);
  const metrics = achievementMetrics(fresh(), ratings(fresh()));
  for (const a of ACHIEVEMENTS) assert.ok(a.metric in metrics, a.id + ' uses unknown metric ' + a.metric);
});

test('a fresh account has nothing unlocked, progress is capped at the goal', () => {
  const s = fresh(), list = achievementProgress(achievementMetrics(s, ratings(s)));
  assert.equal(list.filter(a => a.unlocked).length, 0);
  assert.ok(list.every(a => a.value <= a.goal));
});

test('closing the first module unlocks the first-step achievement only once', () => {
  const before = fresh(), after = clone(before), topic = before.topics.find(t => t.core && topicTasks(before, t.id).length > 2);
  complete(after, topic.id, 1);
  const unlocked = newAchievements(achievementMetrics(before, ratings(before)), achievementMetrics(after, ratings(after)));
  assert.deepEqual(unlocked.map(a => a.id).sort(), ['first-module']);
  const again = newAchievements(achievementMetrics(before, ratings(before)), achievementMetrics(after, ratings(after)), ['first-module']);
  assert.equal(again.length, 0, 'already shown achievements are not repeated');
});

test('finishing a skill reports the skill, its Elo share and the achievements it opens', () => {
  const before = fresh(), after = clone(before), topic = before.topics.find(t => t.core && topicTasks(before, t.id).length > 0);
  complete(before, topic.id, topicTasks(before, topic.id).length - 1);
  const mid = clone(before);
  complete(after, topic.id);
  const changes = skillChanges(mid, after);
  assert.deepEqual(changes.done.map(t => t.id), [topic.id]);
  assert.equal(changes.reopened.length, 0);
  assert.deepEqual(skillChanges(after, mid).reopened.map(t => t.id), [topic.id]);
  const treeId = Object.keys(ratings(after)).find(id => ratings(after)[id].skillsDone > 0);
  const events = rewardEvents({ stateBefore: mid, stateAfter: after, ratingBefore: ratings(mid)[treeId], ratingAfter: ratings(after)[treeId], treeId, mineBefore: ratings(mid), mineAfter: ratings(after), rival: null });
  assert.equal(events[0].kind, 'skill');
  assert.equal(events[0].topics[0].id, topic.id);
  assert.equal(events[0].topics[0].points, skillReward(after, treeId, topic));
  assert.ok(events[0].topics[0].points > 0);
  assert.ok(events[0].achievements.some(a => a.id === 'first-skill'));
});

test('custom skills finish without Elo', () => {
  const s = fresh();
  s.topics.push({ id: 'mine', title: 'Мой навык', description: '', areas: ['frontend'], icon: 'code', x: 0, y: 0, order: 99, status: 'Completed', notes: '', repo: '', resources: [], scope: 'personal', owner: 1 });
  assert.equal(skillReward(s, 'stack', s.topics.find(t => t.id === 'mine')), 0);
});

test('rating change tells about levels and a closed tree, in both directions', () => {
  const low = { score: 490, level: 1, done: false }, high = { score: 520, level: 2, done: false };
  assert.deepEqual(ratingChange(low, high), { gained: 30, levelUp: 2, levelDown: 0, treeDone: false, treeReopened: false });
  assert.equal(ratingChange(high, low).levelDown, 1);
  assert.equal(ratingChange(high, { ...high, score: 2001, level: 10, done: true }).treeDone, true);
  assert.equal(ratingChange(null, high), null);
});

test('level up and tree closing events follow the skill event', () => {
  const s = fresh();
  const events = rewardEvents({
    stateBefore: s, stateAfter: s, ratingBefore: { score: 490, level: 1, done: false }, ratingAfter: { score: 2001, level: 10, done: true, percent: 100, remaining: 0, next: null },
    treeId: 'stack', mineBefore: {}, mineAfter: {}, rival: null
  });
  assert.deepEqual(events.map(e => e.kind), ['done']);
  const down = rewardEvents({
    stateBefore: s, stateAfter: s, ratingBefore: { score: 520, level: 2, done: false }, ratingAfter: { score: 490, level: 1, done: false },
    treeId: 'stack', mineBefore: {}, mineAfter: {}, rival: null
  });
  assert.deepEqual(down.map(e => e.kind), ['leveldown']);
});

test('lead achievement needs an active friend with a lower score', () => {
  const s = fresh();
  const mine = { stack: { treeId: 'stack', score: 100, level: 1, streak: 1, todayCount: 1 } };
  assert.equal(achievementMetrics(s, mine, null).lead, 0);
  assert.equal(achievementMetrics(s, mine, { stack: { treeId: 'stack', score: 150 } }).lead, 0);
  assert.equal(achievementMetrics(s, mine, { stack: { treeId: 'stack', score: 50 } }).lead, 1);
});
