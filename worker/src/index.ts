// Master Roadmap API on Cloudflare Workers (Hono + D1).
// Same endpoints, answers and error messages as ../server.mjs. Static files come from ../web/dist (see wrangler.jsonc).
import { Hono, type Context } from 'hono';
import { HttpError, fail } from './db.ts';
import { createAccounts, ensureReady, publicUser, type PublicUser } from './accounts.ts';
import { createAvatars } from './avatars.ts';
import { randomHex, sameText, sha256 } from './password.ts';
import { upgradeToV3 } from './upgrade.ts';

// SETUP_CODE is a secret (wrangler secret put SETUP_CODE). The owner account can only be created with it,
// so nobody who finds the address first can take the site over.
export type Env = { DB: D1Database; AUTH_ENABLED?: string; SETUP_CODE?: string };
type Session = { key: string | null; user: PublicUser };
type App = { Bindings: Env; Variables: { session: Session } };

const COOKIE = 'roadmap_session';
const WEEK = 7 * 24 * 60 * 60 * 1000;
const LOGIN_WINDOW = 10 * 60 * 1000;

const app = new Hono<App>();
const authEnabled = (c: Context<App>) => c.env.AUTH_ENABLED !== '0';
const accountsOf = (c: Context<App>) => createAccounts(c.env.DB);

// ---------- helpers ----------

async function readJson(c: Context<App>): Promise<any> {
  if (!(c.req.header('content-type') || '').startsWith('application/json')) fail(415, 'Нужны JSON-данные.');
  const text = await c.req.text();
  if (text.length > 4 * 1024 * 1024) fail(413, 'Файл больше 4 МБ.');
  try { return JSON.parse(text); } catch { return fail(400, 'Не удалось прочитать JSON.'); }
}

function cookieToken(c: Context<App>) {
  const pair = (c.req.header('cookie') || '').split(';').map(x => x.trim()).find(x => x.startsWith(COOKIE + '='));
  const token = pair?.slice(COOKIE.length + 1);
  return token && /^[a-f0-9]{64}$/.test(token) ? token : null;
}

// Returns the logged-in player, or (only when AUTH_ENABLED=0) the owner, or null.
async function findSession(c: Context<App>): Promise<Session | null> {
  const accounts = accountsOf(c);
  const owner = async () => authEnabled(c) ? null : { key: null, user: publicUser((await accounts.row(1))!) };
  const token = cookieToken(c);
  if (!token) return owner();
  const key = await sha256(token);
  const found = await c.env.DB.prepare('SELECT expires,user_id FROM sessions WHERE token_hash=?').bind(key).first<{ expires: number; user_id: number }>();
  const user = found && found.expires > Date.now() ? await accounts.row(found.user_id) : null;
  return user?.hash && (authEnabled(c) || user.id !== 1) ? { key, user: publicUser(user) } : owner();
}

async function newSession(c: Context<App>, userId = 1) {
  const token = randomHex(32);
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM sessions WHERE expires < ?').bind(Date.now()),
    c.env.DB.prepare('INSERT INTO sessions(token_hash,expires,user_id) VALUES(?,?,?)').bind(await sha256(token), Date.now() + WEEK, userId),
  ]);
  c.header('Set-Cookie', `${COOKIE}=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=604800`);
}

// 10 attempts per IP per 10 minutes. Returns a function that clears the counter after a success.
async function limit(c: Context<App>) {
  const db = c.env.DB, ip = c.req.header('cf-connecting-ip') || 'local', now = Date.now();
  const record = await db.prepare('SELECT count,until FROM login_attempts WHERE ip=?').bind(ip).first<{ count: number; until: number }>();
  const fresh = !record || record.until < now;
  if (!fresh && record!.count >= 10) fail(429, 'Слишком много попыток. Повтори через 10 минут.');
  await db.prepare('INSERT OR REPLACE INTO login_attempts VALUES(?,?,?)').bind(ip, fresh ? 1 : record!.count + 1, fresh ? now + LOGIN_WINDOW : record!.until).run();
  return () => db.prepare('DELETE FROM login_attempts WHERE ip=?').bind(ip).run();
}

