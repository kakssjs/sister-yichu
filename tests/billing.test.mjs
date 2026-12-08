import test from 'node:test';
import assert from 'node:assert/strict';
import { database, user, order, keys } from './helpers.mjs';
import { now, first, run, sha } from '../server/common.mjs';
import { sign, verifyNotify, canonical, settle, amountFen, createOrder, queryOrder, signedResponsePart } from '../server/alipay.mjs';
import { reserve, expirePending, generate, image } from '../server/images.mjs';
import { onRequest } from '../functions/api/[[path]].js';
const origin = 'https://weave-fit-web.pages.dev';
const request = (path, body, headers = {}) => new Request(origin + path, { method: 'POST', headers: { origin, 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

test('exact prices are fixed server-side, including 88.88 yuan, and payment is Alipay only', async () => {
  const db = database(), u = user(db), env = { DB: db, IMAGES: {}, IMAGE_API_KEY: 'fake', APP_ORIGIN: origin, ...await keys() };
  for (const [plan, amount] of Object.entries({ single: '0.50', month: '10.00', quarter: '25.00', year: '88.88' })) {
    const response = await createOrder(request('/api/orders', { plan, amount: 0.01, userId: 'attacker', device: 'mobile' }), env, u);
    const data = await response.json();
    const unescape = s => s.replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&');
    const form = data.paymentHtml;
    const fields = Object.fromEntries([...form.matchAll(/name="([^"]+)" value="([^"]*)"/g)].map(m => [m[1], unescape(m[2])]));
    const action = new URL(unescape(form.match(/action="([^"]+)"/)[1]));
    for (const [name, value] of action.searchParams) fields[name] = value;
    const biz = JSON.parse(fields.biz_content);
    assert.equal(action.hostname, 'openapi.alipay.com'); assert.match(form, /method="post"/i); assert.equal(biz.total_amount, amount);
    assert.equal(fields.method, 'alipay.trade.page.pay'); assert.equal(biz.product_code, 'FAST_INSTANT_TRADE_PAY');
    assert.equal(fields.notify_url, origin + '/api/alipay/notify');
    assert.equal(fields.return_url, origin + '/?order=' + data.order.id + '#ai-studio');
    assert.equal((await first(db, 'SELECT * FROM orders WHERE id=?', data.order.id)).user_id, u.id);
    await run(db, "UPDATE orders SET status='closed' WHERE id=?", data.order.id);
  }
  await assert.rejects(createOrder(request('/api/orders', { plan: '__proto__' }), env, u), { status: 400 });
});
test('RSA2 notifications verify once-decoded Chinese/plus parameters and reject tampering', async () => {
  const env = await keys();
  const fields = { app_id: env.ALIPAY_APP_ID, subject: 'AI 穿搭 + 试穿', total_amount: '88.88' };
  const signature = await sign(fields, env.ALIPAY_PRIVATE_KEY);
  const roundtrip = Object.fromEntries(new URLSearchParams(new URLSearchParams({ ...fields, sign_type: 'RSA2', sign: signature }).toString()));
  assert.equal(await verifyNotify(roundtrip, env), true);
  assert.equal(await verifyNotify({ ...roundtrip, total_amount: '0.01' }, env), false);
  assert.equal(await verifyNotify({ ...roundtrip, sign_type: 'RSA' }, env), false);
});
test('settlement validates merchant and amount and grants once across duplicate notifications', async () => {
  const db = database(); user(db); const o = order(db), env = { ALIPAY_APP_ID: 'app', ALIPAY_SELLER_ID: 'seller' };
  const data = { out_trade_no: o.id, total_amount: '0.50', trade_no: '20261206000001', trade_status: 'TRADE_SUCCESS', app_id: 'app', seller_id: 'seller' };
  await assert.rejects(settle(db, env, { ...data, total_amount: '0.01' }, true), { status: 400 });
  await assert.rejects(settle(db, env, { ...data, seller_id: 'wrong' }, true), { status: 400 });
  await assert.rejects(settle(db, env, { ...data, app_id: 'wrong' }, true), { status: 400 });
  await settle(db, env, { ...data, trade_status: 'WAIT_BUYER_PAY' }, true);
  assert.equal((await first(db, 'SELECT * FROM users')).credits, 0);
  for (let i = 0; i < 4; i++) await settle(db, env, data, true);
  assert.equal((await first(db, 'SELECT * FROM users')).credits, 1);
  await assert.rejects(settle(db, env, { ...data, trade_no: '20261206999999' }, true), { status: 400 });
  const other = order(db);
  await assert.rejects(settle(db, env, { ...data, out_trade_no: other.id }, true));
  assert.equal((await first(db, 'SELECT * FROM users')).credits, 1);
});
test('natural-month membership clamps month end, supports leap year and stacks in China timezone', async () => {
  const cases = [
    ['2026-01-31T15:15:30+08:00', 'month', '2026-02-28T15:15:30+08:00'],
    ['2027-11-30T00:00:01+08:00', 'quarter', '2028-02-29T00:00:01+08:00'],
    ['2028-02-29T23:59:59+08:00', 'year', '2029-02-28T23:59:59+08:00']
  ];
  for (const [start, plan, expected] of cases) {
    const db = database(); user(db); const o = order(db, 'user-1', plan), stamp = Math.floor(Date.parse(start) / 1000);
    await run(db, "UPDATE orders SET status='paid',paid_at=?,trade_no='123456' WHERE id=?", stamp, o.id);
    assert.equal((await first(db, 'SELECT * FROM users')).subscription_expires, Date.parse(expected) / 1000);
    const next = order(db, 'user-1', 'month');
    await run(db, "UPDATE orders SET status='paid',paid_at=?,trade_no='123457' WHERE id=?", stamp - 10, next.id);
    const after = await first(db, 'SELECT * FROM users');
    assert.ok(after.subscription_expires > Date.parse(expected) / 1000);
  }
});
test('three free successes, then purchased credits; failed generations refund exactly once', async () => {
  const db = database(); user(db);
  for (let i = 0; i < 3; i++) {
    const { generation: g } = await reserve(db, 'user-1', 'free-' + i);
    assert.equal(g.charge, 'free'); await run(db, "UPDATE generations SET status='succeeded' WHERE id=?", g.id);
  }
  await assert.rejects(reserve(db, 'user-1', 'fourth'), { status: 402 });
  const o = order(db); await settle(db, {}, { out_trade_no: o.id, total_amount: '0.50', trade_no: '123456789', trade_status: 'TRADE_SUCCESS' });
  const { generation: paid } = await reserve(db, 'user-1', 'paid-first'); assert.equal(paid.charge, 'credit');
  assert.equal((await first(db, 'SELECT * FROM users')).credits, 0);
  await run(db, "UPDATE generations SET status='failed' WHERE id=?", paid.id);
  await run(db, "UPDATE generations SET status='failed' WHERE id=?", paid.id);
  assert.equal((await first(db, 'SELECT * FROM users')).credits, 1);
  const retry = await reserve(db, 'user-1', 'paid-first'); assert.equal(retry.fresh, false);
  const { generation: next } = await reserve(db, 'user-1', 'paid-second');
  await run(db, "UPDATE generations SET status='succeeded' WHERE id=?", next.id);
  await assert.rejects(reserve(db, 'user-1', 'paid-third'), { status: 402 });
});
test('membership keeps free and bought credits, expiry uses remaining credits', async () => {
  const db = database(); user(db, 'user-1', { subscription_expires: now() + 1000, credits: 2, free_used: 3 });
  const { generation: g } = await reserve(db, 'user-1', 'member'); assert.equal(g.charge, 'member');
  await run(db, "UPDATE generations SET status='succeeded' WHERE id=?", g.id);
  assert.equal((await first(db, 'SELECT * FROM users')).credits, 2);
  await run(db, 'UPDATE users SET subscription_expires=?', now() - 1);
  assert.equal((await reserve(db, 'user-1', 'expired')).generation.charge, 'credit');
});
test('concurrent and idempotent generations cannot overspend; interrupted jobs release once', async () => {
  const db = database(); user(db, 'user-1', { free_used: 2 });
  const results = await Promise.allSettled([reserve(db, 'user-1', 'request-a'), reserve(db, 'user-1', 'request-b')]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  assert.equal((await first(db, 'SELECT * FROM users')).free_used, 3);
  await run(db, 'UPDATE generations SET created_at=?', now() - 601);
  await expirePending(db, 'user-1'); await expirePending(db, 'user-1');
  assert.equal((await first(db, 'SELECT * FROM users')).free_used, 2);
  assert.equal((await reserve(db, 'user-1', 'new-request')).generation.charge, 'free');
});
test('Alipay query verifies original response JSON; forged responses never settle', async () => {
  const env = await keys(), id = 'WF' + 'a'.repeat(32);
  const body = { code: '10000', out_trade_no: id, total_amount: '88.88', trade_status: 'TRADE_SUCCESS', trade_no: '123456789' };
  const part = JSON.stringify(body);
  const privateKey = await crypto.subtle.importKey('pkcs8', Buffer.from(env.ALIPAY_PRIVATE_KEY.replace(/-----[^-]+-----|\s/g, ''), 'base64'), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const signature = Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, new TextEncoder().encode(part))).toString('base64');
  const raw = '{ "alipay_trade_query_response" : ' + part + ', "sign":' + JSON.stringify(signature) + '}';
  assert.equal(signedResponsePart(raw, 'alipay_trade_query_response'), part);
  assert.equal((await queryOrder(env, id, async () => new Response(raw))).trade_no, body.trade_no);
  await assert.rejects(queryOrder(env, id, async () => new Response(raw.replace('88.88', '0.01'))), { status: 502 });
  assert.equal(amountFen('88.88'), 8888); assert.equal(amountFen('0.5'), 50); assert.equal(amountFen('0.501'), -1);
  assert.equal(canonical({ z: '', b: '+', a: '中文', sign: 'x' }), 'a=中文&b=+');
});
test('cloud auth, CSRF, ownership and forged browser return cannot grant rights', async () => {
  const env = { DB: database(), APP_ORIGIN: origin };
  assert.equal((await onRequest({ env, request: request('/api/auth/register', { username: 'tester', password: 'long-test-password' }, { origin: 'https://evil.example' }) })).status, 403);
  const signup = await onRequest({ env, request: request('/api/auth/register', { username: 'tester', password: 'long-test-password' }) });
  assert.equal(signup.status, 201);
  const registered = await signup.json(), cookie = signup.headers.get('set-cookie').split(';')[0];
  assert.equal(registered.user.freeRemaining, 3); assert.equal(registered.recoveryCode.length, 64);
  const [stored] = env.DB.sqlite.prepare('SELECT * FROM users').all();
  assert.notEqual(stored.password_hash, 'long-test-password'); assert.notEqual(stored.recovery_hash, registered.recoveryCode);
  const o = order(env.DB, stored.id);
  let me = await onRequest({ env, request: new Request(origin + '/api/me?trade_status=TRADE_SUCCESS&order=' + o.id, { headers: { cookie } }) });
  assert.equal((await me.json()).user.credits, 0);
  assert.equal((await onRequest({ env, request: new Request(origin + '/api/orders/' + o.id) })).status, 401);
  user(env.DB, 'other'); const otherOrder = order(env.DB, 'other');
  assert.equal((await onRequest({ env, request: new Request(origin + '/api/orders/' + otherOrder.id, { headers: { cookie } }) })).status, 404);
  assert.equal((await onRequest({ env, request: request('/api/orders', { plan: 'single' }, { cookie, 'x-weave-account': 'other' }) })).status, 409);
  const reset = await onRequest({ env, request: request('/api/auth/recover', { username: 'tester', password: 'new-long-password', recoveryCode: registered.recoveryCode }) });
  assert.equal(reset.status, 200);
  me = await onRequest({ env, request: new Request(origin + '/api/me', { headers: { cookie } }) });
  assert.equal((await me.json()).user, null);
  assert.equal((await onRequest({ env, request: request('/api/auth/recover', { username: 'tester', password: 'another-password', recoveryCode: registered.recoveryCode }) })).status, 401);
});
test('callback forgery, duplicate parameters, and missing merchant configuration fail safely', async () => {
  const env = { DB: database(), ...await keys() }; user(env.DB); const o = order(env.DB);
  const fields = { app_id: env.ALIPAY_APP_ID, seller_id: env.ALIPAY_SELLER_ID, out_trade_no: o.id, total_amount: '0.50', trade_no: '20261206000001', trade_status: 'TRADE_SUCCESS' };
  fields.sign = await sign(fields, env.ALIPAY_PRIVATE_KEY); fields.sign_type = 'RSA2';
  const notifyRequest = content => new Request(origin + '/api/alipay/notify', { method: 'POST', body: content });
  assert.equal(await (await onRequest({ env, request: notifyRequest(new URLSearchParams(fields)) })).text(), 'success');
  assert.equal(await (await onRequest({ env, request: notifyRequest(new URLSearchParams(fields)) })).text(), 'success');
  assert.equal((await first(env.DB, 'SELECT * FROM users')).credits, 1);
  const duplicate = new URLSearchParams(fields); duplicate.append('total_amount', '0.01');
  assert.equal((await onRequest({ env, request: notifyRequest(duplicate) })).status, 400);
  const spoof = new URLSearchParams({ ...fields, total_amount: '0.01' });
  assert.equal((await onRequest({ env, request: notifyRequest(spoof) })).status, 400);
  assert.equal((await onRequest({ env: {}, request: new Request(origin + '/api/me') })).status, 503);
});
function formRequest(key = crypto.randomUUID(), consent = true) {
  // 本测试使用合成 PNG 字节，只验证上传协议与存储，不调用付费接口。
  const png = new Uint8Array(40); png.set([137,80,78,71,13,10,26,10]);
  const form = new FormData(); form.set('person', new Blob([png], { type: 'image/png' }), 'person.png');
  form.append('garment', new Blob([png], { type: 'image/png' }), 'top.png');
  form.set('consent', consent ? 'yes' : 'no'); form.set('outfit', '白衬衫');
  return new Request(origin + '/api/generate', { method: 'POST', headers: { 'Idempotency-Key': key }, body: form });
}
test('image generation saves private result, retries do not bill twice, failures refund and inputs are not stored', async () => {
  const db = database(), u = user(db), objects = new Map(); let calls = 0;
  const env = { DB: db, IMAGE_API_KEY: 'synthetic-secret', IMAGES: {
    async put(key, bytes, options) { objects.set(key, { body: bytes, ...options }); },
    async get(key) { return objects.get(key); }, async delete(key) { objects.delete(key); }
  } };
  const fetcher = async (url, options) => {
    calls++; assert.equal(options.headers.Authorization, 'Bearer synthetic-secret');
    assert.equal(options.body.getAll('image[]').length, 2);
    const png = new Uint8Array(40); png.set([137,80,78,71,13,10,26,10]);
    return Response.json({ data: [{ b64_json: Buffer.from(png).toString('base64') }] });
  };
  const key = crypto.randomUUID(), response = await generate(formRequest(key), env, u, fetcher), data = await response.json();
  assert.equal(data.generation.status, 'succeeded'); assert.equal(objects.size, 1);
  assert.equal((await first(db, 'SELECT * FROM users')).free_used, 1);
  await generate(formRequest(key), env, u, fetcher); assert.equal(calls, 1);
  assert.equal((await image(env, u, data.generation.id)).status, 200);
  user(db, 'other'); await assert.rejects(image(env, { id: 'other' }, data.generation.id), { status: 404 });
  await assert.rejects(generate(formRequest(), env, u, async () => { throw new Error('synthetic-secret'); }), { status: 502 });
  assert.equal((await first(db, 'SELECT * FROM users WHERE id=?', u.id)).free_used, 1);
  await assert.rejects(generate(formRequest(crypto.randomUUID(), false), env, u, fetcher), { status: 400 });
  assert.equal(calls, 1);
  // 模拟数据库已提交成功，但调用方丢失写入响应；已计费图片必须保留。
  const originalPrepare = db.prepare;
  let dropResponse = true;
  db.prepare = function (sql) {
    const prepared = originalPrepare(sql);
    if (!sql.includes("UPDATE generations SET status='succeeded'")) return prepared;
    return { bind(...args) {
      const bound = prepared.bind(...args), originalRun = bound.run;
      bound.run = async () => { const result = await originalRun(); if (dropResponse) { dropResponse = false; throw new Error('lost response after commit'); } return result; };
      return bound;
    } };
  };
  const recovered = await generate(formRequest(), env, u, fetcher);
  assert.equal((await recovered.json()).generation.status, 'succeeded');
  assert.equal(objects.size, 2);
  assert.equal((await first(db, 'SELECT * FROM users WHERE id=?', u.id)).free_used, 2);
  await run(db, 'UPDATE generations SET created_at=? WHERE id=?', now() - 8 * 86400, data.generation.id);
  await assert.rejects(image(env, u, data.generation.id), { status: 404 });
});
