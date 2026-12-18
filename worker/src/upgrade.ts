// Brings an old saved state (settings.version 1 or 2) up to version 3:
// trees, core skills with fixed weights, personal skills, per-tree Elo start dates.
// Same rules as the v3 block in ../../src/accounts.mjs. Used by /api/import and scripts/backup-to-sql.ts.
import { validateState, TREES, SHARED_TREES } from '../../public/core.js';
import { competitionDay } from '../../public/rating.js';
import { createSeed } from '../../src/seed.mjs';

export function upgradeToV3(raw: any, userId: number) {
  if (raw?.settings?.version >= 3) return validateState(raw);
  const template = validateState(createSeed());
  const coreById = new Map(template.topics.map((t: any) => [t.id, t]));
  const day = competitionDay();
  const state = validateState(raw);
  for (const topic of state.topics) {
    const core: any = coreById.get(topic.id);
    if (core) { topic.core = true; topic.scope = 'core'; topic.weight = core.weight; }
    else { topic.core = false; topic.scope = 'personal'; topic.owner = userId; topic.weight = 1; }
  }
  for (const core of template.topics) {
    if (!state.topics.some((t: any) => t.id === core.id)) state.topics.push({ ...core, status: 'Not started', notes: '', repo: '', resources: [] });
  }
  state.settings.trees = userId === 1 ? TREES.map(t => t.id) : [...SHARED_TREES];
  state.settings.treeStart = Object.fromEntries(TREES.map(t => [t.id, day]));
  state.settings.version = 3;
  return validateState(state);
}
