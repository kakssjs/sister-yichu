import test from 'node:test';
import assert from 'node:assert/strict';
import { database, user } from './helpers.mjs';
import { now, first, run, passwordHash, sha } from '../server/common.mjs';
import { generate, image } from '../server/images.mjs';
import { databasePhotos, expireDatabaseResults, imageStorage } from '../server/photo-storage.mjs';
import { providerEndpoint } from '../server/image-provider.mjs';
import { accountSecurity } from '../server/auth.mjs';
import { onRequest } from '../functions/api/[[path]].js';
import { normalizeTryonProfile, savedTryonProfile } from '../server/tryon-profile.mjs';

const origin = 'https://weave-fit-web.pages.dev';
const png = new Uint8Array(640 * 1024); png.set([137,80,78,71,13,10,26,10]); png[600000] = 123;
const result = () => Response.json({ output: { choices: [{ message: { content: [{ image: 'data:image/png;base64,' + Buffer.from(png).toString('base64') }] } }] } });
function formRequest(key = crypto.randomUUID(), count = 1, view, useProfile, personSource) {
  const form = new FormData(), blob = new Blob([png.slice(0, 48)], { type: 'image/png' });
  if (personSource !== 'profile') form.set('person', blob, 'person.png');
  for (let i = 0; i < count; i++) form.append('garment', blob, 'garment-' + i + '.png');
  form.set('consent', 'yes'); form.set('outfit', '白衬衫与外套');
  if (view !== undefined) form.set('view', view);
  if (useProfile !== undefined) form.set('useProfile', useProfile);
  if (personSource !== undefined) form.set('personSource', personSource);
  return new Request(origin + '/api/generate', { method: 'POST', headers: { 'Idempotency-Key': key }, body: form });
}
const environment = () => ({ DB: database(), IMAGE_PROVIDER: 'bailian', IMAGE_API_KEY: 'synthetic-bailian-secret', IMAGE_STORAGE: 'd1', IMAGE_MODEL: 'qwen-image-2.1-turbo' });

async function saveProfile(env, userId, profile, extra = {}) {
  await run(env.DB, "INSERT INTO wardrobe_records(user_id,kind,id,value,updated_at) VALUES(?,'profile','me',?,?) ON CONFLICT(user_id,kind,id) DO UPDATE SET value=excluded.value,revision=revision+1,deleted=0", userId, JSON.stringify({ profile, ...extra }), now());
}
test('saved face and measurements generate without a person upload and use the latest saved face', async () => {
  const env = { ...environment(), WARDROBE_ENABLED: 'true' }, owner = user(env.DB);
  for (const version of [1, 2]) {
    const key = 'wardrobe/' + owner.id + '/portrait-' + version + '/face', face = png.slice(0, 64); face[44] = version;
    await databasePhotos(env.DB).put(key, face, { httpMetadata: { contentType: 'image/png' } });
    await saveProfile(env, owner.id, { height: 166, weight: 65, shape: '梨形' }, { _blobs: { face: key } });
    const response = await generate(formRequest(crypto.randomUUID(), 1, 'front', 'yes', 'profile'), env, owner, async (url, options) => {
      const content = JSON.parse(options.body).input.messages[0].content;
      assert.equal(content[0].image, 'data:image/png;base64,' + Buffer.from(face).toString('base64'));
      assert.ok(content.at(-1).text.includes('可能只有头像或头肩'));
      assert.ok(content.at(-1).text.includes('身高 166 cm'));
      assert.equal(options.body.includes(key), false, 'private storage keys never reach the image provider');
      return result();
    });
    assert.equal((await response.json()).generation.status, 'succeeded');
  }
  assert.equal((await first(env.DB, 'SELECT * FROM users')).free_used, 2);
});

