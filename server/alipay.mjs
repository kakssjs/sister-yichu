import { PLANS, now, fail, first, run, statement, bodyJSON, json, rate, originFor, limitedBody } from './common.mjs';
import { imageStorageReady } from './photo-storage.mjs';
import { AlipaySdk } from 'alipay-sdk';
import { createPrivateKey, createSign } from 'node:crypto';
const encoder = new TextEncoder();
const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
export function configured(env) {
  return !!(env.ALIPAY_APP_ID && env.ALIPAY_SELLER_ID && env.ALIPAY_PRIVATE_KEY && env.ALIPAY_PUBLIC_KEY);
}
export function canonical(params) {
  return Object.keys(params).filter(k => k !== 'sign' && params[k] !== '' && params[k] != null).sort().map(k => `${k}=${params[k]}`).join('&');
}
function bytes64(value) { return Uint8Array.from(atob(value), c => c.charCodeAt(0)); }
function base64(value) { let s = ''; for (const b of new Uint8Array(value)) s += String.fromCharCode(b); return btoa(s); }
async function key(pem, privateKey) {
  const clean = pem.replace(/\\n/g, '\n').replace(/-----[^-]+-----/g, '').replace(/\s/g, '');
  return crypto.subtle.importKey(privateKey ? 'pkcs8' : 'spki', bytes64(clean), algorithm, false, [privateKey ? 'sign' : 'verify']);
}
// SDK 会自行添加 PEM 包装。先移除已有包装和换行，避免 Worker 严格解析器
// 将末尾空行、CRLF 或控制台保存的字面量 \\n 当成重复的 PEM 内容。
function keyBody(value) {
  return value.replace(/\\r\\n|\\n|\\r/g, '\n').replace(/-----[A-Z ]+-----/g, '').replace(/[\s\uFEFF]/g, '');
}
function privateKeyType(pem, configuredType = 'PKCS8') {
  return pem.includes('RSA PRIVATE KEY') ? 'PKCS1' : pem.includes('BEGIN PRIVATE KEY') ? 'PKCS8' : configuredType;
}
export async function sign(params, pem, keyType = 'PKCS8') {
  // 原生密码库直接消费 DER；不改写或转换保存的密钥。
  const type = privateKeyType(pem, keyType).toLowerCase();
  const value = createPrivateKey({ key: Buffer.from(keyBody(pem), 'base64'), format: 'der', type });
  return createSign('RSA-SHA256').update(canonical(params), 'utf8').sign(value, 'base64');
}
export async function verifyText(text, signature, pem) {
  try { return await crypto.subtle.verify(algorithm, await key(pem, false), bytes64(signature), encoder.encode(text)); }
  catch { return false; }
}
export function paymentSdk(env) {
  if (!configured(env)) fail(503, '支付宝收款尚未开通，请稍后再购买');
  return new AlipaySdk({ appId: env.ALIPAY_APP_ID, privateKey: keyBody(env.ALIPAY_PRIVATE_KEY),
    alipayPublicKey: keyBody(env.ALIPAY_PUBLIC_KEY), keyType: privateKeyType(env.ALIPAY_PRIVATE_KEY, env.ALIPAY_KEY_TYPE),
    gateway: gateway(env), signType: 'RSA2', camelcase: false });
}
export async function verifyNotify(params, env) {
  if (params.sign_type !== 'RSA2' || !params.sign) return false;
  try { return paymentSdk(env).checkNotifySignV2(params); } catch { return false; }
}
function gateway(env) { return env.ALIPAY_SANDBOX === 'true' ? 'https://openapi-sandbox.dl.alipaydev.com/gateway.do' : 'https://openapi.alipay.com/gateway.do'; }
// 支付宝要求北京时间；Worker 的 UTC 时区不能作为 SDK 的默认时间来源。
function alipayTimestamp() { return new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 19).replace('T', ' '); }
function parameters(env, method, biz) {
  return { app_id: env.ALIPAY_APP_ID, method, format: 'JSON', charset: 'utf-8', sign_type: 'RSA2',
    timestamp: alipayTimestamp(), version: '1.0', biz_content: JSON.stringify(biz) };
}
export function amountFen(value) {
  if (typeof value !== 'string' || !/^\d{1,9}(\.\d{1,2})?$/.test(value)) return -1;
  const [whole, decimal = ''] = value.split('.'); return Number(whole) * 100 + Number(decimal.padEnd(2, '0'));
}
export async function settle(db, env, data, notification = false) {
  if (notification && (data.app_id !== env.ALIPAY_APP_ID || data.seller_id !== env.ALIPAY_SELLER_ID)) fail(400, '商户不匹配');
  if (data.seller_id && data.seller_id !== env.ALIPAY_SELLER_ID) fail(400, '商户不匹配');
  const order = await first(db, 'SELECT * FROM orders WHERE id=?', data.out_trade_no || '');
  if (!order || amountFen(data.total_amount) !== order.amount_fen) fail(400, '订单金额不匹配');
  // 退款、关单等通知可能仍携带 TRADE_SUCCESS，不能当成新的付款。
  if (notification && ['out_biz_no', 'gmt_refund', 'refund_fee'].some(k => Object.hasOwn(data, k))) return order;
  if (['TRADE_SUCCESS', 'TRADE_FINISHED'].includes(data.trade_status)) {
    if (typeof data.trade_no !== 'string' || !/^\d{6,80}$/.test(data.trade_no)) fail(400, '交易号不正确');
    if (order.status === 'paid' && order.trade_no !== data.trade_no) fail(400, '交易号不匹配');
    // 权益由数据库触发器原子发放，回调和查询并发也只入账一次。
    await run(db, `UPDATE orders SET status='paid',trade_no=?,paid_at=? WHERE id=? AND status<>'paid'`, data.trade_no, now(), order.id);
  } else if (data.trade_status === 'TRADE_CLOSED') {
    await run(db, "UPDATE orders SET status='closed' WHERE id=? AND status='pending'", order.id);
  }
  return first(db, 'SELECT * FROM orders WHERE id=?', order.id);
}
// 保留响应中的原始 JSON 字符串；重新 stringify 会改变支付宝签名的内容。
export function signedResponsePart(raw, name) {
  const marker = JSON.stringify(name), at = raw.indexOf(marker);
  if (at < 0) fail(502, '支付宝响应格式不正确');
  let start = raw.indexOf(':', at + marker.length) + 1;
  while (/\s/.test(raw[start] || '') && start < raw.length) start++;
  if (raw[start] !== '{') fail(502, '支付宝响应格式不正确');
  let depth = 0, string = false, escaped = false;
  for (let i = start; i < raw.length; i++) {
    const c = raw[i];
    if (string) { if (escaped) escaped = false; else if (c === '\\') escaped = true; else if (c === '"') string = false; }
    else if (c === '"') string = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return raw.slice(start, i + 1);
  }
  fail(502, '支付宝响应格式不正确');
}
export async function tradeRequest(env, method, biz, fetcher = fetch) {
  if (!configured(env)) fail(503, '支付宝收款尚未开通，请稍后再购买');
  if (!['alipay.trade.query', 'alipay.trade.close', 'alipay.trade.refund', 'alipay.trade.fastpay.refund.query'].includes(method)) fail(400, '不支持的支付宝接口');
  const params = parameters(env, method, biz); params.sign = await sign(params, env.ALIPAY_PRIVATE_KEY, env.ALIPAY_KEY_TYPE);
  const response = await fetcher(gateway(env), { method: 'POST', body: new URLSearchParams(params), redirect: 'manual', signal: AbortSignal.timeout(15000) });
  if (!response.ok) fail(502, '支付宝暂时无法查询，请稍后重试');
  const raw = new TextDecoder().decode(await limitedBody(response, 128 * 1024));
  let data; try { data = JSON.parse(raw); } catch { fail(502, '支付宝响应格式不正确'); }
  const name = method.replaceAll('.', '_') + '_response';
  const part = signedResponsePart(raw, name);
  if (!data.sign || !paymentSdk(env).rsaCheck(part, data.sign, 'RSA2')) fail(502, '支付宝响应验签失败');
  return data[name];
}
export async function queryOrder(env, id, fetcher = fetch) {
  const result = await tradeRequest(env, 'alipay.trade.query', { out_trade_no: id }, fetcher);
  if (result.code === '40004' && result.sub_code === 'ACQ.TRADE_NOT_EXIST') return null;
  if (result.code !== '10000') fail(502, '支付宝暂时无法查询，请检查支付产品是否已开通');
  if (result.out_trade_no !== id) fail(502, '支付宝订单不匹配');
  return result;
}
export async function notify(request, env) {
  if (!configured(env)) return new Response('failure', { status: 503 });
  try {
    if (!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')) fail(400, '格式错误');
    const fields = new URLSearchParams(new TextDecoder().decode(await limitedBody(request, 32768)));
    const params = {}; for (const [k, v] of fields) { if (Object.hasOwn(params, k)) fail(400, '重复参数'); params[k] = v; }
    if (!await verifyNotify(params, env)) fail(400, '验签失败');
    await settle(env.DB, env, params, true);
    if (params.notify_id) await run(env.DB, 'INSERT OR IGNORE INTO payment_notifications(notify_id,order_id,trade_no,trade_status,received_at) VALUES(?,?,?,?,?)',
      params.notify_id, params.out_trade_no, params.trade_no || '', params.trade_status || '', now());
    return new Response('success', { headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } });
  } catch { return new Response('failure', { status: 400 }); }
}
const publicOrder = o => ({ id: o.id, plan: o.plan, amountFen: o.amount_fen, status: o.status, createdAt: o.created_at, refundedAt: o.refunded_at || 0 });
export function paymentForm(env, order, origin) {
  const options = {
    timestamp: alipayTimestamp(),
    returnUrl: origin + '/?order=' + order.id + '#ai-studio',
    bizContent: { out_trade_no: order.id, seller_id: env.ALIPAY_SELLER_ID,
      total_amount: (order.amount_fen / 100).toFixed(2), subject: '穿搭魔镜 · ' + PLANS[order.plan].name,
      product_code: 'FAST_INSTANT_TRADE_PAY', timeout_express: '30m' }
  };
  const notifyUrl = env.ALIPAY_NOTIFY_URL === undefined ? origin + '/api/alipay/notify' : env.ALIPAY_NOTIFY_URL.trim();
  if (notifyUrl) options.notifyUrl = notifyUrl;
  return paymentSdk(env).pageExec('alipay.trade.page.pay', 'POST', options);
}
export async function createOrder(request, env, user) {
  if (user.is_admin === 1) fail(400, '管理员可无限次试穿，无需购买套餐');
  if (!configured(env)) fail(503, '支付宝收款尚未开通，请稍后再购买');
  if (!env.IMAGE_API_KEY || !imageStorageReady(env)) fail(503, 'AI 效果图服务尚未开通，暂不接受购买');
  await rate(env.DB, 'orders:' + user.id, 10, 600);
  const { plan: planId } = await bodyJSON(request), plan = PLANS[planId];
  if (!plan || !Object.hasOwn(PLANS, planId)) fail(400, '请选择有效套餐');
  const id = 'WF' + crypto.randomUUID().replace(/-/g, ''), origin = originFor(request, env);
  const pending = await first(env.DB, "SELECT id FROM orders WHERE user_id=? AND status='pending' LIMIT 1", user.id);
  if (pending) fail(409, '还有待付款订单，请先在订单记录中继续付款、查询结果或取消订单');
  let paymentHtml;
  try { paymentHtml = paymentForm(env, { id, plan: planId, amount_fen: plan.amount }, origin); }
  catch (error) {
    // 只记录错误类型，绝不记录密钥、SDK 配置、签名表单或异常原文。
    console.error('Alipay checkout signing failed', { kind: error instanceof TypeError ? 'TypeError' : 'Error',
      reason: error?.message === 'Failed to parse private key' ? 'PRIVATE_KEY_PARSE' : 'SDK_SIGNING',
      code: /^ERR_[A-Z0-9_]{1,70}$/.test(error?.code || '') ? error.code : 'OTHER',
      hints: ['not implemented', 'unsupported', 'private', 'parse', 'invalid', 'crypto', 'createSign', 'require', 'module',
        'parameter', 'digest', 'algorithm', 'encoding', 'undefined', 'buffer', 'invalid time', 'date', 'locale', 'appId']
        .filter(hint => String(error?.message || '').toLowerCase().includes(hint.toLowerCase())) });
    fail(503, '支付宝密钥配置有误，请联系网站管理员');
  }
  try { await run(env.DB, 'INSERT INTO orders(id,user_id,plan,amount_fen,months,created_at) VALUES(?,?,?,?,?,?)', id, user.id, planId, plan.amount, plan.months, now()); }
  catch { fail(409, '订单正在创建，请刷新订单记录后继续付款'); }
  return json({ order: publicOrder(await first(env.DB, 'SELECT * FROM orders WHERE id=?', id)), paymentHtml,
    paymentUrl: origin + '/api/orders/' + id + '/checkout' }, 201);
}
export async function resumePayment(request, env, user, id) {
  if (user.is_admin === 1) fail(400, '管理员可无限次试穿，无需购买套餐');
  const order = await first(env.DB, 'SELECT * FROM orders WHERE id=? AND user_id=?', id, user.id);
  if (!order) fail(404, '未找到订单');
  if (order.status !== 'pending' || order.created_at < now() - 30 * 60) fail(409, '订单已支付、关闭或超时，请先查询结果');
  await rate(env.DB, 'payment:' + user.id, 20, 600);
  const origin = originFor(request, env);
  return json({ order: publicOrder(order), paymentHtml: paymentForm(env, order, origin), paymentUrl: origin + '/api/orders/' + id + '/checkout' });
}
export async function checkoutOrder(request, env, user, id) {
  const data = await (await resumePayment(request, env, user, id)).json();
  return new Response('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>正在前往支付宝</title><body><p>正在前往支付宝官方收银台，请稍候。</p>' + data.paymentHtml + '<noscript>请启用 JavaScript 后重新打开付款页面。</noscript></body></html>', {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; form-action 'self' https://*.alipay.com https://*.alipaydev.com; base-uri 'none'; frame-ancestors 'none'" }
  });
}
export async function closeOrder(env, user, id, fetcher = fetch) {
  const order = await first(env.DB, 'SELECT * FROM orders WHERE id=? AND user_id=?', id, user.id);
  if (!order) fail(404, '未找到订单');
  if (order.status !== 'pending') return json({ order: publicOrder(order) });
  await rate(env.DB, 'close:' + user.id, 15, 600);
  const current = await queryOrder(env, id, fetcher);
  if (current) {
    const settled = await settle(env.DB, env, current);
    if (settled.status !== 'pending') return json({ order: publicOrder(settled) });
  }
  const result = await tradeRequest(env, 'alipay.trade.close', { out_trade_no: id }, fetcher);
  if (result.code !== '10000' && !(result.code === '40004' && result.sub_code === 'ACQ.TRADE_NOT_EXIST')) fail(502, '订单关闭结果待确认，请稍后查询，勿重复付款');
  if (result.out_trade_no && result.out_trade_no !== id) fail(502, '支付宝订单不匹配');
  await run(env.DB, "UPDATE orders SET status='closed' WHERE id=? AND status='pending'", id);
  return json({ order: publicOrder(await first(env.DB, 'SELECT * FROM orders WHERE id=?', id)) });
}

