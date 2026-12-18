// Business rules are shared with the server and the old frontend: one source of truth.
// Elo is still computed on the server; the client only shows the numbers it gets from /api/ranking.
import { TREES as ALL_TREES, SHARED_TREES as SHARED } from '../../public/core.js';
export { uid, today, topicTasks, topicStatus, prerequisites, isRecommendedLocked, wouldCycle, inTree, formatMinutes } from '../../public/core.js';

export interface Tree { id: string; name: string; areas: string[]; icon: string }
export const TREES: readonly Tree[] = ALL_TREES;
export const SHARED_TREES: readonly string[] = SHARED;
export const treeById = (id: string) => TREES.find(t => t.id === id) || TREES[0];
export { RULES, TREE_POOL, LEVEL_TEN, addDays, weekStart, skillPoints, modulePoints, competitionDay } from '../../public/rating.js';
export { ACHIEVEMENTS, achievementMetrics, achievementProgress, rewardEvents } from '../../public/rewards.js';
export { LOGOS } from '../../public/logos.js';