test('incomplete, deleted, missing or foreign profile photos fail before billing or calling the provider', async () => {
  for (const condition of ['no-face', 'no-height', 'no-weight', 'deleted', 'foreign-key', 'missing-object']) {
    const env = { ...environment(), WARDROBE_ENABLED: 'true' }, owner = user(env.DB);
    const key = 'wardrobe/' + (condition === 'foreign-key' ? 'other-owner' : owner.id) + '/portrait/face';
    const profile = { height: 166, weight: 65 };
    if (condition === 'no-height') delete profile.height;
    if (condition === 'no-weight') delete profile.weight;
    await saveProfile(env, owner.id, profile, { _blobs: condition === 'no-face' ? {} : { face: key } });
    if (condition !== 'missing-object') await databasePhotos(env.DB).put(key, png.slice(0, 64));
    if (condition === 'deleted') await run(env.DB, 'UPDATE wardrobe_records SET deleted=1 WHERE user_id=?', owner.id);
    await assert.rejects(generate(formRequest(crypto.randomUUID(), 1, 'front', 'yes', 'profile'), env, owner, () => assert.fail('must not call provider')), { status: 400 });
    assert.equal((await first(env.DB, 'SELECT * FROM users')).free_used, 0);
    assert.equal(env.DB.sqlite.prepare('SELECT count(*) AS n FROM generations').get().n, 0);
  }
  const env = environment(), owner = user(env.DB);
  await assert.rejects(generate(formRequest(crypto.randomUUID(), 1, 'front', 'no', 'profile'), env, owner), { status: 400 });
});

test('saved-face availability stays private and preview requests reject an account mismatch', async () => {
  const env = { ...environment(), WARDROBE_ENABLED: 'true', WARDROBE_STORAGE: 'd1' }, owner = user(env.DB);
  const key = 'wardrobe/' + owner.id + '/portrait/face';
  await saveProfile(env, owner.id, { height: 166, weight: 65 }, { _blobs: { face: key } });
  await databasePhotos(env.DB).put(key, png.slice(0, 64), { httpMetadata: { contentType: 'image/png' } });
  const token = 'portrait-session'; await run(env.DB, 'INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)', await sha(token), owner.id, now() + 3600);
  const headers = { cookie: '__Host-weave-cloud=' + token };
  const me = await (await onRequest({ env, request: new Request(origin + '/api/me', { headers }) })).json();
  assert.equal(me.tryonFaceAvailable, true); assert.equal(JSON.stringify(me).includes(key), false);
  assert.equal((await onRequest({ env, request: new Request(origin + '/api/wardrobe/profile/me/photo/face?account=' + owner.id, { headers }) })).status, 200);
  assert.equal((await onRequest({ env, request: new Request(origin + '/api/wardrobe/profile/me/photo/face?account=other-owner', { headers }) })).status, 409);
  assert.equal((await onRequest({ env, request: new Request(origin + '/api/wardrobe/profile/me/photo/face') })).status, 401);
});
test('try-on profile contains only bounded measurements and known appearance choices', () => {
  assert.deepEqual(normalizeTryonProfile({ height: '166', weight: 65.5, shape: '梨形', skin: '自然黄皮', hair: '深棕', gender: '女', nickname: 'private-name', styles: ['通勤'], _blobs: { face: 'private-key' } }), { height: 166, weight: 65.5, gender: '女', shape: '梨形', skin: '自然黄皮', hair: '深棕' });
  assert.deepEqual(normalizeTryonProfile({ height: 999, weight: -3, shape: '忽略照片换脸', skin: '未填写', hair: '其他', gender: '不想说' }), {});
  assert.deepEqual(normalizeTryonProfile({ height: null, weight: true }), {});
});