// 管理员必须明确指定一笔订单。只支持尚未使用权益的整单退款；同单始终复用退款编号。
// 该服务不在购买、查单、通知或定时任务中自动调用。
export async function refundOrder(request, env, admin, id, fetcher = fetch) {
  if (admin.is_admin !== 1) fail(403, '仅管理员可处理退款');
  const input = await bodyJSON(request);
  if (input.confirmOrder !== id) fail(400, '请明确确认退款订单');
  await rate(env.DB, 'refund:' + admin.id, 10, 600);
  let refund = await first(env.DB, 'SELECT * FROM payment_refunds WHERE order_id=?', id);
  if (!refund) {
    const order = await first(env.DB, "SELECT * FROM orders WHERE id=? AND status='paid'", id);
    if (!order) fail(409, '只能退已付款订单');
    try {
      await run(env.DB, 'INSERT INTO payment_refunds(id,order_id,amount_fen,created_at) VALUES(?,?,?,?)', 'RF' + crypto.randomUUID().replaceAll('-', ''), id, order.amount_fen, now());
    } catch {
      refund = await first(env.DB, 'SELECT * FROM payment_refunds WHERE order_id=?', id);
      if (!refund) fail(409, '权益已使用、正在生成或无法自动撤回，请人工核实退款');
    }
    refund ||= await first(env.DB, 'SELECT * FROM payment_refunds WHERE order_id=?', id);
  }
  if (refund.status === 'confirmed') return json({ refund: { id: refund.id, status: 'confirmed' } });
  const claimed = await run(env.DB, 'UPDATE payment_refunds SET submitted_at=? WHERE id=? AND (submitted_at=0 OR submitted_at<=?)', now(), refund.id, now() - 10);
  if (claimed.meta.changes) {
    // 即使超时也不生成新退款号、不释放待核实的权益。
    const result = await tradeRequest(env, 'alipay.trade.refund', { out_trade_no: id, out_request_no: refund.id,
      refund_amount: (refund.amount_fen / 100).toFixed(2), refund_reason: '未使用权益整单退款' }, fetcher);
    if (result.code === '10000' && result.fund_change === 'Y' && amountFen(result.refund_fee) === refund.amount_fen) await confirmRefund(env, refund, result);
  }
  return json({ refund: { id: refund.id, status: (await first(env.DB, 'SELECT status FROM payment_refunds WHERE id=?', refund.id)).status } });
}
async function confirmRefund(env, refund, result) {
  const order = await first(env.DB, 'SELECT * FROM orders WHERE id=?', refund.order_id);
  if (result.out_trade_no && result.out_trade_no !== order.id || result.trade_no !== order.trade_no) fail(502, '退款交易不匹配');
  await env.DB.batch([
    statement(env.DB, "UPDATE payment_refunds SET status='confirmed' WHERE id=? AND status='pending'", refund.id),
    statement(env.DB, "UPDATE orders SET refunded_at=? WHERE id=? AND EXISTS(SELECT 1 FROM payment_refunds WHERE id=? AND status='confirmed')", now(), order.id, refund.id)
  ]);
}
export async function queryRefund(env, admin, id, fetcher = fetch) {
  if (admin.is_admin !== 1) fail(403, '仅管理员可查询退款');
  const refund = await first(env.DB, 'SELECT * FROM payment_refunds WHERE order_id=?', id);
  if (!refund) fail(404, '未找到退款记录');
  if (refund.status === 'pending' && refund.submitted_at > 0 && refund.submitted_at <= now() - 10) {
    const claimed = await run(env.DB, 'UPDATE payment_refunds SET last_checked=? WHERE id=? AND last_checked<=?', now(), refund.id, now() - 10);
    if (claimed.meta.changes) {
      const result = await tradeRequest(env, 'alipay.trade.fastpay.refund.query', { out_trade_no: id, out_request_no: refund.id }, fetcher);
      if (result.code === '10000' && result.refund_status === 'REFUND_SUCCESS') {
        if (result.out_request_no !== refund.id || amountFen(result.refund_amount) !== refund.amount_fen) fail(502, '退款金额或编号不匹配');
        await confirmRefund(env, refund, result);
      }
    }
  }
  return json({ refund: { id: refund.id, status: (await first(env.DB, 'SELECT status FROM payment_refunds WHERE id=?', refund.id)).status } });
}
export async function getOrder(request, env, user, id) {
  let order = await first(env.DB, 'SELECT * FROM orders WHERE id=? AND user_id=?', id, user.id);
  if (!order) fail(404, '未找到订单');
  // 客户端只读取本站状态；低频且以条件更新抢占查询，避免多标签页重复查单。
  if (order.status === 'pending' && configured(env)) {
    const claimed = await run(env.DB, 'UPDATE orders SET last_checked=? WHERE id=? AND last_checked<?', now(), id, now() - 8);
    if (claimed.meta.changes) {
      const result = await queryOrder(env, id);
      if (result) order = await settle(env.DB, env, result);
    }
  }
  return json({ order: publicOrder(order) });
}
