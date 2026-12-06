export const PLANS = Object.freeze({
  single: { name: '单次生成', amount: 50, months: 0 },
  month: { name: '月卡', amount: 1000, months: 1 },
  quarter: { name: '季卡', amount: 2500, months: 3 },
  year: { name: '年卡', amount: 8888, months: 12 }
});
export const now = () => Math.floor(Date.now() / 1000);
export function fail(status, message) { throw Object.assign(new Error(message), { status }); }
export function json(value, status = 200, headers = {}) {
  return Response.json(value, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}
export const statement = (db, sql, ...values) => db.prepare(sql).bind(...values);
export const first = (db, sql, ...values) => statement(db, sql, ...values).first();
export const run = (db, sql, ...values) => statement(db, sql, ...values).run();
export const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
export const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export async function sha(value) { return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))); }
export async function passwordHash(password, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  // Workers WebCrypto PBKDF2 supports at most 100,000 iterations.
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 100000 }, key, 256));
}
export function equal(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let n = 0; for (let i = 0; i < a.length; i++) n |= a.charCodeAt(i) ^ b.charCodeAt(i); return n === 0;
}
export async function limitedBody(request, max) {
  if (Number(request.headers.get('content-length')) > max) fail(413, '上传内容过大，请压缩照片后重试');
  const reader = request.body?.getReader(); if (!reader) return new Uint8Array();
  const chunks = []; let length = 0;
  while (true) {
    const { value, done } = await reader.read(); if (done) break;
    length += value.length;
    if (length > max) { await reader.cancel(); fail(413, '上传内容过大，请压缩照片后重试'); }
    chunks.push(value);
  }
  const all = new Uint8Array(length); let offset = 0;
  for (const part of chunks) { all.set(part, offset); offset += part.length; }
  return all;
}
export async function bodyJSON(request) {
  try { return JSON.parse(new TextDecoder().decode(await limitedBody(request, 8192))); }
  catch (e) { if (e.status) throw e; fail(400, '请求格式不正确'); }
}
export async function rate(db, key, max, seconds) {
  const time = now();
  const row = await first(db, `INSERT INTO rate_limits(key,count,expires_at) VALUES(?,1,?)
    ON CONFLICT(key) DO UPDATE SET count=CASE WHEN expires_at<=? THEN 1 ELSE count+1 END,
    expires_at=CASE WHEN expires_at<=? THEN excluded.expires_at ELSE expires_at END RETURNING count`, key, time + seconds, time, time);
  if (row.count > max) fail(429, '操作频繁，请稍后再试');
}
export async function ipKey(request, prefix) { return prefix + await sha(request.headers.get('cf-connecting-ip') || 'local-development'); }
export function originFor(request, env) {
  const origin = new URL(request.url).origin;
  const expected = env.APP_ORIGIN || origin;
  if (origin !== expected) fail(403, '请使用正式网站地址');
  return expected;
}
export function mutationOrigin(request, env) {
  if (request.headers.get('origin') !== originFor(request, env)) fail(403, '请从本站发起请求');
  if (request.headers.get('sec-fetch-site') === 'cross-site') fail(403, '请从本站发起请求');
}
