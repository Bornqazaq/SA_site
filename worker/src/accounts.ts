// Accounts, workspaces, ranking and the shared calendar on D1.
// A port of ../../src/accounts.mjs: same rules and error messages, but async and without BEGIN/COMMIT.
import { validateState, SHARED_TREES } from '../../public/core.js';
import { allTreeRatings, todayFeed, competitionDay } from '../../public/rating.js';
import { createSeed } from '../../src/seed.mjs';
import { fail, atomic, mustChange } from './db.ts';
import { hashPassword, verifyPassword, randomHex, sha256 } from './password.ts';

export type UserRow = { id: number; username: string; display_name: string; salt: string | null; hash: string | null };
export type PublicUser = ReturnType<typeof publicUser>;

export const publicUser = (row: UserRow) => ({
  id: row.id,
  username: row.username,
  displayName: row.display_name,
  role: row.id === 1 ? 'owner' : 'member',
  active: row.id === 1 || !!row.hash,
});

// Fills an empty database on the first request: owner gets the full seed, the friend a clean starter.
// Until the owner sets a password nobody can have edited anything, so the untouched seed is kept current.
const ready = new WeakSet<D1Database>();
export async function ensureReady(db: D1Database) {
  if (ready.has(db)) return;
  const owner = await db.prepare('SELECT hash FROM account_users WHERE id=1').first<{ hash: string | null }>();
  if (!owner) {
    const starter = validateState(createSeed());
    starter.tasks = []; starter.logs = []; starter.courses = [];
    for (const topic of starter.topics) {
      topic.status = 'Not started'; topic.notes = ''; topic.repo = '';
      topic.resources = topic.resources.filter((r: any) => !r.title.startsWith('Мой курс'));
    }
    starter.settings.trees = [...SHARED_TREES];
    await db.batch([
      db.prepare("INSERT OR IGNORE INTO account_users VALUES(1,'nurbek','Нурбек',NULL,NULL)"),
      db.prepare("INSERT OR IGNORE INTO account_users VALUES(2,'friend','Друг',NULL,NULL)"),
      db.prepare('INSERT OR IGNORE INTO user_workspaces VALUES(1,0,?)').bind(JSON.stringify(validateState(createSeed()))),
      db.prepare('INSERT OR IGNORE INTO user_workspaces VALUES(2,0,?)').bind(JSON.stringify(starter)),
    ]);
  } else if (!owner.hash) {
    await db.prepare('UPDATE user_workspaces SET payload=? WHERE user_id=1 AND revision=0').bind(JSON.stringify(validateState(createSeed()))).run();
  } else {
    ready.add(db);
  }
}

