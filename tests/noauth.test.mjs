import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { once } from 'node:events';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server.mjs';

test('with authorization off the owner opens the roadmap without a password', async t => {
  delete process.env.AUTH_ENABLED;
  const dir = await mkdtemp(path.join(path.dirname(fileURLToPath(import.meta.url)), '.runtime-noauth-'));
  const server = await createApp({ dataDir: dir }); server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(async () => { server.close(); await once(server, 'close'); await rm(dir, { recursive: true, force: true }); });
  const base = 'http://localhost:' + server.address().port;
  const auth = await (await fetch(base + '/api/auth')).json();
  assert.equal(auth.authenticated, true); assert.equal(auth.user.id, 1);
  const state = await fetch(base + '/api/state');
  assert.equal(state.status, 200);
  assert.ok((await state.json()).state.topics.length > 30);
});
