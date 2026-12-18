import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { randomBytes, createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { createSeed } from './src/seed.mjs';
import { validateState } from './public/core.js';
import { createAccounts } from './src/accounts.mjs';
import { createAvatars } from './src/avatars.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const LEGACY_PUBLIC = path.join(root, 'public');
const DIST = path.join(root, 'web', 'dist');
// The React build (web/dist) is the main UI; the old vanilla UI in public/ is the fallback when it is not built.
const useDist = () => process.env.LEGACY_UI !== '1' && existsSync(path.join(DIST, 'index.html'));
const hashToken = token => createHash('sha256').update(token).digest('hex');
const COOKIE = 'roadmap_session';
const WEEK = 7 * 24 * 60 * 60 * 1000;
class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export async function createApp({ dataDir = process.env.DATA_DIR || path.join(root, 'data'), seed = createSeed } = {}) {
  await mkdir(dataDir, { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, 'roadmap.sqlite'));
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  db.exec('CREATE TABLE IF NOT EXISTS schema_version (version INTEGER NOT NULL);' +
    'INSERT INTO schema_version SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM schema_version);' +
    'CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, payload TEXT NOT NULL);' +
    'CREATE TABLE IF NOT EXISTS credentials (id INTEGER PRIMARY KEY CHECK(id=1), salt TEXT NOT NULL, hash TEXT NOT NULL);' +
    'CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, expires INTEGER NOT NULL);');
  if (!db.prepare('SELECT id FROM workspace WHERE id=1').get()) {
    db.prepare('INSERT INTO workspace VALUES(1, 0, ?)').run(JSON.stringify(validateState(seed())));
  } else if (!db.prepare('SELECT id FROM credentials WHERE id=1').get() && db.prepare('SELECT revision FROM workspace WHERE id=1').get().revision === 0) {
    // Until first setup there cannot be user edits. Keep the untouched starter current.
    db.prepare('UPDATE workspace SET payload=? WHERE id=1 AND revision=0').run(JSON.stringify(validateState(seed())));
  }
  const accounts=createAccounts(db,seed,{dataDir});
  const avatars=createAvatars(dataDir);
  const attempts = new Map();
  const credentials = () => accounts.row(1);
  // Authorization is switched off for this local site: a request without a valid session acts as the owner.
  // Set AUTH_ENABLED=1 in the environment to bring the login page back.
  const AUTH_ENABLED = process.env.AUTH_ENABLED === '1';
  const owner = () => AUTH_ENABLED ? null : { key: null, user: accounts.publicUser(accounts.row(1)) };
  function session(req) {
    const token = (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return owner();
    const key = hashToken(token);
    const found = db.prepare('SELECT expires,user_id FROM sessions WHERE token_hash=?').get(key);
    const user=found&&found.expires>Date.now()?accounts.row(found.user_id):null;
    return user?.hash && (AUTH_ENABLED || user.id !== 1) ? {key,user:accounts.publicUser(user)} : owner();
  }
  function newSession(req, res, userId=1) {
    db.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now());
    const token = randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions(token_hash,expires,user_id) VALUES(?,?,?)').run(hashToken(token), Date.now() + WEEK,userId);
    res.setHeader('Set-Cookie', COOKIE + '=' + token + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800');
  }
  function auth(req) {
    const key = session(req);
    if (!key) throw new HttpError(401, 'Войди по паролю, чтобы открыть свой roadmap.');
    return key;
  }
  function limit(req) {
    const key = req.socket.remoteAddress;
    const record = attempts.get(key) || { count: 0, until: Date.now() + 10 * 60 * 1000 };
    if (record.until < Date.now()) { record.count = 0; record.until = Date.now() + 10 * 60 * 1000; }
    if (record.count >= 10) throw new HttpError(429, 'Слишком много попыток. Повтори через 10 минут.');
    record.count++; attempts.set(key, record);
    return () => attempts.delete(key);
  }
  function reply(res, code, value) {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(value));
  }
  async function body(req) {
    if (!(req.headers['content-type'] || '').startsWith('application/json')) throw new HttpError(415, 'Нужны JSON-данные.');
    let length = 0, chunks = [];
    for await (const chunk of req) {
      length += chunk.length;
      if (length > 4 * 1024 * 1024) throw new HttpError(413, 'Файл больше 4 МБ.');
      chunks.push(chunk);
    }
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
    catch { throw new HttpError(400, 'Не удалось прочитать JSON.'); }
  }
  const server = http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    try {
      const host = req.headers.host || '';
      if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) throw new HttpError(403, 'Локальный доступ разрешён только через localhost.');
      const documentNavigation = req.method === 'GET' && req.headers['sec-fetch-mode'] === 'navigate' && req.headers['sec-fetch-dest'] === 'document';
      if (!documentNavigation && req.headers.origin && req.headers.origin !== 'http://' + host) throw new HttpError(403, 'Запрос с другого сайта отклонён.');
      if (!documentNavigation && req.headers['sec-fetch-site'] === 'cross-site') throw new HttpError(403, 'Запрос с другого сайта отклонён.');
      const url = new URL(req.url, 'http://' + host);
      const route = url.pathname;
      if (route === '/api/health' && req.method === 'GET') return reply(res, 200, { ok: true, service: 'master-roadmap' });
      if (route === '/api/auth' && req.method === 'GET') {const current=session(req);return reply(res, 200, { configured: !AUTH_ENABLED || !!credentials()?.hash, authenticated: !!current,user:current?.user??null, authEnabled: AUTH_ENABLED });}
      if (route === '/api/setup' && req.method === 'POST') {
        if (credentials()?.hash) throw new HttpError(409, 'Аккаунт владельца уже создан. Используй вход.');
        const reset = limit(req), input = await body(req);
        if (credentials()?.hash) throw new HttpError(409, 'Аккаунт владельца уже создан. Используй вход.');
        db.exec('BEGIN IMMEDIATE;');
        try{accounts.profile(1,{username:input.username||'nurbek',displayName:input.displayName||'Нурбек'});accounts.password(1,input.password);db.exec('COMMIT');}catch(error){db.exec('ROLLBACK');throw error;}
        reset(); newSession(req, res);
        return reply(res, 201, { ok: true });
      }
      if (route === '/api/login' && req.method === 'POST') {
        const reset = limit(req), input = await body(req);
        const record=db.prepare('SELECT * FROM account_users WHERE username=? COLLATE NOCASE').get(typeof input.username==='string'?input.username:'nurbek');
        if (!accounts.verify(input.password, record)) throw new HttpError(401, 'Неверный логин или пароль.');
        reset(); newSession(req, res,record.id); return reply(res, 200, { ok: true });
      }
      if(route==='/api/invite/inspect'&&req.method==='POST'){const reset=limit(req),input=await body(req);const result=accounts.invitation(input.token);reset();return reply(res,200,result);}
      if(route==='/api/activate'&&req.method==='POST'){const reset=limit(req),input=await body(req);const user=accounts.activate(input.token,input.password);reset();newSession(req,res,user.id);return reply(res,200,{ok:true,user});}
      if (route.startsWith('/api/')) {
        const {key,user} = auth(req);
        if (route === '/api/logout' && req.method === 'POST') {
          db.prepare('DELETE FROM sessions WHERE token_hash=?').run(key);
          res.setHeader('Set-Cookie', COOKIE + '=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
          return reply(res, 200, { ok: true });
        }
        if (route === '/api/password' && req.method === 'POST') {
          const input = await body(req);
          if (!accounts.verify(input.currentPassword, accounts.row(user.id))) throw new HttpError(401, 'Текущий пароль неверен.');
          accounts.password(user.id,input.password); db.prepare('DELETE FROM sessions WHERE user_id=?').run(user.id); newSession(req, res,user.id);
          return reply(res, 200, { ok: true });
        }
        if(route==='/api/ranking'&&req.method==='GET'){const ranking=accounts.ranking();for(const player of ranking.players)player.avatar=avatars.version(player.id);return reply(res,200,ranking);}
        // Profile photo: a user can only set or remove their own; both players can see both.
        if(route==='/api/avatar'&&req.method==='PUT'){const input=await body(req);return reply(res,200,{avatar:avatars.save(user.id,input.image)});}
        if(route==='/api/avatar'&&req.method==='DELETE'){avatars.remove(user.id);return reply(res,200,{avatar:null});}
        const avatarRoute=/^\/api\/avatar\/([12])$/.exec(route);
        if(avatarRoute&&req.method==='GET'){const image=avatars.read(avatarRoute[1]);res.writeHead(200,{'Content-Type':image.type,'Cache-Control':'private, no-cache','Content-Length':image.data.length});return res.end(image.data);}
        if(route==='/api/profile'&&req.method==='POST')return reply(res,200,{user:accounts.profile(user.id,await body(req))});
        if(route==='/api/invite'&&req.method==='POST')return reply(res,201,accounts.invite(user,await body(req)));
        if(route==='/api/friend'&&req.method==='POST')return reply(res,200,{user:accounts.setFriend(user,await body(req))});
        if(route==='/api/events'&&req.method==='GET')return reply(res,200,{events:accounts.events()});
        if(route==='/api/events'&&req.method==='POST')return reply(res,200,{events:accounts.addEvent(user,await body(req))});
        if(route==='/api/events'&&req.method==='DELETE')return reply(res,200,{events:accounts.removeEvent(url.searchParams.get('id')||'')});
        if (route === '/api/state' && req.method === 'GET') return reply(res, 200, accounts.workspace(user.id));
        if (route === '/api/state' && req.method === 'PUT') {
          const input = await body(req);if(input.userId!==undefined&&input.userId!==user.id)throw new HttpError(409,'В другой вкладке изменился аккаунт. Войди заново перед сохранением.');return reply(res, 200, accounts.save(user.id,input.revision, input.state));
        }
        if (route === '/api/export' && req.method === 'GET') {
          res.setHeader('Content-Disposition', 'attachment; filename="master-roadmap-backup.json"');
          return reply(res, 200, { format: 'master-roadmap', version: 1, state: accounts.workspace(user.id).state });
        }
        if (route === '/api/import' && req.method === 'POST') {
          const input = await body(req);
          if(input.userId!==undefined&&input.userId!==user.id)throw new HttpError(409,'Аккаунт изменился. Войди заново перед восстановлением.');
          if (input.backup?.format !== 'master-roadmap' || input.backup?.version !== 1) throw new HttpError(400, 'Это не backup Last Chance версии 1.');
          return reply(res, 200, accounts.save(user.id,input.revision, input.backup.state));
        }
        throw new HttpError(404, 'Неизвестный API-запрос.');
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Метод не поддерживается.');
      const decoded = decodeURIComponent(route);
      const PUBLIC = useDist() ? DIST : LEGACY_PUBLIC;
      let file = path.resolve(PUBLIC, '.' + (decoded === '/' ? '/index.html' : decoded));
      if (!file.startsWith(PUBLIC + path.sep)) throw new HttpError(404, 'Файл не найден.');
      const extensions = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.png': 'image/png', '.ico': 'image/x-icon' };
      if (PUBLIC === DIST && !path.extname(file) && !existsSync(file)) file = path.join(DIST, 'index.html');
      if (!extensions[path.extname(file)]) throw new HttpError(404, 'Файл не найден.');
      let data;
      try { data = await readFile(file); } catch { throw new HttpError(404, 'Файл не найден.'); }
      res.writeHead(200, { 'Content-Type': extensions[path.extname(file)], 'Cache-Control': ['.ttf','.woff2'].includes(path.extname(file)) || file.includes(path.sep + 'assets' + path.sep) && PUBLIC === DIST && /-[A-Za-z0-9_-]{8}\.(js|css)$/.test(file) ? 'public, max-age=86400' : 'no-cache' });
      res.end(req.method === 'HEAD' ? undefined : data);
    } catch (error) {
      if (!res.headersSent) reply(res, error.status || 500, { error: error.status ? error.message : 'Не удалось выполнить запрос.' });
      else res.end();
      if (!error.status) console.error('Request failed:', error.message);
    }
  });
  server.on('close', () => db.close());
  return server;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = await createApp();
  const port = Number(process.env.PORT || 4317);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT.');
  const host = process.env.HOST || '127.0.0.1';
  if (host !== '127.0.0.1' && host !== 'localhost') throw new Error('This local build accepts only a loopback HOST.');
  server.listen(port, host, () => console.log('Master Roadmap: http://localhost:' + port));
  server.on('error', error => { console.error('Cannot start server:', error.message); process.exitCode = 1; });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
}

