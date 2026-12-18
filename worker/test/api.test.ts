import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index.ts';
import { fakeD1 } from './fake-d1.ts';
import { hashPassword, verifyPassword } from '../src/password.ts';

const SETUP_CODE = 'test-setup-code';
let env: { DB: D1Database; AUTH_ENABLED: string; SETUP_CODE?: string };
beforeEach(() => { env = { DB: fakeD1(), AUTH_ENABLED: '1', SETUP_CODE }; });

// Sends a request like the browser does; `cookie` keeps the session between calls.
async function call(method: string, path: string, body?: unknown, cookie = '') {
  const headers: Record<string, string> = { 'cf-connecting-ip': '1.2.3.4' };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (cookie) headers.cookie = cookie;
  const res = await app.fetch(new Request('https://yerbulekov.com' + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  const setCookie = res.headers.get('set-cookie') || '';
  const isJson = (res.headers.get('content-type') || '').includes('json');
  return { status: res.status, data: isJson ? await res.json() as any : null, cookie: setCookie.split(';')[0], res };
}

async function setupOwner() {
  const r = await call('POST', '/api/setup', { password: 'owner-password-1', setupCode: SETUP_CODE });
  expect(r.status).toBe(201);
  return r.cookie;
}

describe('passwords', () => {
  it('hashes with PBKDF2 and verifies', async () => {
    const { salt, hash } = await hashPassword('secret-password');
    expect(hash).toMatch(/^pbkdf2-sha256\$100000\$[a-f0-9]{64}$/);
    expect(await verifyPassword('secret-password', salt, hash)).toBe(true);
    expect(await verifyPassword('wrong-password', salt, hash)).toBe(false);
  });
});

describe('api', () => {
  it('health is public, state needs login', async () => {
    expect((await call('GET', '/api/health')).data).toEqual({ ok: true, service: 'master-roadmap' });
    expect((await call('GET', '/api/state')).status).toBe(401);
    expect((await call('GET', '/api/nothing')).status).toBe(401);
  });

  it('setup once, login, logout', async () => {
    expect((await call('GET', '/api/auth')).data.configured).toBe(false);
    const cookie = await setupOwner();
    expect((await call('POST', '/api/setup', { password: 'other-password-1', setupCode: SETUP_CODE })).status).toBe(409);
    const auth = await call('GET', '/api/auth', undefined, cookie);
    expect(auth.data).toMatchObject({ configured: true, authenticated: true, user: { id: 1, username: 'nurbek', role: 'owner' } });
    expect((await call('POST', '/api/login', { username: 'nurbek', password: 'nope-nope-nope' })).status).toBe(401);
    const login = await call('POST', '/api/login', { username: 'NURBEK', password: 'owner-password-1' });
    expect(login.status).toBe(200);
    expect((await call('POST', '/api/logout', undefined, login.cookie)).status).toBe(200);
    expect((await call('GET', '/api/state', undefined, login.cookie)).status).toBe(401);
  });

  it('the owner account needs the setup code', async () => {
    expect((await call('GET', '/api/auth')).data.setupCodeRequired).toBe(true);
    expect((await call('POST', '/api/setup', { password: 'owner-password-1' })).status).toBe(403);
    expect((await call('POST', '/api/setup', { password: 'owner-password-1', setupCode: 'guess' })).status).toBe(403);
    expect((await call('GET', '/api/auth')).data.configured).toBe(false);
    delete env.SETUP_CODE; // not configured at all: setup stays closed
    expect((await call('POST', '/api/setup', { password: 'owner-password-1', setupCode: '' })).status).toBe(403);
    env.SETUP_CODE = SETUP_CODE;
    expect((await call('POST', '/api/setup', { password: 'owner-password-1', setupCode: SETUP_CODE, displayName: 'Mr Y' })).status).toBe(201);
  });

  it('rejects other sites and bad bodies', async () => {
    const res = await app.fetch(new Request('https://yerbulekov.com/api/health', { headers: { origin: 'https://evil.example' } }), env);
    expect(res.status).toBe(403);
    const cookie = await setupOwner();
    const plain = await app.fetch(new Request('https://yerbulekov.com/api/profile', { method: 'POST', headers: { cookie }, body: 'x' }), env);
    expect(plain.status).toBe(415);
  });

  it('limits login attempts to 10 per IP', async () => {
    await setupOwner();
    for (let i = 0; i < 10; i++) expect((await call('POST', '/api/login', { password: 'wrong-password' })).status).toBe(401);
    expect((await call('POST', '/api/login', { password: 'owner-password-1' })).status).toBe(429);
  });

  it('saves state with revisions and keeps core skills', async () => {
    const cookie = await setupOwner();
    const { data } = await call('GET', '/api/state', undefined, cookie);
    expect(data.revision).toBe(0);
    const saved = await call('PUT', '/api/state', { revision: 0, state: data.state }, cookie);
    expect(saved.data.revision).toBe(1);
    expect((await call('PUT', '/api/state', { revision: 0, state: data.state }, cookie)).status).toBe(409);
    const core = data.state.topics.find((t: any) => t.core);
    const without = { ...data.state, topics: data.state.topics.filter((t: any) => t.id !== core.id) };
    expect((await call('PUT', '/api/state', { revision: 1, state: without }, cookie)).status).toBe(400);
  });

  it('copies shared custom skills to the friend', async () => {
    const owner = await setupOwner();
    expect((await call('POST', '/api/friend', { username: 'friend1', displayName: 'Друг', password: 'friend-password-1' }, owner)).status).toBe(200);
    const { data } = await call('GET', '/api/state', undefined, owner);
    const skill = { ...data.state.topics.find((t: any) => t.core), id: 'my-shared', title: 'Общий навык', core: false, scope: 'shared' };
    expect((await call('PUT', '/api/state', { revision: data.revision, state: { ...data.state, topics: [...data.state.topics, skill] } }, owner)).status).toBe(200);
    const friend = (await call('POST', '/api/login', { username: 'friend1', password: 'friend-password-1' })).cookie;
    const theirs = await call('GET', '/api/state', undefined, friend);
    expect(theirs.data.userId).toBe(2);
    expect(theirs.data.state.topics.find((t: any) => t.id === 'my-shared')).toMatchObject({ scope: 'shared', owner: 1, status: 'Not started' });
  });

  it('invite and activate the friend', async () => {
    const owner = await setupOwner();
    const invite = await call('POST', '/api/invite', { username: 'buddy', displayName: 'Бадди' }, owner);
    expect(invite.status).toBe(201);
    expect((await call('POST', '/api/invite/inspect', { token: invite.data.token })).data.user.username).toBe('buddy');
    const active = await call('POST', '/api/activate', { token: invite.data.token, password: 'buddy-password-1' });
    expect(active.data).toMatchObject({ ok: true, user: { id: 2, active: true } });
    expect((await call('POST', '/api/activate', { token: invite.data.token, password: 'buddy-password-2' })).status).toBe(400);
  });

  it('ranking, events, avatars', async () => {
    const cookie = await setupOwner();
    const ranking = await call('GET', '/api/ranking', undefined, cookie);
    expect(ranking.data.players).toHaveLength(2);
    expect(ranking.data.players[0]).toHaveProperty('ratings');
    const events = await call('POST', '/api/events', { title: 'Дедлайн', date: '2026-12-20', start: '10:00', end: '11:00' }, cookie);
    expect(events.data.events).toHaveLength(1);
    expect((await call('DELETE', '/api/events?id=' + events.data.events[0].id, undefined, cookie)).data.events).toHaveLength(0);
    const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    expect((await call('PUT', '/api/avatar', { image: 'data:image/png;base64,' + png }, cookie)).data.avatar).toBeTypeOf('number');
    const image = await call('GET', '/api/avatar/1', undefined, cookie);
    expect(image.res.headers.get('content-type')).toBe('image/png');
    expect((await call('PUT', '/api/avatar', { image: btoa('<svg></svg>') }, cookie)).status).toBe(415);
  });

  it('exports and imports an old v1 backup, upgrading it to v3', async () => {
    const cookie = await setupOwner();
    const exported = await call('GET', '/api/export', undefined, cookie);
    const old = structuredClone(exported.data.state);
    old.settings.version = 1;
    delete old.settings.treeStart;
    for (const t of old.topics) { delete t.core; delete t.scope; delete t.weight; }
    old.topics.push({ ...old.topics[0], id: 'my-own', title: 'Своё' });
    const state = (await call('GET', '/api/state', undefined, cookie)).data;
    const imported = await call('POST', '/api/import', { revision: state.revision, backup: { format: 'master-roadmap', version: 1, state: old } }, cookie);
    expect(imported.status).toBe(200);
    expect(imported.data.state.settings.version).toBe(3);
    expect(imported.data.state.topics.find((t: any) => t.id === 'my-own')).toMatchObject({ core: false, scope: 'personal', owner: 1 });
    expect(imported.data.state.topics.find((t: any) => t.id === old.topics[0].id).core).toBe(true);
  });
});
