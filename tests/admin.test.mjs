import test from 'node:test';
import assert from 'node:assert/strict';
import { database, user } from './helpers.mjs';
import { first, run } from '../server/common.mjs';
import { reserve } from '../server/images.mjs';
import { entitlement } from '../server/auth.mjs';
import { onRequest } from '../functions/api/[[path]].js';
const origin = 'https://weave-fit-web.pages.dev';

test('an admin with no credits, no free attempts and no subscription can generate repeatedly without spending any balance', async () => {
  const db = database(), owner = user(db, 'owner', { free_used: 3 });
  await run(db, 'UPDATE users SET is_admin=1 WHERE id=?', owner.id);
  for (let i = 0; i < 12; i++) {
    const key = crypto.randomUUID(), { generation } = await reserve(db, owner.id, key);
    assert.equal(generation.charge, 'member'); assert.equal(generation.admin_run, 1);
    assert.equal((await reserve(db, owner.id, key)).fresh, false);
    await run(db, 'UPDATE generations SET status=? WHERE id=?', i % 2 ? 'failed' : 'succeeded', generation.id);
  }
  const stored = await first(db, 'SELECT * FROM users WHERE id=?', owner.id);
  assert.equal(stored.free_used, 3); assert.equal(stored.credits, 0); assert.equal(stored.subscription_expires, 0);
  assert.equal(entitlement(stored).admin, true); assert.equal(entitlement(stored).unlimited, true);
  assert.equal(entitlement(stored).member, false);
});

test('ordinary users stay limited and revoking admin permission takes effect on the next request', async () => {
  const db = database(), owner = user(db, 'owner', { free_used: 3 });
  await assert.rejects(reserve(db, owner.id, crypto.randomUUID()), { status: 402 });
  await run(db, 'UPDATE users SET is_admin=1 WHERE id=?', owner.id);
  const { generation } = await reserve(db, owner.id, crypto.randomUUID());
  await run(db, "UPDATE generations SET status='succeeded' WHERE id=?", generation.id);
  await run(db, 'UPDATE users SET is_admin=0 WHERE id=?', owner.id);
  await assert.rejects(reserve(db, owner.id, crypto.randomUUID()), { status: 402 });
  assert.equal(entitlement(await first(db, 'SELECT * FROM users WHERE id=?', owner.id)).unlimited, false);
});

test('registration cannot self-grant administrator status, and an existing session reads server-side role changes', async () => {
  const env = { DB: database() };
  const response = await onRequest({ env, request: new Request(origin + '/api/auth/register', { method: 'POST', headers: { origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'ordinary', password: 'test-password-123', admin: true, is_admin: 1, unlimited: true }) }) });
  assert.equal(response.status, 201); const created = await response.json();
  assert.equal(created.user.admin, false); assert.equal(created.user.unlimited, false);
  const cookie = response.headers.get('set-cookie').split(';')[0];
  await run(env.DB, 'UPDATE users SET is_admin=1 WHERE id=?', created.user.id);
  const me = await (await onRequest({ env, request: new Request(origin + '/api/me', { headers: { cookie } }) })).json();
  assert.equal(me.user.admin, true); assert.equal(me.user.unlimited, true);
  await run(env.DB, 'UPDATE users SET disabled=1 WHERE id=?', created.user.id);
  const signedOut = await (await onRequest({ env, request: new Request(origin + '/api/me', { headers: { cookie } }) })).json();
  assert.equal(signedOut.user, null);
});