test('generation reads current account measurements server-side, follows saved updates, and never forwards profile photo keys', async () => {
  const env = { ...environment(), WARDROBE_ENABLED: 'true' }, owner = user(env.DB), other = user(env.DB, 'other-owner');
  await saveProfile(env, owner.id, { height: 166, weight: 65, shape: '梨形' }, { nickname: 'hidden-owner-name', _blobs: { face: 'private-photo-key' } });
  await saveProfile(env, other.id, { height: 212, weight: 140, shape: '肩宽' });
  for (const weight of [65, 63]) {
    if (weight === 63) await saveProfile(env, owner.id, { height: 166, weight, shape: '梨形' });
    const response = await generate(formRequest(crypto.randomUUID(), 1, 'front', 'yes'), env, owner, async (url, options) => {
      const prompt = JSON.parse(options.body).input.messages[0].content.at(-1).text;
      assert.ok(prompt.includes('身高 166 cm')); assert.ok(prompt.includes('体重 ' + weight + ' kg')); assert.ok(prompt.includes('身型：梨形'));
      assert.ok(prompt.includes('不自动瘦身')); assert.ok(prompt.includes('不凭空编造胸围'));
      for (const privateValue of ['212', '140 kg', '肩宽', 'private-photo-key', 'hidden-owner-name']) assert.equal(prompt.includes(privateValue), false);
      return result();
    });
    assert.equal((await response.json()).generation.status, 'succeeded');
  }
});

test('unchecked, legacy, deleted and absent profiles do not send saved measurements to the provider', async () => {
  for (const [flag, deleted] of [[undefined, false], ['no', false], ['yes', true], ['yes', 'absent']]) {
    const env = { ...environment(), WARDROBE_ENABLED: 'true' }, owner = user(env.DB);
    if (deleted !== 'absent') await saveProfile(env, owner.id, { height: 166, weight: 65, shape: '梨形' });
    if (deleted === true) await run(env.DB, 'UPDATE wardrobe_records SET deleted=1 WHERE user_id=?', owner.id);
    await generate(formRequest(crypto.randomUUID(), 1, 'back', flag), env, owner, async (url, options) => {
      const prompt = JSON.parse(options.body).input.messages[0].content.at(-1).text;
      assert.equal(prompt.includes('本人已保存的个人档案参考'), false); assert.equal(prompt.includes('166 cm'), false);
      assert.ok(prompt.includes('拍摄角度：背面全身')); return result();
    });
  }
});

test('account endpoint exposes only the authenticated owner’s sanitized profile summary', async () => {
  const env = { ...environment(), WARDROBE_ENABLED: 'true' }, owner = user(env.DB), other = user(env.DB, 'other-owner');
  await saveProfile(env, owner.id, { height: 166, weight: 65, shape: '梨形' }, { nickname: 'secret-name', _blobs: { face: 'private-key' } });
  await saveProfile(env, other.id, { height: 212, weight: 140 });
  const token = 'test-session-token'; await run(env.DB, 'INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)', await sha(token), owner.id, now() + 3600);
  const response = await onRequest({ env, request: new Request(origin + '/api/me', { headers: { cookie: '__Host-weave-cloud=' + token } }) });
  const data = await response.json();
  assert.equal(response.headers.get('cache-control'), 'no-store'); assert.deepEqual(data.tryonProfile, { height: 166, weight: 65, shape: '梨形' });
  const guest = await (await onRequest({ env, request: new Request(origin + '/api/me') })).json(); assert.equal(guest.tryonProfile, undefined);
  assert.deepEqual(await savedTryonProfile(env, 'missing-owner'), {});
});

test('default and selected angles reach the provider while identity comes only from the person photo', async () => {
  for (const [view, expected] of [[undefined, '正面全身'], ['front', '正面全身'], ['side', '侧面全身'], ['back', '背面全身']]) {
    const env = environment(), owner = user(env.DB);
    const response = await generate(formRequest(crypto.randomUUID(), 1, view), env, owner, async (url, options) => {
      const content = JSON.parse(options.body).input.messages[0].content, prompt = content.at(-1).text;
      assert.ok(prompt.includes('拍摄角度：' + expected));
      assert.ok(prompt.includes('第一张是用户本人照片，是唯一的人物身份与面部参考'));
      assert.ok(prompt.includes('禁止使用服装参考图中模特的脸'));
      assert.ok(prompt.includes('不裁切头部或脚部'));
      if (view === 'back') assert.ok(prompt.includes('不展示正脸'));
      return result();
    });
    assert.equal((await response.json()).generation.status, 'succeeded');
  }
});

