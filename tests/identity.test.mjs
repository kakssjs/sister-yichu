import test from 'node:test';
import assert from 'node:assert/strict';
import { database, user } from './helpers.mjs';
import { now, run, first, sha } from '../server/common.mjs';
import { generate, reserve } from '../server/images.mjs';
import { databasePhotos, expireDatabaseResults } from '../server/photo-storage.mjs';
import { identityState, identityImage, resetIdentity, invalidateChangedIdentity } from '../server/tryon-identity.mjs';
import { savedTryonReference } from '../server/tryon-profile.mjs';
import { onRequest } from '../functions/api/[[path]].js';

const origin = 'https://weave-fit-web.pages.dev';
const png = marker => { const bytes = new Uint8Array(64); bytes.set([137,80,78,71,13,10,26,10]); bytes[44] = marker; return bytes; };
const encoded = marker => 'data:image/png;base64,' + Buffer.from(png(marker)).toString('base64');
const result = marker => Response.json({ output: { choices: [{ message: { content: [{ image: encoded(marker) }] } }] } });
async function setup() {
  const env = { DB: database(), WARDROBE_ENABLED: 'true', WARDROBE_STORAGE: 'd1', IMAGE_PROVIDER: 'bailian', IMAGE_API_KEY: 'synthetic-secret', IMAGE_STORAGE: 'd1' };
  const owner = user(env.DB), face = 'wardrobe/' + owner.id + '/portrait/face';
  await run(env.DB, "INSERT INTO wardrobe_records(user_id,kind,id,value,updated_at) VALUES(?,'profile','me',?,?)", owner.id, JSON.stringify({ profile: { height: 166, weight: 65, shape: '梨形' }, _blobs: { face } }), now());
  await databasePhotos(env.DB).put(face, png(7), { httpMetadata: { contentType: 'image/png' } });
  return { env, owner };
}
function request(view = 'front', items) {
  const form = new FormData(); form.set('personSource', 'profile'); form.set('useProfile', 'yes'); form.set('consent', 'yes'); form.set('view', view);
  for (let i = 0; i < (items?.length || 1); i++) form.append('garment', new Blob([png(3 + i)], { type: 'image/png' }), 'garment-' + i + '.png');
  if (items) form.set('garmentManifest', JSON.stringify(items));
  return new Request(origin + '/api/generate', { method: 'POST', headers: { 'Idempotency-Key': crypto.randomUUID() }, body: form });
}
async function state(env, owner) { return identityState(env, owner.id, await savedTryonReference(env, owner.id)); }

test('generic skirt descriptions stay paired with the right image before and after fixing the person', async () => {
  const { env, owner } = await setup();
  const items = [{ name: '白色T恤', category: '上装' }, { name: '白色下装', category: '下装' }, { name: '鞋子', category: '鞋履' }];
  for (const fixed of [false, true]) await generate(request('front', items), env, owner, async (url, options) => {
    const body = JSON.parse(options.body), content = body.input.messages[0].content, prompt = content.at(-1).text;
    const offset = fixed ? 2 : 1;
    for (let i = 0; i < items.length; i++) {
      assert.equal(content[offset + i].image, encoded(3 + i));
      assert.ok(prompt.includes(JSON.stringify({ image: '图' + (offset + i + 1), ...items[i] })));
    }
    assert.ok(prompt.includes('短裙不能变长裤')); assert.ok(prompt.includes('禁止默认补长裤'));
    assert.equal(prompt.includes('搭配简洁中性色长裤'), false);
    assert.equal(body.parameters.prompt_extend, false);
    return result(11);
  });
});

test('a mismatched or malformed garment manifest is rejected before reserving any generation', async () => {
  for (const manifest of ['[]', '{', '[null]', JSON.stringify([{ name: '裙子', category: '下装' }, { name: '鞋', category: '鞋履' }])]) {
    const { env, owner } = await setup(), original = request(), form = await original.formData();
    form.set('garmentManifest', manifest);
    const invalid = new Request(original.url, { method: 'POST', headers: { 'Idempotency-Key': crypto.randomUUID() }, body: form });
    await assert.rejects(generate(invalid, env, owner, () => assert.fail('must not call provider')), { status: 400 });
    assert.equal((await first(env.DB, 'SELECT count(*) AS n FROM generations')).n, 0);
    assert.equal((await first(env.DB, 'SELECT free_used FROM users')).free_used, 0);
  }
});