export function createAccounts(db: D1Database) {
  const row = (id: number) => db.prepare('SELECT * FROM account_users WHERE id=?').bind(id).first<UserRow>();
  const byUsername = (login: string) => db.prepare('SELECT * FROM account_users WHERE username=? COLLATE NOCASE').bind(login).first<UserRow>();

  const username = (value: unknown) => {
    if (typeof value !== 'string' || !/^[a-z0-9_][a-z0-9_.-]{2,31}$/i.test(value)) fail(400, 'Логин: 3–32 латинские буквы, цифры, точка, дефис или подчёркивание.');
    return (value as string).toLowerCase();
  };
  const name = (value: unknown) => {
    if (typeof value !== 'string' || !value.trim() || value.trim().length > 60) fail(400, 'Имя должно содержать от 1 до 60 символов.');
    return (value as string).trim();
  };
  async function available(login: string, id: number) {
    const found = await byUsername(login);
    if (found && found.id !== id) fail(409, 'Этот логин уже используется.');
  }

  // Checks the length and hashes a new password.
  async function newPassword(value: unknown) {
    if (typeof value !== 'string' || value.length < 10 || value.length > 256) fail(400, 'Пароль должен содержать от 10 до 256 символов.');
    return hashPassword(value as string);
  }
  // Returns the UPDATE so callers can put it in a batch with other writes.
  async function passwordStatement(id: number, value: unknown) {
    const { salt, hash } = await newPassword(value);
    return db.prepare('UPDATE account_users SET salt=?,hash=? WHERE id=?').bind(salt, hash, id);
  }

  async function verify(value: unknown, record: UserRow | null) {
    if (typeof value !== 'string' || value.length > 256 || !record?.hash || !record.salt) return false;
    return verifyPassword(value, record.salt, record.hash);
  }

  async function workspace(id: number) {
    const data = await db.prepare('SELECT revision,payload FROM user_workspaces WHERE user_id=?').bind(id).first<{ revision: number; payload: string }>();
    if (!data) fail(404, 'Аккаунт не найден.');
    return { userId: id, revision: data!.revision, state: validateState(JSON.parse(data!.payload)) };
  }

  const SYNC_FIELDS = ['title', 'description', 'areas', 'icon', 'x', 'y', 'order'];

  // Rules the client cannot bypass: core skills stay, their weight is fixed, completion times come from the server,
  // shared custom skills are copied to the other player and only their author can delete them.
  function enforce(id: number, before: any, state: any) {
    const now = new Date().toISOString();
    const oldTopics = new Map(before.topics.map((t: any) => [t.id, t]));
    const oldTasks = new Map(before.tasks.map((t: any) => [t.id, t]));
    for (const old of before.topics) {
      const kept = state.topics.find((t: any) => t.id === old.id);
      if (old.core && !kept) fail(400, 'Базовый навык нельзя удалить. Можно менять только его модули.');
      if (!old.core && old.scope === 'shared' && !kept && old.owner && old.owner !== id) fail(400, 'Общий навык может удалить только его автор.');
    }
    for (const topic of state.topics) {
      const old: any = oldTopics.get(topic.id);
      if (old?.core) { topic.core = true; topic.scope = 'core'; topic.weight = old.weight; }
      else {
        topic.core = false; topic.weight = 1;
        if (topic.scope !== 'shared') topic.scope = 'personal';
        topic.owner = old ? old.owner || id : id;
        if (old && old.scope === 'shared' && old.owner !== id) topic.scope = 'shared';
      }
      const manual = topic.status === 'Completed' && !state.tasks.some((t: any) => t.topicId === topic.id && t.status !== 'Canceled');
      topic.completedAt = manual ? (old && old.status === 'Completed' && old.completedAt ? old.completedAt : now) : null;
    }
    for (const task of state.tasks) {
      const old: any = oldTasks.get(task.id);
      task.completedAt = task.status === 'Completed' ? (old?.status === 'Completed' ? old.completedAt || now : now) : null;
    }
  }

  // Copies this player's shared custom skills into the other player's workspace. Returns the UPDATE, or null.
  async function propagate(id: number, before: any, state: any) {
    const other = id === 1 ? 2 : 1;
    const shared = (list: any[]) => new Map(list.filter(t => !t.core && t.scope === 'shared' && t.owner === id).map(t => [t.id, t]));
    const was = shared(before.topics), now = shared(state.topics);
    const changed = [...now.values()].filter(t => { const old = was.get(t.id); return !old || SYNC_FIELDS.some(k => JSON.stringify(old[k]) !== JSON.stringify(t[k])); });
    const removed = [...was.keys()].filter(key => !now.has(key));
    if (!changed.length && !removed.length) return null;
    const target = await workspace(other), copy = structuredClone(target.state);
    for (const t of changed) {
      const mine = copy.topics.find((x: any) => x.id === t.id);
      const values = Object.fromEntries(SYNC_FIELDS.map(k => [k, structuredClone(t[k])]));
      if (mine) Object.assign(mine, values);
      else copy.topics.push({ id: t.id, ...values, status: 'Not started', notes: '', repo: '', resources: [], core: false, scope: 'shared', owner: id, weight: 1, completedAt: null });
    }
    if (removed.length) {
      const gone = new Set(removed);
      copy.topics = copy.topics.filter((t: any) => !gone.has(t.id));
      copy.tasks = copy.tasks.filter((t: any) => !gone.has(t.topicId));
      copy.dependencies = copy.dependencies.filter((d: any) => !gone.has(d.from) && !gone.has(d.to));
      copy.courses.forEach((c: any) => { c.topicIds = c.topicIds.filter((x: string) => !gone.has(x)); });
      copy.logs.forEach((l: any) => { if (gone.has(l.topicId)) l.topicId = ''; });
    }
    // Only if the other workspace is still at the revision we read.
    return db.prepare('UPDATE user_workspaces SET revision=revision+1,payload=? WHERE user_id=? AND revision=?')
      .bind(JSON.stringify(validateState(copy)), other, target.revision);
  }

  async function save(id: number, revision: unknown, input: unknown) {
    if (!Number.isSafeInteger(revision) || (revision as number) < 0) fail(400, 'Не указана версия данных.');
    let state: any;
    try { state = validateState(input); } catch (error: any) { fail(400, error.message); }
    const conflict = 'Данные изменились в другой вкладке. Обнови страницу и повтори действие.';
    const before = await workspace(id);
    if (before.revision !== revision) fail(409, conflict);
    enforce(id, before.state, state);
    try { state = validateState(state); } catch (error: any) { fail(400, error.message); }
    const writes = [
      db.prepare('UPDATE user_workspaces SET revision=revision+1,payload=? WHERE user_id=? AND revision=?').bind(JSON.stringify(state), id, revision),
      mustChange(db),
    ];
    const copy = await propagate(id, before.state, state);
    if (copy) writes.push(copy, mustChange(db));
    await atomic(db, writes, conflict);
    return { userId: id, revision: (revision as number) + 1, state };
  }

  async function invite(user: PublicUser, input: any) {
    if (user.id !== 1) fail(403, 'Приглашение создаёт владелец пространства.');
    if ((await row(2))?.hash) fail(409, 'Второй аккаунт уже активирован. Третий аккаунт не предусмотрен.');
    const login = username(input.username), displayName = name(input.displayName);
    await available(login, 2);
    const token = randomHex(32), expires = Date.now() + 24 * 60 * 60 * 1000;
    await atomic(db, [
      db.prepare('UPDATE account_users SET username=?,display_name=? WHERE id=2').bind(login, displayName),
      db.prepare('INSERT OR REPLACE INTO account_invites VALUES(2,?,?)').bind(await sha256(token), expires),
    ]);
    return { token, expires, user: publicUser((await row(2))!) };
  }

  async function invitation(token: unknown) {
    const invalid = 'Приглашение недействительно или истекло.';
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) fail(400, invalid);
    const found = await db.prepare('SELECT expires FROM account_invites WHERE user_id=2 AND token_hash=?').bind(await sha256(token as string)).first<{ expires: number }>();
    const friend = await row(2);
    if (!found || found.expires < Date.now() || friend?.hash) fail(400, invalid);
    return { user: publicUser(friend!), expires: found!.expires };
  }

  async function activate(token: unknown, value: unknown) {
    await invitation(token);
    const tokenHash = await sha256(token as string);
    // The DELETE of this exact invite must succeed, so two activations cannot both win.
    await atomic(db, [
      db.prepare('DELETE FROM account_invites WHERE user_id=2 AND token_hash=?').bind(tokenHash),
      mustChange(db),
      await passwordStatement(2, value),
    ], 'Приглашение недействительно или истекло.');
    return publicUser((await row(2))!);
  }

  async function profile(id: number, input: any) {
    const login = username(input?.username), displayName = name(input?.displayName);
    await available(login, id);
    await db.prepare('UPDATE account_users SET username=?,display_name=? WHERE id=?').bind(login, displayName, id).run();
    return publicUser((await row(id))!);
  }

  async function ranking() {
    const day = competitionDay();
    const { results } = await db.prepare('SELECT * FROM account_users ORDER BY id').all<UserRow>();
    const players = [];
    for (const user of results) {
      const state = (await workspace(user.id)).state;
      players.push({ ...publicUser(user), trees: state.settings.trees, ratings: allTreeRatings(state, { today: day }), feed: todayFeed(state, day) });
    }
    return { day, timeZone: 'Asia/Qyzylorda', players };
  }

  // Owner sets the friend's login, name and password directly. No open registration.
  async function setFriend(user: PublicUser, input: any) {
    if (user.id !== 1) fail(403, 'Аккаунт друга настраивает владелец.');
    const login = username(input?.username), displayName = name(input?.displayName);
    await available(login, 2);
    await atomic(db, [
      db.prepare('UPDATE account_users SET username=?,display_name=? WHERE id=2').bind(login, displayName),
      await passwordStatement(2, input.password),
      db.prepare('DELETE FROM account_invites WHERE user_id=2'),
      db.prepare('DELETE FROM sessions WHERE user_id=2'),
    ]);
    return publicUser((await row(2))!);
  }

  // Shared calendar: deadlines and events both players see.
  const clock = (value: unknown) => {
    if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) fail(400, 'Время в формате ЧЧ:ММ, 24 часа.');
    return value as string;
  };
  async function events() {
    const { results } = await db.prepare('SELECT id,title,date,start,end,note,created_by AS createdBy,created_at AS createdAt FROM shared_events ORDER BY date,start').all();
    return results;
  }
  async function addEvent(user: PublicUser, input: any) {
    const title = typeof input?.title === 'string' ? input.title.trim() : '';
    if (!title || title.length > 200) fail(400, 'Название события: от 1 до 200 символов.');
    if (typeof input.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(input.date) || !Number.isFinite(Date.parse(input.date + 'T12:00:00Z'))) fail(400, 'Некорректная дата.');
    const start = clock(input.start), end = clock(input.end);
    if (end < start) fail(400, 'Событие заканчивается раньше, чем начинается.');
    const note = typeof input.note === 'string' ? input.note.slice(0, 2000) : '';
    const id = typeof input.id === 'string' && /^[\w-]{8,100}$/.test(input.id) ? input.id : randomHex(12);
    // Insert, or update only title/date/time/note of an existing event (author and creation time stay).
    await db.prepare('INSERT INTO shared_events VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,date=excluded.date,start=excluded.start,end=excluded.end,note=excluded.note')
      .bind(id, title, input.date, start, end, note, user.id, new Date().toISOString()).run();
    return events();
  }
  async function removeEvent(id: string) {
    await db.prepare('DELETE FROM shared_events WHERE id=?').bind(String(id)).run();
    return events();
  }

  return { row, byUsername, username, name, newPassword, passwordStatement, verify, workspace, save, invite, invitation, activate, profile, ranking, setFriend, events, addEvent, removeEvent };
}
