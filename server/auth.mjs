import { now, fail, first, run, statement, sha, random, passwordHash, equal, rate, ipKey, bodyJSON, json } from './common.mjs';
const COOKIE = '__Host-weave-cloud';
export function tokenFrom(request) {
  return request.headers.get('cookie')?.split(';').map(s => s.trim()).find(s => s.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1) || '';
}
export async function currentUser(request, env, required = true) {
  const token = tokenFrom(request);
  const user = token ? await first(env.DB, `SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=? AND s.expires_at>?`, await sha(token), now()) : null;
  if (!user && required) fail(401, '请先登录云端 AI 账号');
  const expected = request.headers.get('x-weave-account');
  if (user && expected && user.username !== expected) fail(409, '云端账号已在其他页面切换，请刷新后重试');
  return user;
}
const cookie = (value, age) => `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
async function session(db, userId) {
  const token = random(), time = now();
  await db.batch([
    statement(db, 'DELETE FROM sessions WHERE expires_at<=?', time),
    statement(db, 'DELETE FROM rate_limits WHERE expires_at<=?', time),
    statement(db, 'INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)', await sha(token), userId, time + 30 * 86400)
  ]);
  return { 'Set-Cookie': cookie(token, 30 * 86400) };
}
export function entitlement(user) {
  return { username: user.username, freeRemaining: 3 - user.free_used, credits: user.credits,
    subscriptionExpires: user.subscription_expires, member: user.subscription_expires > now() };
}
export async function auth(request, env, action) {
  if (action === 'logout') {
    await run(env.DB, 'DELETE FROM sessions WHERE token_hash=?', await sha(tokenFrom(request)));
    return json({ ok: true }, 200, { 'Set-Cookie': cookie('', 0) });
  }
  const data = await bodyJSON(request);
  const username = typeof data.username === 'string' ? data.username.trim().toLowerCase() : '';
  if (!/^[a-z0-9_]{3,32}$/.test(username)) fail(400, '云端账号需要 3–32 位英文字母、数字或下划线');
  if (typeof data.password !== 'string' || data.password.length < 10 || data.password.length > 128) fail(400, '密码需要 10–128 位');
  await rate(env.DB, await ipKey(request, 'auth:'), 12, 900);
  if (action === 'register') {
    await rate(env.DB, await ipKey(request, 'signup:'), 3, 86400);
    if (await first(env.DB, 'SELECT id FROM users WHERE username=?', username)) fail(409, '这个云端账号已存在');
    const salt = random(), id = crypto.randomUUID(), recovery = random();
    try {
      await run(env.DB, `INSERT INTO users(id,username,password_hash,salt,recovery_hash,created_at) VALUES(?,?,?,?,?,?)`,
        id, username, await passwordHash(data.password, salt), salt, await sha(recovery), now());
    } catch (e) { if (String(e.message).includes('UNIQUE')) fail(409, '这个云端账号已存在'); throw e; }
    return json({ user: entitlement(await first(env.DB, 'SELECT * FROM users WHERE id=?', id)), recoveryCode: recovery }, 201, await session(env.DB, id));
  }
  const user = await first(env.DB, 'SELECT * FROM users WHERE username=?', username);
  if (action === 'recover') {
    if (!user || typeof data.recoveryCode !== 'string' || !equal(await sha(data.recoveryCode.trim()), user.recovery_hash)) fail(401, '账号或找回码不正确');
    const salt = random(), recovery = random();
    const updated = await env.DB.batch([
      statement(env.DB, 'UPDATE users SET password_hash=?,salt=?,recovery_hash=? WHERE id=? AND recovery_hash=?', await passwordHash(data.password, salt), salt, await sha(recovery), user.id, user.recovery_hash),
      statement(env.DB, 'DELETE FROM sessions WHERE user_id=? AND changes()=1', user.id)
    ]);
    if (!updated[0].meta.changes) fail(401, '找回码已使用，请使用最新找回码');
    return json({ user: entitlement(user), recoveryCode: recovery }, 200, await session(env.DB, user.id));
  }
  // 对不存在的账号也执行密码派生，减少时间差。
  const hash = await passwordHash(data.password, user?.salt || 'unknown-account-salt');
  if (!user || !equal(hash, user.password_hash)) fail(401, '账号或密码不正确');
  return json({ user: entitlement(user) }, 200, await session(env.DB, user.id));
}
