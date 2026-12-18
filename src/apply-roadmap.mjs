import { DatabaseSync } from 'node:sqlite';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSeed } from './seed.mjs';
import { validateState } from '../public/core.js';

// Topics of the previous starter tree that no longer exist, and where their content moves.
const MOVED = { foundations: 'js', next: 'react', webapp: 'react', node: 'fastapi', ship: 'docker', expo: 'native', gameproject: 'unity' };
const OLD_STARTER = new Set(['foundations', 'git', 'html', 'css', 'js', 'ts', 'react', 'next', 'webapp', 'node', 'sql', 'ship', 'native', 'expo',
  'csharp', 'unity', 'gameproject', 'linux', 'python', 'websecurity', 'dsa', 'lang-ru', 'lang-kk', 'lang-en', 'lang-tr']);

// Moves the owner's workspace onto the master roadmap without losing personal data:
// notes, repositories, resources, own tasks, practice log, course progress and settings.
export function applyRoadmap(input) {
  const old = validateState(input);
  const state = createSeed({ includeTasks: true });
  if (old.settings.roadmap === 'master-v2') return { state: old, changed: false };
  const byId = new Map(state.topics.map(t => [t.id, t]));
  const areaIds = new Set(state.areas.map(a => a.id));
  const target = id => byId.has(id) ? id : MOVED[id] || null;

  for (const topic of old.topics) {
    let to = target(topic.id);
    if (!to && !OLD_STARTER.has(topic.id)) {
      // A topic the user created: keep it as is.
      const areas = topic.areas.filter(a => areaIds.has(a));
      const kept = { ...topic, areas: areas.length ? areas : ['foundation'], order: state.topics.length };
      state.topics.push(kept); byId.set(kept.id, kept); continue;
    }
    if (!to) continue;
    const dest = byId.get(to);
    const fresh = topic.notes.split(/\n{2,}/).filter(p => p.trim() && !p.trim().startsWith('Мой курс ') && !dest.notes.includes(p.trim()));
    if (fresh.length) {
      const header = to === topic.id ? '' : 'Из прежней темы «' + topic.title + '»:\n';
      dest.notes = (dest.notes ? dest.notes + '\n\n' : '') + header + fresh.join('\n\n');
    }
    if (!dest.repo && topic.repo) dest.repo = topic.repo;
    for (const r of topic.resources) if (dest.resources.length < 30 && !dest.resources.some(x => x.url === r.url && x.title === r.title)) dest.resources.push(r);
  }

  const taskIds = new Set(state.tasks.map(t => t.id));
  for (const task of old.tasks) {
    const topicId = target(task.topicId) || (byId.has(task.topicId) ? task.topicId : null);
    if (!topicId) continue;
    const same = state.tasks.find(t => t.topicId === topicId && t.title.trim() === task.title.trim());
    if (same) { Object.assign(same, { status: task.status, completedAt: task.completedAt, dueDate: task.dueDate, plannedDate: task.plannedDate }); continue; }
    let id = task.id; while (taskIds.has(id)) id += '-own';
    taskIds.add(id);
    state.tasks.push({ ...task, id, topicId, order: 1000 + task.order });
  }

  state.logs = old.logs.map(l => ({ ...l, topicId: l.topicId ? (target(l.topicId) || (byId.has(l.topicId) ? l.topicId : '')) : '' }));

  const courseIds = new Set(state.courses.map(c => c.id));
  for (const course of old.courses) {
    const current = state.courses.find(c => c.id === course.id);
    if (current) { current.progress = course.progress; continue; }
    const topicIds = [...new Set(course.topicIds.map(id => target(id) || (byId.has(id) ? id : null)).filter(Boolean))];
    if (!courseIds.has(course.id)) { state.courses.push({ ...course, topicIds }); courseIds.add(course.id); }
  }

  for (const d of old.dependencies) {
    const custom = !OLD_STARTER.has(d.from) || !OLD_STARTER.has(d.to);
    if (custom && byId.has(d.from) && byId.has(d.to) && !state.dependencies.some(x => x.from === d.from && x.to === d.to)) state.dependencies.push(d);
  }

  state.settings = { ...old.settings, roadmap: 'master-v2' };
  return { state: validateState(state), changed: true };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv.includes('--apply')) throw new Error('Explicit --apply is required.');
  const dataDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../data');
  const db = new DatabaseSync(path.join(dataDir, 'roadmap.sqlite'));
  try {
    db.exec('PRAGMA busy_timeout=5000; BEGIN IMMEDIATE;');
    const migrated = !!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='user_workspaces'").get();
    const table = migrated ? 'user_workspaces' : 'workspace', key = migrated ? 'user_id' : 'id';
    const row = db.prepare(`SELECT revision,payload FROM ${table} WHERE ${key}=1`).get();
    if (!row) throw new Error('Workspace not found.');
    const before = JSON.parse(row.payload);
    const result = applyRoadmap(before);
    if (result.changed) {
      const backup = path.join(dataDir, 'backup-before-roadmap-' + new Date().toISOString().slice(0, 19).replace(/:/g, '-') + '.json');
      writeFileSync(backup, JSON.stringify({ format: 'master-roadmap', version: 1, state: before }, null, 2));
      const updated = db.prepare(`UPDATE ${table} SET revision=revision+1,payload=? WHERE ${key}=1 AND revision=?`).run(JSON.stringify(result.state), row.revision);
      if (updated.changes !== 1) throw new Error('Workspace changed; no update applied.');
      console.log('Роудмап применён. Резервная копия: ' + backup);
    } else console.log('Роудмап уже применён, изменений нет.');
    if (migrated) {
      // An untouched second slot gets the new tree too (no owner tasks, notes or courses).
      const friend = db.prepare('SELECT revision,payload FROM user_workspaces WHERE user_id=2').get();
      if (friend && friend.revision === 0 && JSON.parse(friend.payload).settings?.roadmap !== 'master-v2') {
        const starter = createSeed({ includeTasks: false });
        starter.courses = [];
        for (const topic of starter.topics) { topic.notes = ''; topic.resources = topic.resources.filter(r => !r.title.startsWith('Мой курс')); }
        db.prepare('UPDATE user_workspaces SET payload=? WHERE user_id=2 AND revision=0').run(JSON.stringify(validateState(starter)));
      }
    }
    db.exec('COMMIT');
    console.log(JSON.stringify({ topics: result.state.topics.length, tasks: result.state.tasks.length, logs: result.state.logs.length, courses: result.state.courses.length }));
  } catch (error) { try { db.exec('ROLLBACK'); } catch {} throw error; } finally { db.close(); }
}