test('subsequent angles reuse the original full-body anchor, original face and seed rather than the previous outfit result', async () => {
  const { env, owner } = await setup(); let seed, calls = 0;
  for (const [view, marker] of [['front', 11], ['side', 22], ['back', 33]]) {
    const response = await generate(request(view), env, owner, async (url, options) => {
      const body = JSON.parse(options.body), content = body.input.messages[0].content;
      assert.equal(body.parameters.prompt_extend, false);
      assert.ok(Number.isInteger(body.parameters.seed));
      if (calls++ === 0) { seed = body.parameters.seed; assert.equal(content[0].image, encoded(7)); }
      else {
        assert.equal(body.parameters.seed, seed);
        assert.equal(content[0].image, encoded(11)); assert.equal(content[1].image, encoded(7)); assert.equal(content[2].image, encoded(3));
        assert.ok(content.at(-1).text.includes('只修改本次所选衣服与拍摄角度'));
        assert.ok(content.at(-1).text.includes('对应部位的旧衣服必须完全替换'));
      }
      return result(marker);
    });
    assert.equal((await response.json()).generation.status, 'succeeded');
  }
  const fixed = await state(env, owner); assert.equal(fixed.public.ready, true);
  assert.deepEqual((await databasePhotos(env.DB).get(fixed.row.object_key)).body, png(11));
  assert.equal((await first(env.DB, 'SELECT * FROM users')).free_used, 3, 'no additional generation or charge to create the anchor');
  await run(env.DB, "UPDATE wardrobe_photos SET created_at=? WHERE object_key LIKE 'results/%'", now() - 8 * 86400);
  await expireDatabaseResults(env.DB);
  const image = await identityImage(new Request(origin + fixed.public.imageUrl), env, owner);
  assert.equal(image.headers.get('cache-control'), 'private, no-store'); assert.deepEqual(new Uint8Array(await image.arrayBuffer()), png(11));
});

test('first side view is rejected without a charge and explicit reset is blocked during generation', async () => {
  const { env, owner } = await setup();
  await assert.rejects(generate(request('side'), env, owner, () => assert.fail('must not generate')), { status: 400 });
  assert.equal((await first(env.DB, 'SELECT * FROM users')).free_used, 0);
  await generate(request(), env, owner, async () => result(11)); const original = await state(env, owner);
  const pending = await reserve(env.DB, owner.id, crypto.randomUUID());
  await assert.rejects(resetIdentity(env, owner), { status: 409 }); assert.equal((await state(env, owner)).public.ready, true);
  await run(env.DB, "UPDATE generations SET status='failed' WHERE id=?", pending.generation.id);
  await resetIdentity(env, owner); const reset = await state(env, owner);
  assert.equal(reset.public.ready, false); assert.equal(reset.row.version, original.row.version + 1);
  assert.equal(await databasePhotos(env.DB).get(original.row.object_key), null);
  await assert.rejects(identityImage(new Request(origin + original.public.imageUrl), env, { id: 'another-account' }), { status: 409 });
  assert.equal((await onRequest({ env, request: new Request(origin + '/api/tryon/identity/image') })).status, 401);
});

test('profile changes make the old reference unavailable and a new front view replaces it', async () => {
  const { env, owner } = await setup();
  await generate(request(), env, owner, async () => result(11)); const original = await state(env, owner);
  const record = await first(env.DB, "SELECT * FROM wardrobe_records WHERE user_id=? AND kind='profile'", owner.id), value = JSON.parse(record.value);
  value.profile.weight = 70;
  await run(env.DB, 'UPDATE wardrobe_records SET value=?,revision=revision+1 WHERE user_id=?', JSON.stringify(value), owner.id);
  assert.equal((await state(env, owner)).public.stale, true);
  await assert.rejects(identityImage(new Request(origin + original.public.imageUrl), env, owner), { status: 404 });
  await invalidateChangedIdentity(env,owner.id);
  assert.equal(await databasePhotos(env.DB).get(original.row.object_key),null);
  await assert.rejects(generate(request('back'), env, owner), { status: 400 });
  await generate(request(), env, owner, async (url, options) => { assert.equal(JSON.parse(options.body).input.messages[0].content[0].image, encoded(7)); return result(22); });
  const current = await state(env, owner); assert.equal(current.public.ready, true); assert.notEqual(current.row.object_key, original.row.object_key);
  assert.equal(await databasePhotos(env.DB).get(original.row.object_key), null);
});

test('provider failures refund without fixing a person and a lost commit response preserves both charged image and anchor', async () => {
  const { env, owner } = await setup();
  await assert.rejects(generate(request(), env, owner, async () => { throw Error('synthetic'); }), { status: 502 });
  assert.equal((await state(env, owner)).public.ready, false); assert.equal((await first(env.DB, 'SELECT * FROM users')).free_used, 0);
  const batch = env.DB.batch.bind(env.DB); let drop = true;
  env.DB.batch = async statements => {
    const before = await first(env.DB, "SELECT count(*) AS n FROM generations WHERE status='succeeded'");
    const response = await batch(statements);
    const after = await first(env.DB, "SELECT count(*) AS n FROM generations WHERE status='succeeded'");
    if (drop && after.n > before.n) { drop = false; throw Error('lost response after atomic commit'); }
    return response;
  };
  const response = await generate(request(), env, owner, async () => result(11));
  assert.equal((await response.json()).generation.status, 'succeeded'); assert.equal((await state(env, owner)).public.ready, true);
  assert.equal((await first(env.DB, 'SELECT * FROM users')).free_used, 1);
});