// ---------- every request ----------

app.use('*', async (c, next) => {
  await next();
  c.header('Cache-Control', c.res.headers.get('Cache-Control') || 'no-store');
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'no-referrer');
  c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
});

app.use('/api/*', async (c, next) => {
  // Only our own pages may call the API.
  const origin = c.req.header('origin');
  if (origin && origin !== new URL(c.req.url).origin) fail(403, 'Запрос с другого сайта отклонён.');
  if (c.req.header('sec-fetch-site') === 'cross-site') fail(403, 'Запрос с другого сайта отклонён.');
  await ensureReady(c.env.DB);
  await next();
});

// ---------- public endpoints ----------

app.get('/api/health', c => c.json({ ok: true, service: 'master-roadmap' }));

app.get('/api/auth', async c => {
  const current = await findSession(c);
  const owner = await accountsOf(c).row(1);
  return c.json({ configured: !authEnabled(c) || !!owner?.hash, authenticated: !!current, user: current?.user ?? null, authEnabled: authEnabled(c), setupCodeRequired: !!c.env.SETUP_CODE });
});

app.post('/api/setup', async c => {
  const accounts = accountsOf(c), taken = 'Аккаунт владельца уже создан. Используй вход.';
  if ((await accounts.row(1))?.hash) fail(409, taken);
  const reset = await limit(c), input = await readJson(c);
  // Closed until the owner has set the SETUP_CODE secret; then the code must match.
  if (authEnabled(c)) {
    const code = c.env.SETUP_CODE;
    if (!code) throw new HttpError(403, 'Установка закрыта: задай секрет SETUP_CODE (npm run deploy делает это сам).');
    if (typeof input.setupCode !== 'string' || !sameText(input.setupCode.trim(), code)) throw new HttpError(403, 'Неверный код установки.');
  }
  const login = accounts.username(input.username || 'nurbek'), displayName = accounts.name(input.displayName || 'Нурбек');
  const { salt, hash } = await accounts.newPassword(input.password);
  // "hash IS NULL": if two setups run at once, only the first one changes the row.
  const result = await c.env.DB.prepare('UPDATE account_users SET username=?,display_name=?,salt=?,hash=? WHERE id=1 AND hash IS NULL')
    .bind(login, displayName, salt, hash).run();
  if (!result.meta.changes) fail(409, taken);
  await reset();
  await newSession(c);
  return c.json({ ok: true }, 201);
});

app.post('/api/login', async c => {
  const accounts = accountsOf(c);
  const reset = await limit(c), input = await readJson(c);
  const record = await accounts.byUsername(typeof input.username === 'string' ? input.username : 'nurbek');
  if (!(await accounts.verify(input.password, record))) fail(401, 'Неверный логин или пароль.');
  await reset();
  await newSession(c, record!.id);
  return c.json({ ok: true });
});

app.post('/api/invite/inspect', async c => {
  const reset = await limit(c), input = await readJson(c);
  const result = await accountsOf(c).invitation(input.token);
  await reset();
  return c.json(result);
});

app.post('/api/activate', async c => {
  const reset = await limit(c), input = await readJson(c);
  const user = await accountsOf(c).activate(input.token, input.password);
  await reset();
  await newSession(c, user.id);
  return c.json({ ok: true, user });
});

// ---------- everything below needs a session ----------

app.use('/api/*', async (c, next) => {
  const session = await findSession(c);
  if (!session) fail(401, 'Войди по паролю, чтобы открыть свой roadmap.');
  c.set('session', session!);
  await next();
});

app.post('/api/logout', async c => {
  const { key } = c.get('session');
  if (key) await c.env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(key).run();
  c.header('Set-Cookie', `${COOKIE}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`);
  return c.json({ ok: true });
});

