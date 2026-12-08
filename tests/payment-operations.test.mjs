import test from 'node:test';
import assert from 'node:assert/strict';
import { createSign } from 'node:crypto';
import { database, user, order, keys } from './helpers.mjs';
import { first, run, now } from '../server/common.mjs';
import { closeOrder, refundOrder, queryRefund, resumePayment, settle } from '../server/alipay.mjs';
const origin = 'https://weave-fit-web.pages.dev';
const request = body => new Request(origin + '/api/admin/refund', { method: 'POST', body: JSON.stringify(body) });
const signed = (env, method, result) => {
  const part = JSON.stringify(result), signature = createSign('RSA-SHA256').update(part).sign(env.ALIPAY_PRIVATE_KEY, 'base64');
  return new Response(JSON.stringify({ [method.replaceAll('.', '_') + '_response']: result, sign: signature }));
};
async function paid(db, env, who, plan = 'single') {
  const o = order(db, who.id, plan);
  await settle(db, env, { out_trade_no: o.id, total_amount: (o.amount_fen / 100).toFixed(2), trade_no: '20261208' + Math.floor(Math.random() * 1e8), trade_status: 'TRADE_SUCCESS' });
  return first(db, 'SELECT * FROM orders WHERE id=?', o.id);
}
test('resume uses the original order, enforces ownership and rejects expired or paid orders', async () => {
  const db = database(), u = user(db), other = user(db, 'other'), env = { DB: db, APP_ORIGIN: origin, ...await keys() }, o = order(db);
  const response = await resumePayment(new Request(origin), env, u, o.id);
  assert.equal((await response.json()).order.id, o.id);
  assert.equal((await first(db, 'SELECT count(*) AS n FROM orders')).n, 1);
  await assert.rejects(resumePayment(new Request(origin), env, other, o.id), { status: 404 });
  await run(db, 'UPDATE orders SET created_at=? WHERE id=?', now() - 1801, o.id);
  await assert.rejects(resumePayment(new Request(origin), env, u, o.id), { status: 409 });
});
test('cancellation checks payment first and never closes an already paid trade', async () => {
  const db = database(), u = user(db), env = { DB: db, ...await keys() }, o = order(db); let calls = 0;
  const response = await closeOrder(env, u, o.id, async (_, options) => {
    calls++; const method = options.body.get('method'); assert.equal(method, 'alipay.trade.query');
    return signed(env, method, { code: '10000', out_trade_no: o.id, total_amount: '0.50', trade_no: '2026120800001', trade_status: 'TRADE_SUCCESS' });
  });
  assert.equal(calls, 1); assert.equal((await response.json()).order.status, 'paid'); assert.equal((await first(db, 'SELECT credits FROM users')).credits, 1);
});
test('cancellation persists only a signed close result and keeps unknown results pending', async () => {
  const db = database(), u = user(db), env = { DB: db, ...await keys() }, o = order(db);
  await assert.rejects(closeOrder(env, u, o.id, async () => new Response('{}')), { status: 502 });
  assert.equal((await first(db, 'SELECT status FROM orders')).status, 'pending');
  const response = await closeOrder(env, u, o.id, async (_, options) => {
    const method = options.body.get('method');
    return signed(env, method, method === 'alipay.trade.query' ? { code: '10000', out_trade_no: o.id, total_amount: '0.50', trade_status: 'WAIT_BUYER_PAY' } : { code: '10000', out_trade_no: o.id });
  });
  assert.equal((await response.json()).order.status, 'closed');
});
test('refunds need admin and explicit order confirmation, reserve rights once and cannot exceed the paid amount', async () => {
  const db = database(), u = user(db), env = { DB: db, ...await keys() }, o = await paid(db, env, u), admin = { id: 'owner', is_admin: 1 };
  await assert.rejects(refundOrder(request({ confirmOrder: o.id }), env, u, o.id), { status: 403 });
  await assert.rejects(refundOrder(request({ confirmOrder: 'other' }), env, admin, o.id), { status: 400 });
  let calls = 0;
  const fetcher = async (_, options) => {
    calls++; const biz = JSON.parse(options.body.get('biz_content')); assert.equal(biz.refund_amount, '0.50');
    return signed(env, options.body.get('method'), { code: '10000', fund_change: 'Y', refund_fee: '0.50', out_trade_no: o.id, trade_no: o.trade_no });
  };
  const firstResult = await (await refundOrder(request({ confirmOrder: o.id, refund_amount: '999' }), env, admin, o.id, fetcher)).json();
  const secondResult = await (await refundOrder(request({ confirmOrder: o.id }), env, admin, o.id, fetcher)).json();
  assert.equal(firstResult.refund.status, 'confirmed'); assert.equal(firstResult.refund.id, secondResult.refund.id); assert.equal(calls, 1);
  assert.equal((await first(db, 'SELECT credits FROM users')).credits, 0);
  await settle(db, env, { out_trade_no: o.id, total_amount: '0.50', trade_no: o.trade_no, trade_status: 'TRADE_SUCCESS' });
  assert.equal((await first(db, 'SELECT credits FROM users')).credits, 0);
});
test('a timed out refund keeps one durable request number; delayed query confirms it without double refund', async () => {
  const db = database(), u = user(db), env = { DB: db, ...await keys() }, o = await paid(db, env, u), admin = { id: 'owner', is_admin: 1 };
  await assert.rejects(refundOrder(request({ confirmOrder: o.id }), env, admin, o.id, async () => { throw new Error('timeout'); }));
  let refund = await first(db, 'SELECT * FROM payment_refunds');
  assert.equal(refund.status, 'pending'); assert.equal((await first(db, 'SELECT credits FROM users')).credits, 0);
  let calls = 0;
  await queryRefund(env, admin, o.id, async () => { calls++; }); assert.equal(calls, 0);
  await run(db, 'UPDATE payment_refunds SET submitted_at=?', now() - 11);
  const response = await queryRefund(env, admin, o.id, async (_, options) => {
    const biz = JSON.parse(options.body.get('biz_content')); assert.equal(biz.out_request_no, refund.id);
    return signed(env, options.body.get('method'), { code: '10000', refund_status: 'REFUND_SUCCESS', out_request_no: refund.id, out_trade_no: o.id, trade_no: o.trade_no, refund_amount: '0.50' });
  });
  assert.equal((await response.json()).refund.status, 'confirmed'); assert.ok((await first(db, 'SELECT refunded_at FROM orders')).refunded_at);
});
test('membership refund withdraws its unused duration and refuses already used paid generation benefits', async () => {
  const db = database(), u = user(db), env = { DB: db, ...await keys() }, admin = { id: 'owner', is_admin: 1 }, o = await paid(db, env, u, 'month');
  assert.ok((await first(db, 'SELECT benefit_seconds FROM orders')).benefit_seconds > 27 * 86400);
  await refundOrder(request({ confirmOrder: o.id }), env, admin, o.id, async (_, options) => signed(env, options.body.get('method'), { code: '10000', fund_change: 'Y', refund_fee: '10.00', trade_no: o.trade_no }));
  assert.ok((await first(db, 'SELECT subscription_expires FROM users')).subscription_expires <= now());
  const next = await paid(db, env, u, 'quarter');
  await run(db, "INSERT INTO generations(id,user_id,request_key,charge,status,created_at) VALUES('g',?,'g','member','succeeded',?)", u.id, now());
  await assert.rejects(refundOrder(request({ confirmOrder: next.id }), env, admin, next.id), { status: 409 });
});
test('a signed refund notification carrying TRADE_SUCCESS never grants a pending order', async () => {
  const db = database(), u = user(db), env = { DB: db, ...await keys() }, o = order(db);
  for (const field of ['refund_fee', 'out_biz_no', 'gmt_refund']) await settle(db, env, { app_id: env.ALIPAY_APP_ID, seller_id: env.ALIPAY_SELLER_ID, out_trade_no: o.id, total_amount: '0.50', trade_no: '202612080001', trade_status: 'TRADE_SUCCESS', [field]: 'refund' }, true);
  assert.equal((await first(db, 'SELECT credits FROM users WHERE id=?', u.id)).credits, 0);
  assert.equal((await first(db, 'SELECT status FROM orders')).status, 'pending');
});