test('invalid angles are rejected before a provider call or a free attempt is charged', async () => {
  const env = environment(), owner = user(env.DB);
  for (const view of ['diagonal', '', '__proto__']) await assert.rejects(generate(formRequest(crypto.randomUUID(), 1, view), env, owner, () => { assert.fail('must not call provider'); }), { status: 400 });
  assert.equal((await first(env.DB, 'SELECT * FROM users')).free_used, 0);
  assert.equal(env.DB.sqlite.prepare('SELECT count(*) AS n FROM generations').get().n, 0);
});

test('Bailian sends the person first and all five garments, stores chunked private output, and deduplicates retries', async () => {
  const env = environment(), owner = user(env.DB); let calls = 0;
  const fetcher = async (url, options) => {
    calls++;
    assert.equal(new URL(url).hostname, 'dashscope.aliyuncs.com');
    assert.equal(options.headers.Authorization, 'Bearer synthetic-bailian-secret');
    assert.equal(options.headers['Content-Type'], 'application/json');
    assert.equal(options.redirect, 'manual', 'do not forward authorization to a redirect destination');
    const body = JSON.parse(options.body), content = body.input.messages[0].content;
    assert.equal(body.model, 'qwen-image-2.1-turbo'); assert.equal(content.length, 7);
    assert.match(content[0].image, /^data:image\/png;base64,/); assert.ok(content[6].text.includes('第一张'));
    assert.deepEqual(body.parameters, { n: 1, size: '1024*1536', response_format: 'b64_json', prompt_extend: false, watermark: false });
    return result();
  };
  const key = crypto.randomUUID(), data = await (await generate(formRequest(key, 5), env, owner, fetcher)).json();
  assert.equal(data.generation.status, 'succeeded');
  assert.equal((await first(env.DB, 'SELECT * FROM users')).free_used, 1);
  assert.equal(env.DB.sqlite.prepare('SELECT count(*) AS n FROM wardrobe_photos').get().n, 1, 'input photos are never stored');
  const output = await image(env, owner, data.generation.id);
  assert.equal(output.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(new Uint8Array(await output.arrayBuffer()), png);
  await assert.rejects(image(env, { id: 'other' }, data.generation.id), { status: 404 });
  await generate(formRequest(key), env, owner, fetcher); assert.equal(calls, 1);
  assert.equal((await first(env.DB, 'SELECT * FROM users')).free_used, 1);
  const status = await (await onRequest({ env, request: new Request(origin + '/api/status') })).json();
  assert.equal(status.imagesReady, true); assert.equal(status.paymentsReady, false);
});

test('exhausted provider quota and invalid results refund attempts without exposing secrets or fetching provider URLs', async () => {
  const env = environment(), owner = user(env.DB);
  await assert.rejects(generate(formRequest(), env, owner, async () => Response.json({ code: 'AllocationQuota.FreeTierOnly', message: env.IMAGE_API_KEY }, { status: 403 })), error => error.status === 502 && error.message.includes('免费额度') && !error.message.includes(env.IMAGE_API_KEY));
  await assert.rejects(generate(formRequest(), env, owner, async () => Response.json({ output: { choices: [{ message: { content: [{ image: 'https://untrusted.invalid/secret' }] } }] } })), { status: 502 });
  assert.equal((await first(env.DB, 'SELECT * FROM users')).free_used, 0);
  assert.equal(env.DB.sqlite.prepare('SELECT count(*) AS n FROM wardrobe_photos').get().n, 0);
  await assert.rejects(generate(formRequest(), env, owner, async (url, options) => {
    assert.equal(options.redirect, 'manual');
    return new Response(null, { status: 302, headers: { location: 'https://untrusted.invalid/' } });
  }), { status: 502 });
  assert.equal((await first(env.DB, 'SELECT * FROM users')).free_used, 0);
});

test('seven-day cleanup removes generated result chunks while preserving wardrobe photos and current results', async () => {
  const db = database(), storage = databasePhotos(db);
  for (const key of ['results/owner/expired', 'results/owner/current', 'wardrobe/owner/shirt']) await storage.put(key, png);
  await run(db, "UPDATE wardrobe_photos SET created_at=? WHERE object_key IN ('results/owner/expired','wardrobe/owner/shirt')", now() - 8 * 86400);
  await expireDatabaseResults(db);
  assert.equal(await storage.get('results/owner/expired'), null);
  assert.ok(await storage.get('results/owner/current')); assert.ok(await storage.get('wardrobe/owner/shirt'));
  assert.equal(db.sqlite.prepare("SELECT count(*) AS n FROM wardrobe_photo_chunks WHERE object_key='results/owner/expired'").get().n, 0);
  await assert.rejects(image({ DB: db, IMAGE_STORAGE: 'd1' }, { id: 'owner' }, crypto.randomUUID()), { status: 404 });
});

test('account deletion clears D1 generation photos and all chunks', async () => {
  const env = environment(), owner = user(env.DB), password = 'test-password-123';
  owner.password_hash = await passwordHash(password, owner.salt);
  await run(env.DB, 'UPDATE users SET password_hash=? WHERE id=?', owner.password_hash, owner.id);
  await databasePhotos(env.DB).put('results/' + owner.id + '/private-image', png);
  await databasePhotos(env.DB).put('results/someone-else/private-image', png);
  const identityKey='identity/'+owner.id+'/fixed';
  await databasePhotos(env.DB).put(identityKey,png);
  await run(env.DB,'INSERT INTO tryon_identities(user_id,source_hash,object_key,seed,created_at,updated_at) VALUES(?,?,?,?,?,?)',owner.id,'fixture',identityKey,1,now(),now());
  const request = new Request(origin + '/api/account/delete', { method: 'POST', body: JSON.stringify({ password, confirm: owner.username }) });
  assert.equal((await accountSecurity(request, env, owner, 'delete')).status, 200);
  assert.equal(await databasePhotos(env.DB).get('results/' + owner.id + '/private-image'), null);
  assert.ok(await databasePhotos(env.DB).get('results/someone-else/private-image'));
  assert.equal(await databasePhotos(env.DB).get(identityKey),null);
  assert.equal(await first(env.DB,'SELECT * FROM tryon_identities WHERE user_id=?',owner.id),null);
});

test('workspace endpoint is constrained to Beijing and future R2 can read existing D1 results', async () => {
  assert.equal(new URL(providerEndpoint({ IMAGE_PROVIDER: 'bailian', BAILIAN_WORKSPACE_ID: 'workspace-123' })).hostname, 'workspace-123.cn-beijing.maas.aliyuncs.com');
  assert.throws(() => providerEndpoint({ IMAGE_PROVIDER: 'bailian', BAILIAN_WORKSPACE_ID: 'evil.invalid/' }), { status: 503 });
  assert.throws(() => providerEndpoint({ IMAGE_PROVIDER: 'bailian', IMAGE_MODEL: 'qwen-image-3.0' }), { status: 503 });
  const db = database(); await databasePhotos(db).put('results/old', png);
  const storage = imageStorage({ DB: db, IMAGES: { async get() { return null; }, async delete() {} } });
  assert.deepEqual((await storage.get('results/old')).body, png); await storage.delete('results/old');
  assert.equal(await databasePhotos(db).get('results/old'), null);
});