app.post('/api/password', async c => {
  const accounts = accountsOf(c), { user } = c.get('session'), input = await readJson(c);
  if (!(await accounts.verify(input.currentPassword, await accounts.row(user.id)))) fail(401, 'Текущий пароль неверен.');
  await c.env.DB.batch([
    await accounts.passwordStatement(user.id, input.password),
    c.env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(user.id),
  ]);
  await newSession(c, user.id);
  return c.json({ ok: true });
});

app.get('/api/ranking', async c => {
  const ranking: any = await accountsOf(c).ranking(), avatars = createAvatars(c.env.DB);
  for (const player of ranking.players) player.avatar = await avatars.version(player.id);
  return c.json(ranking);
});

// Profile photo: a user can only set or remove their own; both players can see both.
app.put('/api/avatar', async c => {
  const input = await readJson(c);
  return c.json({ avatar: await createAvatars(c.env.DB).save(c.get('session').user.id, input.image) });
});
app.delete('/api/avatar', async c => {
  await createAvatars(c.env.DB).remove(c.get('session').user.id);
  return c.json({ avatar: null });
});
app.get('/api/avatar/:id{[12]}', async c => {
  const image = await createAvatars(c.env.DB).read(c.req.param('id'));
  return c.body(image.data, 200, { 'Content-Type': image.type, 'Cache-Control': 'private, no-cache' });
});

app.post('/api/profile', async c => c.json({ user: await accountsOf(c).profile(c.get('session').user.id, await readJson(c)) }));
app.post('/api/invite', async c => c.json(await accountsOf(c).invite(c.get('session').user, await readJson(c)), 201));
app.post('/api/friend', async c => c.json({ user: await accountsOf(c).setFriend(c.get('session').user, await readJson(c)) }));

app.get('/api/events', async c => c.json({ events: await accountsOf(c).events() }));
app.post('/api/events', async c => c.json({ events: await accountsOf(c).addEvent(c.get('session').user, await readJson(c)) }));
app.delete('/api/events', async c => c.json({ events: await accountsOf(c).removeEvent(c.req.query('id') || '') }));

app.get('/api/state', async c => c.json(await accountsOf(c).workspace(c.get('session').user.id)));
app.put('/api/state', async c => {
  const { user } = c.get('session'), input = await readJson(c);
  if (input.userId !== undefined && input.userId !== user.id) fail(409, 'В другой вкладке изменился аккаунт. Войди заново перед сохранением.');
  return c.json(await accountsOf(c).save(user.id, input.revision, input.state));
});

app.get('/api/export', async c => {
  c.header('Content-Disposition', 'attachment; filename="master-roadmap-backup.json"');
  const { state } = await accountsOf(c).workspace(c.get('session').user.id);
  return c.json({ format: 'master-roadmap', version: 1, state });
});

// Backup format 1 holds any state version (1, 2 or 3). Older states are upgraded to v3 first.
app.post('/api/import', async c => {
  const { user } = c.get('session'), input = await readJson(c);
  if (input.userId !== undefined && input.userId !== user.id) fail(409, 'Аккаунт изменился. Войди заново перед восстановлением.');
  if (input.backup?.format !== 'master-roadmap' || input.backup?.version !== 1) fail(400, 'Это не backup Last Chance версии 1.');
  let state;
  try { state = upgradeToV3(input.backup.state, user.id); } catch (error: any) { return fail(400, error.message); }
  return c.json(await accountsOf(c).save(user.id, input.revision, state));
});

// ---------- errors ----------

app.notFound(c => c.json({ error: 'Неизвестный API-запрос.' }, 404));
app.onError((error, c) => {
  if (error instanceof HttpError) return c.json({ error: error.message }, error.status as any);
  console.error('Request failed:', error.message);
  return c.json({ error: 'Не удалось выполнить запрос.' }, 500);
});

export default app;
