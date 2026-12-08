import { PLANS, now, fail, first, run, bodyJSON, json, rate, originFor, limitedBody } from './common.mjs';
import { imageStorageReady } from './photo-storage.mjs';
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
export async function sign(params, pem) {
  return base64(await crypto.subtle.sign(algorithm, await key(pem, true), encoder.encode(canonical(params))));
}
export async function verifyText(text, signature, pem) {
  try { return await crypto.subtle.verify(algorithm, await key(pem, false), bytes64(signature), encoder.encode(text)); }
  catch { return false; }
}
export async function verifyNotify(params, pem) {
  if (params.sign_type !== 'RSA2' || !params.sign) return false;
  const { sign: signature, sign_type: ignored, ...fields } = params;
  return verifyText(canonical(fields), signature, pem);
}
function gateway(env) { return env.ALIPAY_SANDBOX === 'true' ? 'https://openapi-sandbox.dl.alipaydev.com/gateway.do' : 'https://openapi.alipay.com/gateway.do'; }
function parameters(env, method, biz) {
  return { app_id: env.ALIPAY_APP_ID, method, format: 'JSON', charset: 'utf-8', sign_type: 'RSA2',
    timestamp: new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 19).replace('T', ' '), version: '1.0', biz_content: JSON.stringify(biz) };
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
export async function queryOrder(env, id, fetcher = fetch) {
  const params = parameters(env, 'alipay.trade.query', { out_trade_no: id }); params.sign = await sign(params, env.ALIPAY_PRIVATE_KEY);
  const response = await fetcher(gateway(env), { method: 'POST', body: new URLSearchParams(params), redirect: 'manual', signal: AbortSignal.timeout(15000) });
  if (!response.ok) fail(502, '支付宝暂时无法查询，请稍后重试');
  const raw = new TextDecoder().decode(await limitedBody(response, 128 * 1024));
  let data; try { data = JSON.parse(raw); } catch { fail(502, '支付宝响应格式不正确'); }
  const part = signedResponsePart(raw, 'alipay_trade_query_response');
  if (!data.sign || !await verifyText(part, data.sign, env.ALIPAY_PUBLIC_KEY)) fail(502, '支付宝响应验签失败');
  const result = data.alipay_trade_query_response;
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
    if (!await verifyNotify(params, env.ALIPAY_PUBLIC_KEY)) fail(400, '验签失败');
    await settle(env.DB, env, params, true);
    return new Response('success', { headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } });
  } catch { return new Response('failure', { status: 400 }); }
}
const publicOrder = o => ({ id: o.id, plan: o.plan, amountFen: o.amount_fen, status: o.status, createdAt: o.created_at });
export async function createOrder(request, env, user) {
  if (user.is_admin === 1) fail(400, '管理员可无限次试穿，无需购买套餐');
  if (!configured(env)) fail(503, '支付宝收款尚未开通，请稍后再购买');
  if (!env.IMAGE_API_KEY || !imageStorageReady(env)) fail(503, 'AI 效果图服务尚未开通，暂不接受购买');
  await rate(env.DB, 'orders:' + user.id, 10, 600);
  const { plan: planId, device } = await bodyJSON(request), plan = PLANS[planId];
  if (!plan || !Object.hasOwn(PLANS, planId)) fail(400, '请选择有效套餐');
  const id = 'WF' + crypto.randomUUID().replace(/-/g, ''), origin = originFor(request, env);
  const mobile = device === 'mobile';
  const params = parameters(env, mobile ? 'alipay.trade.wap.pay' : 'alipay.trade.page.pay', {
    out_trade_no: id, seller_id: env.ALIPAY_SELLER_ID, total_amount: (plan.amount / 100).toFixed(2), subject: '穿搭魔镜 · ' + plan.name,
    product_code: mobile ? 'QUICK_WAP_WAY' : 'FAST_INSTANT_TRADE_PAY', timeout_express: '30m'
  });
  params.notify_url = origin + '/api/alipay/notify';
  params.return_url = origin + '/?order=' + id + '#ai-studio';
  let signature; try { signature = await sign(params, env.ALIPAY_PRIVATE_KEY); } catch { fail(503, '支付宝密钥配置有误，请联系网站管理员'); }
  params.sign = signature;
  await run(env.DB, 'INSERT INTO orders(id,user_id,plan,amount_fen,months,created_at) VALUES(?,?,?,?,?,?)', id, user.id, planId, plan.amount, plan.months, now());
  return json({ order: publicOrder(await first(env.DB, 'SELECT * FROM orders WHERE id=?', id)), paymentUrl: gateway(env) + '?' + new URLSearchParams(params) }, 201);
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
